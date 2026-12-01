package com.logitrack.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.entity.VerificationToken;
import com.logitrack.entity.enums.TokenType;
import com.logitrack.exception.SmsDeliveryException;
import com.logitrack.repository.VerificationTokenRepository;
import com.logitrack.service.EmailNotificationService;
import com.logitrack.service.SmsGatewayService;
import com.logitrack.support.EmbeddedSmtpTestServer;
import com.logitrack.support.EmbeddedSmtpTestServer.CapturedEmail;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MobileOtpAndCountryCodeIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private VerificationTokenRepository tokenRepository;

    @Autowired
    private EmailNotificationService emailNotificationService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private EmbeddedSmtpTestServer smtpServer;

    @BeforeEach
    void setUpSmtp() throws Exception {
        smtpServer = new EmbeddedSmtpTestServer("logitrack.mailer@gmail.com", "wxyz9876abcd5432");
        emailNotificationService.configureSmtpForTest(
                smtpServer.buildMailSender("logitrack.mailer@gmail.com", "wxyz9876abcd5432"),
                "logitrack.mailer@gmail.com",
                "wxyz9876abcd5432",
                true
        );
    }

    @AfterEach
    void tearDownSmtp() {
        emailNotificationService.configureSmtpForTest(null, "", "", false);
        if (smtpServer != null) {
            smtpServer.close();
        }
    }

    @Test
    @DisplayName("OTP Cases 1, 3, 4, 6 & 7: Real Gmail-compatible SMTP HTML OTP send, non-exposure, 60s cooldown, resend, wrong OTP, single-use verify, +91 registration, and Email OTP login")
    void realEmailOtpLifecycleNonExposureAndIndianPhoneRegistration() throws Exception {
        String gmailAddress = "aarav.kumar@gmail.com";

        // Case 1 & 7: Send OTP to Gmail address -> delivered over real SMTP with HTML LogiTrack template, NEVER exposed in JSON
        MvcResult sendRes = mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", gmailAddress,
                                "fullName", "Aarav Kumar",
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.normalizedEmail").value(gmailAddress))
                .andExpect(jsonPath("$.expiresInSeconds").value(300))
                .andExpect(jsonPath("$.resendCooldownSeconds").value(60))
                .andExpect(jsonPath("$.deliveryMode").value("LIVE_EMAIL"))
                .andExpect(jsonPath("$.provider").value("GMAIL_SMTP"))
                .andExpect(jsonPath("$.devOtpPreview").doesNotExist())
                .andReturn();

        CapturedEmail firstMail = smtpServer.getLatestEmail();
        String firstOtp = firstMail.extractOtp();
        assertThat(firstMail.subject()).contains("LogiTrack");
        assertThat(firstMail.decodedBody()).contains("LogiTrack").contains("5 minutes").contains(firstOtp);
        assertThat(sendRes.getResponse().getContentAsString()).doesNotContain(firstOtp);

        // Case 6a: Immediate resend within 60s cooldown -> 429 Too Many Requests
        mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", gmailAddress,
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.errorCode").value("OTP_COOLDOWN_ACTIVE"));

        // Case 6b: Backdate created_at past 60s cooldown and resend -> issues new OTP and revokes firstOtp
        List<VerificationToken> tokens = tokenRepository.findByTargetEmailAndTokenTypeOrderByCreatedAtDesc(
                gmailAddress, TokenType.EMAIL_OTP);
        jdbcTemplate.update(
                "UPDATE verification_tokens SET created_at = ? WHERE token_id = ?",
                Timestamp.from(Instant.now().minus(65, ChronoUnit.SECONDS)),
                tokens.get(0).getTokenId()
        );

        MvcResult resendRes = mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", gmailAddress,
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.devOtpPreview").doesNotExist())
                .andReturn();

        String activeOtp = smtpServer.getLatestEmail().extractOtp();
        assertThat(resendRes.getResponse().getContentAsString()).doesNotContain(activeOtp);

        // Case 4: Submit incorrect OTP -> 400 Bad Request with decremented remaining attempts
        String wrongOtp = activeOtp.equals("111111") ? "222222" : "111111";
        mockMvc.perform(post("/api/auth/email-otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", gmailAddress,
                                "otp", wrongOtp,
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Remaining attempts: 4")));

        // Case 3: Submit correct OTP -> verified=true & returns emailVerificationToken
        MvcResult verifyRes = mockMvc.perform(post("/api/auth/email-otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", gmailAddress,
                                "otp", activeOtp,
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.emailVerificationToken").isNotEmpty())
                .andReturn();

        String emailProof = objectMapper.readTree(verifyRes.getResponse().getContentAsString())
                .get("emailVerificationToken").asText();

        // Prevent OTP reuse: replaying already-consumed OTP -> 400 Bad Request
        mockMvc.perform(post("/api/auth/email-otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", gmailAddress,
                                "otp", activeOtp,
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("already been used")));

        // Register customer with verified Email OTP + default Indian (+91) E.164 phone normalization
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Aarav Kumar",
                                "email", gmailAddress,
                                "countryCode", "+91",
                                "phone", "+91 98765 01234",
                                "password", "Secure@1234",
                                "emailVerificationToken", emailProof
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.email").value(gmailAddress))
                .andExpect(jsonPath("$.user.emailVerified").value(true))
                .andExpect(jsonPath("$.user.phone").value("+919876501234"));

        // Direct Email OTP Login flow (after backdating last OTP past 60s cooldown)
        VerificationToken lastUsed = tokenRepository.findByTargetEmailAndTokenTypeOrderByCreatedAtDesc(
                gmailAddress, TokenType.EMAIL_OTP).get(0);
        jdbcTemplate.update(
                "UPDATE verification_tokens SET created_at = ? WHERE token_id = ?",
                Timestamp.from(Instant.now().minus(65, ChronoUnit.SECONDS)),
                lastUsed.getTokenId()
        );

        mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", gmailAddress,
                                "purpose", "LOGIN"
                        ))))
                .andExpect(status().isOk());

        String loginOtp = smtpServer.getLatestEmail().extractOtp();

        mockMvc.perform(post("/api/auth/email-otp/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", gmailAddress,
                                "otp", loginOtp
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value(gmailAddress));
    }

    @Test
    @DisplayName("OTP Cases 2 & 5: Expired 5-min OTP rejection, SMTP 535 auth failure rollback, unconfigured email/SMS honesty, and Indian phone validation")
    void expiredOtpSmtpAuthFailureAndOptionalSmsHonesty() throws Exception {
        // Case 5: Expired Email OTP (past 5-minute validity window) -> 400 Bad Request
        String expEmail = "expired.user@gmail.com";
        mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", expEmail,
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isOk());
        String expiredOtp = smtpServer.getLatestEmail().extractOtp();

        VerificationToken expToken = tokenRepository.findByTargetEmailAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(
                expEmail, TokenType.EMAIL_OTP).get(0);
        expToken.setExpiresAt(Instant.now().minus(1, ChronoUnit.MINUTES));
        tokenRepository.saveAndFlush(expToken);

        mockMvc.perform(post("/api/auth/email-otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", expEmail,
                                "otp", expiredOtp,
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("expired")));

        // Case 2a: SMTP 535 Authentication Failure -> returns 502 EMAIL_AUTH_FAILED & rolls back token so retry works immediately
        smtpServer.setRejectAuth(true);
        mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "retry.after.authfail@gmail.com",
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.errorCode").value("EMAIL_AUTH_FAILED"));

        smtpServer.setRejectAuth(false);
        mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "retry.after.authfail@gmail.com",
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isOk());

        // Case 2b: Missing Gmail credentials -> returns 503 EMAIL_NOT_CONFIGURED (never fakes delivery!)
        emailNotificationService.configureSmtpForTest(null, "", "", false);
        mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "unconfigured@gmail.com",
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.errorCode").value("EMAIL_NOT_CONFIGURED"));

        // Case 2c: Optional Mobile SMS with SMS_ENABLED=false -> returns 503 SMS_PROVIDER_NOT_CONFIGURED (never pretends SMS arrived!)
        mockMvc.perform(post("/api/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "countryCode", "+91",
                                "phone", "9876543210",
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.errorCode").value("SMS_PROVIDER_NOT_CONFIGURED"))
                .andExpect(jsonPath("$.devOtpPreview").doesNotExist());

        // Indian phone validation still rejects invalid Indian starting digits before gateway call
        mockMvc.perform(post("/api/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "countryCode", "+91",
                                "phone", "4876543210",
                                "purpose", "REGISTRATION"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("starting with 6, 7, 8, or 9")));

        // Direct SmsGatewayService contract checks when SMS_ENABLED=true
        SmsGatewayService misconfiguredTwilio = new SmsGatewayService(
                new StandardEnvironment(),
                objectMapper,
                true, "TWILIO",
                "", "", "", "https://api.twilio.com",
                "", "otp", "", "", "https://www.fast2sms.com/dev/bulkV2"
        );
        assertThatThrownBy(() -> misconfiguredTwilio.sendOtpSms("+919876543210", "654321", 5))
                .isInstanceOf(SmsDeliveryException.class)
                .hasMessageContaining("Twilio SMS credentials");
    }
}
