from typing import List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


PriorityLiteral = Literal["STANDARD", "EXPRESS", "SAME_DAY"]
StopTypeLiteral = Literal["PICKUP", "DELIVERY"]


# ---------------------------------------------------------------------
# 1. Delivery Time Prediction (ETA) Schemas
# ---------------------------------------------------------------------
class PredictEtaRequest(BaseModel):
    distanceKm: float = Field(..., gt=0.0, le=5000.0, description="Delivery road distance in km")
    weightKg: float = Field(..., gt=0.0, le=25000.0, description="Package weight in kg")
    numStops: int = Field(default=1, ge=1, le=100, description="Number of route stops")
    hourOfDay: int = Field(default=10, ge=0, le=23, description="UTC/local hour of dispatch (0-23)")
    dayOfWeek: int = Field(default=2, ge=0, le=6, description="Day of week (0=Mon .. 6=Sun)")
    priority: PriorityLiteral = Field(default="STANDARD")
    historicalAvgDurationMins: Optional[float] = Field(default=None, gt=0.0)
    trafficFactor: Optional[float] = Field(default=1.0, ge=0.5, le=3.5)


class PredictEtaResponse(BaseModel):
    predictedDurationMinutes: int
    estimatedArrivalTime: str
    modelVersion: str
    confidenceScore: float


class HistoricalDeliverySample(BaseModel):
    distanceKm: float = Field(..., gt=0.0)
    weightKg: float = Field(..., gt=0.0)
    numStops: int = Field(default=1, ge=1)
    hourOfDay: int = Field(default=11, ge=0, le=23)
    dayOfWeek: int = Field(default=2, ge=0, le=6)
    priority: PriorityLiteral = Field(default="STANDARD")
    trafficFactor: float = Field(default=1.0, ge=0.5, le=3.5)
    deadlineMinutes: Optional[float] = Field(default=None, gt=1.0)
    actualDurationMinutes: float = Field(..., gt=1.0)


# ---------------------------------------------------------------------
# 1B. AI Delivery Risk Classification Schemas (LOW / MEDIUM / HIGH)
# ---------------------------------------------------------------------
class PredictRiskRequest(BaseModel):
    distanceKm: float = Field(..., gt=0.0, le=5000.0, description="Pickup-to-drop road distance in km")
    weightKg: float = Field(..., gt=0.0, le=25000.0, description="Shipment weight in kg")
    deadlineMinutes: int = Field(..., gt=5, le=20000, description="Minutes available until expected delivery deadline")
    numStops: int = Field(default=1, ge=1, le=100, description="Number of stops on route")
    hourOfDay: int = Field(default=10, ge=0, le=23, description="Dispatch hour (0-23)")
    dayOfWeek: int = Field(default=2, ge=0, le=6, description="Day of week (0=Mon .. 6=Sun)")
    priority: PriorityLiteral = Field(default="STANDARD")
    historicalDelayRate: float = Field(default=0.12, ge=0.0, le=1.0, description="Past delay ratio (0..1)")
    remainingDistanceKm: Optional[float] = Field(default=None, ge=0.0)
    elapsedMinutes: Optional[int] = Field(default=None, ge=0)
    currentSpeedKmh: Optional[float] = Field(default=None, ge=0.0)


class PredictRiskResponse(BaseModel):
    riskScore: float = Field(..., ge=0.0, le=1.0, description="Delay probability from 0.0 to 1.0")
    riskLevel: Literal["LOW", "MEDIUM", "HIGH"]
    predictedDurationMinutes: int
    predictedDelayMinutes: int
    riskFactors: List[str]
    modelVersion: str
    dataSourceNote: str


class RetrainRequest(BaseModel):
    samples: List[HistoricalDeliverySample] = Field(default_factory=list)


