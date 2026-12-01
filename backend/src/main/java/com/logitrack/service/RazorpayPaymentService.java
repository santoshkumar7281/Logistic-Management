package com.logitrack.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.dto.SupportAndConfigDtos.*;
import com.logitrack.entity.Payment;
import com.logitrack.entity.Shipment;
import com.logitrack.entity.enums.*;
import com.logitrack.exception.*;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.repository.PaymentRepository;
import com.logitrack.repository.ShipmentRepository;
import com.logitrack.security.UserPrincipal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * End-to-end Payment Management & Razorpay Gateway Service.
 *
 * Security Guarantees:
 * - Secret keys (RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET) remain strictly server-side
 *   and are never serialized in DTOs, logs, or error messages.
 * - Every online checkout completion requires constant-time HMAC-SHA256 signature verification.
 * - Duplicate payment processing is prevented via Shipment/Payment state locks, unique Razorpay
 *   order/payment constraints, and webhook event ID deduplication.
 */
@Service
public class RazorpayPaymentService {

    private static final Logger log = LoggerFactory.getLogger(RazorpayPaymentService.class);

    private final PaymentRepository paymentRepository;
    private final ShipmentRepository shipmentRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;
    private final DomainMapper mapper;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    private String keyId;
    private String keySecret;
    private String webhookSecret;
    private String defaultCurrency;
    private String baseUrl;

    public RazorpayPaymentService(
            PaymentRepository paymentRepository,
            ShipmentRepository shipmentRepository,
            NotificationService notificationService,
            AuditLogService auditLogService,
            DomainMapper mapper,
            ObjectMapper objectMapper,
            @Value("${app.razorpay.key-id:}") String keyId,
            @Value("${app.razorpay.key-secret:}") String keySecret,
            @Value("${app.razorpay.webhook-secret:logitrack_rzp_webhook_secret_2026}") String webhookSecret,
            @Value("${app.razorpay.currency:INR}") String defaultCurrency,
            @Value("${app.razorpay.base-url:https://api.razorpay.com}") String baseUrl
    ) {
        this.paymentRepository = paymentRepository;
        this.shipmentRepository = shipmentRepository;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
        this.mapper = mapper;
        this.objectMapper = objectMapper;
        this.keyId = keyId != null ? keyId.trim() : "";
        this.keySecret = keySecret != null ? keySecret.trim() : "";
        this.webhookSecret = webhookSecret != null ? webhookSecret.trim() : "";
        this.defaultCurrency = (defaultCurrency != null && !defaultCurrency.isBlank()) ? defaultCurrency.trim().toUpperCase() : "INR";
        this.baseUrl = (baseUrl != null && !baseUrl.isBlank()) ? trimTrailingSlash(baseUrl.trim()) : "https://api.razorpay.com";

        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(8))
                .version(HttpClient.Version.HTTP_1_1)
                .build();

