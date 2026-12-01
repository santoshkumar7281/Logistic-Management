import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Ensure offline deterministic tests without external OSRM network latency
os.environ["ENABLE_LIVE_OSRM"] = "false"
os.environ["AI_INTERNAL_API_KEY"] = "test-secret-ai-key"

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from main import app  # noqa: E402

client = TestClient(app)
AUTH_HEADER = {"X-AI-Service-Key": "test-secret-ai-key"}


def test_health_and_ml_evaluation_metrics():
    health = client.get("/health")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "UP"
    assert body["maeMinutes"] < 8.0
    assert body["rmseMinutes"] < 10.0

    metrics_res = client.get("/api/v1/ai/model-metrics", headers=AUTH_HEADER)
    assert metrics_res.status_code == 200
    metrics = metrics_res.json()
    assert "linear_regression" in metrics["all_models"]
    assert "random_forest" in metrics["all_models"]
    assert "gradient_boosting" in metrics["all_models"]
    assert metrics["champion_r2_score"] > 0.85


def test_unauthorized_request_rejected():
    res = client.post(
        "/api/v1/ai/predict-eta",
        json={"distanceKm": 12.0, "weightKg": 4.0},
        headers={"X-AI-Service-Key": "wrong-key"},
    )
    assert res.status_code == 401


def test_eta_prediction_and_invalid_input_validation():
    valid = client.post(
        "/api/v1/ai/predict-eta",
        headers=AUTH_HEADER,
        json={
            "distanceKm": 18.5,
            "weightKg": 7.5,
            "numStops": 2,
            "hourOfDay": 9,
            "dayOfWeek": 1,
            "priority": "EXPRESS",
            "trafficFactor": 1.25,
        },
    )
    assert valid.status_code == 200
    data = valid.json()
    assert data["predictedDurationMinutes"] >= 15
    assert "T" in data["estimatedArrivalTime"]
    assert data["confidenceScore"] >= 0.75

    # Invalid negative distance -> 422 Unprocessable Entity
    invalid = client.post(
        "/api/v1/ai/predict-eta",
        headers=AUTH_HEADER,
        json={"distanceKm": -5.0, "weightKg": 2.0},
    )
    assert invalid.status_code == 422


def test_smart_route_optimization_beats_suboptimal_zig_zag_baseline():
    # Deliberately interleaved zig-zag baseline order across Noida/Delhi/Gurugram
    payload = {
        "startLatitude": 28.6279,
        "startLongitude": 77.3648,
        "vehicleCapacityKg": 500.0,
        "waypoints": [
            {
                "shipmentId": 101,
                "trackingNumber": "LT101",
                "addressId": 1,
                "stopType": "PICKUP",
                "latitude": 28.6285,
                "longitude": 77.3652,
                "weightKg": 20.0,
                "priority": "EXPRESS",
            },
            {
                "shipmentId": 102,
                "trackingNumber": "LT102",
                "addressId": 2,
                "stopType": "PICKUP",
                "latitude": 28.4949,
                "longitude": 77.0895,
                "weightKg": 30.0,
                "priority": "STANDARD",
            },
            {
                "shipmentId": 101,
                "trackingNumber": "LT101",
                "addressId": 3,
                "stopType": "DELIVERY",
                "latitude": 28.6200,
                "longitude": 77.3550,
                "weightKg": 20.0,
                "priority": "EXPRESS",
            },
            {
                "shipmentId": 102,
                "trackingNumber": "LT102",
                "addressId": 4,
                "stopType": "DELIVERY",
                "latitude": 28.4850,
                "longitude": 77.0800,
                "weightKg": 30.0,
                "priority": "STANDARD",
            },
        ],
    }

    res = client.post("/api/v1/ai/optimize-route", headers=AUTH_HEADER, json=payload)
    assert res.status_code == 200
    body = res.json()
    assert len(body["orderedStops"]) == 4
    assert body["optimizedDistanceKm"] < body["baselineDistanceKm"]
    assert body["distanceSavedKm"] > 10.0
    assert body["improvementPercent"] > 15.0

    # Verify precedence: for each shipment, PICKUP index < DELIVERY index
    positions = {(s["shipmentId"], s["stopType"]): s["sequence"] for s in body["orderedStops"]}
    assert positions[(101, "PICKUP")] < positions[(101, "DELIVERY")]
    assert positions[(102, "PICKUP")] < positions[(102, "DELIVERY")]


