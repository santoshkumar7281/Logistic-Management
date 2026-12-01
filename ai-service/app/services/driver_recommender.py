import math
from typing import List

from app.schemas.ai_schemas import (
    DriverRecommendationOutput,
    RecommendDriverRequest,
    RecommendDriverResponse,
)
from app.services.route_optimizer import haversine_road_km


class DriverRecommendationService:
    """
    Multi-factor suitability scoring engine (0..100) evaluating:
      - Proximity to pickup address (30%)
      - Estimated delivery time vs deadline fit (20%)
      - Vehicle payload capacity fit vs shipment weight (20%)
      - Current active workload headroom (15%)
      - Historical customer rating & priority match (15%)
    """

    def recommend(self, req: RecommendDriverRequest) -> RecommendDriverResponse:
        eligible: List[DriverRecommendationOutput] = []

        base_speed = 31.0 if req.priority == "SAME_DAY" else (28.0 if req.priority == "EXPRESS" else 24.5)

        for cand in req.candidates:
            if cand.vehicleCapacityKg < req.weightKg:
                continue

            dist_km = round(
                haversine_road_km(
                    req.pickupLatitude, req.pickupLongitude, cand.driverLat, cand.driverLng
                ),
                2,
            )

            # Estimated total minutes = approach to pickup + handling + trip distance + active queue delay
            approach_mins = (dist_km / max(18.0, base_speed)) * 60.0
            trip_mins = (req.distanceKm / base_speed) * 60.0
            queue_mins = cand.activeWorkloadCount * 14.0
            est_total_mins = max(15, int(round(approach_mins + trip_mins + 10.0 + queue_mins)))
            meets_deadline = est_total_mins <= req.deadlineMinutes

            # 1. Proximity score (exponential decay: 0 km -> 100, 10 km -> 67, 25 km -> 36)
            proximity_score = 100.0 * math.exp(-0.04 * dist_km)

            # 2. Estimated delivery time vs deadline score
            if meets_deadline:
                slack_ratio = (req.deadlineMinutes - est_total_mins) / max(15.0, float(req.deadlineMinutes))
                eta_score = min(100.0, 82.0 + slack_ratio * 35.0)
            else:
                overrun = est_total_mins - req.deadlineMinutes
                eta_score = max(25.0, 70.0 - overrun * 1.2)

            # 3. Capacity utilization fit (penalizes huge heavy trucks on tiny parcels)
            utilization = req.weightKg / max(1.0, cand.vehicleCapacityKg)
            if 0.05 <= utilization <= 0.80:
                capacity_score = 95.0 + 5.0 * (1.0 - abs(0.40 - utilization))
            elif utilization < 0.05:
                capacity_score = 72.0
            else:
                capacity_score = 82.0

            # 4. Workload score (0 active tasks -> 100, 1 -> 78, 2 -> 56, 3+ -> 30)
            workload_score = max(20.0, 100.0 - cand.activeWorkloadCount * 22.0)

            # 5. Rating + Priority score
            rating_score = (cand.rating / 5.0) * 100.0
            if req.priority == "SAME_DAY":
                priority_score = 100.0 if (dist_km <= 8.0 and cand.activeWorkloadCount <= 1) else 60.0
            elif req.priority == "EXPRESS":
                priority_score = 95.0 if dist_km <= 12.0 else 75.0
            else:
                priority_score = 85.0
            service_score = 0.70 * rating_score + 0.30 * priority_score

            composite = round(
                0.30 * proximity_score
                + 0.20 * eta_score
                + 0.20 * capacity_score
                + 0.15 * workload_score
                + 0.15 * service_score,
                1,
            )

            sla_note = "meets ETA" if meets_deadline else "tight ETA"
            reason = (
                f"{dist_km:.1f} km from pickup | Est. {est_total_mins}m ({sla_note}) | "
                f"{cand.vehicleType} ({cand.vehicleCapacityKg:.0f} kg cap) | "
                f"{cand.activeWorkloadCount} active | {cand.rating:.2f}★"
            )

            eligible.append(
                DriverRecommendationOutput(
                    driverId=cand.driverId,
                    driverName=cand.driverName,
                    vehicleRegistration=cand.vehicleRegistration,
                    vehicleType=cand.vehicleType,
                    distanceToPickupKm=dist_km,
                    vehicleCapacityKg=cand.vehicleCapacityKg,
                    activeWorkload=cand.activeWorkloadCount,
                    rating=cand.rating,
                    estimatedDeliveryMinutes=est_total_mins,
                    meetsDeadline=meets_deadline,
                    suitabilityScore=composite,
                    recommendationReason=reason,
                )
            )

        eligible.sort(key=lambda item: (-item.suitabilityScore, item.distanceToPickupKm))

        return RecommendDriverResponse(
            shipmentId=req.shipmentId,
            trackingNumber=req.trackingNumber,
            recommendations=eligible,
        )
