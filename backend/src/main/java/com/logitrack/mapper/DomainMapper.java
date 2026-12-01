package com.logitrack.mapper;

import com.logitrack.dto.FleetAndOpsDtos.*;
import com.logitrack.dto.ShipmentDtos.*;
import com.logitrack.dto.SupportAndConfigDtos.*;
import com.logitrack.entity.*;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.function.Function;

@Component
public class DomainMapper {

    public <E, D> PageResponse<D> toPageResponse(Page<E> page, Function<E, D> mapper) {
        return new PageResponse<>(
                page.getContent().stream().map(mapper).toList(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.isLast()
        );
    }

    public AddressDto toAddressDto(Address a) {
        if (a == null) return null;
        return new AddressDto(
                a.getAddressId(),
                a.getUser() != null ? a.getUser().getUserId() : null,
                a.getLabel(),
                a.getRecipientName(),
                a.getRecipientPhone(),
                a.getHouseNumber(),
                a.getStreetName(),
                a.getLocality(),
                a.getLandmark(),
                a.getAddressLine(),
                a.getCity(),
                a.getDistrict(),
                a.getState(),
                a.getPostalCode(),
                a.getCountry(),
                a.getLatitude(),
                a.getLongitude(),
                a.getAddressType(),
                a.getIsDefault(),
                a.getCreatedAt()
        );
    }

    public VehicleDto toVehicleDto(Vehicle v) {
        if (v == null) return null;
        return new VehicleDto(
                v.getVehicleId(),
                v.getRegistrationNumber(),
                v.getVehicleType(),
                v.getCapacity(),
                v.getModel(),
                v.getVehicleStatus(),
                v.getCreatedAt()
        );
    }

    public DriverDetailDto toDriverDetailDto(DriverProfile dp, long activeAssignmentsCount) {
        User u = dp.getUser();
        return new DriverDetailDto(
                dp.getDriverId(),
                u.getFullName(),
                u.getEmail(),
                u.getPhone(),
                u.getProfileImage(),
                u.getIsActive(),
                dp.getLicenseNumber(),
                dp.getLicenseExpiry(),
                dp.getIsOnline(),
                dp.getAvailability(),
                dp.getVerificationStatus(),
                dp.getEmergencyContact(),
                dp.getRating(),
                dp.getTotalDeliveries(),
                activeAssignmentsCount,
                dp.getCurrentLatitude(),
                dp.getCurrentLongitude(),
                toVehicleDto(dp.getCurrentVehicle()),
                dp.getCreatedAt()
        );
    }

    public ShipmentSummaryDto toShipmentSummaryDto(Shipment s, String assignedDriverName) {
        return new ShipmentSummaryDto(
                s.getShipmentId(),
                s.getTrackingNumber(),
                s.getCustomer().getUserId(),
                s.getCustomer().getFullName(),
                s.getRecipientName(),
                s.getPickupAddress().getCity(),
                s.getPickupAddress().getAddressLine(),
                s.getDeliveryAddress().getCity(),
                s.getDeliveryAddress().getAddressLine(),
                s.getPackageCategory(),
                s.getWeight(),
                s.getDistanceKm(),
                s.getPriority(),
                s.getShippingCost(),
                s.getPaymentStatus(),
                s.getShipmentStatus(),
                s.getExpectedDeliveryDate(),
                s.getCancellationRequested(),
                assignedDriverName,
                s.getCreatedAt(),
                s.getUpdatedAt()
        );
    }

    public StatusHistoryDto toStatusHistoryDto(ShipmentStatusHistory h) {
        return new StatusHistoryDto(
                h.getHistoryId(),
                h.getPreviousStatus(),
                h.getNewStatus(),
                h.getRemarks(),
                h.getUpdatedBy() != null ? h.getUpdatedBy().getFullName() : "System",
                h.getUpdatedBy() != null ? h.getUpdatedBy().getRole() : null,
                h.getCreatedAt()
        );
    }

    public DeliveryProofDto toDeliveryProofDto(DeliveryProof p) {
        if (p == null) return null;
        return new DeliveryProofDto(
                p.getProofId(),
                p.getShipment().getShipmentId(),
                p.getDriver().getUserId(),
                p.getDriver().getFullName(),
                p.getRecipientName(),
                p.getOtpVerified(),
                p.getProofImageUrl(),
                p.getDeliveryNotes(),
                p.getFailureReason(),
                p.getDeliveredAt()
        );
    }

    public PredictionDto toPredictionDto(DeliveryPrediction p) {
        if (p == null) return null;
        return new PredictionDto(
                p.getPredictionId(),
                p.getPredictedDuration(),
                p.getPredictedArrival(),
                p.getActualDuration(),
                p.getModelVersion(),
                p.getRiskScore(),
                p.getRiskLevel(),
                p.getPredictedDelayMinutes(),
                p.getRiskFactors(),
                p.getDelayFlagged(),
                p.getPredictionCreatedAt()
        );
    }

    public AssignmentDto toAssignmentDto(DriverAssignment da) {
        Shipment s = da.getShipment();
        return new AssignmentDto(
                da.getAssignmentId(),
                s.getShipmentId(),
                s.getTrackingNumber(),
                s.getShipmentStatus(),
                s.getPriority(),
                s.getWeight(),
                s.getDistanceKm(),
                s.getRecipientName(),
                s.getRecipientPhone(),
                toAddressDto(s.getPickupAddress()),
                toAddressDto(s.getDeliveryAddress()),
                da.getDriver().getUserId(),
                da.getDriver().getFullName(),
                da.getVehicle().getVehicleId(),
                da.getVehicle().getRegistrationNumber(),
                da.getAssignedBy().getFullName(),
                da.getAssignmentStatus(),
                da.getRejectionReason(),
                s.getExpectedDeliveryDate(),
                da.getAssignedAt(),
                da.getAcceptedAt(),
                da.getCompletedAt()
        );
    }

    public RoutePlanDto toRoutePlanDto(RoutePlan rp, List<RouteStop> stops) {
        BigDecimal total = rp.getTotalDistance();
        BigDecimal base = rp.getBaselineDistance() != null ? rp.getBaselineDistance() : total;
        BigDecimal saved = base.subtract(total).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal improvement = base.compareTo(BigDecimal.ZERO) > 0
                ? saved.multiply(new BigDecimal("100")).divide(base, 1, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        List<RouteStopDto> stopDtos = stops.stream().map(st -> new RouteStopDto(
                st.getStopId(),
                st.getShipment().getShipmentId(),
                st.getShipment().getTrackingNumber(),
                st.getStopSequence(),
                st.getStopType(),
                st.getStopStatus(),
                toAddressDto(st.getAddress()),
                st.getEstimatedArrival(),
                st.getActualArrival()
        )).toList();

        return new RoutePlanDto(
                rp.getRouteId(),
                rp.getDriver().getUserId(),
                rp.getDriver().getFullName(),
                rp.getRouteName(),
                total,
                base,
                saved,
                improvement,
                rp.getEstimatedDuration(),
                rp.getOptimizationMethod(),
                rp.getRouteStatus(),
                rp.getRouteGeometryJson(),
                stopDtos,
                rp.getCreatedAt()
        );
    }

    public PaymentDto toPaymentDto(Payment p) {
        return new PaymentDto(
                p.getPaymentId(),
                p.getShipment().getShipmentId(),
                p.getShipment().getShipmentId(),
                p.getShipment().getTrackingNumber(),
                p.getCustomer().getUserId(),
                p.getCustomer().getFullName(),
                p.getCustomer().getEmail(),
                p.getAmount(),
                p.getCurrency() != null ? p.getCurrency() : "INR",
                p.getPaymentMethod(),
                p.getTransactionReference(),
                p.getRazorpayOrderId(),
                p.getRazorpayPaymentId(),
                p.getPaymentStatus(),
                p.getFailureReason(),
                p.getRefundId(),
                p.getRefundAmount(),
                p.getRefundStatus(),
                p.getRefundReason(),
                p.getRefundedAt(),
                p.getCreatedAt() != null ? p.getCreatedAt() : p.getPaymentDate(),
                p.getPaymentDate(),
                p.getUpdatedAt()
        );
    }

    public ComplaintDto toComplaintDto(Complaint c) {
        return new ComplaintDto(
                c.getComplaintId(),
                c.getShipment().getShipmentId(),
                c.getShipment().getTrackingNumber(),
                c.getCustomer().getUserId(),
                c.getCustomer().getFullName(),
                c.getCustomer().getEmail(),
                c.getComplaintType(),
                c.getDescription(),
                c.getResolution(),
                c.getComplaintStatus(),
                c.getCreatedAt(),
                c.getUpdatedAt()
        );
    }

    public ReviewDto toReviewDto(Review r) {
        return new ReviewDto(
                r.getReviewId(),
                r.getShipment().getShipmentId(),
                r.getShipment().getTrackingNumber(),
                r.getCustomer().getUserId(),
                r.getCustomer().getFullName(),
                r.getDriver().getUserId(),
                r.getDriver().getFullName(),
                r.getRating(),
                r.getComments(),
                r.getCreatedAt()
        );
    }

    public ServiceAreaDto toServiceAreaDto(ServiceArea sa) {
        return new ServiceAreaDto(
                sa.getAreaId(),
                sa.getAreaName(),
                sa.getCity(),
                sa.getState(),
                sa.getPostalCode(),
                sa.getIsActive()
        );
    }

    public SystemSettingDto toSystemSettingDto(SystemSetting s) {
        return new SystemSettingDto(
                s.getSettingId(),
                s.getSettingKey(),
                s.getSettingValue(),
                s.getCategory(),
                s.getDescription(),
                s.getUpdatedAt()
        );
    }

    public NotificationDto toNotificationDto(Notification n) {
        return new NotificationDto(
                n.getNotificationId(),
                n.getTitle(),
                n.getMessage(),
                n.getNotificationType(),
                n.getReferenceId(),
                n.getIsRead(),
                n.getCreatedAt()
        );
    }

    public AuditLogDto toAuditLogDto(AuditLog a) {
        return new AuditLogDto(
                a.getLogId(),
                a.getUser() != null ? a.getUser().getUserId() : null,
                a.getUser() != null ? a.getUser().getEmail() : "anonymous",
                a.getAction(),
                a.getEntityType(),
                a.getEntityId(),
                a.getDescription(),
                a.getIpAddress(),
                a.getCreatedAt()
        );
    }
}

