package com.logitrack.customer;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.entity.Address;
import com.logitrack.entity.User;
import com.logitrack.entity.enums.Role;
import com.logitrack.repository.AddressRepository;
import com.logitrack.repository.UserRepository;
import com.logitrack.service.GeolocationService;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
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

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.closeTo;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Integration tests for GPS location, India 6-digit PIN auto-fill, structured pickup / destination
 * addresses and customer live delivery tracking.
 *
 * External providers (Zippopotam India, India Post, Nominatim/OpenStreetMap) are replaced with an
 * embedded HTTP server so the tests are deterministic and never depend on the internet.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CustomerGpsPincodeAndTrackingIntegrationTest {

    private static final String ZIP_PREFIX = "/zip";
    private static final String INDIA_POST_PREFIX = "/indiapost";
    private static final String NOMINATIM_PREFIX = "/nominatim";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private AddressRepository addressRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private GeolocationService geolocationService;

    private HttpServer geoServer;

    @BeforeEach
    void setUp() throws IOException {
        ensureUser("GPS Admin", "gps.admin@logitrack.com", "+91-9222200001", "Admin@123", Role.ADMIN);
        ensureUser("GPS Customer A", "gps.custa@example.com", "+91-9222200002", "Customer@123", Role.CUSTOMER);
        ensureUser("GPS Customer B", "gps.custb@example.com", "+91-9222200003", "Customer@123", Role.CUSTOMER);

        geoServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        geoServer.createContext("/", this::handleGeoRequest);
        geoServer.start();
        String base = "http://127.0.0.1:" + geoServer.getAddress().getPort();
        geolocationService.configureEndpointsForTest(base + ZIP_PREFIX, base + INDIA_POST_PREFIX, base + NOMINATIM_PREFIX);
    }

    @AfterEach
    void tearDown() {
        geolocationService.configureEndpointsForTest(
                "https://api.zippopotam.us/IN",
                "https://api.postalpincode.in/pincode",
                "https://nominatim.openstreetmap.org"
        );
        if (geoServer != null) {
            geoServer.stop(0);
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Scenarios 4, 5, 6 — India PIN code lookup
    // ---------------------------------------------------------------------------------------------

    @Test
    @DisplayName("Scenario 4: valid 6-digit PIN auto-populates locality, city, district, state and coordinates")
    void validPincodeAutoPopulatesFields() throws Exception {
        String token = login("gps.custa@example.com", "Customer@123");

        mockMvc.perform(get("/api/customer/geo/pincode/560034").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pincode").value("560034"))
                .andExpect(jsonPath("$.city").value("Bengaluru"))
                .andExpect(jsonPath("$.district").value("Bangalore Urban"))
                .andExpect(jsonPath("$.state").value("Karnataka"))
                .andExpect(jsonPath("$.country").value("India"))
                .andExpect(jsonPath("$.multiplePostOffices").value(false))
                .andExpect(jsonPath("$.postOffices[0].name").value("Koramangala"))
                .andExpect(jsonPath("$.postOffices[0].locality").value("Koramangala"))
                .andExpect(jsonPath("$.defaultLatitude").value(closeTo(12.9345, 0.0001)))
                .andExpect(jsonPath("$.defaultLongitude").value(closeTo(77.6266, 0.0001)));
    }

    @Test
    @DisplayName("Scenario 5: invalid PIN format returns 400; non-existent 6-digit PIN returns 404")
    void invalidAndUnknownPincodesAreRejected() throws Exception {
        String token = login("gps.custa@example.com", "Customer@123");

        for (String bad : List.of("12345", "012345", "56003A", "1234567")) {
            mockMvc.perform(get("/api/customer/geo/pincode/" + bad).header("Authorization", "Bearer " + token))
                    .andExpect(status().isBadRequest());
        }

        mockMvc.perform(get("/api/customer/geo/pincode/999999").header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value(containsString("999999")));
    }

    @Test
    @DisplayName("Scenario 6: PIN shared by multiple post offices returns every office for customer selection")
    void pincodeWithMultiplePostOfficesReturnsAllOptions() throws Exception {
        String token = login("gps.custa@example.com", "Customer@123");

        mockMvc.perform(get("/api/customer/geo/pincode/110001").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.multiplePostOffices").value(true))
                .andExpect(jsonPath("$.postOffices.length()").value(3))
                .andExpect(jsonPath("$.postOffices[0].name").value("Janpath"))
                .andExpect(jsonPath("$.postOffices[1].name").value("Connaught Place"))
                .andExpect(jsonPath("$.postOffices[2].name").value("Sansad Marg"))
                .andExpect(jsonPath("$.state").value("Delhi"));
    }

    // ---------------------------------------------------------------------------------------------
    // Scenarios 1 / 8 — reverse geocoding of GPS / dragged marker coordinates
    // ---------------------------------------------------------------------------------------------

    @Test
    @DisplayName("Scenario 1/8: GPS or dragged-marker coordinates are reverse geocoded server-side into a readable address")
    void reverseGeocodeReturnsStructuredAddress() throws Exception {
        String token = login("gps.custa@example.com", "Customer@123");

        mockMvc.perform(get("/api/customer/geo/reverse")
                        .param("lat", "28.6315")
                        .param("lng", "77.2167")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.streetName").value("Janpath"))
                .andExpect(jsonPath("$.locality").value("Connaught Place"))
                .andExpect(jsonPath("$.city").value("New Delhi"))
                .andExpect(jsonPath("$.state").value("Delhi"))
                .andExpect(jsonPath("$.pincode").value("110001"))
                .andExpect(jsonPath("$.formattedAddress").value(containsString("Connaught Place")))
                .andExpect(jsonPath("$.latitude").value(closeTo(28.6315, 0.0001)));

        // Out-of-range coordinates are rejected
        mockMvc.perform(get("/api/customer/geo/reverse")
                        .param("lat", "128.0")
                        .param("lng", "77.2")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    // ---------------------------------------------------------------------------------------------
    // Scenarios 7, 9 — manual destination entry, validation and separate persistence
    // ---------------------------------------------------------------------------------------------

    @Test
    @DisplayName("Scenario 7/9: pickup and destination saved separately; destination auto-geocoded and PIN/state validated")
    void pickupAndDestinationSavedSeparatelyWithValidation() throws Exception {
        String token = login("gps.custa@example.com", "Customer@123");

        long pickupId = savePickup(token);
        long destinationId = saveDestination(token, "Karnataka");

        assertThat(pickupId).isNotEqualTo(destinationId);

        Address pickup = addressRepository.findById(pickupId).orElseThrow();
        assertThat(pickup.getPostalCode()).isEqualTo("560034");
        assertThat(pickup.getHouseNumber()).isEqualTo("Flat 402, Prestige Residency");
        assertThat(pickup.getLatitude().doubleValue()).isCloseTo(12.9345, org.assertj.core.data.Offset.offset(0.0001));
        assertThat(pickup.getLongitude().doubleValue()).isCloseTo(77.6266, org.assertj.core.data.Offset.offset(0.0001));

        Address destination = addressRepository.findById(destinationId).orElseThrow();
        assertThat(destination.getRecipientName()).isEqualTo("Ananya Rao");
        assertThat(destination.getRecipientPhone()).isEqualTo("+919845012345");
        assertThat(destination.getStreetName()).isEqualTo("MG Road");
        assertThat(destination.getLandmark()).isEqualTo("Opp. Trinity Metro");
        assertThat(destination.getDistrict()).isEqualTo("Bangalore Urban");
        assertThat(destination.getState()).isEqualTo("Karnataka");
        assertThat(destination.getPostalCode()).isEqualTo("560001");
        assertThat(destination.getIsDefault()).isFalse();
        // Customer never typed coordinates — they were forward geocoded on the server
        assertThat(destination.getLatitude().doubleValue()).isCloseTo(12.9756, org.assertj.core.data.Offset.offset(0.0001));
        assertThat(destination.getLongitude().doubleValue()).isCloseTo(77.6060, org.assertj.core.data.Offset.offset(0.0001));
        assertThat(destination.getAddressLine()).contains("MG Road").contains("Near Opp. Trinity Metro");

        // PIN 560001 belongs to Karnataka — claiming Delhi must be rejected before saving
        long before = addressRepository.count();
        mockMvc.perform(post("/api/customer/addresses/destination")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(destinationPayload("Delhi"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("inconsistent")));
        assertThat(addressRepository.count()).isEqualTo(before);

        // Destination without recipient details is rejected
        Map<String, Object> noRecipient = new HashMap<>(destinationPayload("Karnataka"));
        noRecipient.remove("recipientName");
        mockMvc.perform(post("/api/customer/addresses/destination")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(noRecipient)))
                .andExpect(status().isBadRequest());

        // Address autocomplete returns suggestions with coordinates
        mockMvc.perform(get("/api/customer/geo/autocomplete")
                        .param("q", "MG Road Bengaluru")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].streetName").value("MG Road"))
                .andExpect(jsonPath("$[0].pincode").value("560001"))
                .andExpect(jsonPath("$[0].latitude").value(closeTo(12.9756, 0.0001)));
    }

    // ---------------------------------------------------------------------------------------------
    // Scenarios 10, 11, 12 — driver live location, customer authorization, tracking stop
    // ---------------------------------------------------------------------------------------------

    @Test
    @DisplayName("Scenario 10/11/12: driver GPS updates are visible only to the owning customer and stop after delivery")
    void liveTrackingVisibleToOwnerOnlyAndStopsAfterDelivery() throws Exception {
        String adminToken = login("gps.admin@logitrack.com", "Admin@123");
        String custAToken = login("gps.custa@example.com", "Customer@123");
        String custBToken = login("gps.custb@example.com", "Customer@123");

        mockMvc.perform(post("/api/admin/managers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "GPS Ops Manager",
                                "email", "gps.mgr@logitrack.com",
                                "phone", "+91-9222200010",
                                "password", "Manager@123"
                        ))))
                .andExpect(status().isCreated());

        MvcResult vehicleRes = mockMvc.perform(post("/api/admin/vehicles")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "registrationNumber", "KA01GP4321",
                                "vehicleType", "BIKE",
                                "capacity", 40.0,
                                "model", "TVS XL100 Cargo",
                                "vehicleStatus", "AVAILABLE"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long vehicleId = readJson(vehicleRes).get("vehicleId").asLong();

        MvcResult driverRes = mockMvc.perform(post("/api/admin/drivers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Ravi GPS Driver",
                                "email", "gps.driver@logitrack.com",
                                "phone", "+91-9222200020",
                                "password", "Driver@123",
                                "licenseNumber", "KA-GPS-20260001",
                                "licenseExpiry", LocalDate.now().plusYears(3).toString(),
                                "emergencyContact", "+91-9222299999",
                                "vehicleId", vehicleId,
                                "verificationStatus", "VERIFIED"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long driverId = readJson(driverRes).get("driverId").asLong();

        String managerToken = login("gps.mgr@logitrack.com", "Manager@123");
        String driverToken = login("gps.driver@logitrack.com", "Driver@123");

        long pickupId = savePickup(custAToken);
        long destinationId = saveDestination(custAToken, "Karnataka");

        MvcResult shipRes = mockMvc.perform(post("/api/customer/shipments")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("pickupAddressId", pickupId),
                                Map.entry("deliveryAddressId", destinationId),
                                Map.entry("recipientName", "Ananya Rao"),
                                Map.entry("recipientPhone", "+91-9845012345"),
                                Map.entry("packageDescription", "Documents folder"),
                                Map.entry("packageCategory", "DOCUMENTS"),
                                Map.entry("weight", 1.0),
                                Map.entry("length", 30.0),
                                Map.entry("width", 22.0),
                                Map.entry("height", 3.0),
                                Map.entry("priority", "STANDARD"),
                                Map.entry("paymentMethod", "UPI")
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode shipJson = readJson(shipRes);
        long shipmentId = shipJson.get("shipmentId").asLong();
        String trackingNumber = shipJson.get("trackingNumber").asText();

        // Before dispatch: tracking is not active and no driver coordinates are exposed
        mockMvc.perform(get("/api/customer/shipments/" + shipmentId + "/live-tracking")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liveTrackingActive").value(false))
                .andExpect(jsonPath("$.driverLatitude").value(nullValue()))
                .andExpect(jsonPath("$.destinationLatitude").value(closeTo(12.9756, 0.0001)));

        mockMvc.perform(patch("/api/driver/availability")
                        .header("Authorization", "Bearer " + driverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("isOnline", true, "availability", "AVAILABLE"))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/manager/shipments/" + shipmentId + "/status")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("newStatus", "VERIFIED", "remarks", "Docs verified"))))
                .andExpect(status().isOk());

        MvcResult assignRes = mockMvc.perform(post("/api/manager/assignments")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "shipmentId", shipmentId, "driverId", driverId, "vehicleId", vehicleId
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long assignmentId = readJson(assignRes).get("assignmentId").asLong();

        mockMvc.perform(put("/api/driver/assignments/" + assignmentId + "/accept")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isOk());

        for (String next : List.of("PICKED_UP", "IN_TRANSIT")) {
            mockMvc.perform(put("/api/driver/shipments/" + shipmentId + "/status")
                            .header("Authorization", "Bearer " + driverToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("newStatus", next))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.shipmentStatus").value(next));
        }

        // Scenario 10: driver sends a validated GPS update
        mockMvc.perform(post("/api/driver/location")
                        .header("Authorization", "Bearer " + driverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "latitude", 12.955000, "longitude", 77.615000, "speedKmh", 28.0, "heading", 10.0
                        ))))
                .andExpect(status().isOk());

        // Invalid driver coordinates are rejected
        mockMvc.perform(post("/api/driver/location")
                        .header("Authorization", "Bearer " + driverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("latitude", 95.0, "longitude", 77.6))))
                .andExpect(status().isBadRequest());

        // Scenario 10: owning customer sees the driver's latest location with a timestamp
        mockMvc.perform(get("/api/customer/shipments/" + shipmentId + "/live-tracking")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trackingNumber").value(trackingNumber))
                .andExpect(jsonPath("$.liveTrackingActive").value(true))
                .andExpect(jsonPath("$.driverLatitude").value(closeTo(12.955, 0.0001)))
                .andExpect(jsonPath("$.driverLongitude").value(closeTo(77.615, 0.0001)))
                .andExpect(jsonPath("$.driverLocationUpdatedAt").isNotEmpty())
                .andExpect(jsonPath("$.remainingDistanceKm").isNumber())
                .andExpect(jsonPath("$.pickupLatitude").value(closeTo(12.9345, 0.0001)))
                .andExpect(jsonPath("$.destinationLongitude").value(closeTo(77.6060, 0.0001)));

        mockMvc.perform(get("/api/customer/tracking/" + trackingNumber)
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedDriver.liveLocationActive").value(true));

        // Scenario 11: an unrelated customer is denied
        mockMvc.perform(get("/api/customer/shipments/" + shipmentId + "/live-tracking")
                        .header("Authorization", "Bearer " + custBToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/customer/tracking/" + trackingNumber)
                        .header("Authorization", "Bearer " + custBToken))
                .andExpect(status().isForbidden());

        // Public tracking never exposes driver coordinates
        String publicBody = mockMvc.perform(get("/api/tracking/" + trackingNumber))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(publicBody).doesNotContain("12.955").doesNotContain("liveLatitude").doesNotContain("driverLatitude");

        // Scenario 12: complete the delivery
        mockMvc.perform(put("/api/driver/shipments/" + shipmentId + "/status")
                        .header("Authorization", "Bearer " + driverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("newStatus", "OUT_FOR_DELIVERY"))))
                .andExpect(status().isOk());

        String notifBody = mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Matcher otp = Pattern.compile("Delivery OTP (\\d{6})").matcher(notifBody);
        assertThat(otp.find()).isTrue();

        MockMultipartFile proof = new MockMultipartFile("proofImage", "door.png", "image/png", new byte[]{
                (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D
        });
        mockMvc.perform(multipart("/api/driver/delivery-proof")
                        .file(proof)
                        .param("shipmentId", String.valueOf(shipmentId))
                        .param("otp", otp.group(1))
                        .param("recipientName", "Ananya Rao")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shipmentStatus").value("DELIVERED"));

        // Driver keeps sending GPS after delivery — it must not reappear for the customer
        mockMvc.perform(post("/api/driver/location")
                        .header("Authorization", "Bearer " + driverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("latitude", 12.9760, "longitude", 77.6062))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/customer/shipments/" + shipmentId + "/live-tracking")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shipmentStatus").value("DELIVERED"))
                .andExpect(jsonPath("$.liveTrackingActive").value(false))
                .andExpect(jsonPath("$.driverLatitude").value(nullValue()))
                .andExpect(jsonPath("$.driverLongitude").value(nullValue()))
                .andExpect(jsonPath("$.driverLocationUpdatedAt").value(nullValue()))
                .andExpect(jsonPath("$.trackingStoppedReason").value(containsString("live driver location sharing has ended")));
    }

    // ---------------------------------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------------------------------

    private long savePickup(String token) throws Exception {
        // Coordinates come from the browser Geolocation API after the customer clicks "Use My Current Location"
        MvcResult res = mockMvc.perform(post("/api/customer/addresses/pickup")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("label", "My Pickup Location"),
                                Map.entry("houseNumber", "Flat 402, Prestige Residency"),
                                Map.entry("streetName", "80 Feet Road"),
                                Map.entry("locality", "Koramangala"),
                                Map.entry("city", "Bengaluru"),
                                Map.entry("district", "Bangalore Urban"),
                                Map.entry("state", "Karnataka"),
                                Map.entry("postalCode", "560034"),
                                Map.entry("country", "India"),
                                Map.entry("latitude", 12.9345),
                                Map.entry("longitude", 77.6266)
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.postalCode").value("560034"))
                .andReturn();
        return readJson(res).get("addressId").asLong();
    }

    private long saveDestination(String token, String state) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/customer/addresses/destination")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(destinationPayload(state))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.recipientName").value("Ananya Rao"))
                .andExpect(jsonPath("$.latitude").isNumber())
                .andReturn();
        return readJson(res).get("addressId").asLong();
    }

    private Map<String, Object> destinationPayload(String state) {
        // Note: no latitude / longitude — the server geocodes the manually entered address
        return Map.ofEntries(
                Map.entry("recipientName", "Ananya Rao"),
                Map.entry("recipientPhone", "9845012345"),
                Map.entry("countryCode", "+91"),
                Map.entry("houseNumber", "12, Brigade Towers"),
                Map.entry("streetName", "MG Road"),
                Map.entry("locality", "Ashok Nagar"),
                Map.entry("landmark", "Opp. Trinity Metro"),
                Map.entry("city", "Bengaluru"),
                Map.entry("district", "Bangalore Urban"),
                Map.entry("state", state),
                Map.entry("postalCode", "560001"),
                Map.entry("country", "India")
        );
    }

    private JsonNode readJson(MvcResult res) throws Exception {
        return objectMapper.readTree(res.getResponse().getContentAsString());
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

    private String login(String identifier, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("identifier", identifier, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return readJson(res).get("accessToken").asText();
    }

    // ---------------------------------------------------------------------------------------------
    // Embedded mock of Zippopotam India, India Post and Nominatim
    // ---------------------------------------------------------------------------------------------

    private void handleGeoRequest(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        Map<String, String> q = parseQuery(ex.getRequestURI().getRawQuery());
        try {
            if (path.startsWith(ZIP_PREFIX + "/")) {
                String pin = path.substring(ZIP_PREFIX.length() + 1);
                String body = switch (pin) {
                    case "560034" -> zip(pin, "Karnataka", place("Koramangala", "12.9345", "77.6266"));
                    case "560001" -> zip(pin, "Karnataka", place("Bangalore G.P.O.", "12.9762", "77.6033"));
                    case "110001" -> zip(pin, "New Delhi",
                            place("Janpath", "28.6250", "77.2190") + ","
                                    + place("Connaught Place", "28.6315", "77.2167") + ","
                                    + place("Sansad Marg", "28.6210", "77.2100"));
                    default -> null;
                };
                if (body == null) respond(ex, 404, "{}");
                else respond(ex, 200, body);
            } else if (path.startsWith(INDIA_POST_PREFIX + "/")) {
                respond(ex, 200, "[{\"Message\":\"No records found\",\"Status\":\"Error\",\"PostOffice\":null}]");
            } else if (path.equals(NOMINATIM_PREFIX + "/reverse")) {
                respond(ex, 200, """
                        {"display_name":"Janpath, Connaught Place, New Delhi, Delhi, 110001, India",
                         "address":{"road":"Janpath","suburb":"Connaught Place","city":"New Delhi",
                                    "state_district":"New Delhi","state":"Delhi","postcode":"110001","country":"India"}}
                        """);
            } else if (path.equals(NOMINATIM_PREFIX + "/search")) {
                if (q.containsKey("postalcode")) {
                    respond(ex, 200, switch (q.get("postalcode")) {
                        case "560034" -> "[" + nominatim("12.9345", "77.6266", "Koramangala", "Bengaluru", "Bangalore Urban", "Karnataka", "560034", null) + "]";
                        case "560001" -> "[" + nominatim("12.9762", "77.6033", "Ashok Nagar", "Bengaluru", "Bangalore Urban", "Karnataka", "560001", null) + "]";
                        case "110001" -> "[" + nominatim("28.6315", "77.2167", "Connaught Place", "New Delhi", "New Delhi", "Delhi", "110001", null) + "]";
                        default -> "[]";
                    });
                } else {
                    String text = q.getOrDefault("q", "").toLowerCase();
                    if (text.contains("mg road") || text.contains("560001")) {
                        respond(ex, 200, "[" + nominatim("12.9756", "77.6060", "Ashok Nagar", "Bengaluru", "Bangalore Urban", "Karnataka", "560001", "MG Road") + "]");
                    } else if (text.contains("koramangala") || text.contains("560034")) {
                        respond(ex, 200, "[" + nominatim("12.9351", "77.6245", "Koramangala", "Bengaluru", "Bangalore Urban", "Karnataka", "560034", "80 Feet Road") + "]");
                    } else {
                        respond(ex, 200, "[]");
                    }
                }
            } else {
                respond(ex, 404, "{}");
            }
        } catch (Exception e) {
            respond(ex, 500, "{}");
        }
    }

    private static String zip(String pin, String state, String places) {
        return "{\"post code\":\"" + pin + "\",\"country\":\"India\",\"places\":[" + places.replace("STATE", state) + "]}";
    }

    private static String place(String name, String lat, String lng) {
        return "{\"place name\":\"" + name + "\",\"state\":\"STATE\",\"latitude\":\"" + lat + "\",\"longitude\":\"" + lng + "\"}";
    }

    private static String nominatim(String lat, String lon, String suburb, String city, String district,
                                    String state, String pin, String road) {
        String roadJson = road != null ? "\"road\":\"" + road + "\"," : "";
        return "{\"lat\":\"" + lat + "\",\"lon\":\"" + lon + "\",\"display_name\":\""
                + (road != null ? road + ", " : "") + suburb + ", " + city + ", " + state + ", " + pin + ", India\","
                + "\"address\":{" + roadJson + "\"suburb\":\"" + suburb + "\",\"city\":\"" + city + "\","
                + "\"state_district\":\"" + district + "\",\"state\":\"" + state + "\",\"postcode\":\"" + pin + "\",\"country\":\"India\"}}";
    }

    private static Map<String, String> parseQuery(String raw) {
        Map<String, String> map = new HashMap<>();
        if (raw == null || raw.isBlank()) return map;
        for (String pair : raw.split("&")) {
            int i = pair.indexOf('=');
            if (i > 0) {
                map.put(URLDecoder.decode(pair.substring(0, i), StandardCharsets.UTF_8),
                        URLDecoder.decode(pair.substring(i + 1), StandardCharsets.UTF_8));
            }
        }
        return map;
    }

    private static void respond(HttpExchange ex, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json; charset=utf-8");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }
}
