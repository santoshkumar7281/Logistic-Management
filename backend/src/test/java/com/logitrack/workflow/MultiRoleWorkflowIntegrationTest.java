package com.logitrack.workflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.entity.User;
import com.logitrack.entity.enums.Role;
import com.logitrack.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MultiRoleWorkflowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void seedRootAdminAndCustomers() {
        ensureUser("Root Admin", "wf.admin@logitrack.com", "+91-9111100001", "Admin@123", Role.ADMIN);
        ensureUser("Customer One", "wf.cust1@example.com", "+91-9111100002", "Customer@123", Role.CUSTOMER);
        ensureUser("Customer Two", "wf.cust2@example.com", "+91-9111100003", "Customer@123", Role.CUSTOMER);
    }

    private void ensureUser(String name, String email, String phone, String password, Role role) {
        if (!userRepository.existsByEmailIgnoreCase(email)) {
            User u = new User();
            u.setFullName(name);
            u.setEmail(email);
            u.setPhone(phone);
            u.setPasswordHash(passwordEncoder.encode(password));
            u.setRole(role);
            u.setIsActive(true);
            userRepository.save(u);
        }
    }

    @Test
    @DisplayName("Full 4-role lifecycle: Admin fleet -> Customer quote & booking -> Manager dispatch & AI route -> Driver GPS & Multipart OTP POD -> Review, Complaint & Exports")
    void completeEndToEndShipmentLifecycle() throws Exception {
        String adminToken = login("wf.admin@logitrack.com", "Admin@123");
        String cust1Token = login("wf.cust1@example.com", "Customer@123");
        String cust2Token = login("wf.cust2@example.com", "Customer@123");

        // 1. Admin creates Manager, Vehicle, Driver, and Service Areas
        mockMvc.perform(post("/api/admin/managers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Ops Manager One",
                                "email", "wf.mgr@logitrack.com",
                                "phone", "+91-9111100010",
                                "password", "Manager@123"
                        ))))
                .andExpect(status().isCreated());

        MvcResult vehicleRes = mockMvc.perform(post("/api/admin/vehicles")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "registrationNumber", "UP16WF9001",
                                "vehicleType", "VAN",
                                "capacity", 850.0,
                                "model", "Maruti Eeco Cargo",
                                "vehicleStatus", "AVAILABLE"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long vehicleId = objectMapper.readTree(vehicleRes.getResponse().getContentAsString()).get("vehicleId").asLong();

        MvcResult driverRes = mockMvc.perform(post("/api/admin/drivers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "David Workflow Driver",
                                "email", "wf.driver@logitrack.com",
                                "phone", "+91-9111100020",
                                "password", "Driver@123",
                                "licenseNumber", "DL-WF-20260001",
                                "licenseExpiry", LocalDate.now().plusYears(4).toString(),
                                "emergencyContact", "+91-9111199999",
                                "vehicleId", vehicleId,
                                "verificationStatus", "VERIFIED"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long driverId = objectMapper.readTree(driverRes.getResponse().getContentAsString()).get("driverId").asLong();

        mockMvc.perform(post("/api/admin/service-areas")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "areaName", "Sector 62 Hub", "city", "Noida", "state", "UP", "postalCode", "201309", "isActive", true
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/admin/service-areas")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "areaName", "Sector 18 Market", "city", "Noida", "state", "UP", "postalCode", "201301", "isActive", true
                        ))))
                .andExpect(status().isCreated());

        String managerToken = login("wf.mgr@logitrack.com", "Manager@123");
        String driverToken = login("wf.driver@logitrack.com", "Driver@123");

        // 2. Customer 1 adds Pickup & Delivery addresses, calculates Quote, and books Shipment
        long pickupAddrId = createCustomerAddress(cust1Token, "Origin Home", "C-14 Sector 62", "201309", 28.627981, 77.364856);
        long dropAddrId = createCustomerAddress(cust1Token, "Drop Office", "H-28 Sector 18", "201301", 28.570784, 77.326075);

        mockMvc.perform(post("/api/customer/shipments/quote")
                        .header("Authorization", "Bearer " + cust1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "pickupAddressId", pickupAddrId,
                                "deliveryAddressId", dropAddrId,
                                "weight", 5.5,
                                "length", 40.0,
                                "width", 30.0,
                                "height", 20.0,
                                "packageCategory", "ELECTRONICS",
                                "priority", "EXPRESS"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCost").isNumber())
                .andExpect(jsonPath("$.estimatedDurationMinutes").isNumber());

        MvcResult shipCreateRes = mockMvc.perform(post("/api/customer/shipments")
                        .header("Authorization", "Bearer " + cust1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("pickupAddressId", pickupAddrId),
                                Map.entry("deliveryAddressId", dropAddrId),
                                Map.entry("recipientName", "Rohan Receiver"),
                                Map.entry("recipientPhone", "+91-9888001122"),
                                Map.entry("packageDescription", "MacBook Workstation"),
                                Map.entry("packageCategory", "ELECTRONICS"),
                                Map.entry("weight", 5.5),
                                Map.entry("length", 40.0),
                                Map.entry("width", 30.0),
                                Map.entry("height", 20.0),
                                Map.entry("priority", "EXPRESS"),
                                Map.entry("paymentMethod", "UPI")
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.shipmentStatus").value("PENDING"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"))
                .andReturn();

        JsonNode shipJson = objectMapper.readTree(shipCreateRes.getResponse().getContentAsString());
        long shipmentId = shipJson.get("shipmentId").asLong();
        String trackingNumber = shipJson.get("trackingNumber").asText();

        // Ownership check: Customer 2 MUST receive 403 Forbidden on Customer 1's shipment
        mockMvc.perform(get("/api/customer/shipments/" + shipmentId)
                        .header("Authorization", "Bearer " + cust2Token))
                .andExpect(status().isForbidden());

        // Customer 1 downloads PDF receipt
        byte[] receiptBytes = mockMvc.perform(get("/api/customer/shipments/" + shipmentId + "/receipt")
                        .header("Authorization", "Bearer " + cust1Token))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(receiptBytes, 0, 8, StandardCharsets.US_ASCII)).startsWith("%PDF-1.4");

        // 3. Driver goes Online & streams initial GPS; Manager verifies, gets AI recommendation, assigns, & optimizes route
        mockMvc.perform(patch("/api/driver/availability")
                        .header("Authorization", "Bearer " + driverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("isOnline", true, "availability", "AVAILABLE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isOnline").value(true));

        mockMvc.perform(post("/api/driver/location")
                        .header("Authorization", "Bearer " + driverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "latitude", 28.625000, "longitude", 77.360000, "speedKmh", 25.0, "heading", 180.0
                        ))))
                .andExpect(status().isOk());

        // Invalid workflow jump PENDING -> DELIVERED rejected with 409 Conflict
        mockMvc.perform(put("/api/manager/shipments/" + shipmentId + "/status")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("newStatus", "DELIVERED"))))
                .andExpect(status().isConflict());

        // Valid transition PENDING -> VERIFIED
        mockMvc.perform(put("/api/manager/shipments/" + shipmentId + "/status")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("newStatus", "VERIFIED", "remarks", "Hub checked"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shipmentStatus").value("VERIFIED"));

        // AI Driver Recommendation returns our available verified driver
        mockMvc.perform(post("/api/ai/recommend-driver")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("shipmentId", shipmentId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations[0].driverId").value(driverId));

        // Manager assigns Driver
        MvcResult assignRes = mockMvc.perform(post("/api/manager/assignments")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId, "driverId", driverId, "vehicleId", vehicleId
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.assignmentStatus").value("PENDING"))
                .andReturn();
        long assignmentId = objectMapper.readTree(assignRes.getResponse().getContentAsString()).get("assignmentId").asLong();

        // Duplicate active assignment on same shipment -> 409 Conflict
        mockMvc.perform(post("/api/manager/assignments")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId, "driverId", driverId, "vehicleId", vehicleId
                        ))))
                .andExpect(status().isConflict());

        // Manager optimizes route
        mockMvc.perform(post("/api/routes/optimize")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "driverId", driverId,
                                "routeName", "Noida Express Run",
                                "shipmentIds", List.of(shipmentId)
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stops.length()").value(2));

        // 4. Driver accepts assignment & progresses PICKED_UP -> IN_TRANSIT -> OUT_FOR_DELIVERY
        mockMvc.perform(put("/api/driver/assignments/" + assignmentId + "/accept")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentStatus").value("ACCEPTED"));

        for (String nextState : List.of("PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY")) {
            mockMvc.perform(put("/api/driver/shipments/" + shipmentId + "/status")
                            .header("Authorization", "Bearer " + driverToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("newStatus", nextState))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.shipmentStatus").value(nextState));
        }

        // Driver pushes mid-route GPS; Customer 1 verifies liveLocationActive == true
        mockMvc.perform(post("/api/driver/location")
                        .header("Authorization", "Bearer " + driverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "latitude", 28.585000, "longitude", 77.335000, "speedKmh", 32.0
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/customer/tracking/" + trackingNumber)
                        .header("Authorization", "Bearer " + cust1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedDriver.liveLocationActive").value(true))
                .andExpect(jsonPath("$.assignedDriver.liveLatitude").value(28.585));

        // Extract Customer 1's 6-digit Delivery OTP from in-app notifications
        MvcResult notifRes = mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + cust1Token))
                .andExpect(status().isOk())
                .andReturn();
        String notifBody = notifRes.getResponse().getContentAsString();
        Matcher otpMatcher = Pattern.compile("Delivery OTP (\\d{6})").matcher(notifBody);
        assertThat(otpMatcher.find()).isTrue();
        String deliveryOtp = otpMatcher.group(1);

        // Submit Multipart Proof of Delivery with real PNG magic-byte header + OTP
        byte[] validPngHeader = new byte[]{
                (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D
        };
        MockMultipartFile proofPhoto = new MockMultipartFile(
                "proofImage", "doorstep.png", "image/png", validPngHeader);

        mockMvc.perform(multipart("/api/driver/delivery-proof")
                        .file(proofPhoto)
                        .param("shipmentId", String.valueOf(shipmentId))
                        .param("otp", deliveryOtp)
                        .param("recipientName", "Rohan Receiver")
                        .param("deliveryNotes", "Handed directly at reception")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shipmentStatus").value("DELIVERED"))
                .andExpect(jsonPath("$.deliveryProof.otpVerified").value(true))
                .andExpect(jsonPath("$.deliveryProof.proofImageUrl").isNotEmpty());

        // 5. Customer submits 5-star Review + Complaint, Manager resolves Complaint, Admin exports CSV & PDF reports
        mockMvc.perform(post("/api/customer/reviews")
                        .header("Authorization", "Bearer " + cust1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId, "rating", 5, "comments", "Excellent express delivery!"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.rating").value(5));

        MvcResult compRes = mockMvc.perform(post("/api/customer/complaints")
                        .header("Authorization", "Bearer " + cust1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId,
                                "complaintType", "BILLING",
                                "description", "Please attach GST number on invoice copy."
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long complaintId = objectMapper.readTree(compRes.getResponse().getContentAsString()).get("complaintId").asLong();

        mockMvc.perform(put("/api/manager/complaints/" + complaintId)
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "complaintStatus", "RESOLVED",
                                "resolution", "Updated GST invoice sent to registered email."
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.complaintStatus").value("RESOLVED"));

        // Verify Public Tracking timeline has full history and Admin CSV/PDF report exports succeed
        mockMvc.perform(get("/api/tracking/" + trackingNumber))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shipmentStatus").value("DELIVERED"))
                .andExpect(jsonPath("$.timeline.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(7)));

        mockMvc.perform(get("/api/admin/dashboard")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveredShipments").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        mockMvc.perform(get("/api/admin/reports/export?period=MONTHLY&format=CSV")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", org.hamcrest.Matchers.containsString("text/csv")));

        byte[] reportPdf = mockMvc.perform(get("/api/admin/reports/export?period=MONTHLY&format=PDF")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(reportPdf, 0, 8, StandardCharsets.US_ASCII)).startsWith("%PDF-1.4");
    }

    private String login(String identifier, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", identifier, "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private long createCustomerAddress(String token, String label, String line, String pin, double lat, double lng) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/customer/addresses")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "label", label,
                                "addressLine", line,
                                "city", "Noida",
                                "state", "Uttar Pradesh",
                                "postalCode", pin,
                                "country", "India",
                                "latitude", lat,
                                "longitude", lng,
                                "addressType", "WORK",
                                "isDefault", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("addressId").asLong();
    }
}
