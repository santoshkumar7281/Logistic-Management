package com.logitrack.controller;

import com.logitrack.dto.AuthDtos.MessageResponse;
import com.logitrack.dto.SupportAndConfigDtos.*;
import com.logitrack.entity.Payment;
import com.logitrack.entity.Shipment;
import com.logitrack.entity.enums.PaymentMethod;
import com.logitrack.entity.enums.Role;
import com.logitrack.entity.enums.ShipmentPaymentStatus;
import com.logitrack.entity.enums.TransactionStatus;
import com.logitrack.exception.ConflictException;
import com.logitrack.exception.ForbiddenOperationException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.repository.PaymentRepository;
import com.logitrack.repository.ShipmentRepository;
import com.logitrack.security.UserPrincipal;
import com.logitrack.service.NotificationService;
import com.logitrack.service.RazorpayPaymentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@Tag(name = "Payments & Notifications", description = "Razorpay payment orders, signature verification, webhooks, refunds, COD settlement, and notification center")
public class PaymentAndNotificationController {

    private final PaymentRepository paymentRepository;
    private final ShipmentRepository shipmentRepository;
    private final NotificationService notificationService;
    private final RazorpayPaymentService razorpayPaymentService;
    private final DomainMapper mapper;

    public PaymentAndNotificationController(
            PaymentRepository paymentRepository,
            ShipmentRepository shipmentRepository,
            NotificationService notificationService,
            RazorpayPaymentService razorpayPaymentService,
            DomainMapper mapper
    ) {
        this.paymentRepository = paymentRepository;
        this.shipmentRepository = shipmentRepository;
        this.notificationService = notificationService;
        this.razorpayPaymentService = razorpayPaymentService;
        this.mapper = mapper;
    }

    @PostMapping({"/payments/create-order", "/payments/razorpay/create-order"})
    @PreAuthorize("hasAnyRole('CUSTOMER','ADMIN','MANAGER')")
    @Operation(summary = "Create a server-side Razorpay payment order for a delivery order / shipment")
    public ResponseEntity<RazorpayOrderResponse> createRazorpayOrder(
            @Valid @RequestBody RazorpayCreateOrderRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(razorpayPaymentService.createOrder(
                request, principal, extractClientIp(servletRequest)
        ));
    }

    @PostMapping({"/payments/verify", "/payments/razorpay/verify"})
    @PreAuthorize("hasAnyRole('CUSTOMER','ADMIN','MANAGER')")
    @Operation(summary = "Verify Razorpay Checkout HMAC-SHA256 signature and mark shipment paid")
    public ResponseEntity<PaymentDto> verifyRazorpayPayment(
            @Valid @RequestBody RazorpayVerifyRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(razorpayPaymentService.verifyPaymentSignature(
                request, principal, extractClientIp(servletRequest)
        ));
    }

    @PostMapping({"/payments/failure", "/payments/razorpay/failure"})
    @PreAuthorize("hasAnyRole('CUSTOMER','ADMIN','MANAGER')")
    @Operation(summary = "Record a failed Razorpay Checkout payment attempt")
    public ResponseEntity<PaymentDto> recordRazorpayFailure(
            @Valid @RequestBody RazorpayFailureRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(razorpayPaymentService.recordPaymentFailure(
                request, principal, extractClientIp(servletRequest)
        ));
    }

    @PostMapping({"/payments/webhook", "/payments/razorpay/webhook"})
    @Operation(summary = "Asynchronous Razorpay webhook receiver verified via X-Razorpay-Signature")
    public ResponseEntity<Map<String, Object>> handleRazorpayWebhook(
            @RequestBody String rawPayload,
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signatureHeader,
            @RequestHeader(value = "X-Razorpay-Event-Id", required = false) String eventIdHeader
    ) {
        return ResponseEntity.ok(razorpayPaymentService.processWebhook(rawPayload, signatureHeader, eventIdHeader));
    }

    @PostMapping("/payments/cod/{shipmentId}")
    @PreAuthorize("hasAnyRole('CUSTOMER','ADMIN','MANAGER')")
    @Operation(summary = "Select or switch an unpaid shipment to Cash on Delivery (COD)")
    public ResponseEntity<PaymentDto> selectCashOnDelivery(
            @PathVariable Long shipmentId,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(razorpayPaymentService.selectCashOnDelivery(
                shipmentId, principal, extractClientIp(servletRequest)
        ));
    }

    @PostMapping("/payments/{paymentId}/cod-collect")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','DRIVER')")
    @Operation(summary = "Mark Cash on Delivery payment collected upon parcel handover")
    public ResponseEntity<PaymentDto> collectCodPayment(
            @PathVariable Long paymentId,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(razorpayPaymentService.markCodCollected(
                paymentId, principal, extractClientIp(servletRequest)
        ));
    }

