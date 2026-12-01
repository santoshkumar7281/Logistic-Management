package com.logitrack.dto;

import com.logitrack.entity.enums.RiskLevel;
import com.logitrack.entity.enums.ShipmentPriority;
import com.logitrack.entity.enums.ShipmentStatus;
import com.logitrack.entity.enums.TelemetrySource;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

public final class AnalyticsAndAiDtos {

    private AnalyticsAndAiDtos() {}

    public record MonthlyPointDto(
            String month,
            long shipments,
            long delivered,
            BigDecimal revenue
    ) {}

    public record StatusSliceDto(
            String status,
            long count,
            double percentage
    ) {}

    public record DailyPerfPointDto(
            String day,
            long delivered,
            long failed
    ) {}

    public record RecentActivityDto(
            Long id,
            String trackingNumber,
            String status,
            String message,
            String actorName,
            Instant timestamp
    ) {}

    public record AdminDashboardDto(
            long totalShipments,
            long totalCustomers,
            long totalManagers,
            long totalDrivers,
            long activeDrivers,
            long pendingShipments,
            long inTransitShipments,
            long deliveredShipments,
            long failedDeliveries,
            BigDecimal totalRevenue,
            List<MonthlyPointDto> monthlyAnalytics,
            List<StatusSliceDto> statusDistribution,
            List<RecentActivityDto> recentActivities
    ) {}

    public record FleetMapMarkerDto(
            Long shipmentId,
            Long driverId,
            String driverName,
            String driverPhone,
            String vehicleRegistration,
            String trackingNumber,
            ShipmentStatus shipmentStatus,
            BigDecimal driverLatitude,
            BigDecimal driverLongitude,
            BigDecimal pickupLatitude,
            BigDecimal pickupLongitude,
            String pickupLabel,
            BigDecimal deliveryLatitude,
            BigDecimal deliveryLongitude,
            String deliveryLabel,
            BigDecimal totalDistanceKm,
            BigDecimal remainingDistanceKm,
            Integer elapsedMinutes,
            BigDecimal speedKmh,
            TelemetrySource telemetrySource,
            Integer etaMinutes,
            LocalDateTime estimatedArrival,
            BigDecimal riskScore,
            RiskLevel riskLevel,
            Boolean delayFlagged
    ) {}

    public record ManagerDashboardDto(
            long totalShipments,
            long pendingShipments,
            long verifiedUnassignedShipments,
            long assignedShipments,
            long inTransitShipments,
            long deliveredShipments,
            long failedDeliveries,
            long delayedShipments,
            long availableDrivers,
            long busyDrivers,
            long offlineDrivers,
            long availableVehicles,
            long totalVehicles,
            double fleetUtilizationPercent,
            long openComplaints,
            long cancellationRequests,
            long pendingRecommendationsCount,
            List<DailyPerfPointDto> weeklyPerformance,
            List<StatusSliceDto> statusDistribution,
            List<StatusSliceDto> riskDistribution,
            List<FleetMapMarkerDto> liveFleetMarkers
    ) {}

    public record DriverDashboardDto(
            Long driverId,
            String driverName,
            Boolean isOnline,
            String availability,
            BigDecimal rating,
            long todaysAssigned,
            long pendingPickups,
            long activeDeliveries,
            long completedDeliveries,
            long failedDeliveries,
            FleetAndOpsDtos.VehicleDto currentVehicle,
            List<FleetAndOpsDtos.AssignmentDto> activeTasks,
            FleetAndOpsDtos.RoutePlanDto activeRoute
    ) {}

    public record DriverHistoryDto(
            long totalCompleted,
            long totalFailed,
            BigDecimal averageRating,
            double successRatePercent,
            List<FleetAndOpsDtos.AssignmentDto> pastAssignments,
            List<SupportAndConfigDtos.ReviewDto> reviews
    ) {}

    public record CustomerDashboardDto(
            long totalShipments,
            long pendingShipments,
            long activeShipments,
            long deliveredShipments,
            long cancelledShipments,
            List<ShipmentDtos.ShipmentSummaryDto> recentShipments
    ) {}

    public record DriverPerformanceRowDto(
            Long driverId,
            String driverName,
            String vehicleRegistration,
            long completedDeliveries,
            long failedDeliveries,
            double successRatePercent,
            BigDecimal rating
    ) {}

