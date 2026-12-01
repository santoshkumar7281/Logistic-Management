package com.logitrack.dto;

import com.logitrack.entity.enums.*;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class FleetAndOpsDtos {

    private FleetAndOpsDtos() {}

    public record VehicleRequest(
            @NotBlank(message = "Registration number is required") @Size(max = 30) String registrationNumber,
            @NotNull(message = "Vehicle type is required") VehicleType vehicleType,
            @NotNull @DecimalMin(value = "1.0", message = "Capacity must be > 0") BigDecimal capacity,
            @NotBlank(message = "Vehicle model is required") @Size(max = 100) String model,
            VehicleStatus vehicleStatus
    ) {}

    public record VehicleDto(
            Long vehicleId,
            String registrationNumber,
            VehicleType vehicleType,
            BigDecimal capacity,
            String model,
            VehicleStatus vehicleStatus,
            Instant createdAt
    ) {}

    public record CreateManagerRequest(
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 7, max = 20) String phone,
            @NotBlank @Size(min = 8, max = 72) String password
    ) {}

    public record UpdateUserRequest(
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank @Size(min = 7, max = 20) String phone,
            Boolean isActive
    ) {}

    public record UserStatusPatchRequest(
            @NotNull Boolean isActive
    ) {}

    public record CreateDriverRequest(
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 7, max = 20) String phone,
            @NotBlank @Size(min = 8, max = 72) String password,
            @NotBlank @Size(max = 50) String licenseNumber,
            @NotNull @Future(message = "License expiry must be in the future") LocalDate licenseExpiry,
            @NotBlank @Size(max = 30) String emergencyContact,
            Long vehicleId,
            VerificationStatus verificationStatus
    ) {}

    public record UpdateDriverRequest(
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank @Size(min = 7, max = 20) String phone,
            @NotBlank @Size(max = 50) String licenseNumber,
            @NotNull LocalDate licenseExpiry,
            @NotBlank @Size(max = 30) String emergencyContact,
            Long vehicleId,
            VerificationStatus verificationStatus,
            DriverAvailability availability,
            Boolean isActive
    ) {}

    public record DriverDetailDto(
            Long driverId,
            String fullName,
            String email,
            String phone,
            String profileImage,
            Boolean isActive,
            String licenseNumber,
            LocalDate licenseExpiry,
            Boolean isOnline,
            DriverAvailability availability,
            VerificationStatus verificationStatus,
            String emergencyContact,
            BigDecimal rating,
            Integer totalDeliveries,
            long activeAssignmentsCount,
            BigDecimal currentLatitude,
            BigDecimal currentLongitude,
            VehicleDto currentVehicle,
            Instant createdAt
    ) {}

    public record DriverAvailabilityPatchRequest(
            @NotNull Boolean isOnline,
            DriverAvailability availability
    ) {}

    public record LocationUpdateRequest(
            @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") BigDecimal latitude,
            @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") BigDecimal longitude,
            BigDecimal speedKmh,
            BigDecimal heading,
            TelemetrySource telemetrySource
    ) {
        public LocationUpdateRequest(BigDecimal latitude, BigDecimal longitude, BigDecimal speedKmh, BigDecimal heading) {
            this(latitude, longitude, speedKmh, heading, TelemetrySource.REAL_GPS);
        }
    }

    public record SimulateGpsStepRequest(
            Long shipmentId,
            String speedProfile
    ) {}

    public record RecommendationDecisionRequest(
            @Size(max = 300) String remarks
    ) {}

    public record DispatchRecommendationDto(
            Long recommendationId,
            Long shipmentId,
            String trackingNumber,
            String originCity,
            String destinationCity,
            ShipmentPriority priority,
            ShipmentStatus shipmentStatus,
            RecommendationActionType actionType,
            Long recommendedDriverId,
            String recommendedDriverName,
            Long recommendedVehicleId,
            String recommendedVehicleRegistration,
            String recommendedVehicleType,
            BigDecimal suitabilityScore,
            Integer estimatedEtaMinutes,
            RiskLevel riskLevel,
            BigDecimal riskScore,
            String reason,
            RecommendationStatus recommendationStatus,
            String managerRemarks,
            String decidedByName,
            Instant decidedAt,
            Instant createdAt
    ) {}

    public record AssignDriverRequest(
            @NotNull(message = "Shipment ID is required") Long shipmentId,
            @NotNull(message = "Driver ID is required") Long driverId,
            Long vehicleId
    ) {}

    public record RejectAssignmentRequest(
            @NotBlank(message = "Rejection reason is required") @Size(max = 300) String reason
    ) {}

    public record AssignmentDto(
            Long assignmentId,
            Long shipmentId,
            String trackingNumber,
            ShipmentStatus shipmentStatus,
            ShipmentPriority priority,
            BigDecimal weight,
            BigDecimal distanceKm,
            String recipientName,
            String recipientPhone,
            ShipmentDtos.AddressDto pickupAddress,
            ShipmentDtos.AddressDto deliveryAddress,
            Long driverId,
            String driverName,
            Long vehicleId,
            String vehicleRegistration,
            String assignedByName,
            AssignmentStatus assignmentStatus,
            String rejectionReason,
            LocalDateTime expectedDeliveryDate,
            Instant assignedAt,
            Instant acceptedAt,
            Instant completedAt
    ) {}

    public record RouteOptimizeRequest(
            @NotNull(message = "Driver ID is required") Long driverId,
            @NotBlank(message = "Route name is required") @Size(max = 120) String routeName,
            @NotEmpty(message = "At least one shipment must be included") List<Long> shipmentIds
    ) {}

    public record RouteStopDto(
            Long stopId,
            Long shipmentId,
            String trackingNumber,
            Integer stopSequence,
            StopType stopType,
            StopStatus stopStatus,
            ShipmentDtos.AddressDto address,
            LocalDateTime estimatedArrival,
            LocalDateTime actualArrival
    ) {}

    public record RoutePlanDto(
            Long routeId,
            Long driverId,
            String driverName,
            String routeName,
            BigDecimal totalDistanceKm,
            BigDecimal baselineDistanceKm,
            BigDecimal distanceSavedKm,
            BigDecimal improvementPercent,
            Integer estimatedDurationMinutes,
            String optimizationMethod,
            RouteStatus routeStatus,
            String routeGeometryJson,
            List<RouteStopDto> stops,
            Instant createdAt
    ) {}
}