    @PostMapping("/payments/{paymentId}/refund")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "Initiate full or partial refund for a completed payment")
    public ResponseEntity<PaymentDto> refundPayment(
            @PathVariable Long paymentId,
            @Valid @RequestBody PaymentRefundRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(razorpayPaymentService.initiateRefund(
                paymentId, request, principal, extractClientIp(servletRequest)
        ));
    }

    @GetMapping("/payments/my")
    @PreAuthorize("hasRole('CUSTOMER')")
    @Operation(summary = "List authenticated customer's payment and refund history")
    public ResponseEntity<List<PaymentDto>> getMyPaymentHistory(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(razorpayPaymentService.getCustomerPaymentHistory(principal.getUserId()));
    }

    @GetMapping("/payments/monitor")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "Paginated payment transaction ledger for Admin and Manager monitoring")
    public ResponseEntity<PageResponse<PaymentDto>> monitorPayments(
            @RequestParam(required = false) TransactionStatus status,
            @RequestParam(required = false) PaymentMethod method,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(razorpayPaymentService.monitorTransactions(
                status, method, search, PageRequest.of(page, Math.min(size, 100))
        ));
    }

    @GetMapping("/payments/summary")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "Payment revenue, pending COD/online, failed, and refund KPI summary")
    public ResponseEntity<PaymentSummaryKpiDto> getPaymentSummary() {
        return ResponseEntity.ok(razorpayPaymentService.getSummaryKpis());
    }

    @PostMapping("/payments/confirm")
    @Transactional
    @Operation(summary = "Confirm manual/COD payment settlement for a shipment")
    public ResponseEntity<PaymentDto> confirmPayment(
            @Valid @RequestBody PaymentConfirmRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Shipment s = shipmentRepository.findById(request.shipmentId())
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found."));

        if (principal.getRole() == Role.CUSTOMER && !s.getCustomer().getUserId().equals(principal.getUserId())) {
            throw new ForbiddenOperationException("Cannot pay for another customer's shipment.");
        }
        if (s.getPaymentStatus() == ShipmentPaymentStatus.PAID) {
            throw new ConflictException("Duplicate payment blocked: shipment is already paid.");
        }

        List<Payment> existing = paymentRepository.findByShipment_ShipmentIdOrderByPaymentDateDesc(s.getShipmentId());
        Payment payment = existing.isEmpty() ? new Payment() : existing.get(0);
        payment.setShipment(s);
        payment.setCustomer(s.getCustomer());
        payment.setAmount(s.getShippingCost());
        payment.setPaymentMethod(request.paymentMethod());
        payment.setTransactionReference(request.transactionReference() != null && !request.transactionReference().isBlank()
                ? request.transactionReference().trim()
                : "TXN-" + s.getTrackingNumber() + "-" + (System.currentTimeMillis() % 100000));
        payment.setPaymentStatus(TransactionStatus.COMPLETED);
        payment.setPaymentDate(Instant.now());
        Payment saved = paymentRepository.save(payment);

        s.setPaymentStatus(ShipmentPaymentStatus.PAID);
        shipmentRepository.save(s);

        return ResponseEntity.ok(mapper.toPaymentDto(saved));
    }

    @GetMapping("/payments/shipment/{shipmentId}")
    @Transactional(readOnly = true)
    public ResponseEntity<List<PaymentDto>> getPaymentsForShipment(
            @PathVariable Long shipmentId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Shipment s = shipmentRepository.findById(shipmentId)
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found."));
        if (principal.getRole() == Role.CUSTOMER && !s.getCustomer().getUserId().equals(principal.getUserId())) {
            throw new ForbiddenOperationException("Access denied to payment records.");
        }
        return ResponseEntity.ok(paymentRepository.findByShipment_ShipmentIdOrderByPaymentDateDesc(shipmentId)
                .stream().map(mapper::toPaymentDto).toList());
    }

    @GetMapping("/notifications")
    public ResponseEntity<PageResponse<NotificationDto>> getNotifications(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(mapper.toPageResponse(
                notificationService.getUserNotifications(principal.getUserId(), PageRequest.of(page, size)),
                mapper::toNotificationDto
        ));
    }

    @GetMapping("/notifications/unread-count")
    public ResponseEntity<Map<String, Long>> getUnreadCount(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(Map.of("unreadCount", notificationService.getUnreadCount(principal.getUserId())));
    }

    @PatchMapping("/notifications/{id}/read")
    public ResponseEntity<MessageResponse> markNotificationRead(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        notificationService.markAsRead(id, principal.getUserId());
        return ResponseEntity.ok(new MessageResponse("Notification marked as read.", null));
    }

    @PatchMapping("/notifications/read-all")
    public ResponseEntity<Map<String, Integer>> markAllRead(@AuthenticationPrincipal UserPrincipal principal) {
        int updated = notificationService.markAllAsRead(principal.getUserId());
        return ResponseEntity.ok(Map.of("markedRead", updated));
    }

    private String extractClientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "127.0.0.1";
    }
}