def test_delay_detection_flags_slow_congested_shipment():
    delayed_res = client.post(
        "/api/v1/ai/detect-delay",
        headers=AUTH_HEADER,
        json={
            "shipmentId": 12,
            "trackingNumber": "LT100313",
            "totalDistanceKm": 30.0,
            "remainingDistanceKm": 22.0,
            "elapsedMinutes": 55,
            "predictedDurationMinutes": 65,
            "currentSpeedKmh": 11.0,
        },
    )
    assert delayed_res.status_code == 200
    d_body = delayed_res.json()
    assert d_body["delayed"] is True
    assert d_body["projectedDelayMinutes"] >= 15
    assert d_body["riskLevel"] in ("HIGH", "CRITICAL")


def test_driver_recommendation_filters_overcapacity_and_ranks_closest():
    res = client.post(
        "/api/v1/ai/recommend-driver",
        headers=AUTH_HEADER,
        json={
            "shipmentId": 20,
            "trackingNumber": "LT100321",
            "pickupLatitude": 28.5707,
            "pickupLongitude": 77.3260,
            "weightKg": 120.0,
            "priority": "SAME_DAY",
            "candidates": [
                {
                    "driverId": 1,
                    "driverName": "Bike Driver Too Small",
                    "driverLat": 28.5710,
                    "driverLng": 77.3262,
                    "vehicleCapacityKg": 35.0,
                    "vehicleType": "BIKE",
                    "vehicleRegistration": "DL01BK0001",
                    "activeWorkloadCount": 0,
                    "rating": 4.9,
                },
                {
                    "driverId": 2,
                    "driverName": "Far Busy Van Driver",
                    "driverLat": 28.4100,
                    "driverLng": 77.0400,
                    "vehicleCapacityKg": 850.0,
                    "vehicleType": "VAN",
                    "vehicleRegistration": "HR26VN0002",
                    "activeWorkloadCount": 3,
                    "rating": 4.2,
                },
                {
                    "driverId": 3,
                    "driverName": "Nearby Available Van Driver",
                    "driverLat": 28.5750,
                    "driverLng": 77.3300,
                    "vehicleCapacityKg": 850.0,
                    "vehicleType": "VAN",
                    "vehicleRegistration": "UP16VN0003",
                    "activeWorkloadCount": 0,
                    "rating": 4.9,
                },
            ],
        },
    )
    assert res.status_code == 200
    recs = res.json()["recommendations"]
    assert len(recs) == 2  # Bike driver filtered out (35 kg < 120 kg)
    assert recs[0]["driverId"] == 3
    assert recs[0]["suitabilityScore"] > recs[1]["suitabilityScore"]


def test_ml_risk_classifier_metrics_and_low_vs_high_predictions():
    metrics_res = client.get("/api/v1/ai/risk-metrics", headers=AUTH_HEADER)
    assert metrics_res.status_code == 200
    m = metrics_res.json()
    assert m["uses_live_traffic_or_weather_api"] is False
    assert m["champion_roc_auc"] >= 0.80
    assert "logistic_regression" in m["all_models"]
    assert "random_forest_clf" in m["all_models"]
    assert "gradient_boosting_clf" in m["all_models"]

    # Generous deadline off-peak short trip -> LOW risk
    low_res = client.post(
        "/api/v1/ai/predict-risk",
        headers=AUTH_HEADER,
        json={
            "distanceKm": 6.0,
            "weightKg": 2.0,
            "deadlineMinutes": 90,
            "numStops": 1,
            "hourOfDay": 14,
            "dayOfWeek": 6,
            "priority": "STANDARD",
            "historicalDelayRate": 0.05,
        },
    )
    assert low_res.status_code == 200
    low_body = low_res.json()
    assert low_body["riskLevel"] == "LOW"
    assert 0.0 <= low_body["riskScore"] < 0.35
    assert low_body["predictedDelayMinutes"] == 0

    # Tight deadline during peak rush hour on long multi-stop heavy trip -> HIGH risk
    high_res = client.post(
        "/api/v1/ai/predict-risk",
        headers=AUTH_HEADER,
        json={
            "distanceKm": 42.0,
            "weightKg": 120.0,
            "deadlineMinutes": 55,
            "numStops": 5,
            "hourOfDay": 9,
            "dayOfWeek": 1,
            "priority": "SAME_DAY",
            "historicalDelayRate": 0.30,
        },
    )
    assert high_res.status_code == 200
    high_body = high_res.json()
    assert high_body["riskLevel"] == "HIGH"
    assert high_body["riskScore"] >= 0.65
    assert high_body["predictedDelayMinutes"] > 0
    assert len(high_body["riskFactors"]) >= 2


