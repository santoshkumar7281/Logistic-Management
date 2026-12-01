from datetime import datetime, timedelta, timezone
from app.schemas.ai_schemas import DetectDelayRequest, DetectDelayResponse


class DelayDetectionService:
    """
    Compares expected transit schedule against live GPS distance-remaining
    and instantaneous speed to detect SLA risks early.
    """

    def evaluate(self, req: DetectDelayRequest) -> DetectDelayResponse:
        baseline_speed_kmh = max(
            12.0, (req.totalDistanceKm / max(1.0, req.predictedDurationMinutes)) * 60.0
        )

        if req.currentSpeedKmh is not None and req.currentSpeedKmh > 2.0:
            # Blend instantaneous GPS speed (65%) with expected route speed (35%)
            effective_speed_kmh = 0.65 * req.currentSpeedKmh + 0.35 * baseline_speed_kmh
        elif req.currentSpeedKmh is not None and req.currentSpeedKmh <= 2.0 and req.elapsedMinutes > 15:
            # Vehicle stationary / traffic bottleneck
            effective_speed_kmh = 10.5
        else:
            effective_speed_kmh = baseline_speed_kmh

        remaining_mins = (
            int(round((req.remainingDistanceKm / max(5.0, effective_speed_kmh)) * 60.0))
            if req.remainingDistanceKm > 0.05
            else 0
        )
        projected_total_mins = req.elapsedMinutes + remaining_mins
        delay_mins = max(0, projected_total_mins - req.predictedDurationMinutes)

        if delay_mins >= 30:
            risk = "CRITICAL"
            delayed = True
        elif delay_mins >= 15:
            risk = "HIGH"
            delayed = True
        elif delay_mins >= 8:
            risk = "MODERATE"
            delayed = False
        elif delay_mins >= 3:
            risk = "LOW"
            delayed = False
        else:
            risk = "ON_TIME"
            delayed = False

        revised_eta = (
            datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=remaining_mins)
        ).isoformat(timespec="seconds")

        if delayed:
            speed_note = (
                f"current speed {req.currentSpeedKmh:.1f} km/h"
                if req.currentSpeedKmh is not None
                else "slower-than-expected corridor progress"
            )
            reason = (
                f"Projected {delay_mins} min SLA delay ({risk}): "
                f"{req.remainingDistanceKm:.1f} km remaining with {speed_note}."
            )
        else:
            reason = (
                f"On schedule ({risk}): {req.remainingDistanceKm:.1f} km remaining, "
                f"ETA in ~{remaining_mins} mins."
            )

        return DetectDelayResponse(
            delayed=delayed,
            projectedDelayMinutes=delay_mins,
            riskLevel=risk,
            revisedEta=revised_eta,
            reason=reason,
        )

