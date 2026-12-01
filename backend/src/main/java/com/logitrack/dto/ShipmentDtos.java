package com.logitrack.dto;

import com.logitrack.entity.enums.*;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

public final class ShipmentDtos {

    private ShipmentDtos() {}

    public record AddressRequest(
            @Size(max = 80) String label,
            @Size(max = 120) String recipientName,
            @Size(max = 24) String recipientPhone,
            @Size(max = 8) String countryCode,
            @Size(max = 120) String houseNumber,
            @Size(max = 160) String streetName,
            @Size(max = 160) String locality,
            @Size(max = 160) String landmark,
            @Size(max = 255) String addressLine,
            @NotBlank(message = "City is required") @Size(max = 100) String city,
            @Size(max = 100) String district,
            @NotBlank(message = "State is required") @Size(max = 100) String state,
            @NotBlank(message = "Postal code is required") @Size(max = 20) String postalCode,
            @Size(max = 80) String country,
            @DecimalMin(value = "-90.0") @DecimalMax(value = "90.0") BigDecimal latitude,
            @DecimalMin(value = "-180.0") @DecimalMax(value = "180.0") BigDecimal longitude,
            AddressType addressType,
            Boolean isDefault
    ) {
        public AddressRequest(
                String label,
                String addressLine,
                String city,
                String state,
                String postalCode,
                String country,
                BigDecimal latitude,
                BigDecimal longitude,
                AddressType addressType,
                Boolean isDefault
        ) {
            this(label, null, null, null, null, null, null, null, addressLine,
                    city, null, state, postalCode, country, latitude, longitude, addressType, isDefault);
        }
    }

    public record AddressDto(
            Long addressId,
            Long userId,
            String label,
            String recipientName,
            String recipientPhone,
            String houseNumber,
            String streetName,
            String locality,
            String landmark,
            String addressLine,
            String city,
            String district,
            String state,
            String postalCode,
            String country,
            BigDecimal latitude,
            BigDecimal longitude,
            AddressType addressType,
            Boolean isDefault,
            Instant createdAt
    ) {
        public AddressDto(
                Long addressId,
                Long userId,
                String label,
                String addressLine,
                String city,
                String state,
                String postalCode,
                String country,
                BigDecimal latitude,
                BigDecimal longitude,
                AddressType addressType,
                Boolean isDefault,
                Instant createdAt
        ) {
            this(addressId, userId, label, null, null, null, null, null, null,
                    addressLine, city, null, state, postalCode, country, latitude, longitude,
                    addressType, isDefault, createdAt);
        }
    }

    public record QuoteRequest(
            @NotNull Long pickupAddressId,
            @NotNull Long deliveryAddressId,
            @NotNull @DecimalMin(value = "0.1") BigDecimal weight,
            @NotNull @DecimalMin(value = "1.0") BigDecimal length,
            @NotNull @DecimalMin(value = "1.0") BigDecimal width,
            @NotNull @DecimalMin(value = "1.0") BigDecimal height,
            @NotNull PackageCategory packageCategory,
            @NotNull ShipmentPriority priority
    ) {}

    public record QuoteResponse(
            BigDecimal distanceKm,
            BigDecimal volumetricWeightKg,
            BigDecimal chargeableWeightKg,
            BigDecimal baseFee,
            BigDecimal distanceCharge,
            BigDecimal weightCharge,
            BigDecimal categorySurcharge,
            BigDecimal priorityMultiplier,
            BigDecimal totalCost,
            String currency,
            Integer estimatedDurationMinutes,
            LocalDateTime estimatedDeliveryDate,
            String modelVersion
    ) {}

    public record CreateShipmentRequest(
            Long customerId,
            @NotNull(message = "Pickup address ID is required") Long pickupAddressId,
            @NotNull(message = "Delivery address ID is required") Long deliveryAddressId,
            @NotBlank(message = "Recipient name is required") @Size(max = 120) String recipientName,
            @NotBlank(message = "Recipient phone is required") @Size(max = 20) String recipientPhone,
            @NotBlank(message = "Package description is required") @Size(max = 500) String packageDescription,
            @NotNull(message = "Package category is required") PackageCategory packageCategory,
            @NotNull @DecimalMin(value = "0.1", message = "Weight must be > 0") BigDecimal weight,
            @NotNull @DecimalMin(value = "1.0", message = "Length must be >= 1 cm") BigDecimal length,
            @NotNull @DecimalMin(value = "1.0", message = "Width must be >= 1 cm") BigDecimal width,
            @NotNull @DecimalMin(value = "1.0", message = "Height must be >= 1 cm") BigDecimal height,
            @NotNull(message = "Priority is required") ShipmentPriority priority,
            PaymentMethod paymentMethod,
            LocalDateTime expectedDeliveryDate,
            Boolean deferOnlinePayment
    ) {
        public CreateShipmentRequest(
                Long customerId,
                Long pickupAddressId,
                Long deliveryAddressId,
                String recipientName,
                String recipientPhone,
                String packageDescription,
                PackageCategory packageCategory,
                BigDecimal weight,
                BigDecimal length,
                BigDecimal width,
                BigDecimal height,
                ShipmentPriority priority,
                PaymentMethod paymentMethod,
                LocalDateTime expectedDeliveryDate
        ) {
            this(customerId, pickupAddressId, deliveryAddressId, recipientName, recipientPhone,
                    packageDescription, packageCategory, weight, length, width, height, priority,
                    paymentMethod, expectedDeliveryDate, false);
        }
    }

