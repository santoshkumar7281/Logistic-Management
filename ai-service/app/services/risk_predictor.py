import json
import math
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.schemas.ai_schemas import (
    HistoricalDeliverySample,
    PredictEtaRequest,
    PredictRiskRequest,
    PredictRiskResponse,
)
from app.services.eta_predictor import EtaPredictionService

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
RISK_MODEL_PATH = MODELS_DIR / "risk_champion_clf.joblib"
RISK_METRICS_PATH = MODELS_DIR / "risk_model_metrics.json"
RUNTIME_MODELS_DIR = Path(tempfile.gettempdir()) / "logitrack_models"
RUNTIME_RISK_MODEL_PATH = RUNTIME_MODELS_DIR / "risk_champion_clf.joblib"
RUNTIME_RISK_METRICS_PATH = RUNTIME_MODELS_DIR / "risk_model_metrics.json"

PRIORITY_MAP = {"STANDARD": 0, "EXPRESS": 1, "SAME_DAY": 2}
RISK_FEATURE_COLUMNS = [
    "distance_km",
    "weight_kg",
    "num_stops",
    "deadline_minutes",
    "schedule_buffer_ratio",
    "is_rush_hour",
    "is_weekend",
    "priority_code",
    "historical_delay_rate",
]


class RiskPredictionService:
    """
    Supervised Scikit-learn classification service predicting the probability
    (0.0 to 1.0) that a shipment will miss its expected delivery deadline,
    categorizing risk into LOW, MEDIUM, or HIGH.

    Transparency Note:
    Uses shipment distance, deadline buffer, parcel weight, stops, priority,
    dispatch timestamp (rush-hour / weekend), and historical delivery records.
    Does NOT claim live external weather or third-party traffic-feed APIs.
    """

    def __init__(self, eta_service: EtaPredictionService) -> None:
        self.eta_service = eta_service
        self.model_version = "gbc-risk-v1.0.0"
        self.pipeline: Optional[Pipeline] = None
        self.metrics: Dict = {}
        self._load_or_train_initial()

    def _load_or_train_initial(self) -> None:
        for model_path, metrics_path in (
            (RUNTIME_RISK_MODEL_PATH, RUNTIME_RISK_METRICS_PATH),
            (RISK_MODEL_PATH, RISK_METRICS_PATH),
        ):
            if model_path.exists() and metrics_path.exists():
                try:
                    self.pipeline = joblib.load(model_path)
                    self.metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
                    self.model_version = self.metrics.get("champion_version", "gbc-risk-v1.0.0")
                    return
                except Exception:
                    pass
        self.train_and_evaluate([])

    def _generate_bootstrap_dataset(self, n_samples: int = 1000, seed: int = 101) -> pd.DataFrame:
        rng = np.random.default_rng(seed)
        distance_km = rng.uniform(2.0, 65.0, n_samples)
        weight_kg = rng.lognormal(mean=1.8, sigma=1.0, size=n_samples).clip(0.5, 600.0)
        num_stops = rng.integers(1, 9, n_samples)
        hour = rng.integers(6, 22, n_samples)
        day_of_week = rng.integers(0, 7, n_samples)
        priority_code = rng.choice([0, 1, 2], size=n_samples, p=[0.50, 0.30, 0.20])
        historical_delay_rate = rng.uniform(0.03, 0.38, n_samples)

        is_weekend = (day_of_week >= 5).astype(int)
        is_rush_hour = (((hour >= 8) & (hour <= 11)) | ((hour >= 17) & (hour <= 20))).astype(int)

        # Expected baseline duration before peak slowdowns
        base_speed = np.select([priority_code == 2, priority_code == 1], [31.5, 28.0], default=24.5)
        expected_mins = (distance_km / base_speed) * 60.0 + 10.0 + (num_stops - 1) * 6.5 + np.log1p(weight_kg) * 2.5

        # Assigned customer/SLA deadline (tight < 1.0x up to generous 1.55x)
        buffer_multiplier = rng.uniform(0.82, 1.50, n_samples)
        deadline_minutes = np.clip(expected_mins * buffer_multiplier, 18.0, 720.0)
        schedule_buffer_ratio = deadline_minutes / np.maximum(15.0, expected_mins)

        # Simulated actual transit time including peak-hour & corridor variance
        rush_multiplier = np.where(is_rush_hour == 1, rng.uniform(1.18, 1.48, n_samples), rng.uniform(0.92, 1.14, n_samples))
        weekend_adj = np.where(is_weekend == 1, 0.91, 1.0)
        corridor_penalty = historical_delay_rate * 22.0
        noise = rng.normal(0.0, 4.5, n_samples)

        actual_duration = expected_mins * rush_multiplier * weekend_adj + corridor_penalty + noise
        was_delayed = (actual_duration > deadline_minutes).astype(int)

        return pd.DataFrame(
            {
                "distance_km": distance_km,
                "weight_kg": weight_kg,
                "num_stops": num_stops,
                "deadline_minutes": deadline_minutes,
                "schedule_buffer_ratio": schedule_buffer_ratio,
                "is_rush_hour": is_rush_hour,
                "is_weekend": is_weekend,
                "priority_code": priority_code,
                "historical_delay_rate": historical_delay_rate,
                "was_delayed": was_delayed,
            }
        )

    def train_and_evaluate(self, extra_samples: List[HistoricalDeliverySample]) -> Dict:
        df = self._generate_bootstrap_dataset()
        data_source = "SYNTHETIC_BOOTSTRAP"

        if extra_samples:
            data_source = "HYBRID_BOOTSTRAP_PLUS_HISTORICAL_DB"
            extra_rows = []
            for s in extra_samples:
                p_code = PRIORITY_MAP.get(s.priority, 0)
                is_wknd = 1 if s.dayOfWeek >= 5 else 0
                is_rush = 1 if (8 <= s.hourOfDay <= 11 or 17 <= s.hourOfDay <= 20) else 0
                base_spd = 31.5 if p_code == 2 else (28.0 if p_code == 1 else 24.5)
                exp_mins = (s.distanceKm / base_spd) * 60.0 + 10.0 + (s.numStops - 1) * 6.5 + math.log1p(s.weightKg) * 2.5
                deadline = s.deadlineMinutes if s.deadlineMinutes is not None else exp_mins * 1.15
                extra_rows.append(
                    {
                        "distance_km": s.distanceKm,
                        "weight_kg": s.weightKg,
                        "num_stops": s.numStops,
                        "deadline_minutes": deadline,
                        "schedule_buffer_ratio": deadline / max(15.0, exp_mins),
                        "is_rush_hour": is_rush,
                        "is_weekend": is_wknd,
                        "priority_code": p_code,
                        "historical_delay_rate": 0.15,
                        "was_delayed": 1 if s.actualDurationMinutes > deadline else 0,
                    }
                )
            df = pd.concat([df, pd.DataFrame(extra_rows)], ignore_index=True)

        X = df[RISK_FEATURE_COLUMNS]
        y = df["was_delayed"]

        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.20, stratify=y, random_state=42
        )

        candidates = {
            "logistic_regression": Pipeline(
                [("scaler", StandardScaler()), ("clf", LogisticRegression(max_iter=500, random_state=42))]
            ),
            "random_forest_clf": Pipeline(
                [
                    ("scaler", StandardScaler()),
                    ("clf", RandomForestClassifier(n_estimators=120, max_depth=8, random_state=42)),
                ]
            ),
            "gradient_boosting_clf": Pipeline(
                [
                    ("scaler", StandardScaler()),
                    (
                        "clf",
                        GradientBoostingClassifier(
                            n_estimators=140, learning_rate=0.06, max_depth=3, random_state=42
                        ),
                    ),
                ]
            ),
        }

        evaluations = {}
        best_name = None
        best_auc = -1.0
        best_pipe = None

        for name, pipe in candidates.items():
            pipe.fit(X_train, y_train)
            preds = pipe.predict(X_test)
            probs = pipe.predict_proba(X_test)[:, 1]

            acc = float(accuracy_score(y_test, preds))
            prec = float(precision_score(y_test, preds, zero_division=0))
            rec = float(recall_score(y_test, preds, zero_division=0))
            f1 = float(f1_score(y_test, preds, zero_division=0))
            auc = float(roc_auc_score(y_test, probs))

            evaluations[name] = {
                "accuracy": round(acc, 4),
                "precision": round(prec, 4),
                "recall": round(rec, 4),
                "f1_score": round(f1, 4),
                "roc_auc": round(auc, 4),
            }
            if auc > best_auc:
                best_auc = auc
                best_name = name
                best_pipe = pipe

        version_tag = f"risk-{best_name[:3]}-v1.0.{len(extra_samples)}"
        self.pipeline = best_pipe
        self.model_version = version_tag

        self.metrics = {
            "champion_model": best_name,
            "champion_version": version_tag,
            "data_source": data_source,
            "uses_live_traffic_or_weather_api": False,
            "dataset_size": int(len(df)),
            "train_size": int(len(X_train)),
            "test_size": int(len(X_test)),
            "positive_delay_rate": round(float(y.mean()), 4),
            "champion_accuracy": evaluations[best_name]["accuracy"],
            "champion_precision": evaluations[best_name]["precision"],
            "champion_recall": evaluations[best_name]["recall"],
            "champion_f1_score": evaluations[best_name]["f1_score"],
            "champion_roc_auc": evaluations[best_name]["roc_auc"],
            "all_models": evaluations,
            "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        }

        try:
            MODELS_DIR.mkdir(parents=True, exist_ok=True)
            joblib.dump(self.pipeline, RISK_MODEL_PATH)
            RISK_METRICS_PATH.write_text(json.dumps(self.metrics, indent=2), encoding="utf-8")
        except OSError:
            RUNTIME_MODELS_DIR.mkdir(parents=True, exist_ok=True)
            joblib.dump(self.pipeline, RUNTIME_RISK_MODEL_PATH)
            RUNTIME_RISK_METRICS_PATH.write_text(json.dumps(self.metrics, indent=2), encoding="utf-8")
        return self.metrics

    def predict_risk(self, req: PredictRiskRequest) -> PredictRiskResponse:
        p_code = PRIORITY_MAP.get(req.priority, 0)
        is_weekend = 1 if req.dayOfWeek >= 5 else 0
        is_rush = 1 if (8 <= req.hourOfDay <= 11 or 17 <= req.hourOfDay <= 20) else 0

        eta_res = self.eta_service.predict(
            PredictEtaRequest(
                distanceKm=req.distanceKm,
                weightKg=req.weightKg,
                numStops=req.numStops,
                hourOfDay=req.hourOfDay,
                dayOfWeek=req.dayOfWeek,
                priority=req.priority,
                trafficFactor=1.30 if is_rush else 1.04,
            )
        )
        predicted_duration = eta_res.predictedDurationMinutes

        base_spd = 31.5 if p_code == 2 else (28.0 if p_code == 1 else 24.5)
        expected_nominal = (req.distanceKm / base_spd) * 60.0 + 10.0 + (req.numStops - 1) * 6.5 + math.log1p(req.weightKg) * 2.5
        buffer_ratio = req.deadlineMinutes / max(15.0, expected_nominal)

        row = pd.DataFrame(
            [
                {
                    "distance_km": req.distanceKm,
                    "weight_kg": req.weightKg,
                    "num_stops": req.numStops,
                    "deadline_minutes": float(req.deadlineMinutes),
                    "schedule_buffer_ratio": buffer_ratio,
                    "is_rush_hour": is_rush,
                    "is_weekend": is_weekend,
                    "priority_code": p_code,
                    "historical_delay_rate": req.historicalDelayRate,
                }
            ]
        )[RISK_FEATURE_COLUMNS]

        ml_prob = float(self.pipeline.predict_proba(row)[0][1])

        # If live in-transit GPS speed/remaining distance is provided, blend projected duration
        projected_duration = predicted_duration
        factors: List[str] = []

        if req.remainingDistanceKm is not None and req.elapsedMinutes is not None:
            eff_speed = (
                max(6.0, 0.65 * req.currentSpeedKmh + 0.35 * base_spd)
                if (req.currentSpeedKmh is not None and req.currentSpeedKmh > 2.0)
                else (10.5 if (req.currentSpeedKmh is not None and req.elapsedMinutes > 15) else base_spd)
            )
            rem_mins = int(round((req.remainingDistanceKm / eff_speed) * 60.0)) if req.remainingDistanceKm > 0.05 else 0
            projected_duration = req.elapsedMinutes + rem_mins
            if req.currentSpeedKmh is not None and req.currentSpeedKmh < 16.0:
                factors.append(f"Low active vehicle speed ({req.currentSpeedKmh:.1f} km/h)")

        predicted_delay = max(0, projected_duration - req.deadlineMinutes)

        # Calibrate probability if live telemetry shows an active schedule slip
        if predicted_delay >= 15:
            final_score = max(ml_prob, min(0.98, 0.68 + predicted_delay * 0.008))
        elif predicted_delay >= 5:
            final_score = max(ml_prob, 0.45)
        else:
            final_score = ml_prob

        final_score = round(min(0.99, max(0.01, final_score)), 4)

        if final_score >= 0.65 or predicted_delay >= 15:
            level = "HIGH"
        elif final_score >= 0.35 or predicted_delay >= 5:
            level = "MEDIUM"
        else:
            level = "LOW"

        if buffer_ratio < 1.08:
            factors.append(f"Tight delivery deadline ({req.deadlineMinutes}m vs ~{projected_duration}m needed)")
        if is_rush == 1:
            factors.append("Peak rush-hour dispatch window (08:00-11:00 / 17:00-20:00)")
        if req.numStops >= 4:
            factors.append(f"Multi-stop route overhead ({req.numStops} stops)")
        if req.weightKg >= 50.0:
            factors.append(f"Heavy cargo handling ({req.weightKg:.1f} kg)")
        if req.priority == "SAME_DAY":
            factors.append("Strict SAME_DAY SLA priority")
        if not factors:
            factors.append("Adequate schedule buffer and normal dispatch window")

        data_note = (
            f"ML Classifier ({self.metrics.get('data_source', 'SYNTHETIC_BOOTSTRAP')}); "
            "uses shipment, deadline & GPS features only (no live external traffic/weather APIs)."
        )

        return PredictRiskResponse(
            riskScore=final_score,
            riskLevel=level,
            predictedDurationMinutes=projected_duration,
            predictedDelayMinutes=predicted_delay,
            riskFactors=factors,
            modelVersion=self.model_version,
            dataSourceNote=data_note,
        )

    def get_metrics(self) -> Dict:
        return self.metrics
