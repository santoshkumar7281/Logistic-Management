package com.logitrack.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

public final class GeoAndTrackingDtos {

    private GeoAndTrackingDtos() {}

    public record PostOfficeOptionDto(
            String name,
            String branchType,
            String locality,
            String city,
            String district,
            String state,
            String country,
            BigDecimal latitude,
            BigDecimal longitude
    ) {}

    public record PincodeLookupResponse(
            String pincode,
            String city,
            String district,
            String state,
            String country,
            BigDecimal defaultLatitude,
            BigDecimal defaultLongitude,
            boolean multiplePostOffices,
            List<PostOfficeOptionDto> postOffices
    ) {}

    public record ReverseGeocodeResponse(
            String formattedAddress,
            String houseNumber,
            String streetName,
            String locality,
            String landmark,
            String pincode,
            String city,
            String district,
            String state,
            String country,
            BigDecimal latitude,
            BigDecimal longitude
    ) {}

    public record AddressSuggestionDto(
            String displayName,
            String houseNumber,
            String streetName,
            String locality,
            String pincode,
            String city,
            String district,
            String state,
            String country,
            BigDecimal latitude,
            BigDecimal longitude
    ) {}

    public record AddressValidationRequest(
            @Size(max = 120) String houseNumber,
            @Size(max = 160) String streetName,
            @Size(max = 160) String locality,
            @Size(max = 160) String landmark,
            @Size(max = 255) String addressLine,
            @NotBlank(message = "City is required") @Size(max = 100) String city,
            @Size(max = 100) String district,
            @NotBlank(message = "State is required") @Size(max = 100) String state,
            @NotBlank(message = "PIN code is required") @Size(max = 20) String postalCode,
            @Size(max = 80) String country,
            @DecimalMin("-90.0") @DecimalMax("90.0") BigDecimal latitude,
            @DecimalMin("-180.0") @DecimalMax("180.0") BigDecimal longitude
    ) {}

    public record AddressValidationResponse(
            boolean valid,
            boolean pincodeConsistent,
            String composedAddressLine,
            String normalizedCity,
            String normalizedDistrict,
            String normalizedState,
            String normalizedPostalCode,
            String normalizedCountry,
            BigDecimal latitude,
            BigDecimal longitude,
            String message
    ) {}

    public record CustomerLiveTrackingDto(
            Long shipmentId,
            String trackingNumber,
            String shipmentStatus,
            String priority,
            boolean liveTrackingActive,
            String trackingStoppedReason,
            BigDecimal pickupLatitude,
            BigDecimal pickupLongitude,
            String pickupFormattedAddress,
            BigDecimal destinationLatitude,
            BigDecimal destinationLongitude,
            String destinationFormattedAddress,
            String recipientName,
            String driverName,
            String driverPhone,
            String vehicleRegistration,
            String vehicleModel,
            BigDecimal driverLatitude,
            BigDecimal driverLongitude,
            BigDecimal driverSpeedKmh,
            String telemetrySource,
            Instant driverLocationUpdatedAt,
            BigDecimal remainingDistanceKm,
            LocalDateTime expectedDeliveryDate,
            String routeGeometryJson
    ) {}
}
