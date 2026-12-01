package com.logitrack.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.exception.SmsDeliveryException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Optional SMS Gateway Service (Twilio Programmable Messaging / Fast2SMS India +91).
 *
 * Security & Honesty Guarantees:
 * - Never pretends SMS is delivered when SMS_ENABLED=false or provider credentials are missing.
 * - Never logs or returns plaintext OTP codes in any environment.
 */
@Service
public class SmsGatewayService {

    private static final Logger log = LoggerFactory.getLogger(SmsGatewayService.class);

    public record SmsDispatchResult(
            boolean liveSent,
            String deliveryMode,
            String providerName,
            String maskedPhone
    ) {}

    private final Environment environment;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;

    private final boolean smsEnabled;
    private final String provider;

    // Twilio Configuration (International + Indian E.164 support)
    private final String twilioAccountSid;
    private final String twilioAuthToken;
    private final String twilioFromNumber;
    private final String twilioApiBaseUrl;

    // Fast2SMS Configuration (Indian +91 TRAI DLT / OTP route support)
    private final String fast2smsApiKey;
    private final String fast2smsRoute;
    private final String fast2smsSenderId;
    private final String fast2smsDltTemplateId;
    private final String fast2smsApiUrl;

    public SmsGatewayService(
            Environment environment,
            ObjectMapper objectMapper,
            @Value("${app.sms.enabled:false}") boolean smsEnabled,
            @Value("${app.sms.provider:TWILIO}") String provider,
            @Value("${app.sms.twilio.account-sid:}") String twilioAccountSid,
            @Value("${app.sms.twilio.auth-token:}") String twilioAuthToken,
            @Value("${app.sms.twilio.from-number:}") String twilioFromNumber,
            @Value("${app.sms.twilio.base-url:https://api.twilio.com}") String twilioApiBaseUrl,
            @Value("${app.sms.fast2sms.api-key:}") String fast2smsApiKey,
            @Value("${app.sms.fast2sms.route:otp}") String fast2smsRoute,
            @Value("${app.sms.fast2sms.sender-id:}") String fast2smsSenderId,
            @Value("${app.sms.fast2sms.dlt-template-id:}") String fast2smsDltTemplateId,
            @Value("${app.sms.fast2sms.api-url:https://www.fast2sms.com/dev/bulkV2}") String fast2smsApiUrl
    ) {
        this.environment = environment;
        this.objectMapper = objectMapper;
        this.smsEnabled = smsEnabled;
        this.provider = provider != null ? provider.trim().toUpperCase() : "TWILIO";
        this.twilioAccountSid = twilioAccountSid;
        this.twilioAuthToken = twilioAuthToken;
        this.twilioFromNumber = twilioFromNumber;
        this.twilioApiBaseUrl = twilioApiBaseUrl;
        this.fast2smsApiKey = fast2smsApiKey;
        this.fast2smsRoute = fast2smsRoute;
        this.fast2smsSenderId = fast2smsSenderId;
        this.fast2smsDltTemplateId = fast2smsDltTemplateId;
        this.fast2smsApiUrl = fast2smsApiUrl;

        SimpleClientHttpRequestFactory rf = new SimpleClientHttpRequestFactory();
        rf.setConnectTimeout(4000);
        rf.setReadTimeout(7000);
        this.restClient = RestClient.builder().requestFactory(rf).build();
    }

    public boolean isSmsConfigured() {
        if (!smsEnabled) {
            return false;
        }
        if ("FAST2SMS".equalsIgnoreCase(provider)) {
            return !isBlank(fast2smsApiKey);
        }
        return !isBlank(twilioAccountSid) && !isBlank(twilioAuthToken) && !isBlank(twilioFromNumber);
    }

    public SmsDispatchResult sendOtpSms(String e164Phone, String rawOtp, int expiryMinutes) {
        String masked = maskPhone(e164Phone);

        if (!smsEnabled) {
            log.warn("SMS OTP requested for {}, but SMS_ENABLED is false.", masked);
            throw new SmsDeliveryException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "SMS_PROVIDER_NOT_CONFIGURED",
                    "SMS gateway is not configured. Please use Email OTP verification, or set SMS_ENABLED=true with valid SMS provider credentials."
            );
        }

        String messageBody = String.format(
                "Your LogiTrack verification OTP is %s. Valid for %d minutes. Do not share this code with anyone.",
                rawOtp, expiryMinutes
        );

