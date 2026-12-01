package com.logitrack.service;

import com.logitrack.exception.EmailDeliveryException;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Real SMTP Email Service (Gmail STARTTLS port 587).
 *
 * Security Guarantees:
 * - OTP emails are sent synchronously and succeed ONLY when the SMTP server accepts the message.
 * - Plaintext OTP codes are NEVER logged or returned in API responses.
 * - Uses professional responsive HTML templates branded for LogiTrack.
 */
@Service
public class EmailNotificationService {

    private static final Logger log = LoggerFactory.getLogger(EmailNotificationService.class);

    private JavaMailSender mailSender;
    private boolean mailEnabled;
    private String mailUsername;
    private String mailPassword;
    private String fromAddress;

    public EmailNotificationService(
            JavaMailSender mailSender,
            @Value("${app.mail.enabled:true}") boolean mailEnabled,
            @Value("${spring.mail.username:}") String mailUsername,
            @Value("${spring.mail.password:}") String mailPassword,
            @Value("${app.mail.from:}") String fromAddress
    ) {
        this.mailSender = mailSender;
        this.mailEnabled = mailEnabled;
        this.mailUsername = mailUsername != null ? mailUsername.trim() : "";
        this.mailPassword = mailPassword != null ? stripSpaces(mailPassword) : "";
        this.fromAddress = fromAddress != null ? fromAddress.trim() : "";
    }

    public void configureSmtpForTest(
            JavaMailSender customSender,
            String username,
            String password,
            boolean enabled
    ) {
        if (customSender != null) {
            this.mailSender = customSender;
        }
        this.mailUsername = username != null ? username.trim() : "";
        this.mailPassword = password != null ? stripSpaces(password) : "";
        this.mailEnabled = enabled;
    }

    public boolean isSmtpConfigured() {
        return mailEnabled
                && !mailUsername.isBlank()
                && !mailPassword.isBlank()
                && !"your_email@example.com".equalsIgnoreCase(mailUsername)
                && !"your_smtp_app_password".equalsIgnoreCase(mailPassword);
    }

    /**
     * Synchronously sends a 6-digit verification OTP to the user's email via Gmail SMTP.
     * Throws EmailDeliveryException if SMTP credentials are missing or delivery fails.
     */
    public void sendVerificationOtpEmail(
            String toEmail,
            String recipientName,
            String rawOtp,
            String purpose,
            int expiryMinutes
    ) {
        String maskedTo = maskEmail(toEmail);
        if (!isSmtpConfigured()) {
            log.warn("Email OTP requested for {}, but Gmail SMTP credentials are not configured.", maskedTo);
            throw new EmailDeliveryException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "EMAIL_NOT_CONFIGURED",
                    "Email OTP service is not configured on the server. Set MAIL_USERNAME and MAIL_APP_PASSWORD (your 16-character Google App Password) in backend .env."
            );
        }

        String purposeTitle = resolvePurposeTitle(purpose);
        String subject = "LogiTrack – Your " + purposeTitle + " OTP Code";
        String displayName = (recipientName != null && !recipientName.isBlank())
                ? escapeHtml(recipientName.trim())
                : "Valued Customer";

        String plainText = String.format(
                "Hello %s,%n%n"
                        + "Your LogiTrack 6-digit verification code for %s is: %s%n%n"
                        + "This OTP is valid for %d minutes and can only be used once.%n"
                        + "For your security, never share this verification code with anyone.%n%n"
                        + "— LogiTrack Logistics & Delivery Management System",
                recipientName != null && !recipientName.isBlank() ? recipientName.trim() : "Valued Customer",
                purposeTitle,
                rawOtp,
                expiryMinutes
        );

