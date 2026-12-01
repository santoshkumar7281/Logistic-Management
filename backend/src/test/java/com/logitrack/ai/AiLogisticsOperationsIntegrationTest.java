package com.logitrack.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.entity.User;
import com.logitrack.entity.enums.Role;
import com.logitrack.repository.ServiceAreaRepository;
import com.logitrack.repository.UserRepository;
import com.logitrack.repository.VehicleRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AiLogisticsOperationsIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private VehicleRepository vehicleRepository;

    @Autowired
    private ServiceAreaRepository serviceAreaRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void seedActors() {
        ensureUser("AI Ops Admin", "aiops.admin@logitrack.com", "+919822200001", "Admin@123", Role.ADMIN);
        ensureUser("AI Ops Manager", "aiops.mgr@logitrack.com", "+919822200002", "Manager@123", Role.MANAGER);
        ensureUser("AI Ops Customer", "aiops.cust@example.com", "+919822200003", "Customer@123", Role.CUSTOMER);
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

    @Test
    @DisplayName("End-to-end AI Risk Prediction, Simulated GPS Tracking, Manager Approve/Reject Dispatch Recommendations & Operations Dashboard")
    void aiRiskSimulatedGpsDispatchApprovalsAndOperationsDashboard() throws Exception {
        String adminToken = login("aiops.admin@logitrack.com", "Admin@123");
        String mgrToken = login("aiops.mgr@logitrack.com", "Manager@123");
        String custToken = login("aiops.cust@example.com", "Customer@123");

        if (serviceAreaRepository.findAll().stream().noneMatch(sa -> "110001".equals(sa.getPostalCode()))) {
            mockMvc.perform(post("/api/admin/service-areas")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "areaName", "Connaught Place", "city", "New Delhi", "state", "Delhi", "postalCode", "110001", "isActive", true
                            ))))
                    .andExpect(status().isCreated());
        }
        if (serviceAreaRepository.findAll().stream().noneMatch(sa -> "122002".equals(sa.getPostalCode()))) {
            mockMvc.perform(post("/api/admin/service-areas")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "areaName", "Cyber City", "city", "Gurugram", "state", "Haryana", "postalCode", "122002", "isActive", true
                            ))))
                    .andExpect(status().isCreated());
        }

        // Register fleet vehicle + verified driver
        long vehicleId;
        if (vehicleRepository.findAll().stream().noneMatch(v -> "DL09AI8801".equals(v.getRegistrationNumber()))) {
            MvcResult vRes = mockMvc.perform(post("/api/admin/vehicles")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "registrationNumber", "DL09AI8801",
                                    "vehicleType", "VAN",
                                    "capacity", 750.0,
                                    "model", "Tata Intra V30",
                                    "vehicleStatus", "AVAILABLE"
                            ))))
                    .andExpect(status().isCreated())
                    .andReturn();
            vehicleId = objectMapper.readTree(vRes.getResponse().getContentAsString()).get("vehicleId").asLong();
        } else {
            vehicleId = vehicleRepository.findAll().stream()
                    .filter(v -> "DL09AI8801".equals(v.getRegistrationNumber()))
                    .findFirst().orElseThrow().getVehicleId();
        }

        if (!userRepository.existsByEmailIgnoreCase("aiops.driver@logitrack.com")) {
            mockMvc.perform(post("/api/admin/drivers")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "fullName", "Karan AI Driver",
                                    "email", "aiops.driver@logitrack.com",
                                    "phone", "+919822200099",
                                    "password", "Driver@123",
                                    "licenseNumber", "DL-AI-20268801",
                                    "licenseExpiry", LocalDate.now().plusYears(4).toString(),
                                    "emergencyContact", "+919822299999",
                                    "vehicleId", vehicleId,
                                    "verificationStatus", "VERIFIED"
                            ))))
                    .andExpect(status().isCreated());
        }
        String drvToken = login("aiops.driver@logitrack.com", "Driver@123");

        // Put driver Online & Available
        mockMvc.perform(patch("/api/driver/availability")
                        .header("Authorization", "Bearer " + drvToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"isOnline\":true,\"availability\":\"AVAILABLE\"}"))
                .andExpect(status().isOk());

        // Customer creates Pickup & Drop addresses and books SAME_DAY shipment
        MvcResult a1 = mockMvc.perform(post("/api/customer/addresses")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "label", "CP Hub", "addressLine", "Block A CP", "city", "New Delhi", "state", "Delhi",
                                "postalCode", "110001", "country", "India", "latitude", 28.6315, "longitude", 77.2167,
                                "addressType", "WORK", "isDefault", true
                        ))))
                .andExpect(status().isCreated()).andReturn();
        long pickId = objectMapper.readTree(a1.getResponse().getContentAsString()).get("addressId").asLong();

        MvcResult a2 = mockMvc.perform(post("/api/customer/addresses")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "label", "Cyber Tower", "addressLine", "Tower 8B", "city", "Gurugram", "state", "Haryana",
                                "postalCode", "122002", "country", "India", "latitude", 28.4950, "longitude", 77.0895,
                                "addressType", "WORK", "isDefault", false
                        ))))
                .andExpect(status().isCreated()).andReturn();
        long dropId = objectMapper.readTree(a2.getResponse().getContentAsString()).get("addressId").asLong();

        MvcResult shipRes = mockMvc.perform(post("/api/customer/shipments")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("pickupAddressId", pickId),
                                Map.entry("deliveryAddressId", dropId),
                                Map.entry("recipientName", "Neha Verma"),
                                Map.entry("recipientPhone", "+919811223344"),
                                Map.entry("packageDescription", "Server Rack Blade"),
                                Map.entry("packageCategory", "ELECTRONICS"),
                                Map.entry("weight", 18.0),
                                Map.entry("length", 50.0),
                                Map.entry("width", 40.0),
                                Map.entry("height", 25.0),
                                Map.entry("priority", "SAME_DAY"),
                                Map.entry("paymentMethod", "COD")
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long shipmentId = objectMapper.readTree(shipRes.getResponse().getContentAsString()).get("shipmentId").asLong();

        // 1. Verify Feature B: AI Risk Evaluation & Risk Overview
        mockMvc.perform(post("/api/ai/shipments/" + shipmentId + "/evaluate-risk")
                        .header("Authorization", "Bearer " + mgrToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.riskLevel").isNotEmpty())
                .andExpect(jsonPath("$.riskScore").isNumber());

        mockMvc.perform(get("/api/ai/shipments/risk-overview")
                        .header("Authorization", "Bearer " + mgrToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].riskLevel").isNotEmpty());

        // 2. Verify Feature C: Generate AI Recommendation -> Reject (no auto-assign) -> Re-generate -> Approve
        MvcResult gen1 = mockMvc.perform(post("/api/manager/recommendations/generate")
                        .header("Authorization", "Bearer " + mgrToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode recs1 = objectMapper.readTree(gen1.getResponse().getContentAsString());
        assertThat(recs1.size()).isGreaterThanOrEqualTo(1);

        long recForShipment = -1;
        for (JsonNode n : recs1) {
            if (n.get("shipmentId").asLong() == shipmentId) {
                recForShipment = n.get("recommendationId").asLong();
                break;
            }
        }
        assertThat(recForShipment).isPositive();

        // Reject first: shipment MUST still remain PENDING (never auto-assigned!)
        mockMvc.perform(post("/api/manager/recommendations/" + recForShipment + "/reject")
                        .header("Authorization", "Bearer " + mgrToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"remarks\":\"Hold dispatch for 5 minutes\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendationStatus").value("REJECTED"));

        mockMvc.perform(get("/api/manager/shipments/" + shipmentId)
                        .header("Authorization", "Bearer " + mgrToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shipmentStatus").value("PENDING"));

        // Generate fresh recommendation & Approve: shipment transitions to DRIVER_ASSIGNED
        MvcResult gen2 = mockMvc.perform(post("/api/manager/recommendations/generate")
                        .header("Authorization", "Bearer " + mgrToken))
                .andExpect(status().isOk())
                .andReturn();
        long approveRecId = -1;
        for (JsonNode n : objectMapper.readTree(gen2.getResponse().getContentAsString())) {
            if (n.get("shipmentId").asLong() == shipmentId) {
                approveRecId = n.get("recommendationId").asLong();
                break;
            }
        }
        assertThat(approveRecId).isPositive();

        mockMvc.perform(post("/api/manager/recommendations/" + approveRecId + "/approve")
                        .header("Authorization", "Bearer " + mgrToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"remarks\":\"Approved AI driver match\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendationStatus").value("APPROVED"));

        mockMvc.perform(get("/api/manager/shipments/" + shipmentId)
                        .header("Authorization", "Bearer " + mgrToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shipmentStatus").value("DRIVER_ASSIGNED"));

        // 3. Verify Feature A: Driver accepts, starts transit & runs Simulated GPS step (tagged SIMULATED_GPS)
        MvcResult drvTasks = mockMvc.perform(get("/api/driver/assignments?activeOnly=true")
                        .header("Authorization", "Bearer " + drvToken))
                .andExpect(status().isOk()).andReturn();
        long assignmentId = -1;
        for (JsonNode t : objectMapper.readTree(drvTasks.getResponse().getContentAsString())) {
            if (t.get("shipmentId").asLong() == shipmentId) {
                assignmentId = t.get("assignmentId").asLong();
                break;
            }
        }
        mockMvc.perform(put("/api/driver/assignments/" + assignmentId + "/accept")
                        .header("Authorization", "Bearer " + drvToken))
                .andExpect(status().isOk());
        mockMvc.perform(put("/api/driver/shipments/" + shipmentId + "/status")
                        .header("Authorization", "Bearer " + drvToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newStatus\":\"PICKED_UP\",\"remarks\":\"Picked up\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(put("/api/driver/shipments/" + shipmentId + "/status")
                        .header("Authorization", "Bearer " + drvToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newStatus\":\"IN_TRANSIT\",\"remarks\":\"On highway\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/driver/location/simulate-step")
                        .header("Authorization", "Bearer " + drvToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId,
                                "speedProfile", "CONGESTED"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.telemetrySource").value("SIMULATED_GPS"));

        mockMvc.perform(get("/api/manager/deliveries")
                        .header("Authorization", "Bearer " + mgrToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].telemetrySource").value("SIMULATED_GPS"))
                .andExpect(jsonPath("$[0].pickupLatitude").isNumber())
                .andExpect(jsonPath("$[0].deliveryLatitude").isNumber());

        // 4. Verify Feature D: Logistics Operations Dashboard KPIs & Risk/Status distributions
        mockMvc.perform(get("/api/manager/dashboard")
                        .header("Authorization", "Bearer " + mgrToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalVehicles").isNumber())
                .andExpect(jsonPath("$.availableVehicles").isNumber())
                .andExpect(jsonPath("$.fleetUtilizationPercent").isNumber())
                .andExpect(jsonPath("$.delayedShipments").isNumber())
                .andExpect(jsonPath("$.riskDistribution").isArray())
                .andExpect(jsonPath("$.statusDistribution").isArray());
    }
}
