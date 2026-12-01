package com.logitrack.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.entity.User;
import com.logitrack.entity.enums.Role;
import com.logitrack.repository.AuditLogRepository;
import com.logitrack.repository.UserRepository;
import com.logitrack.service.EmailNotificationService;
import com.logitrack.support.EmbeddedSmtpTestServer;
import org.junit.jupiter.api.AfterEach;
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

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthAndSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private EmailNotificationService emailNotificationService;

    private EmbeddedSmtpTestServer smtpServer;

    @BeforeEach
    void setUpRoles() throws Exception {
        smtpServer = new EmbeddedSmtpTestServer("logitrack.smtp@gmail.com", "abcd1234efgh5678");
        emailNotificationService.configureSmtpForTest(
                smtpServer.buildMailSender("logitrack.smtp@gmail.com", "abcd1234efgh5678"),
                "logitrack.smtp@gmail.com",
                "abcd1234efgh5678",
                true
        );

        ensureUser("Test Admin", "admin.test@logitrack.com", "+91-9000000001", "Admin@123", Role.ADMIN, true);
        ensureUser("Test Manager", "manager.test@logitrack.com", "+91-9000000002", "Manager@123", Role.MANAGER, true);
        ensureUser("Test Driver", "driver.test@logitrack.com", "+91-9000000003", "Driver@123", Role.DRIVER, true);
        ensureUser("Disabled User", "disabled.test@logitrack.com", "+91-9000000004", "Disabled@123", Role.CUSTOMER, false);
    }

    @AfterEach
    void tearDownSmtp() {
        emailNotificationService.configureSmtpForTest(null, "", "", false);
        if (smtpServer != null) {
            smtpServer.close();
        }
    }

    private void ensureUser(String name, String email, String phone, String rawPassword, Role role, boolean active) {
        if (!userRepository.existsByEmailIgnoreCase(email)) {
            User u = new User();
            u.setFullName(name);
            u.setEmail(email);
            u.setPhone(phone);
            u.setPasswordHash(passwordEncoder.encode(rawPassword));
            u.setRole(role);
            u.setIsActive(active);
            userRepository.save(u);
        }
    }

    @Test
    @DisplayName("1. Customer registration, duplicate prevention, login by email & phone, and /me profile")
    void registerLoginAndProfileFlow() throws Exception {
        Map<String, Object> regPayload = Map.of(
                "fullName", "Priya Test",
                "email", "priya.test@example.com",
                "phone", "+91-9888877777",
                "password", "SecurePass@123"
        );

        // Register Customer -> 201 Created
        MvcResult regResult = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(regPayload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.user.role").value("CUSTOMER"))
                .andReturn();

        JsonNode regJson = objectMapper.readTree(regResult.getResponse().getContentAsString());
        String accessToken = regJson.get("accessToken").asText();

        // Duplicate registration -> 409 Conflict
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(regPayload)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("CONFLICT"));

        // Login via Phone Number -> 200 OK
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", "+91-9888877777",
                                "password", "SecurePass@123"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.email").value("priya.test@example.com"));

        // Access protected /api/auth/me -> 200 OK
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Priya Test"));

        // Unauthenticated /api/auth/me -> 401 Unauthorized
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());

        // Disabled account login -> 403 Forbidden
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", "disabled.test@logitrack.com",
                                "password", "Disabled@123"
                        ))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ACCOUNT_DISABLED"));

        assertThat(auditLogRepository.count()).isGreaterThanOrEqualTo(2);
    }

    @Test
    @DisplayName("2. Refresh token rotation invalidates previously consumed refresh token")
    void refreshTokenRotationFlow() throws Exception {
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", "manager.test@logitrack.com",
                                "password", "Manager@123"
                        ))))
                .andExpect(status().isOk())
                .andReturn();

        String firstRefreshToken = objectMapper.readTree(loginRes.getResponse().getContentAsString())
                .get("refreshToken").asText();

        // First refresh -> 200 OK & returns rotated token
        MvcResult refreshRes = mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", firstRefreshToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn();

        String secondRefreshToken = objectMapper.readTree(refreshRes.getResponse().getContentAsString())
                .get("refreshToken").asText();
        assertThat(secondRefreshToken).isNotEqualTo(firstRefreshToken);

        // Replaying old rotated refresh token -> 401 Unauthorized
        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", firstRefreshToken))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("3. Real SMTP forgot-password never exposes OTP in JSON, tracks failed attempts, and resets password")
    void forgotAndResetPasswordWithOtpFlow() throws Exception {
        MvcResult forgotRes = mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "driver.test@logitrack.com"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.devOtpPreview").doesNotExist())
                .andReturn();

        String otp = smtpServer.getLatestEmail().extractOtp();
        assertThat(forgotRes.getResponse().getContentAsString()).doesNotContain(otp);

        // Wrong 6-digit OTP -> 400 Bad Request with remaining attempts decremented
        String wrongOtp = otp.equals("111111") ? "222222" : "111111";
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "driver.test@logitrack.com",
                                "otp", wrongOtp,
                                "newPassword", "NewDriver@456"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Remaining attempts: 4")));

        // Valid OTP -> 200 OK
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "driver.test@logitrack.com",
                                "otp", otp,
                                "newPassword", "NewDriver@456"
                        ))))
                .andExpect(status().isOk());

        // Login with new password -> 200 OK
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", "driver.test@logitrack.com",
                                "password", "NewDriver@456"
                        ))))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("4. Role-based route guards block cross-role access and OpenAPI specification renders")
    void roleAuthorizationAndSwaggerSpec() throws Exception {
        String managerToken = obtainToken("manager.test@logitrack.com", "Manager@123");

        // Manager attempting /api/admin/** -> 403 Forbidden (blocked by SecurityFilterChain before routing)
        mockMvc.perform(get("/api/admin/dashboard")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN"));

        // Manager attempting /api/driver/** -> 403 Forbidden
        mockMvc.perform(get("/api/driver/dashboard")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isForbidden());

        // OpenAPI v3 JSON specification -> 200 OK
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.title").value("LogiTrack – Intelligent Logistics & Delivery Optimization API"));
    }

    private String obtainToken(String identifier, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", identifier,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }
}