# ---------------------------------------------------------------------
# 2. Smart Route Optimization Schemas
# ---------------------------------------------------------------------
class WaypointInput(BaseModel):
    shipmentId: int
    trackingNumber: Optional[str] = None
    addressId: int
    stopType: StopTypeLiteral
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    weightKg: float = Field(default=1.0, gt=0.0)
    priority: PriorityLiteral = Field(default="STANDARD")


class OptimizeRouteRequest(BaseModel):
    startLatitude: float = Field(..., ge=-90.0, le=90.0)
    startLongitude: float = Field(..., ge=-180.0, le=180.0)
    vehicleCapacityKg: float = Field(default=1000.0, gt=0.0)
    waypoints: List[WaypointInput] = Field(..., min_length=1)

    @field_validator("waypoints")
    @classmethod
    def check_waypoints_not_empty(cls, v: List[WaypointInput]) -> List[WaypointInput]:
        if not v:
            raise ValueError("At least one waypoint is required for route optimization.")
        return v


class OptimizedStopOutput(BaseModel):
    sequence: int
    shipmentId: int
    trackingNumber: Optional[str] = None
    addressId: int
    stopType: str
    latitude: float
    longitude: float
    cumulativeEtaMinutes: int


class OptimizeRouteResponse(BaseModel):
    orderedStops: List[OptimizedStopOutput]
    optimizedDistanceKm: float
    baselineDistanceKm: float
    distanceSavedKm: float
    improvementPercent: float
    estimatedDurationMinutes: int
    optimizationMethod: str
    routeGeometryJson: str


# ---------------------------------------------------------------------
# 3. Delay Detection Schemas
# ---------------------------------------------------------------------
class DetectDelayRequest(BaseModel):
    shipmentId: Optional[int] = None
    trackingNumber: Optional[str] = None
    totalDistanceKm: float = Field(..., gt=0.0)
    remainingDistanceKm: float = Field(..., ge=0.0)
    elapsedMinutes: int = Field(..., ge=0)
    predictedDurationMinutes: int = Field(..., gt=0)
    currentSpeedKmh: Optional[float] = Field(default=None, ge=0.0)


class DetectDelayResponse(BaseModel):
    delayed: bool
    projectedDelayMinutes: int
    riskLevel: Literal["ON_TIME", "LOW", "MODERATE", "HIGH", "CRITICAL"]
    revisedEta: str
    reason: str


# ---------------------------------------------------------------------
# 4. Smart Driver Recommendation Schemas
# ---------------------------------------------------------------------
class DriverCandidateInput(BaseModel):
    driverId: int
    driverName: str
    driverLat: float = Field(..., ge=-90.0, le=90.0)
    driverLng: float = Field(..., ge=-180.0, le=180.0)
    vehicleCapacityKg: float = Field(..., gt=0.0)
    vehicleType: str
    vehicleRegistration: str
    activeWorkloadCount: int = Field(default=0, ge=0)
    rating: float = Field(default=5.0, ge=1.0, le=5.0)


class RecommendDriverRequest(BaseModel):
    shipmentId: int
    trackingNumber: Optional[str] = None
    pickupLatitude: float = Field(..., ge=-90.0, le=90.0)
    pickupLongitude: float = Field(..., ge=-180.0, le=180.0)
    weightKg: float = Field(..., gt=0.0)
    distanceKm: float = Field(default=12.0, gt=0.0)
    deadlineMinutes: int = Field(default=120, gt=5)
    priority: PriorityLiteral = Field(default="STANDARD")
    candidates: List[DriverCandidateInput] = Field(default_factory=list)


class DriverRecommendationOutput(BaseModel):
    driverId: int
    driverName: str
    vehicleRegistration: str
    vehicleType: str
    distanceToPickupKm: float
    vehicleCapacityKg: float
    activeWorkload: int
    rating: float
    estimatedDeliveryMinutes: int = 45
    meetsDeadline: bool = True
    suitabilityScore: float
    recommendationReason: str


class RecommendDriverResponse(BaseModel):
    shipmentId: int
    trackingNumber: Optional[str] = None
    recommendations: List[DriverRecommendationOutput]

