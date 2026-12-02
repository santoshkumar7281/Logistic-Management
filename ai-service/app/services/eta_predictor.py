import json
import math
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.schemas.ai_schemas import HistoricalDeliverySample, PredictEtaRequest, PredictEtaResponse

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
CHAMPION_MODEL_PATH = MODELS_DIR / "eta_champion_gbr.joblib"
METRICS_JSON_PATH = MODELS_DIR / "model_metrics.json"
RUNTIME_MODELS_DIR = Path(tempfile.gettempdir()) / "logitrack_models"
RUNTIME_CHAMPION_MODEL_PATH = RUNTIME_MODELS_DIR / "eta_champion_gbr.joblib"
RUNTIME_METRICS_JSON_PATH = RUNTIME_MODELS_DIR / "model_metrics.json"

PRIORITY_MAP = {"STANDARD": 0, "EXPRESS": 1, "SAME_DAY": 2}
FEATURE_COLUMNS = [
    "distance_km",
    "weight_kg",
    "num_stops",
    "sin_hour",
    "cos_hour",
    "day_of_week",
    "is_weekend",
    "is_rush_hour",
    "priority_code",
    "historical_baseline_mins",
    "traffic_factor",
]


class EtaPredictionService:
    """
    Trains, evaluates (MAE, RMSE, R2), persists, and serves Scikit-learn
    regression models for LogiTrack delivery-time prediction.
    """

    def __init__(self) -> None:
        self.model_version = "gbr-v1.0.0"
        self.pipeline: Optional[Pipeline] = None
        self.metrics: Dict = {}
        self._load_or_train_initial()

    def _load_or_train_initial(self) -> None:
        for model_path, metrics_path in (
            (RUNTIME_CHAMPION_MODEL_PATH, RUNTIME_METRICS_JSON_PATH),
            (CHAMPION_MODEL_PATH, METRICS_JSON_PATH),
        ):
            if model_path.exists() and metrics_path.exists():
                try:
                    self.pipeline = joblib.load(model_path)
                    self.metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
                    self.model_version = self.metrics.get("champion_version", "gbr-v1.0.0")
                    return
                except Exception:
                    pass
        self.train_and_evaluate([])

    def _generate_historical_dataset(self, n_samples: int = 900, seed: int = 42) -> pd.DataFrame:
        rng = np.random.default_rng(seed)
        distance_km = rng.uniform(2.0, 65.0, n_samples)
        weight_kg = rng.lognormal(mean=1.8, sigma=1.0, size=n_samples).clip(0.5, 600.0)
        num_stops = rng.integers(1, 9, n_samples)
        hour = rng.integers(6, 22, n_samples)
        day_of_week = rng.integers(0, 7, n_samples)
        priority_code = rng.choice([0, 1, 2], size=n_samples, p=[0.55, 0.30, 0.15])

        is_weekend = (day_of_week >= 5).astype(int)
        is_rush_hour = (((hour >= 8) & (hour <= 11)) | ((hour >= 17) & (hour <= 20))).astype(int)
        traffic_factor = np.where(
            is_rush_hour == 1,
            rng.uniform(1.22, 1.55, n_samples),
            rng.uniform(0.92, 1.18, n_samples),
        ) * np.where(is_weekend == 1, 0.90, 1.0)

        sin_hour = np.sin(2.0 * np.pi * hour / 24.0)
        cos_hour = np.cos(2.0 * np.pi * hour / 24.0)

        # Realistic urban speed & handling relationship
        effective_speed_kmh = np.select(
            [priority_code == 2, priority_code == 1],
            [31.5, 28.0],
            default=24.5,
        )
        historical_baseline_mins = (distance_km / 26.0) * 60.0 + 12.0

        pure_transit_mins = (distance_km / effective_speed_kmh) * 60.0 * traffic_factor
        stop_service_mins = 10.0 + (num_stops - 1) * 6.8
        weight_handling_mins = np.log1p(weight_kg) * 2.9
        noise = rng.normal(0.0, 3.2, n_samples)

        actual_duration = np.clip(
            pure_transit_mins + stop_service_mins + weight_handling_mins + noise,
            15.0,
            600.0,
        )

        return pd.DataFrame(
            {
                "distance_km": distance_km,
                "weight_kg": weight_kg,
                "num_stops": num_stops,
                "sin_hour": sin_hour,
                "cos_hour": cos_hour,
                "day_of_week": day_of_week,
                "is_weekend": is_weekend,
                "is_rush_hour": is_rush_hour,
                "priority_code": priority_code,
                "historical_baseline_mins": historical_baseline_mins,
                "traffic_factor": traffic_factor,
                "actual_duration": actual_duration,
            }
        )

    def train_and_evaluate(self, extra_samples: List[HistoricalDeliverySample]) -> Dict:
        df = self._generate_historical_dataset()

        if extra_samples:
            extra_rows = []
            for s in extra_samples:
                p_code = PRIORITY_MAP.get(s.priority, 0)
                is_wknd = 1 if s.dayOfWeek >= 5 else 0
                is_rush = 1 if (8 <= s.hourOfDay <= 11 or 17 <= s.hourOfDay <= 20) else 0
                extra_rows.append(
                    {
                        "distance_km": s.distanceKm,
                        "weight_kg": s.weightKg,
                        "num_stops": s.numStops,
                        "sin_hour": math.sin(2.0 * math.pi * s.hourOfDay / 24.0),
                        "cos_hour": math.cos(2.0 * math.pi * s.hourOfDay / 24.0),
                        "day_of_week": s.dayOfWeek,
                        "is_weekend": is_wknd,
                        "is_rush_hour": is_rush,
                        "priority_code": p_code,
                        "historical_baseline_mins": (s.distanceKm / 26.0) * 60.0 + 12.0,
                        "traffic_factor": s.trafficFactor,
                        "actual_duration": s.actualDurationMinutes,
                    }
                )
            df = pd.concat([df, pd.DataFrame(extra_rows)], ignore_index=True)

        X = df[FEATURE_COLUMNS]
        y = df["actual_duration"]

        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.20, random_state=42
        )

        candidate_models = {
            "linear_regression": Pipeline(
                [("scaler", StandardScaler()), ("model", LinearRegression())]
            ),
            "random_forest": Pipeline(
                [
                    ("scaler", StandardScaler()),
                    (
                        "model",
                        RandomForestRegressor(
                            n_estimators=120, max_depth=10, random_state=42, n_jobs=-1
                        ),
                    ),
                ]
            ),
            "gradient_boosting": Pipeline(
                [
                    ("scaler", StandardScaler()),
                    (
                        "model",
                        GradientBoostingRegressor(
                            n_estimators=160, learning_rate=0.06, max_depth=4, random_state=42
                        ),
                    ),
                ]
            ),
        }

        evaluations = {}
        best_name = None
        best_rmse = float("inf")
        best_pipeline = None

        for name, pipe in candidate_models.items():
            pipe.fit(X_train, y_train)
            preds = pipe.predict(X_test)
            mae = float(mean_absolute_error(y_test, preds))
            rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
            r2 = float(r2_score(y_test, preds))
            evaluations[name] = {
                "mae_minutes": round(mae, 3),
                "rmse_minutes": round(rmse, 3),
                "r2_score": round(r2, 4),
            }
            if rmse < best_rmse:
                best_rmse = rmse
                best_name = name
                best_pipeline = pipe

        version_tag = f"{best_name[:3]}-v1.0.{len(extra_samples)}"
        self.pipeline = best_pipeline
        self.model_version = version_tag

        self.metrics = {
            "champion_model": best_name,
            "champion_version": version_tag,
            "dataset_size": int(len(df)),
            "train_size": int(len(X_train)),
            "test_size": int(len(X_test)),
            "champion_mae_minutes": evaluations[best_name]["mae_minutes"],
            "champion_rmse_minutes": evaluations[best_name]["rmse_minutes"],
            "champion_r2_score": evaluations[best_name]["r2_score"],
            "all_models": evaluations,
            "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        }

        try:
            MODELS_DIR.mkdir(parents=True, exist_ok=True)
            joblib.dump(self.pipeline, CHAMPION_MODEL_PATH)
            METRICS_JSON_PATH.write_text(json.dumps(self.metrics, indent=2), encoding="utf-8")
        except OSError:
            RUNTIME_MODELS_DIR.mkdir(parents=True, exist_ok=True)
            joblib.dump(self.pipeline, RUNTIME_CHAMPION_MODEL_PATH)
            RUNTIME_METRICS_JSON_PATH.write_text(json.dumps(self.metrics, indent=2), encoding="utf-8")
        return self.metrics

    def predict(self, req: PredictEtaRequest) -> PredictEtaResponse:
        p_code = PRIORITY_MAP.get(req.priority, 0)
        is_weekend = 1 if req.dayOfWeek >= 5 else 0
        is_rush = 1 if (8 <= req.hourOfDay <= 11 or 17 <= req.hourOfDay <= 20) else 0
        traffic = req.trafficFactor if req.trafficFactor is not None else (1.30 if is_rush else 1.04)
        baseline_hist = (
            req.historicalAvgDurationMins
            if req.historicalAvgDurationMins is not None
            else (req.distanceKm / 26.0) * 60.0 + 12.0
        )

        row = pd.DataFrame(
            [
                {
                    "distance_km": req.distanceKm,
                    "weight_kg": req.weightKg,
                    "num_stops": req.numStops,
                    "sin_hour": math.sin(2.0 * math.pi * req.hourOfDay / 24.0),
                    "cos_hour": math.cos(2.0 * math.pi * req.hourOfDay / 24.0),
                    "day_of_week": req.dayOfWeek,
                    "is_weekend": is_weekend,
                    "is_rush_hour": is_rush,
                    "priority_code": p_code,
                    "historical_baseline_mins": baseline_hist,
                    "traffic_factor": traffic,
                }
            ]
        )[FEATURE_COLUMNS]

        raw_pred = float(self.pipeline.predict(row)[0])
        duration_mins = max(15, int(round(raw_pred)))
        arrival_utc = (
            datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=duration_mins)
        ).isoformat(timespec="seconds")

        r2 = float(self.metrics.get("champion_r2_score", 0.94))
        return PredictEtaResponse(
            predictedDurationMinutes=duration_mins,
            estimatedArrivalTime=arrival_utc,
            modelVersion=self.model_version,
            confidenceScore=round(min(0.99, max(0.75, r2)), 3),
        )

    def get_metrics(self) -> Dict:
        return self.metrics

