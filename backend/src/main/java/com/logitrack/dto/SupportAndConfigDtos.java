package com.logitrack.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.logitrack.entity.enums.*;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class SupportAndConfigDtos {

    private SupportAndConfigDtos() {}

    public record PageResponse<T>(
            List<T> content,
            int page,
            int size,
            long totalElements,
            int totalPages,
            boolean last
    ) {}

    public record PaymentConfirmRequest(
            @NotNull Long shipmentId,
            @NotNull PaymentMethod paymentMethod,
            String transactionReference
    ) {}

    public record RazorpayCreateOrderRequest(
            @JsonAlias({"deliveryOrderId", "orderId"})
            @NotNull(message = "Delivery order / shipment ID is required")
            Long shipmentId,
            PaymentMethod paymentMethod
    ) {}

    public record RazorpayOrderResponse(
            Long paymentId,
            Long shipmentId,
            Long deliveryOrderId,
            String trackingNumber,
            String razorpayOrderId,
            String razorpayKeyId,
            long amountInPaise,
            BigDecimal amount,
            String currency,
            String customerName,
            String customerEmail,
            String customerPhone
    ) {}

    public record RazorpayVerifyRequest(
            @JsonAlias({"deliveryOrderId", "orderId"})
            Long shipmentId,

            @JsonAlias("razorpay_order_id")
            @NotBlank(message = "Razorpay Order ID is required")
            String razorpayOrderId,

            @JsonAlias("razorpay_payment_id")
            @NotBlank(message = "Razorpay Payment ID is required")
            String razorpayPaymentId,

            @JsonAlias("razorpay_signature")
            @NotBlank(message = "Razorpay Signature is required")
            String razorpaySignature,

            PaymentMethod paymentMethod
    ) {}

    public record RazorpayFailureRequest(
            @JsonAlias({"deliveryOrderId", "orderId"})
            @NotNull(message = "Shipment ID is required")
            Long shipmentId,
            String razorpayOrderId,
            String errorCode,
            @Size(max = 300) String errorDescription
    ) {}

    public record PaymentRefundRequest(
            @DecimalMin(value = "0.01", message = "Refund amount must be positive") BigDecimal refundAmount,
            @NotBlank(message = "Refund reason is required") @Size(max = 300) String reason
    ) {}

    public record PaymentSummaryKpiDto(
            BigDecimal totalCollectedRevenue,
            BigDecimal pendingAmount,
            BigDecimal totalRefundedAmount,
            long completedCount,
            long pendingCount,
            long failedCount,
            long refundedCount
    ) {}

    public record PaymentDto(
            Long paymentId,
            Long shipmentId,
            Long deliveryOrderId,
            String trackingNumber,
            Long customerId,
            String customerName,
            String customerEmail,
            BigDecimal amount,
            String currency,
            PaymentMethod paymentMethod,
            String transactionReference,
            String razorpayOrderId,
            String razorpayPaymentId,
            TransactionStatus paymentStatus,
            String failureReason,
            String refundId,
            BigDecimal refundAmount,
            RefundStatus refundStatus,
            String refundReason,
            Instant refundedAt,
            Instant createdAt,
            Instant paymentDate,
            Instant updatedAt
    ) {}

    public record ComplaintRequest(
            @NotNull(message = "Shipment ID is required") Long shipmentId,
            @NotNull(message = "Complaint type is required") ComplaintType complaintType,
            @NotBlank(message = "Description is required") @Size(min = 10, max = 2000) String description
    ) {}

    public record ComplaintResolveRequest(
            @NotNull ComplaintStatus complaintStatus,
            @NotBlank @Size(max = 2000) String resolution
    ) {}

    public record ComplaintDto(
            Long complaintId,
            Long shipmentId,
            String trackingNumber,
            Long customerId,
            String customerName,
            String customerEmail,
            ComplaintType complaintType,
            String description,
            String resolution,
            ComplaintStatus complaintStatus,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record ReviewRequest(
            @NotNull Long shipmentId,
            @NotNull @Min(1) @Max(5) Integer rating,
            @Size(max = 1000) String comments
    ) {}

    public record ReviewDto(
            Long reviewId,
            Long shipmentId,
            String trackingNumber,
            Long customerId,
            String customerName,
            Long driverId,
            String driverName,
            Integer rating,
            String comments,
            Instant createdAt
    ) {}

    public record ServiceAreaRequest(
            @NotBlank @Size(max = 120) String areaName,
            @NotBlank @Size(max = 100) String city,
            @NotBlank @Size(max = 100) String state,
            @NotBlank @Size(max = 20) String postalCode,
            Boolean isActive
    ) {}

    public record ServiceAreaDto(
            Long areaId,
            String areaName,
            String city,
            String state,
            String postalCode,
            Boolean isActive
    ) {}

    public record SettingUpdateItem(
            @NotBlank String settingKey,
            @NotBlank String settingValue
    ) {}

    public record SystemSettingDto(
            Long settingId,
            String settingKey,
            String settingValue,
            String category,
            String description,
            Instant updatedAt
    ) {}

    public record NotificationDto(
            Long notificationId,
            String title,
            String message,
            NotificationType notificationType,
            String referenceId,
            Boolean isRead,
            Instant createdAt
    ) {}

    public record AuditLogDto(
            Long logId,
            Long userId,
            String userEmail,
            String action,
            String entityType,
            String entityId,
            String description,
            String ipAddress,
            Instant createdAt
    ) {}
}