    public record ReportSummaryDto(
            String period,
            Instant generatedAt,
            long totalShipmentsInPeriod,
            long deliveredInPeriod,
            long failedInPeriod,
            long cancelledInPeriod,
            double deliverySuccessRatePercent,
            BigDecimal revenueInPeriod,
            List<MonthlyPointDto> series,
            List<DriverPerformanceRowDto> driverPerformance
    ) {}

    // --- AI Microservice Request/Response Contracts ---

    public record AiPredictEtaRequest(
            @NotNull Double distanceKm,
            @NotNull Double weightKg,
            int numStops,
            int hourOfDay,
            int dayOfWeek,
            ShipmentPriority priority,
            Double historicalAvgDurationMins,
            Double trafficFactor
    ) {}

    public record AiPredictEtaResponse(
            int predictedDurationMinutes,
            LocalDateTime estimatedArrivalTime,
            String modelVersion,
            double confidenceScore
    ) {}

    public record AiWaypointDto(
            Long shipmentId,
            String trackingNumber,
            Long addressId,
            String stopType,
            double latitude,
            double longitude,
            double weightKg,
            String priority
    ) {}

    public record AiOptimizeRouteRequest(
            double startLatitude,
            double startLongitude,
            double vehicleCapacityKg,
            List<AiWaypointDto> waypoints
    ) {}

    public record AiOptimizedStopDto(
            int sequence,
            Long shipmentId,
            String trackingNumber,
            Long addressId,
            String stopType,
            double latitude,
            double longitude,
            int cumulativeEtaMinutes
    ) {}

    public record AiOptimizeRouteResponse(
            List<AiOptimizedStopDto> orderedStops,
            double optimizedDistanceKm,
            double baselineDistanceKm,
            double distanceSavedKm,
            double improvementPercent,
            int estimatedDurationMinutes,
            String optimizationMethod,
            String routeGeometryJson
    ) {}

    public record AiDetectDelayRequest(
            Long shipmentId,
            String trackingNumber,
            double totalDistanceKm,
            double remainingDistanceKm,
            int elapsedMinutes,
            int predictedDurationMinutes,
            Double currentSpeedKmh
    ) {}

    public record AiDetectDelayResponse(
            boolean delayed,
            int projectedDelayMinutes,
            String riskLevel,
            LocalDateTime revisedEta,
            String reason
    ) {}

    public record AiDriverCandidateInput(
            Long driverId,
            String driverName,
            double driverLat,
            double driverLng,
            double vehicleCapacityKg,
            String vehicleType,
            String vehicleRegistration,
            long activeWorkloadCount,
            double rating
    ) {}

    public record AiRecommendDriverRequest(
            @NotNull Long shipmentId
    ) {}

    public record DriverRecommendationDto(
            Long driverId,
            String driverName,
            String vehicleRegistration,
            String vehicleType,
            double distanceToPickupKm,
            double vehicleCapacityKg,
            long activeWorkload,
            double rating,
            Integer estimatedDeliveryMinutes,
            Boolean meetsDeadline,
            double suitabilityScore,
            String recommendationReason
    ) {}

    public record AiRecommendDriverResponse(
            Long shipmentId,
            String trackingNumber,
            List<DriverRecommendationDto> recommendations
    ) {}

    public record AiPredictRiskRequest(
            @NotNull Double distanceKm,
            @NotNull Double weightKg,
            @NotNull Integer deadlineMinutes,
            int numStops,
            int hourOfDay,
            int dayOfWeek,
            ShipmentPriority priority,
            Double historicalDelayRate,
            Double remainingDistanceKm,
            Integer elapsedMinutes,
            Double currentSpeedKmh
    ) {}

    public record AiPredictRiskResponse(
            double riskScore,
            RiskLevel riskLevel,
            int predictedDurationMinutes,
            int predictedDelayMinutes,
            List<String> riskFactors,
            String modelVersion,
            String dataSourceNote
    ) {}

    public record ShipmentRiskOverviewDto(
            Long shipmentId,
            String trackingNumber,
            String originCity,
            String destinationCity,
            ShipmentPriority priority,
            ShipmentStatus shipmentStatus,
            BigDecimal distanceKm,
            BigDecimal weightKg,
            BigDecimal riskScore,
            RiskLevel riskLevel,
            Integer predictedDurationMinutes,
            Integer predictedDelayMinutes,
            String riskFactors,
            String modelVersion,
            LocalDateTime expectedDeliveryDate
    ) {}
}

