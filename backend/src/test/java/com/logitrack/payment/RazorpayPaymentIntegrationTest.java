package com.logitrack.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.entity.User;
import com.logitrack.entity.enums.Role;
import com.logitrack.repository.ServiceAreaRepository;
import com.logitrack.repository.UserRepository;
import com.logitrack.service.RazorpayPaymentService;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RazorpayPaymentIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ServiceAreaRepository serviceAreaRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private RazorpayPaymentService razorpayPaymentService;

    @Value("${app.razorpay.key-id:}")
    private String configuredKeyId;

    @Value("${app.razorpay.key-secret:}")
    private String configuredKeySecret;

    @Value("${app.razorpay.webhook-secret:logitrack_rzp_webhook_secret_2026}")
    private String configuredWebhookSecret;

    @Value("${app.razorpay.base-url:https://api.razorpay.com}")
    private String configuredBaseUrl;

    private static final AtomicInteger ORDER_SEQ = new AtomicInteger(1000);
    private HttpServer mockRazorpayServer;
    private final AtomicReference<String> lastBasicAuthHeader = new AtomicReference<>("");
    private final AtomicReference<String> lastOrderRequestBody = new AtomicReference<>("");

    @BeforeEach
    void setUpUsersZonesAndGateway() throws Exception {
        ensureUser("Pay Admin", "pay.admin@logitrack.com", "+919811100001", "Admin@123", Role.ADMIN);
        ensureUser("Pay Manager", "pay.mgr@logitrack.com", "+919811100002", "Manager@123", Role.MANAGER);
        ensureUser("Pay Customer A", "pay.custa@example.com", "+919811100003", "Customer@123", Role.CUSTOMER);
        ensureUser("Pay Customer B", "pay.custb@example.com", "+919811100004", "Customer@123", Role.CUSTOMER);

        mockRazorpayServer = HttpServer.create(new InetSocketAddress(0), 0);
        int port = mockRazorpayServer.getAddress().getPort();

        mockRazorpayServer.createContext("/v1/orders", exchange -> {
            String auth = exchange.getRequestHeaders().getFirst("Authorization");
            lastBasicAuthHeader.set(auth != null ? auth : "");
            String reqBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            lastOrderRequestBody.set(reqBody);

            String expectedAuth = "Basic " + Base64.getEncoder()
                    .encodeToString((configuredKeyId + ":" + configuredKeySecret).getBytes(StandardCharsets.UTF_8));
            if (!expectedAuth.equals(auth)) {
                byte[] err = "{\"error\":{\"code\":\"BAD_REQUEST_ERROR\",\"description\":\"Authentication failed\"}}"
                        .getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(401, err.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(err);
                }
                return;
            }

            JsonNode reqJson = objectMapper.readTree(reqBody);
            long amount = reqJson.path("amount").asLong(10000L);
            String currency = reqJson.path("currency").asText("INR");
            String ordId = "order_RzpTest" + ORDER_SEQ.incrementAndGet();

            byte[] resp = String.format(
                    "{\"id\":\"%s\",\"entity\":\"order\",\"amount\":%d,\"currency\":\"%s\",\"status\":\"created\"}",
                    ordId, amount, currency
            ).getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, resp.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(resp);
            }
        });

        mockRazorpayServer.createContext("/v1/payments/", exchange -> {
            byte[] resp = "{\"id\":\"rfnd_gw_live_555\",\"entity\":\"refund\",\"status\":\"processed\",\"amount\":10000}"
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, resp.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(resp);
            }
        });

        mockRazorpayServer.start();
        razorpayPaymentService.updateGatewayConfigForTest(
                "http://localhost:" + port,
                configuredKeyId,
                configuredKeySecret,
                configuredWebhookSecret
        );
    }

    @AfterEach
    void tearDownGateway() {
        razorpayPaymentService.updateGatewayConfigForTest(
                configuredBaseUrl,
                configuredKeyId,
                configuredKeySecret,
                configuredWebhookSecret
        );
        if (mockRazorpayServer != null) {
            mockRazorpayServer.stop(0);
        }
    }

    private void ensureUser(String name, String email, String phone, String password, Role role) {
        if (!userRepository.existsByEmailIgnoreCase(email)) {
            User u = new User();
            u.setFullName(name);
            u.setEmail(email);
            u.setPhone(phone);
            u.setPhoneVerified(true);
            u.setPasswordHash(passwordEncoder.encode(password));
            u.setRole(role);
            u.setIsActive(true);
            userRepository.save(u);
        }
    }

    private String login(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("identifier", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private void ensureServiceAreas(String adminToken) throws Exception {
        boolean has560001 = serviceAreaRepository.findAll().stream()
                .anyMatch(sa -> "560001".equals(sa.getPostalCode()));
        if (!has560001) {
            mockMvc.perform(post("/api/admin/service-areas")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "areaName", "MG Road Hub",
                                    "city", "Bengaluru",
                                    "state", "Karnataka",
                                    "postalCode", "560001",
                                    "isActive", true
                            ))))
                    .andExpect(status().isCreated());
        }
        boolean has560034 = serviceAreaRepository.findAll().stream()
                .anyMatch(sa -> "560034".equals(sa.getPostalCode()));
        if (!has560034) {
            mockMvc.perform(post("/api/admin/service-areas")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "areaName", "Koramangala Hub",
                                    "city", "Bengaluru",
                                    "state", "Karnataka",
                                    "postalCode", "560034",
                                    "isActive", true
                            ))))
                    .andExpect(status().isCreated());
        }
    }

    private long createAddress(String customerToken, String label, String line, String pin, double lat, double lng) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/customer/addresses")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "label", label,
                                "addressLine", line,
                                "city", "Bengaluru",
                                "state", "Karnataka",
                                "postalCode", pin,
                                "country", "India",
                                "latitude", lat,
                                "longitude", lng,
                                "addressType", "HOME",
                                "isDefault", false
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("addressId").asLong();
    }

    private JsonNode createDeferredOnlineShipment(String customerToken, long pickupId, long dropId, String method) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/customer/shipments")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("pickupAddressId", pickupId),
                                Map.entry("deliveryAddressId", dropId),
                                Map.entry("recipientName", "Ananya Rao"),
                                Map.entry("recipientPhone", "+919845012345"),
                                Map.entry("packageDescription", "Precision Optical Sensor"),
                                Map.entry("packageCategory", "ELECTRONICS"),
                                Map.entry("weight", 2.8),
                                Map.entry("length", 30.0),
                                Map.entry("width", 22.0),
                                Map.entry("height", 14.0),
                                Map.entry("priority", "EXPRESS"),
                                Map.entry("paymentMethod", method),
                                Map.entry("deferOnlinePayment", true)
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.paymentStatus").value("PENDING"))
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    @Test
    @DisplayName("1. Razorpay Order creation, Basic Auth & paise wire verification, HMAC signature verification, secret non-exposure, duplicate prevention, monitoring, and gateway refund")
    void razorpayOrderSignatureVerificationDuplicateGuardAndRefund() throws Exception {
        assertThat(configuredKeyId).as("RAZORPAY_KEY_ID loaded from .env").startsWith("rzp_test_");
        assertThat(configuredKeySecret).as("RAZORPAY_KEY_SECRET loaded from .env").isNotBlank();

        String adminToken = login("pay.admin@logitrack.com", "Admin@123");
        String managerToken = login("pay.mgr@logitrack.com", "Manager@123");
        String custAToken = login("pay.custa@example.com", "Customer@123");
        String custBToken = login("pay.custb@example.com", "Customer@123");
        ensureServiceAreas(adminToken);

        long pickupId = createAddress(custAToken, "Origin Lab", "12 MG Road", "560001", 12.9756, 77.6066);
        long dropId = createAddress(custAToken, "Drop TechPark", "88 Koramangala 4th Block", "560034", 12.9345, 77.6266);

        // Step A: Calculate delivery charges quote
        MvcResult quoteRes = mockMvc.perform(post("/api/customer/shipments/quote")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "pickupAddressId", pickupId,
                                "deliveryAddressId", dropId,
                                "weight", 2.8,
                                "length", 30.0,
                                "width", 22.0,
                                "height", 14.0,
                                "packageCategory", "ELECTRONICS",
                                "priority", "EXPRESS"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCost").isNumber())
                .andReturn();
        double quotedCost = objectMapper.readTree(quoteRes.getResponse().getContentAsString()).get("totalCost").asDouble();
        assertThat(quotedCost).isGreaterThan(50.0);

        // Step B: Book deferred online shipment (starts PENDING)
        JsonNode shipment = createDeferredOnlineShipment(custAToken, pickupId, dropId, "UPI");
        long shipmentId = shipment.get("shipmentId").asLong();
        String trackingNumber = shipment.get("trackingNumber").asText();

        // Step C: Create Razorpay Order via Spring Boot POST /api/payments/create-order (using deliveryOrderId) -> /v1/orders
        MvcResult orderRes = mockMvc.perform(post("/api/payments/create-order")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "deliveryOrderId", shipmentId,
                                "paymentMethod", "UPI"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currency").value("INR"))
                .andExpect(jsonPath("$.deliveryOrderId").value(shipmentId))
                .andExpect(jsonPath("$.trackingNumber").value(trackingNumber))
                .andReturn();

        String rawOrderBody = orderRes.getResponse().getContentAsString();
        assertThat(rawOrderBody).doesNotContain(configuredKeySecret);
        assertThat(lastBasicAuthHeader.get()).startsWith("Basic ");
        assertThat(lastOrderRequestBody.get()).contains("\"receipt\":\"" + trackingNumber + "\"");

        JsonNode orderJson = objectMapper.readTree(rawOrderBody);
        String rzpOrderId = orderJson.get("razorpayOrderId").asText();
        long paymentId = orderJson.get("paymentId").asLong();
        assertThat(rzpOrderId).startsWith("order_");
        assertThat(orderJson.get("razorpayKeyId").asText()).isEqualTo(configuredKeyId);
        assertThat(orderJson.get("amountInPaise").asLong()).isGreaterThan(5000L);

        // Step D: Cross-customer isolation check (Customer B cannot verify Customer A's order)
        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + custBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId,
                                "razorpayOrderId", rzpOrderId,
                                "razorpayPaymentId", "pay_unauth_001",
                                "razorpaySignature", "deadbeef"
                        ))))
                .andExpect(status().isForbidden());

        // Step E: Tampered signature MUST be rejected with 400 Bad Request
        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId,
                                "razorpayOrderId", rzpOrderId,
                                "razorpayPaymentId", "pay_tampered_001",
                                "razorpaySignature", "0000000000000000000000000000000000000000000000000000000000000000",
                                "paymentMethod", "UPI"
                        ))))
                .andExpect(status().isBadRequest());

        // Step F: Valid server-side HMAC-SHA256 signature verification -> COMPLETED & Shipment PAID
        String validPaymentId = "pay_live_gw_101";
        String validSignature = RazorpayPaymentService.hmacSha256Hex(
                rzpOrderId + "|" + validPaymentId,
                configuredKeySecret
        );

        mockMvc.perform(post("/api/payments/verify")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpayOrderId", rzpOrderId,
                                "razorpayPaymentId", validPaymentId,
                                "razorpaySignature", validSignature,
                                "paymentMethod", "UPI"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("COMPLETED"))
                .andExpect(jsonPath("$.deliveryOrderId").value(shipmentId))
                .andExpect(jsonPath("$.razorpayOrderId").value(rzpOrderId))
                .andExpect(jsonPath("$.razorpayPaymentId").value(validPaymentId))
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(jsonPath("$.updatedAt").isNotEmpty());

        mockMvc.perform(get("/api/customer/shipments/" + shipmentId)
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        // Step G: Duplicate payment processing prevention (replay verify & duplicate create-order -> 409 Conflict)
        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId,
                                "razorpayOrderId", rzpOrderId,
                                "razorpayPaymentId", validPaymentId,
                                "razorpaySignature", validSignature,
                                "paymentMethod", "UPI"
                        ))))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/payments/razorpay/create-order")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId,
                                "paymentMethod", "CARD"
                        ))))
                .andExpect(status().isConflict());

        // Step H: Customer payment history (/api/payments/my) & RBAC check on /api/payments/monitor
        mockMvc.perform(get("/api/payments/my")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].razorpayOrderId").value(rzpOrderId))
                .andExpect(jsonPath("$[0].paymentStatus").value("COMPLETED"));

        mockMvc.perform(get("/api/payments/monitor")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isForbidden());

        // Step I: Admin & Manager monitor transactions & KPI summary
        mockMvc.perform(get("/api/payments/summary")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completedCount").isNumber())
                .andExpect(jsonPath("$.totalCollectedRevenue").isNumber());

        mockMvc.perform(get("/api/payments/monitor")
                        .param("search", rzpOrderId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].trackingNumber").value(trackingNumber));

        // Step J: Manager initiates gateway refund (/v1/payments/{id}/refund) & verifies duplicate refund prevention
        mockMvc.perform(post("/api/payments/" + paymentId + "/refund")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "refundAmount", 100.00,
                                "reason", "Express SLA goodwill adjustment"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("REFUNDED"))
                .andExpect(jsonPath("$.refundStatus").value("PROCESSED"))
                .andExpect(jsonPath("$.refundId").value("rfnd_gw_live_555"))
                .andExpect(jsonPath("$.refundAmount").value(100.0));

        mockMvc.perform(post("/api/payments/" + paymentId + "/refund")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "refundAmount", 25.00,
                                "reason", "Duplicate refund attempt"
                        ))))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("2. Failed payment handling, switch to Cash on Delivery (COD), COD collection, and signed Razorpay Webhooks")
    void failedPaymentCodSettlementAndWebhookVerification() throws Exception {
        String adminToken = login("pay.admin@logitrack.com", "Admin@123");
        String managerToken = login("pay.mgr@logitrack.com", "Manager@123");
        String custAToken = login("pay.custa@example.com", "Customer@123");
        ensureServiceAreas(adminToken);

        long pickupId = createAddress(custAToken, "Warehouse A", "15 MG Road", "560001", 12.9756, 77.6066);
        long dropId = createAddress(custAToken, "Client B", "92 Koramangala", "560034", 12.9345, 77.6266);

        // Flow 1: Online payment fails -> Customer switches to COD -> Manager marks COD collected
        JsonNode ship1 = createDeferredOnlineShipment(custAToken, pickupId, dropId, "CARD");
        long ship1Id = ship1.get("shipmentId").asLong();

        MvcResult rzpOrder1 = mockMvc.perform(post("/api/payments/razorpay/create-order")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("shipmentId", ship1Id, "paymentMethod", "CARD"))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode rzpOrder1Json = objectMapper.readTree(rzpOrder1.getResponse().getContentAsString());
        String order1Id = rzpOrder1Json.get("razorpayOrderId").asText();
        long payment1Id = rzpOrder1Json.get("paymentId").asLong();
        assertThat(order1Id).startsWith("order_");

        mockMvc.perform(post("/api/payments/razorpay/failure")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", ship1Id,
                                "razorpayOrderId", order1Id,
                                "errorCode", "BAD_REQUEST_ERROR",
                                "errorDescription", "Issuer bank declined 3DS authentication"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("FAILED"));

        mockMvc.perform(post("/api/payments/cod/" + ship1Id)
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentMethod").value("COD"))
                .andExpect(jsonPath("$.paymentStatus").value("PENDING"));

        mockMvc.perform(post("/api/payments/" + payment1Id + "/cod-collect")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("COMPLETED"));

        // Flow 2: Webhook verification (payment.captured + duplicate event deduplication + refund.processed)
        JsonNode ship2 = createDeferredOnlineShipment(custAToken, pickupId, dropId, "NET_BANKING");
        long ship2Id = ship2.get("shipmentId").asLong();

        MvcResult rzpOrder2 = mockMvc.perform(post("/api/payments/razorpay/create-order")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("shipmentId", ship2Id, "paymentMethod", "NET_BANKING"))))
                .andExpect(status().isOk())
                .andReturn();
        String order2Id = objectMapper.readTree(rzpOrder2.getResponse().getContentAsString())
                .get("razorpayOrderId").asText();

        String webhookCapturedPayload = objectMapper.writeValueAsString(Map.of(
                "event", "payment.captured",
                "payload", Map.of(
                        "payment", Map.of(
                                "entity", Map.of(
                                        "id", "pay_wh_captured_777",
                                        "order_id", order2Id,
                                        "method", "netbanking"
                                )
                        )
                )
        ));

        // Invalid signature on webhook MUST fail with 400
        mockMvc.perform(post("/api/payments/razorpay/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Razorpay-Signature", "invalid_webhook_sig")
                        .header("X-Razorpay-Event-Id", "evt_bad_sig_001")
                        .content(webhookCapturedPayload))
                .andExpect(status().isBadRequest());

        // Valid X-Razorpay-Signature captures payment and marks shipment PAID
        String validWebhookSig = RazorpayPaymentService.hmacSha256Hex(webhookCapturedPayload, configuredWebhookSecret);
        mockMvc.perform(post("/api/payments/razorpay/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Razorpay-Signature", validWebhookSig)
                        .header("X-Razorpay-Event-Id", "evt_valid_cap_001")
                        .content(webhookCapturedPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("processed"));

        // Replaying identical X-Razorpay-Event-Id is safely deduplicated
        mockMvc.perform(post("/api/payments/razorpay/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Razorpay-Signature", validWebhookSig)
                        .header("X-Razorpay-Event-Id", "evt_valid_cap_001")
                        .content(webhookCapturedPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("duplicate_ignored"));

        // Webhook refund.processed updates refund status to PROCESSED and paymentStatus to REFUNDED
        String webhookRefundPayload = objectMapper.writeValueAsString(Map.of(
                "event", "refund.processed",
                "payload", Map.of(
                        "refund", Map.of(
                                "entity", Map.of(
                                        "id", "rfnd_wh_999",
                                        "payment_id", "pay_wh_captured_777",
                                        "amount", 6000
                                )
                        )
                )
        ));
        String validRefundSig = RazorpayPaymentService.hmacSha256Hex(webhookRefundPayload, configuredWebhookSecret);
        mockMvc.perform(post("/api/payments/razorpay/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Razorpay-Signature", validRefundSig)
                        .header("X-Razorpay-Event-Id", "evt_valid_rfnd_002")
                        .content(webhookRefundPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("processed"));

        mockMvc.perform(get("/api/payments/shipment/" + ship2Id)
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].paymentStatus").value("REFUNDED"))
                .andExpect(jsonPath("$[0].refundStatus").value("PROCESSED"))
                .andExpect(jsonPath("$[0].refundId").value("rfnd_wh_999"));
    }

    @Test
    @DisplayName("3. Live TLS round-trip to https://api.razorpay.com/v1/orders verifies HTTP client & credential diagnostics without exposing secrets")
    void liveRazorpayCloudTlsConnectivityAndCredentialCheck() throws Exception {
        razorpayPaymentService.updateGatewayConfigForTest(
                "https://api.razorpay.com",
                configuredKeyId,
                configuredKeySecret,
                configuredWebhookSecret
        );

        String adminToken = login("pay.admin@logitrack.com", "Admin@123");
        String custAToken = login("pay.custa@example.com", "Customer@123");
        ensureServiceAreas(adminToken);

        long pickupId = createAddress(custAToken, "Cloud Origin", "21 MG Road", "560001", 12.9756, 77.6066);
        long dropId = createAddress(custAToken, "Cloud Drop", "45 Koramangala", "560034", 12.9345, 77.6266);
        JsonNode ship = createDeferredOnlineShipment(custAToken, pickupId, dropId, "UPI");
        long shipId = ship.get("shipmentId").asLong();

        MvcResult liveRes = mockMvc.perform(post("/api/payments/create-order")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "deliveryOrderId", shipId,
                                "paymentMethod", "UPI"
                        ))))
                .andExpect(status().isOk())
                .andReturn();

        String respBody = liveRes.getResponse().getContentAsString();
        assertThat(respBody).doesNotContain(configuredKeySecret);
        JsonNode ok = objectMapper.readTree(respBody);
        assertThat(ok.get("razorpayOrderId").asText()).startsWith("order_");
        assertThat(ok.get("razorpayKeyId").asText()).isEqualTo(configuredKeyId);
        assertThat(ok.get("amountInPaise").asLong()).isGreaterThan(5000L);
    }
}