        String htmlBody = buildOtpHtmlTemplate(displayName, purposeTitle, rawOtp, expiryMinutes);
        sendMimeEmailStrict(toEmail.trim(), subject, plainText, htmlBody, maskedTo);
        log.info("Gmail SMTP accepted 6-digit {} OTP email for {}", purposeTitle, maskedTo);
    }

    /**
     * Synchronously sends a 6-digit Password Reset OTP via Gmail SMTP.
     */
    public void sendPasswordResetOtp(String toEmail, String fullName, String otp, int expiryMinutes) {
        sendVerificationOtpEmail(toEmail, fullName, otp, "PASSWORD_RESET", expiryMinutes);
    }

    @Async
    public void sendDeliveryOtp(String toEmail, String recipientName, String trackingNumber, String otp) {
        if (!isSmtpConfigured()) {
            log.info("[MAIL-SKIPPED] Delivery OTP email skipped for {} (SMTP not configured)", maskEmail(toEmail));
            return;
        }
        String subject = "LogiTrack Delivery Handover OTP – " + trackingNumber;
        String safeName = recipientName != null && !recipientName.isBlank() ? escapeHtml(recipientName.trim()) : "Customer";
        String plain = String.format(
                "Hello %s,%n%nYour shipment %s is Out for Delivery.%n"
                        + "Share this 6-digit Delivery Handover OTP with your LogiTrack driver upon parcel receipt: %s%n%n— LogiTrack Operations",
                safeName, trackingNumber, otp
        );
        String html = buildOtpHtmlTemplate(
                safeName,
                "Parcel Handover (" + escapeHtml(trackingNumber) + ")",
                otp,
                1440
        );
        try {
            sendMimeEmailStrict(toEmail.trim(), subject, plain, html, maskEmail(toEmail));
        } catch (Exception ex) {
            log.warn("Non-blocking delivery OTP email failed for {}: {}", maskEmail(toEmail), ex.getMessage());
        }
    }

    @Async
    public void sendShipmentStatusUpdate(String toEmail, String fullName, String trackingNumber, String status, String remarks) {
        if (!isSmtpConfigured()) {
            log.info("[MAIL-SKIPPED] Status update email skipped for {} | Shipment={} ({})",
                    maskEmail(toEmail), trackingNumber, status);
            return;
        }
        String subject = "LogiTrack Update: " + trackingNumber + " is now " + status;
        String safeName = fullName != null && !fullName.isBlank() ? escapeHtml(fullName.trim()) : "Customer";
        String safeRemarks = remarks != null && !remarks.isBlank() ? escapeHtml(remarks.trim()) : "Updated via LogiTrack Operations";
        String plain = String.format(
                "Hello %s,%n%nShipment %s status changed to: %s.%nDetails: %s%n%n— LogiTrack",
                safeName, trackingNumber, status, safeRemarks
        );
        String html = """
                <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
                  <div style="background:#0f172a;color:#ffffff;padding:18px 24px;">
                    <strong style="font-size:18px;">LogiTrack</strong>
                    <span style="font-size:12px;color:#93c5fd;margin-left:8px;">Shipment Status Notification</span>
                  </div>
                  <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.6;">
                    <p>Hello <strong>%s</strong>,</p>
                    <p>Your shipment <strong>%s</strong> status has been updated to <strong style="color:#2563eb;">%s</strong>.</p>
                    <p style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;">%s</p>
                    <p style="font-size:12px;color:#64748b;margin-top:20px;">Thank you for shipping with LogiTrack.</p>
                  </div>
                </div>
                """.formatted(safeName, escapeHtml(trackingNumber), escapeHtml(status), safeRemarks);
        try {
            sendMimeEmailStrict(toEmail.trim(), subject, plain, html, maskEmail(toEmail));
        } catch (Exception ex) {
            log.warn("Non-blocking status email failed for {}: {}", maskEmail(toEmail), ex.getMessage());
        }
    }

    private void sendMimeEmailStrict(
            String toEmail,
            String subject,
            String plainText,
            String htmlBody,
            String maskedTo
    ) {
        String effectiveSender = resolveEffectiveSender();
        try {
            MimeMessage mimeMessage = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(
                    mimeMessage,
                    MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED,
                    StandardCharsets.UTF_8.name()
            );
            helper.setFrom(new InternetAddress(effectiveSender, "LogiTrack Security", StandardCharsets.UTF_8.name()));
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(plainText, htmlBody);

            mailSender.send(mimeMessage);
        } catch (MailAuthenticationException authEx) {
            log.error("SMTP authentication failed while sending to {}", maskedTo);
            throw new EmailDeliveryException(
                    HttpStatus.BAD_GATEWAY,
                    "EMAIL_AUTH_FAILED",
                    "Gmail SMTP authentication failed. Verify MAIL_USERNAME and ensure MAIL_APP_PASSWORD is a valid 16-character Google 2-Step Verification App Password."
            );
        } catch (MailException | MessagingException | java.io.UnsupportedEncodingException mailEx) {
            log.error("SMTP delivery error for {}: {}", maskedTo, mailEx.getMessage());
            throw new EmailDeliveryException(
                    HttpStatus.BAD_GATEWAY,
                    "EMAIL_DELIVERY_FAILED",
                    "Failed to send OTP email via Gmail SMTP. Please verify your email address and network connectivity to smtp.gmail.com:587."
            );
        }
    }

    private String resolveEffectiveSender() {
        if (!fromAddress.isBlank()
                && !"no-reply@logitrack.io".equalsIgnoreCase(fromAddress)
                && fromAddress.contains("@")) {
            return fromAddress;
        }
        return mailUsername;
    }

    private String resolvePurposeTitle(String rawPurpose) {
        if (rawPurpose == null) return "Account Verification";
        return switch (rawPurpose.trim().toUpperCase(Locale.ROOT)) {
            case "REGISTRATION" -> "Account Registration";
            case "LOGIN" -> "Sign-In Verification";
            case "PASSWORD_RESET" -> "Password Reset";
            default -> "Account Verification";
        };
    }

    private String buildOtpHtmlTemplate(String displayName, String purposeTitle, String rawOtp, int expiryMinutes) {
        String expiryLabel = expiryMinutes >= 60
                ? (expiryMinutes / 60) + " hours"
                : expiryMinutes + " minutes";
        return """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                  <meta charset="UTF-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                  <title>LogiTrack Verification Code</title>
                </head>
                <body style="margin:0;padding:24px;background-color:#f1f5f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
                    <tr>
                      <td style="background:linear-gradient(135deg,#0f172a,#1d4ed8);padding:24px 28px;color:#ffffff;">
                        <div style="font-size:20px;font-weight:800;letter-spacing:-0.3px;">LogiTrack</div>
                        <div style="font-size:12px;color:#bfdbfe;margin-top:4px;">Logistics &amp; Delivery Management System</div>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding:28px;color:#1e293b;">
                        <div style="display:inline-block;background:#eff6ff;color:#1d4ed8;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;text-transform:uppercase;letter-spacing:0.5px;">
                          %s
                        </div>
                        <p style="font-size:15px;margin:18px 0 8px 0;">Hello <strong>%s</strong>,</p>
                        <p style="font-size:14px;color:#475569;line-height:1.6;margin:0 0 20px 0;">
                          Use the following one-time verification code to complete your action on <strong>LogiTrack</strong>:
                        </p>
                        <div style="background:#f8fafc;border:2px dashed #2563eb;border-radius:12px;padding:18px;text-align:center;margin:20px 0;">
                          <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0f172a;">%s</span>
                        </div>
                        <p style="font-size:13px;color:#475569;line-height:1.6;margin:16px 0 0 0;">
                          &#9201; This code is valid for <strong>%s</strong> and expires automatically after single use.
                        </p>
                        <p style="font-size:12px;color:#64748b;line-height:1.5;margin:12px 0 0 0;">
                          If you did not initiate this request, you can safely ignore this email. LogiTrack staff will never ask for your OTP.
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td style="background:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;text-align:center;">
                        &copy; 2026 LogiTrack Logistics &amp; Delivery Management System. Automated security message.
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
                """.formatted(escapeHtml(purposeTitle), displayName, escapeHtml(rawOtp), escapeHtml(expiryLabel));
    }

    public static String maskEmail(String email) {
        if (email == null || !email.contains("@")) {
            return "***@***";
        }
        String trimmed = email.trim();
        int atIdx = trimmed.indexOf('@');
        if (atIdx <= 1) {
            return "*" + trimmed.substring(atIdx);
        }
        return trimmed.charAt(0) + "***" + trimmed.substring(atIdx - 1);
    }

    private static String stripSpaces(String raw) {
        // Google displays 16-char App Passwords in 4 groups of 4 with spaces ("abcd efgh ijkl mnop")
        return raw.replace(" ", "").trim();
    }

    private static String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
