import os
import secrets
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status

from app.schemas.ai_schemas import (
    DetectDelayRequest,
    DetectDelayResponse,
    OptimizeRouteRequest,
    OptimizeRouteResponse,
    PredictEtaRequest,
    PredictEtaResponse,
    PredictRiskRequest,
    PredictRiskResponse,
    RecommendDriverRequest,
    RecommendDriverResponse,
    RetrainRequest,
)
from app.services.delay_detector import DelayDetectionService
from app.services.driver_recommender import DriverRecommendationService
from app.services.eta_predictor import EtaPredictionService
from app.services.risk_predictor import RiskPredictionService
from app.services.route_optimizer import RouteOptimizationService

router = APIRouter(prefix="/api/v1/ai", tags=["LogiTrack Intelligence Engine"])

eta_service = EtaPredictionService()
risk_service = RiskPredictionService(eta_service)
route_service = RouteOptimizationService()
delay_service = DelayDetectionService()
driver_service = DriverRecommendationService()


def verify_internal_api_key(
    x_ai_service_key: Optional[str] = Header(default=None, alias="X-AI-Service-Key")
) -> None:
    expected_key = os.getenv("AI_INTERNAL_API_KEY", "dev-internal-ai-key-logitrack-2026")
    if not x_ai_service_key or not secrets.compare_digest(x_ai_service_key, expected_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-AI-Service-Key header.",
        )


@router.post(
    "/predict-eta",
    response_model=PredictEtaResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
def predict_eta(request: PredictEtaRequest) -> PredictEtaResponse:
    return eta_service.predict(request)


@router.post(
    "/predict-risk",
    response_model=PredictRiskResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
def predict_risk(request: PredictRiskRequest) -> PredictRiskResponse:
    return risk_service.predict_risk(request)


@router.post(
    "/optimize-route",
    response_model=OptimizeRouteResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
def optimize_route(request: OptimizeRouteRequest) -> OptimizeRouteResponse:
    return route_service.optimize(request)


@router.post(
    "/detect-delay",
    response_model=DetectDelayResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
def detect_delay(request: DetectDelayRequest) -> DetectDelayResponse:
    return delay_service.evaluate(request)


@router.post(
    "/recommend-driver",
    response_model=RecommendDriverResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
def recommend_driver(request: RecommendDriverRequest) -> RecommendDriverResponse:
    return driver_service.recommend(request)


@router.get("/model-metrics", dependencies=[Depends(verify_internal_api_key)])
def get_model_metrics() -> dict:
    eta_metrics = dict(eta_service.get_metrics())
    eta_metrics["risk_classifier"] = risk_service.get_metrics()
    return eta_metrics


@router.get("/risk-metrics", dependencies=[Depends(verify_internal_api_key)])
def get_risk_metrics() -> dict:
    return risk_service.get_metrics()


@router.post("/retrain", dependencies=[Depends(verify_internal_api_key)])
def retrain_ai_models(request: RetrainRequest) -> dict:
    eta_result = eta_service.train_and_evaluate(request.samples)
    risk_result = risk_service.train_and_evaluate(request.samples)
    return {
        **eta_result,
        "risk_classifier": risk_result,
    }