        if ("FAST2SMS".equalsIgnoreCase(provider)) {
            sendViaFast2Sms(e164Phone, rawOtp, masked);
            return new SmsDispatchResult(true, "LIVE_SMS", "FAST2SMS", masked);
        } else if ("TWILIO".equalsIgnoreCase(provider)) {
            sendViaTwilio(e164Phone, messageBody, masked);
            return new SmsDispatchResult(true, "LIVE_SMS", "TWILIO", masked);
        } else {
            throw new SmsDeliveryException("Unsupported SMS_PROVIDER configured: " + provider);
        }
    }

    private void sendViaTwilio(String e164Phone, String messageBody, String masked) {
        if (isBlank(twilioAccountSid) || isBlank(twilioAuthToken) || isBlank(twilioFromNumber)) {
            throw new SmsDeliveryException(
                    "Twilio SMS credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) are missing."
            );
        }

        String endpoint = String.format(
                "%s/2010-04-01/Accounts/%s/Messages.json",
                twilioApiBaseUrl.replaceAll("/+$", ""),
                twilioAccountSid.trim()
        );
        String basicAuth = Base64.getEncoder().encodeToString(
                (twilioAccountSid.trim() + ":" + twilioAuthToken.trim()).getBytes(StandardCharsets.UTF_8)
        );

        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("To", e164Phone);
        form.add("From", twilioFromNumber.trim());
        form.add("Body", messageBody);

        try {
            String rawResp = restClient.post()
                    .uri(endpoint)
                    .header("Authorization", "Basic " + basicAuth)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .onStatus(HttpStatusCode::isError, (req, res) -> {
                        String errPayload = new String(res.getBody().readAllBytes(), StandardCharsets.UTF_8);
                        String providerDetail = extractTwilioError(errPayload, res.getStatusCode().value());
                        log.warn("Twilio SMS delivery failed for {}: {}", masked, providerDetail);
                        throw new SmsDeliveryException(providerDetail);
                    })
                    .body(String.class);

            JsonNode json = rawResp != null && !rawResp.isBlank() ? objectMapper.readTree(rawResp) : null;
            String sid = json != null && json.hasNonNull("sid") ? json.get("sid").asText() : "unknown";
            log.info("Twilio SMS accepted for {} (MessageSid={})", masked, sid);
        } catch (SmsDeliveryException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Twilio gateway connectivity failure for {}: {}", masked, ex.getMessage());
            throw new SmsDeliveryException("Unable to reach SMS gateway. Please try again shortly.");
        }
    }

    private void sendViaFast2Sms(String e164Phone, String rawOtp, String masked) {
        if (!e164Phone.startsWith("+91") || e164Phone.length() != 13) {
            throw new SmsDeliveryException(
                    "Fast2SMS supports Indian (+91) 10-digit mobile numbers only. Use TWILIO for international numbers."
            );
        }
        if (isBlank(fast2smsApiKey)) {
            throw new SmsDeliveryException("Fast2SMS credential (FAST2SMS_API_KEY) is missing.");
        }

        String tenDigitIndianNumber = e164Phone.substring(3);
        Map<String, Object> payload = new LinkedHashMap<>();

        if ("dlt".equalsIgnoreCase(fast2smsRoute)) {
            if (isBlank(fast2smsSenderId) || isBlank(fast2smsDltTemplateId)) {
                throw new SmsDeliveryException(
                        "Indian DLT SMS requires SMS_SENDER_ID and SMS_DLT_TEMPLATE_ID when FAST2SMS_ROUTE=dlt."
                );
            }
            payload.put("route", "dlt");
            payload.put("sender_id", fast2smsSenderId.trim());
            payload.put("message", fast2smsDltTemplateId.trim());
            payload.put("variables_values", rawOtp + "|");
            payload.put("numbers", tenDigitIndianNumber);
        } else {
            payload.put("route", "otp");
            payload.put("variables_values", rawOtp);
            payload.put("numbers", tenDigitIndianNumber);
        }

        try {
            String rawResp = restClient.post()
                    .uri(fast2smsApiUrl)
                    .header("authorization", fast2smsApiKey.trim())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .onStatus(HttpStatusCode::isError, (req, res) -> {
                        log.warn("Fast2SMS HTTP {} error for {}", res.getStatusCode().value(), masked);
                        throw new SmsDeliveryException("SMS gateway rejected the OTP request (HTTP " + res.getStatusCode().value() + ").");
                    })
                    .body(String.class);

            JsonNode json = rawResp != null && !rawResp.isBlank() ? objectMapper.readTree(rawResp) : null;
            if (json != null && json.has("return") && !json.get("return").asBoolean()) {
                String msg = json.has("message") ? json.get("message").asText() : "Provider rejected SMS.";
                throw new SmsDeliveryException("Fast2SMS rejected OTP dispatch: " + msg);
            }
            log.info("Fast2SMS OTP accepted for {}", masked);
        } catch (SmsDeliveryException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Fast2SMS connectivity error for {}: {}", masked, ex.getMessage());
            throw new SmsDeliveryException("Unable to reach SMS gateway. Please try again shortly.");
        }
    }

    private String extractTwilioError(String body, int httpStatus) {
        try {
            JsonNode node = objectMapper.readTree(body);
            int code = node.path("code").asInt(0);
            if (code == 21608) {
                return "Twilio Trial account restriction: verify recipient number in Twilio Console or upgrade account.";
            }
            if (code == 21211) {
                return "SMS provider rejected the destination mobile number as invalid.";
            }
            if (code == 20003 || httpStatus == 401) {
                return "SMS gateway authentication failed. Verify TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.";
            }
        } catch (Exception ignored) {}
        return "SMS gateway failed to deliver OTP (HTTP " + httpStatus + ").";
    }

    public boolean isProductionProfile() {
        return Arrays.stream(environment.getActiveProfiles())
                .anyMatch(p -> "prod".equalsIgnoreCase(p) || "production".equalsIgnoreCase(p));
    }

    public static String maskPhone(String e164Phone) {
        if (e164Phone == null || e164Phone.length() < 7) {
            return "****";
        }
        return e164Phone.substring(0, 4) + "****" + e164Phone.substring(e164Phone.length() - 3);
    }

    private boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }
}