    public record UpdateShipmentRequest(
            @NotBlank @Size(max = 120) String recipientName,
            @NotBlank @Size(max = 20) String recipientPhone,
            @NotBlank @Size(max = 500) String packageDescription,
            @NotNull PackageCategory packageCategory,
            @NotNull ShipmentPriority priority,
            LocalDateTime expectedDeliveryDate
    ) {}

    public record StatusTransitionRequest(
            @NotNull(message = "Target shipment status is required") ShipmentStatus newStatus,
            @Size(max = 500) String remarks
    ) {}

    public record CancelShipmentRequest(
            @NotBlank(message = "Reason is required") @Size(max = 300) String reason
    ) {}

    public record CancellationDecisionRequest(
            @NotNull Boolean approve,
            @Size(max = 300) String remarks
    ) {}

    public record StatusHistoryDto(
            Long historyId,
            String previousStatus,
            String newStatus,
            String remarks,
            String updatedByName,
            Role updatedByRole,
            Instant createdAt
    ) {}

    public record DeliveryProofDto(
            Long proofId,
            Long shipmentId,
            Long driverId,
            String driverName,
            String recipientName,
            Boolean otpVerified,
            String proofImageUrl,
            String deliveryNotes,
            String failureReason,
            Instant deliveredAt
    ) {}

    public record PredictionDto(
            Long predictionId,
            Integer predictedDurationMinutes,
            LocalDateTime predictedArrival,
            Integer actualDurationMinutes,
            String modelVersion,
            BigDecimal riskScore,
            RiskLevel riskLevel,
            Integer predictedDelayMinutes,
            String riskFactors,
            Boolean delayFlagged,
            Instant predictionCreatedAt
    ) {}

    public record AssignedDriverSummaryDto(
            Long assignmentId,
            Long driverId,
            String driverName,
            String driverPhone,
            BigDecimal driverRating,
            String vehicleRegistration,
            VehicleType vehicleType,
            String vehicleModel,
            AssignmentStatus assignmentStatus,
            Boolean liveLocationActive,
            BigDecimal liveLatitude,
            BigDecimal liveLongitude,
            BigDecimal liveSpeedKmh,
            TelemetrySource telemetrySource,
            Instant liveLocationUpdatedAt,
            BigDecimal remainingDistanceKm
    ) {
        public AssignedDriverSummaryDto(
                Long assignmentId,
                Long driverId,
                String driverName,
                String driverPhone,
                BigDecimal driverRating,
                String vehicleRegistration,
                VehicleType vehicleType,
                String vehicleModel,
                AssignmentStatus assignmentStatus,
                Boolean liveLocationActive,
                BigDecimal liveLatitude,
                BigDecimal liveLongitude
        ) {
            this(assignmentId, driverId, driverName, driverPhone, driverRating,
                    vehicleRegistration, vehicleType, vehicleModel, assignmentStatus,
                    liveLocationActive, liveLatitude, liveLongitude, null, null, null, null);
        }
    }

    public record ShipmentSummaryDto(
            Long shipmentId,
            String trackingNumber,
            Long customerId,
            String customerName,
            String recipientName,
            String pickupCity,
            String pickupAddressLine,
            String deliveryCity,
            String deliveryAddressLine,
            PackageCategory packageCategory,
            BigDecimal weight,
            BigDecimal distanceKm,
            ShipmentPriority priority,
            BigDecimal shippingCost,
            ShipmentPaymentStatus paymentStatus,
            ShipmentStatus shipmentStatus,
            LocalDateTime expectedDeliveryDate,
            Boolean cancellationRequested,
            String assignedDriverName,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record ShipmentDetailDto(
            Long shipmentId,
            String trackingNumber,
            Long customerId,
            String customerName,
            String customerEmail,
            String customerPhone,
            String recipientName,
            String recipientPhone,
            AddressDto pickupAddress,
            AddressDto deliveryAddress,
            String packageDescription,
            PackageCategory packageCategory,
            BigDecimal weight,
            BigDecimal length,
            BigDecimal width,
            BigDecimal height,
            BigDecimal distanceKm,
            ShipmentPriority priority,
            BigDecimal shippingCost,
            ShipmentPaymentStatus paymentStatus,
            ShipmentStatus shipmentStatus,
            LocalDateTime expectedDeliveryDate,
            Boolean cancellationRequested,
            String cancellationReason,
            AssignedDriverSummaryDto assignedDriver,
            PredictionDto latestPrediction,
            DeliveryProofDto deliveryProof,
            List<StatusHistoryDto> timeline,
            Boolean reviewSubmitted,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record PublicTrackingDto(
            String trackingNumber,
            ShipmentStatus shipmentStatus,
            ShipmentPriority priority,
            PackageCategory packageCategory,
            String originCity,
            String originState,
            String destinationCity,
            String destinationState,
            BigDecimal distanceKm,
            LocalDateTime expectedDeliveryDate,
            List<StatusHistoryDto> timeline,
            Instant updatedAt
    ) {}
}