        if (isGatewayConfigured()) {
            String mode = this.keyId.startsWith("rzp_test_") ? "TEST" : "LIVE";
            log.info("[RAZORPAY] Gateway initialized (mode={}, keyId={})", mode, maskKeyId(this.keyId));
        } else {
            log.warn("[RAZORPAY] Gateway credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.");
        }
    }

    public boolean isGatewayConfigured() {
        return !keyId.isBlank() && !keySecret.isBlank();
    }

    public void updateGatewayConfigForTest(String baseUrl, String keyId, String keySecret, String webhookSecret) {
        if (baseUrl != null) this.baseUrl = trimTrailingSlash(baseUrl.trim());
        if (keyId != null) this.keyId = keyId.trim();
        if (keySecret != null) this.keySecret = keySecret.trim();
        if (webhookSecret != null) this.webhookSecret = webhookSecret.trim();
    }

    @Transactional
    public RazorpayOrderResponse createOrder(RazorpayCreateOrderRequest request, UserPrincipal actor, String ip) {
        Shipment shipment = loadAuthorizedShipment(request.shipmentId(), actor);

        if (shipment.getShipmentStatus() == ShipmentStatus.CANCELLED) {
            throw new ConflictException("Cannot initiate online payment for a cancelled shipment.");
        }
        if (shipment.getPaymentStatus() == ShipmentPaymentStatus.PAID) {
            throw new ConflictException("Duplicate payment blocked: shipment is already paid.");
        }
        if (shipment.getPaymentStatus() == ShipmentPaymentStatus.REFUNDED) {
            throw new ConflictException("Cannot create payment order for a refunded shipment.");
        }
        if (!isGatewayConfigured()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "PAYMENT_GATEWAY_NOT_CONFIGURED",
                    "Razorpay payment gateway credentials are not configured on the server."
            );
        }

        long amountInPaise = shipment.getShippingCost()
                .multiply(BigDecimal.valueOf(100))
                .setScale(0, RoundingMode.HALF_UP)
                .longValueExact();
        if (amountInPaise < 100) {
            amountInPaise = 100;
        }

        Map<String, Object> orderPayload = new LinkedHashMap<>();
        orderPayload.put("amount", amountInPaise);
        orderPayload.put("currency", defaultCurrency);
        orderPayload.put("receipt", shipment.getTrackingNumber());
        orderPayload.put("notes", Map.of(
                "shipmentId", String.valueOf(shipment.getShipmentId()),
                "trackingNumber", shipment.getTrackingNumber(),
                "customerId", String.valueOf(shipment.getCustomer().getUserId())
        ));

        JsonNode rzpResponse = postToRazorpay("/v1/orders", orderPayload);
        String rzpOrderId = rzpResponse.path("id").asText("");
        if (rzpOrderId.isBlank()) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "RAZORPAY_ORDER_FAILED",
                    "Razorpay gateway did not return a valid order ID.");
        }
        String returnedCurrency = rzpResponse.path("currency").asText(defaultCurrency);

        Payment payment = resolveLatestOrNewPayment(shipment);
        if (payment.getPaymentStatus() == TransactionStatus.COMPLETED) {
            throw new ConflictException("Duplicate payment blocked: payment record is already completed.");
        }

        PaymentMethod chosenMethod = (request.paymentMethod() != null && request.paymentMethod() != PaymentMethod.COD)
                ? request.paymentMethod()
                : (payment.getPaymentMethod() != null && payment.getPaymentMethod() != PaymentMethod.COD
                    ? payment.getPaymentMethod()
                    : PaymentMethod.UPI);

        payment.setAmount(shipment.getShippingCost());
        payment.setCurrency(returnedCurrency);
        payment.setPaymentMethod(chosenMethod);
        payment.setRazorpayOrderId(rzpOrderId);
        payment.setPaymentStatus(TransactionStatus.PENDING);
        payment.setFailureReason(null);
        Payment savedPayment = paymentRepository.save(payment);

        shipment.setPaymentStatus(ShipmentPaymentStatus.PENDING);
        shipmentRepository.save(shipment);

        auditLogService.record(
                actor.getUserId(),
                "RAZORPAY_ORDER_CREATED",
                "PAYMENT",
                rzpOrderId,
                "Created Razorpay order " + rzpOrderId + " for shipment " + shipment.getTrackingNumber()
                        + " (INR " + shipment.getShippingCost() + ")",
                ip
        );

        String cleanPhone = sanitizeCheckoutPhone(shipment.getCustomer().getPhone());

        return new RazorpayOrderResponse(
                savedPayment.getPaymentId(),
                shipment.getShipmentId(),
                shipment.getShipmentId(),
                shipment.getTrackingNumber(),
                rzpOrderId,
                keyId,
                amountInPaise,
                shipment.getShippingCost(),
                returnedCurrency,
                shipment.getCustomer().getFullName(),
                shipment.getCustomer().getEmail(),
                cleanPhone
        );
    }

    @Transactional
    public PaymentDto verifyPaymentSignature(RazorpayVerifyRequest request, UserPrincipal actor, String ip) {
        String orderId = request.razorpayOrderId().trim();
        String paymentId = request.razorpayPaymentId().trim();
        String providedSignature = request.razorpaySignature().trim();

        Shipment shipment;
        if (request.shipmentId() != null) {
            shipment = loadAuthorizedShipment(request.shipmentId(), actor);
        } else {
            Payment matchedByOrder = paymentRepository.findByRazorpayOrderId(orderId)
                    .orElseThrow(() -> new ResourceNotFoundException("No payment record found for Razorpay order " + orderId + "."));
            shipment = loadAuthorizedShipment(matchedByOrder.getShipment().getShipmentId(), actor);
        }

        if (!isGatewayConfigured()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "PAYMENT_GATEWAY_NOT_CONFIGURED",
                    "Razorpay payment gateway credentials are not configured on the server."
            );
        }

        // 1. Cryptographic signature verification (always validate first)
        String expectedSignature = hmacSha256Hex(orderId + "|" + paymentId, keySecret);
        if (!constantTimeEquals(expectedSignature, providedSignature.toLowerCase(Locale.ROOT))) {
            auditLogService.record(
                    actor.getUserId(),
                    "RAZORPAY_SIGNATURE_INVALID",
                    "PAYMENT",
                    orderId,
                    "Rejected tampered Razorpay signature for shipment " + shipment.getTrackingNumber(),
                    ip
            );
            throw new BadRequestException("Invalid Razorpay payment signature. Server verification failed.");
        }

        // 2. Duplicate payment replay guard across all shipments
        Optional<Payment> existingWithPaymentId = paymentRepository.findByRazorpayPaymentId(paymentId);
        if (existingWithPaymentId.isPresent()) {
            throw new ConflictException("Duplicate payment blocked: Razorpay payment ID has already been processed.");
        }

        if (shipment.getPaymentStatus() == ShipmentPaymentStatus.PAID) {
            throw new ConflictException("Duplicate payment blocked: shipment is already marked as PAID.");
        }

        Payment payment = paymentRepository.findByRazorpayOrderId(orderId)
                .orElseGet(() -> resolveLatestOrNewPayment(shipment));

        if (!payment.getShipment().getShipmentId().equals(shipment.getShipmentId())) {
            throw new BadRequestException("Razorpay order ID belongs to a different shipment.");
        }
        if (payment.getRazorpayOrderId() == null || !payment.getRazorpayOrderId().equals(orderId)) {
            throw new BadRequestException("Razorpay order ID does not match the active order for this shipment.");
        }
        if (payment.getPaymentStatus() == TransactionStatus.COMPLETED) {
            throw new ConflictException("Duplicate payment blocked: transaction is already completed.");
        }

        PaymentMethod settledMethod = (request.paymentMethod() != null && request.paymentMethod() != PaymentMethod.COD)
                ? request.paymentMethod()
                : (payment.getPaymentMethod() != null && payment.getPaymentMethod() != PaymentMethod.COD
                    ? payment.getPaymentMethod()
                    : PaymentMethod.UPI);

        payment.setPaymentMethod(settledMethod);
        payment.setRazorpayPaymentId(paymentId);
        payment.setRazorpaySignature(providedSignature);
        payment.setTransactionReference(paymentId);
        payment.setPaymentStatus(TransactionStatus.COMPLETED);
        payment.setFailureReason(null);
        payment.setPaymentDate(Instant.now());
        Payment savedPayment = paymentRepository.save(payment);

        shipment.setPaymentStatus(ShipmentPaymentStatus.PAID);
        shipmentRepository.save(shipment);

        notificationService.notifyUser(
                shipment.getCustomer(),
                "Payment Successful: " + shipment.getTrackingNumber(),
                "Online payment of INR " + shipment.getShippingCost() + " (Ref: " + paymentId
                        + ") has been verified for shipment " + shipment.getTrackingNumber() + ".",
                NotificationType.PAYMENT,
                shipment.getTrackingNumber()
        );

        auditLogService.record(
                actor.getUserId(),
                "RAZORPAY_PAYMENT_VERIFIED",
                "PAYMENT",
                paymentId,
                "Verified Razorpay payment " + paymentId + " for shipment " + shipment.getTrackingNumber(),
                ip
        );

        return mapper.toPaymentDto(savedPayment);
    }

    @Transactional
    public PaymentDto recordPaymentFailure(RazorpayFailureRequest request, UserPrincipal actor, String ip) {
        Shipment shipment = loadAuthorizedShipment(request.shipmentId(), actor);

        if (shipment.getPaymentStatus() == ShipmentPaymentStatus.PAID) {
            throw new ConflictException("Shipment payment is already completed.");
        }

        Payment payment = (request.razorpayOrderId() != null && !request.razorpayOrderId().isBlank())
                ? paymentRepository.findByRazorpayOrderId(request.razorpayOrderId().trim())
                    .orElseGet(() -> resolveLatestOrNewPayment(shipment))
                : resolveLatestOrNewPayment(shipment);

        String reason = buildFailureReason(request.errorCode(), request.errorDescription());
        payment.setPaymentStatus(TransactionStatus.FAILED);
        payment.setFailureReason(reason);
        Payment saved = paymentRepository.save(payment);

        shipment.setPaymentStatus(ShipmentPaymentStatus.FAILED);
        shipmentRepository.save(shipment);

        notificationService.notifyUser(
                shipment.getCustomer(),
                "Payment Failed: " + shipment.getTrackingNumber(),
                "Your online payment attempt for shipment " + shipment.getTrackingNumber()
                        + " failed (" + reason + "). You can retry online payment or choose Cash on Delivery.",
                NotificationType.PAYMENT,
                shipment.getTrackingNumber()
        );

        auditLogService.record(
                actor.getUserId(),
                "RAZORPAY_PAYMENT_FAILED",
                "PAYMENT",
                shipment.getTrackingNumber(),
                "Recorded failed payment for shipment " + shipment.getTrackingNumber() + ": " + reason,
                ip
        );

        return mapper.toPaymentDto(saved);
    }

    @Transactional
    public PaymentDto selectCashOnDelivery(Long shipmentId, UserPrincipal actor, String ip) {
        Shipment shipment = loadAuthorizedShipment(shipmentId, actor);

        if (shipment.getShipmentStatus() == ShipmentStatus.CANCELLED) {
            throw new ConflictException("Cannot update payment mode on a cancelled shipment.");
        }
        if (shipment.getPaymentStatus() == ShipmentPaymentStatus.PAID
                || shipment.getPaymentStatus() == ShipmentPaymentStatus.REFUNDED) {
            throw new ConflictException("Shipment payment is already settled and cannot be switched to COD.");
        }

        Payment payment = resolveLatestOrNewPayment(shipment);
        payment.setPaymentMethod(PaymentMethod.COD);
        payment.setPaymentStatus(TransactionStatus.PENDING);
        payment.setFailureReason(null);
        Payment saved = paymentRepository.save(payment);

        shipment.setPaymentStatus(ShipmentPaymentStatus.PENDING);
        shipmentRepository.save(shipment);

        auditLogService.record(
                actor.getUserId(),
                "PAYMENT_SWITCHED_TO_COD",
                "PAYMENT",
                shipment.getTrackingNumber(),
                "Selected Cash on Delivery (COD) for shipment " + shipment.getTrackingNumber(),
                ip
        );

        return mapper.toPaymentDto(saved);
    }

    @Transactional
    public PaymentDto markCodCollected(Long paymentId, UserPrincipal actor, String ip) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment transaction not found."));
        Shipment shipment = payment.getShipment();

        if (payment.getPaymentStatus() == TransactionStatus.COMPLETED
                || shipment.getPaymentStatus() == ShipmentPaymentStatus.PAID) {
            throw new ConflictException("Payment has already been collected.");
        }
        if (payment.getPaymentStatus() == TransactionStatus.REFUNDED) {
            throw new ConflictException("Refunded payment cannot be marked collected.");
        }

        payment.setPaymentStatus(TransactionStatus.COMPLETED);
        payment.setFailureReason(null);
        payment.setPaymentDate(Instant.now());
        Payment saved = paymentRepository.save(payment);

        shipment.setPaymentStatus(ShipmentPaymentStatus.PAID);
        shipmentRepository.save(shipment);

        notificationService.notifyUser(
                shipment.getCustomer(),
                "COD Payment Received: " + shipment.getTrackingNumber(),
                "Cash on Delivery payment of INR " + payment.getAmount() + " has been recorded for shipment "
                        + shipment.getTrackingNumber() + ".",
                NotificationType.PAYMENT,
                shipment.getTrackingNumber()
        );

        auditLogService.record(
                actor.getUserId(),
                "COD_PAYMENT_COLLECTED",
                "PAYMENT",
                String.valueOf(payment.getPaymentId()),
                "Marked COD payment collected for shipment " + shipment.getTrackingNumber(),
                ip
        );

        return mapper.toPaymentDto(saved);
    }

    @Transactional
    public PaymentDto initiateRefund(Long paymentId, PaymentRefundRequest request, UserPrincipal actor, String ip) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment transaction not found."));
        Shipment shipment = payment.getShipment();

        if (payment.getPaymentStatus() == TransactionStatus.REFUNDED
                || payment.getRefundStatus() == RefundStatus.PROCESSED) {
            throw new ConflictException("Duplicate refund blocked: payment has already been refunded.");
        }
        if (payment.getPaymentStatus() != TransactionStatus.COMPLETED) {
            throw new BadRequestException("Only completed payments are eligible for refund.");
        }

        BigDecimal refundAmount = request.refundAmount() != null ? request.refundAmount() : payment.getAmount();
        if (refundAmount.compareTo(BigDecimal.ZERO) <= 0 || refundAmount.compareTo(payment.getAmount()) > 0) {
            throw new BadRequestException("Refund amount must be greater than 0 and at most INR " + payment.getAmount() + ".");
        }

        String reason = request.reason().trim();
        String refundId;
        RefundStatus resultingRefundStatus = RefundStatus.PROCESSED;

        String rzpPaymentId = payment.getRazorpayPaymentId();
        boolean callLiveGatewayRefund = rzpPaymentId != null
                && rzpPaymentId.startsWith("pay_")
                && !rzpPaymentId.startsWith("pay_sim_")
                && isGatewayConfigured();

        if (callLiveGatewayRefund) {
            long refundPaise = refundAmount.multiply(BigDecimal.valueOf(100))
                    .setScale(0, RoundingMode.HALF_UP)
                    .longValueExact();
            Map<String, Object> refundPayload = Map.of(
                    "amount", refundPaise,
                    "speed", "normal",
                    "notes", Map.of(
                            "shipmentTracking", shipment.getTrackingNumber(),
                            "reason", reason
                    )
            );
            JsonNode refundRes = postToRazorpay("/v1/payments/" + rzpPaymentId + "/refund", refundPayload);
            refundId = refundRes.path("id").asText("rfnd_rzp_" + System.currentTimeMillis());
            String rzpStatus = refundRes.path("status").asText("processed").toLowerCase(Locale.ROOT);
            if ("pending".equals(rzpStatus)) {
                resultingRefundStatus = RefundStatus.PENDING;
            } else if ("failed".equals(rzpStatus)) {
                resultingRefundStatus = RefundStatus.FAILED;
            }
        } else {
            refundId = "rfnd_lt_" + payment.getPaymentId() + "_" + (System.currentTimeMillis() % 100000);
        }

        payment.setRefundId(refundId);
        payment.setRefundAmount(refundAmount);
        payment.setRefundStatus(resultingRefundStatus);
        payment.setRefundReason(reason);
        if (resultingRefundStatus != RefundStatus.FAILED) {
            payment.setRefundedAt(Instant.now());
            payment.setPaymentStatus(TransactionStatus.REFUNDED);
            shipment.setPaymentStatus(ShipmentPaymentStatus.REFUNDED);
            shipmentRepository.save(shipment);
        }
        Payment saved = paymentRepository.save(payment);

        notificationService.notifyUser(
                shipment.getCustomer(),
                "Refund " + resultingRefundStatus + ": " + shipment.getTrackingNumber(),
                "A refund of INR " + refundAmount + " (Ref: " + refundId + ") has been "
                        + resultingRefundStatus.name().toLowerCase(Locale.ROOT)
                        + " for shipment " + shipment.getTrackingNumber() + ". Reason: " + reason,
                NotificationType.PAYMENT,
                shipment.getTrackingNumber()
        );

        auditLogService.record(
                actor.getUserId(),
                "PAYMENT_REFUND_" + resultingRefundStatus.name(),
                "PAYMENT",
                refundId,
                "Initiated refund of INR " + refundAmount + " for shipment " + shipment.getTrackingNumber() + " (" + reason + ")",
                ip
        );

        return mapper.toPaymentDto(saved);
    }

    @Transactional
    public Map<String, Object> processWebhook(String rawPayload, String signatureHeader, String eventIdHeader) {
        if (rawPayload == null || rawPayload.isBlank()) {
            throw new BadRequestException("Webhook payload cannot be empty.");
        }
        if (signatureHeader == null || signatureHeader.isBlank()) {
            throw new BadRequestException("Missing X-Razorpay-Signature header.");
        }
        if (webhookSecret.isBlank()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "WEBHOOK_SECRET_MISSING",
                    "Razorpay webhook secret is not configured.");
        }

        String expectedSig = hmacSha256Hex(rawPayload, webhookSecret);
        if (!constantTimeEquals(expectedSig, signatureHeader.trim().toLowerCase(Locale.ROOT))) {
            throw new BadRequestException("Invalid X-Razorpay-Signature header.");
        }

        String effectiveEventId = (eventIdHeader != null && !eventIdHeader.isBlank())
                ? eventIdHeader.trim()
                : "evt_" + hmacSha256Hex(rawPayload, "event-id-salt").substring(0, 24);

        if (paymentRepository.existsByWebhookEventId(effectiveEventId)) {
            return Map.of("status", "duplicate_ignored", "eventId", effectiveEventId);
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(rawPayload);
        } catch (Exception ex) {
            throw new BadRequestException("Malformed webhook JSON payload.");
        }

        String event = root.path("event").asText("");
        switch (event) {
            case "payment.captured", "order.paid" -> {
                JsonNode paymentEntity = root.path("payload").path("payment").path("entity");
                String orderId = paymentEntity.path("order_id").asText("");
                String rzpPaymentId = paymentEntity.path("id").asText("");
                String methodRaw = paymentEntity.path("method").asText("");

                if (orderId.isBlank()) {
                    return Map.of("status", "ignored_no_order_id", "event", event);
                }
                Optional<Payment> opt = paymentRepository.findByRazorpayOrderId(orderId);
                if (opt.isEmpty()) {
                    return Map.of("status", "order_not_found", "orderId", orderId);
                }
                Payment p = opt.get();
                if (p.getPaymentStatus() == TransactionStatus.COMPLETED) {
                    p.setWebhookEventId(effectiveEventId);
                    paymentRepository.save(p);
                    return Map.of("status", "already_processed", "orderId", orderId);
                }
                if (!rzpPaymentId.isBlank()) {
                    p.setRazorpayPaymentId(rzpPaymentId);
                    p.setTransactionReference(rzpPaymentId);
                }
                PaymentMethod mappedMethod = mapRazorpayMethod(methodRaw);
                if (mappedMethod != null) {
                    p.setPaymentMethod(mappedMethod);
                }
                p.setPaymentStatus(TransactionStatus.COMPLETED);
                p.setFailureReason(null);
                p.setPaymentDate(Instant.now());
                p.setWebhookEventId(effectiveEventId);
                paymentRepository.save(p);

                Shipment s = p.getShipment();
                s.setPaymentStatus(ShipmentPaymentStatus.PAID);
                shipmentRepository.save(s);

                notificationService.notifyUser(
                        s.getCustomer(),
                        "Payment Captured: " + s.getTrackingNumber(),
                        "Webhook confirmed payment of INR " + p.getAmount() + " for shipment " + s.getTrackingNumber() + ".",
                        NotificationType.PAYMENT,
                        s.getTrackingNumber()
                );
                return Map.of("status", "processed", "event", event, "orderId", orderId);
            }
            case "payment.failed" -> {
                JsonNode paymentEntity = root.path("payload").path("payment").path("entity");
                String orderId = paymentEntity.path("order_id").asText("");
                String errCode = paymentEntity.path("error_code").asText("GATEWAY_FAILED");
                String errDesc = paymentEntity.path("error_description").asText("Payment failed at bank/gateway");

                Optional<Payment> opt = paymentRepository.findByRazorpayOrderId(orderId);
                if (opt.isEmpty()) {
                    return Map.of("status", "order_not_found", "orderId", orderId);
                }
                Payment p = opt.get();
                if (p.getPaymentStatus() != TransactionStatus.COMPLETED && p.getPaymentStatus() != TransactionStatus.REFUNDED) {
                    p.setPaymentStatus(TransactionStatus.FAILED);
                    p.setFailureReason(buildFailureReason(errCode, errDesc));
                    p.setWebhookEventId(effectiveEventId);
                    paymentRepository.save(p);

                    Shipment s = p.getShipment();
                    s.setPaymentStatus(ShipmentPaymentStatus.FAILED);
                    shipmentRepository.save(s);
                }
                return Map.of("status", "processed", "event", event, "orderId", orderId);
            }
            case "refund.processed", "refund.created", "refund.failed" -> {
                JsonNode refundEntity = root.path("payload").path("refund").path("entity");
                String rzpPaymentId = refundEntity.path("payment_id").asText("");
                String refundId = refundEntity.path("id").asText("");
                long amountPaise = refundEntity.path("amount").asLong(0L);

                Optional<Payment> opt = paymentRepository.findByRazorpayPaymentId(rzpPaymentId);
                if (opt.isEmpty()) {
                    return Map.of("status", "payment_not_found", "paymentId", rzpPaymentId);
                }
                Payment p = opt.get();
                if (!refundId.isBlank()) {
                    p.setRefundId(refundId);
                }
                if (amountPaise > 0) {
                    p.setRefundAmount(BigDecimal.valueOf(amountPaise).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP));
                }
                p.setWebhookEventId(effectiveEventId);

                if ("refund.failed".equals(event)) {
                    p.setRefundStatus(RefundStatus.FAILED);
                } else {
                    p.setRefundStatus("refund.processed".equals(event) ? RefundStatus.PROCESSED : RefundStatus.PENDING);
                    p.setPaymentStatus(TransactionStatus.REFUNDED);
                    p.setRefundedAt(Instant.now());
                    Shipment s = p.getShipment();
                    s.setPaymentStatus(ShipmentPaymentStatus.REFUNDED);
                    shipmentRepository.save(s);
                }
                paymentRepository.save(p);
                return Map.of("status", "processed", "event", event, "paymentId", rzpPaymentId);
            }
            default -> {
                return Map.of("status", "ignored_unhandled_event", "event", event);
            }
        }
    }

    @Transactional(readOnly = true)
    public List<PaymentDto> getCustomerPaymentHistory(Long customerId) {
        return paymentRepository.findByCustomer_UserIdOrderByPaymentDateDesc(customerId)
                .stream()
                .map(mapper::toPaymentDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<PaymentDto> monitorTransactions(
            TransactionStatus status,
            PaymentMethod method,
            String search,
            Pageable pageable
    ) {
        Page<Payment> page = paymentRepository.searchTransactions(
                status,
                method,
                search != null ? search.trim() : null,
                pageable
        );
        return mapper.toPageResponse(page, mapper::toPaymentDto);
    }

    @Transactional(readOnly = true)
    public PaymentSummaryKpiDto getSummaryKpis() {
        BigDecimal collected = paymentRepository.sumAmountByStatus(TransactionStatus.COMPLETED);
        BigDecimal pending = paymentRepository.sumAmountByStatus(TransactionStatus.PENDING);
        BigDecimal refunded = paymentRepository.sumRefundedAmount();
        return new PaymentSummaryKpiDto(
                collected != null ? collected : BigDecimal.ZERO,
                pending != null ? pending : BigDecimal.ZERO,
                refunded != null ? refunded : BigDecimal.ZERO,
                paymentRepository.countByPaymentStatus(TransactionStatus.COMPLETED),
                paymentRepository.countByPaymentStatus(TransactionStatus.PENDING),
                paymentRepository.countByPaymentStatus(TransactionStatus.FAILED),
                paymentRepository.countByPaymentStatus(TransactionStatus.REFUNDED)
        );
    }

    private JsonNode postToRazorpay(String path, Object body) {
        String basicAuth = Base64.getEncoder()
                .encodeToString((keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));
        String jsonPayload;
        try {
            jsonPayload = objectMapper.writeValueAsString(body);
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "SERIALIZATION_ERROR", "Unable to encode payment order payload.");
        }

        Exception lastNetworkError = null;
        for (int attempt = 1; attempt <= 2; attempt++) {
            try {
                HttpRequest httpRequest = HttpRequest.newBuilder()
                        .uri(URI.create(baseUrl + path))
                        .timeout(Duration.ofSeconds(10))
                        .header("Authorization", "Basic " + basicAuth)
                        .header("Content-Type", "application/json")
                        .header("Accept", "application/json")
                        .header("User-Agent", "LogiTrack-SpringBoot/1.0")
                        .POST(HttpRequest.BodyPublishers.ofString(jsonPayload, StandardCharsets.UTF_8))
                        .build();

                HttpResponse<String> response = httpClient.send(
                        httpRequest,
                        HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
                );

                int statusVal = response.statusCode();
                String rawResponse = response.body() != null ? response.body() : "{}";

                if (statusVal >= 400) {
                    log.warn("Razorpay API error HTTP {} on {}", statusVal, path);
                    String gatewayDesc = extractGatewayErrorDescription(rawResponse);
                    if (statusVal == 401) {
                        throw new ApiException(
                                HttpStatus.BAD_GATEWAY,
                                "RAZORPAY_AUTH_FAILED",
                                "Razorpay gateway rejected API credentials (" + gatewayDesc
                                        + "). Verify active RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend .env."
                        );
                    }
                    throw new ApiException(
                            HttpStatus.BAD_GATEWAY,
                            "RAZORPAY_GATEWAY_ERROR",
                            "Razorpay gateway error: " + gatewayDesc
                    );
                }

                return objectMapper.readTree(rawResponse);
            } catch (ApiException ex) {
                throw ex;
            } catch (Exception ex) {
                lastNetworkError = ex;
                log.warn("Razorpay gateway request attempt {}/2 failed on {}: {}", attempt, path, ex.getMessage());
            }
        }

        log.error("Failed communicating with Razorpay gateway on {}: {}",
                path, lastNetworkError != null ? lastNetworkError.getMessage() : "unknown");
        throw new ApiException(
                HttpStatus.BAD_GATEWAY,
                "RAZORPAY_CONNECTION_ERROR",
                "Unable to reach Razorpay payment gateway. Please try again or select Cash on Delivery."
        );
    }

    private String extractGatewayErrorDescription(String errBody) {
        if (errBody == null || errBody.isBlank()) {
            return "Upstream gateway rejected request.";
        }
        try {
            JsonNode errNode = objectMapper.readTree(errBody).path("error").path("description");
            if (!errNode.isMissingNode() && !errNode.asText().isBlank()) {
                return errNode.asText();
            }
        } catch (Exception ignored) {}
        return "Upstream gateway rejected request.";
    }

    private Shipment loadAuthorizedShipment(Long shipmentId, UserPrincipal actor) {
        Shipment s = shipmentRepository.findById(shipmentId)
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found."));
        if (actor.getRole() == Role.CUSTOMER && !s.getCustomer().getUserId().equals(actor.getUserId())) {
            throw new ForbiddenOperationException("You can only manage payments for your own shipments.");
        }
        return s;
    }

    private Payment resolveLatestOrNewPayment(Shipment shipment) {
        List<Payment> existing = paymentRepository.findByShipment_ShipmentIdOrderByPaymentDateDesc(shipment.getShipmentId());
        if (!existing.isEmpty()) {
            return existing.get(0);
        }
        Payment p = new Payment();
        p.setShipment(shipment);
        p.setCustomer(shipment.getCustomer());
        p.setAmount(shipment.getShippingCost());
        p.setCurrency(defaultCurrency);
        p.setPaymentMethod(PaymentMethod.UPI);
        p.setTransactionReference("TXN-" + shipment.getTrackingNumber() + "-" + (System.currentTimeMillis() % 100000));
        p.setPaymentStatus(TransactionStatus.PENDING);
        p.setRefundStatus(RefundStatus.NONE);
        return p;
    }

    private PaymentMethod mapRazorpayMethod(String raw) {
        if (raw == null || raw.isBlank()) return null;
        return switch (raw.trim().toLowerCase(Locale.ROOT)) {
            case "upi" -> PaymentMethod.UPI;
            case "card" -> PaymentMethod.CARD;
            case "netbanking" -> PaymentMethod.NET_BANKING;
            case "wallet" -> PaymentMethod.WALLET;
            default -> null;
        };
    }

    private String buildFailureReason(String code, String description) {
        String c = (code != null && !code.isBlank()) ? code.trim() : "PAYMENT_FAILED";
        String d = (description != null && !description.isBlank()) ? description.trim() : "Payment authorization declined";
        String combined = c + ": " + d;
        return combined.length() > 295 ? combined.substring(0, 295) : combined;
    }

    private static String sanitizeCheckoutPhone(String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) {
            return "";
        }
        return rawPhone.replaceAll("[^\\d+]", "");
    }

    private static String maskKeyId(String id) {
        if (id == null || id.length() < 12) {
            return "rzp_****";
        }
        return id.substring(0, 9) + "****" + id.substring(id.length() - 3);
    }

    public static String hmacSha256Hex(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec secretKeySpec = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(secretKeySpec);
            byte[] rawHmac = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(rawHmac.length * 2);
            for (byte b : rawHmac) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to compute HMAC-SHA256 signature", ex);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) return false;
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8)
        );
    }

    private static String trimTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
