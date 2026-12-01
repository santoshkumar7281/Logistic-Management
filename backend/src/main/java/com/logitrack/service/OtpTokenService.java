package com.logitrack.service;

import com.logitrack.entity.Shipment;
import com.logitrack.entity.User;
import com.logitrack.entity.VerificationToken;
import com.logitrack.entity.enums.TokenType;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.TooManyRequestsException;
import com.logitrack.repository.VerificationTokenRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;

@Service
public class OtpTokenService {

    private final VerificationTokenRepository tokenRepository;
    private final OtpAttemptRecorderService attemptRecorderService;
    private final PasswordEncoder passwordEncoder;
    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${app.otp.expiry-minutes:5}")
    private int otpExpiryMinutes;

    @Value("${app.otp.max-attempts:5}")
    private int maxAttempts;

    @Value("${app.otp.resend-cooldown-seconds:60}")
    private int resendCooldownSeconds;

    @Value("${app.otp.max-sends-per-hour:5}")
    private int maxSendsPerHour;

    public OtpTokenService(
            VerificationTokenRepository tokenRepository,
            OtpAttemptRecorderService attemptRecorderService,
            PasswordEncoder passwordEncoder
    ) {
        this.tokenRepository = tokenRepository;
        this.attemptRecorderService = attemptRecorderService;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public String generateEmailOtp(String rawEmail, String purpose, User optionalUser) {
        String normalizedEmail = rawEmail.trim().toLowerCase(Locale.ROOT);
        Instant now = Instant.now();

        // 1. Enforce 60-second resend cooldown on active or recently issued email OTP
        List<VerificationToken> recent = tokenRepository
                .findByTargetEmailAndTokenTypeOrderByCreatedAtDesc(normalizedEmail, TokenType.EMAIL_OTP);
        if (!recent.isEmpty() && recent.get(0).getCreatedAt() != null) {
            long elapsedSec = Duration.between(recent.get(0).getCreatedAt(), now).getSeconds();
            if (elapsedSec >= 0 && elapsedSec < resendCooldownSeconds) {
                long waitSec = resendCooldownSeconds - elapsedSec;
                throw new TooManyRequestsException(
                        "OTP_COOLDOWN_ACTIVE",
                        "Please wait " + waitSec + " seconds before requesting another OTP."
                );
            }
        }

        // 2. Enforce rolling 1-hour per-email send cap to prevent abuse
        long sentLastHour = tokenRepository.countByTargetEmailAndTokenTypeAndCreatedAtAfter(
                normalizedEmail, TokenType.EMAIL_OTP, now.minus(1, ChronoUnit.HOURS));
        if (sentLastHour >= maxSendsPerHour) {
            throw new TooManyRequestsException(
                    "OTP_HOURLY_LIMIT_EXCEEDED",
                    "Too many OTP requests for this email address. Please try again after 1 hour."
            );
        }

        // 3. Invalidate all prior unused email OTPs for this address
        tokenRepository.revokeActiveEmailTokens(normalizedEmail, TokenType.EMAIL_OTP);

        String rawOtp = generateSixDigitCode();
        VerificationToken token = new VerificationToken();
        token.setUser(optionalUser);
        token.setTargetEmail(normalizedEmail);
        token.setTokenHash(passwordEncoder.encode(rawOtp));
        token.setTokenType(TokenType.EMAIL_OTP);
        token.setOtpPurpose(purpose);
        token.setProviderStatus("PENDING");
        token.setAttemptCount(0);
        token.setIsUsed(false);
        token.setExpiresAt(now.plus(otpExpiryMinutes, ChronoUnit.MINUTES));
        tokenRepository.save(token);

        return rawOtp;
    }

    @Transactional
    public void updateLatestEmailOtpStatus(String rawEmail, String status) {
        String normalizedEmail = rawEmail.trim().toLowerCase(Locale.ROOT);
        List<VerificationToken> active = tokenRepository
                .findByTargetEmailAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(normalizedEmail, TokenType.EMAIL_OTP);
        if (!active.isEmpty()) {
            VerificationToken latest = active.get(0);
            latest.setProviderStatus(status);
            tokenRepository.save(latest);
        }
    }

    @Transactional
    public VerificationToken verifyAndConsumeEmailOtp(String rawEmail, String expectedPurpose, String rawOtp) {
        String normalizedEmail = rawEmail.trim().toLowerCase(Locale.ROOT);
        List<VerificationToken> candidates = tokenRepository
                .findByTargetEmailAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(normalizedEmail, TokenType.EMAIL_OTP);

        if (candidates.isEmpty()) {
            throw new BadRequestException("No active OTP found or OTP has already been used. Please request a new OTP.");
        }

        VerificationToken latest = candidates.get(0);
        if (expectedPurpose != null && latest.getOtpPurpose() != null
                && !expectedPurpose.equalsIgnoreCase(latest.getOtpPurpose())) {
            throw new BadRequestException("OTP purpose mismatch. Please request a fresh verification code.");
        }

        validateOtpToken(latest, rawOtp);
        latest.setIsUsed(true);
        return tokenRepository.saveAndFlush(latest);
    }

    @Transactional
    public String generateMobileOtp(String e164Phone, String purpose, User optionalUser) {
        Instant now = Instant.now();

        // 1. Enforce 60s resend cooldown on active or recently issued mobile OTP
        List<VerificationToken> recent = tokenRepository
                .findByTargetPhoneAndTokenTypeOrderByCreatedAtDesc(e164Phone, TokenType.MOBILE_OTP);
        if (!recent.isEmpty() && recent.get(0).getCreatedAt() != null) {
            long elapsedSec = Duration.between(recent.get(0).getCreatedAt(), now).getSeconds();
            if (elapsedSec >= 0 && elapsedSec < resendCooldownSeconds) {
                long waitSec = resendCooldownSeconds - elapsedSec;
                throw new TooManyRequestsException(
                        "OTP_COOLDOWN_ACTIVE",
                        "Please wait " + waitSec + " seconds before requesting another OTP."
                );
            }
        }

        // 2. Enforce rolling 1-hour per-phone send cap to prevent SMS abuse
        long sentLastHour = tokenRepository.countByTargetPhoneAndTokenTypeAndCreatedAtAfter(
                e164Phone, TokenType.MOBILE_OTP, now.minus(1, ChronoUnit.HOURS));
        if (sentLastHour >= maxSendsPerHour) {
            throw new TooManyRequestsException(
                    "OTP_HOURLY_LIMIT_EXCEEDED",
                    "Too many OTP requests for this mobile number. Please try again after 1 hour."
            );
        }

        // 3. Invalidate all prior unused mobile OTPs for this number
        tokenRepository.revokeActivePhoneTokens(e164Phone, TokenType.MOBILE_OTP);

        String rawOtp = generateSixDigitCode();
        VerificationToken token = new VerificationToken();
        token.setUser(optionalUser);
        token.setTargetPhone(e164Phone);
        token.setTokenHash(passwordEncoder.encode(rawOtp));
        token.setTokenType(TokenType.MOBILE_OTP);
        token.setOtpPurpose(purpose);
        token.setProviderStatus("PENDING");
        token.setAttemptCount(0);
        token.setIsUsed(false);
        token.setExpiresAt(now.plus(otpExpiryMinutes, ChronoUnit.MINUTES));
        tokenRepository.save(token);

        return rawOtp;
    }

    @Transactional
    public void updateLatestMobileOtpStatus(String e164Phone, String status) {
        List<VerificationToken> active = tokenRepository
                .findByTargetPhoneAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(e164Phone, TokenType.MOBILE_OTP);
        if (!active.isEmpty()) {
            VerificationToken latest = active.get(0);
            latest.setProviderStatus(status);
            tokenRepository.save(latest);
        }
    }

    @Transactional
    public VerificationToken verifyAndConsumeMobileOtp(String e164Phone, String expectedPurpose, String rawOtp) {
        List<VerificationToken> candidates = tokenRepository
                .findByTargetPhoneAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(e164Phone, TokenType.MOBILE_OTP);

        if (candidates.isEmpty()) {
            throw new BadRequestException("No active OTP found or OTP has already been used. Please request a new OTP.");
        }

        VerificationToken latest = candidates.get(0);
        if (expectedPurpose != null && latest.getOtpPurpose() != null
                && !expectedPurpose.equalsIgnoreCase(latest.getOtpPurpose())) {
            throw new BadRequestException("OTP purpose mismatch. Please request a fresh verification code.");
        }

        validateOtpToken(latest, rawOtp);
        latest.setIsUsed(true);
        return tokenRepository.saveAndFlush(latest);
    }

    @Transactional
    public String generatePasswordResetOtp(User user) {
        Instant now = Instant.now();
        List<VerificationToken> active = tokenRepository
                .findByUser_UserIdAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(
                        user.getUserId(), TokenType.PASSWORD_RESET_OTP);
        if (!active.isEmpty() && active.get(0).getCreatedAt() != null) {
            long elapsedSec = Duration.between(active.get(0).getCreatedAt(), now).getSeconds();
            if (elapsedSec >= 0 && elapsedSec < resendCooldownSeconds) {
                long waitSec = resendCooldownSeconds - elapsedSec;
                throw new TooManyRequestsException(
                        "OTP_COOLDOWN_ACTIVE",
                        "Please wait " + waitSec + " seconds before requesting another password reset OTP."
                );
            }
        }

        tokenRepository.revokeActiveUserTokens(user.getUserId(), TokenType.PASSWORD_RESET_OTP);
        String rawOtp = generateSixDigitCode();

        VerificationToken token = new VerificationToken();
        token.setUser(user);
        token.setTargetEmail(user.getEmail().toLowerCase(Locale.ROOT));
        token.setTokenHash(passwordEncoder.encode(rawOtp));
        token.setTokenType(TokenType.PASSWORD_RESET_OTP);
        token.setOtpPurpose("PASSWORD_RESET");
        token.setProviderStatus("SMTP_SENT");
        token.setAttemptCount(0);
        token.setIsUsed(false);
        token.setExpiresAt(now.plus(otpExpiryMinutes, ChronoUnit.MINUTES));
        tokenRepository.save(token);
        return rawOtp;
    }

    @Transactional
    public void verifyAndConsumePasswordResetOtp(User user, String rawOtp) {
        List<VerificationToken> candidates = tokenRepository
                .findByUser_UserIdAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(
                        user.getUserId(), TokenType.PASSWORD_RESET_OTP);

        if (candidates.isEmpty()) {
            throw new BadRequestException("No active password reset OTP found or code has already been used.");
        }

        VerificationToken latest = candidates.get(0);
        validateOtpToken(latest, rawOtp);
        latest.setIsUsed(true);
        tokenRepository.saveAndFlush(latest);
    }

    @Transactional
    public String generateDeliveryOtp(Shipment shipment) {
        tokenRepository.revokeActiveShipmentTokens(shipment.getShipmentId(), TokenType.DELIVERY_OTP);
        String rawOtp = generateSixDigitCode();

        VerificationToken token = new VerificationToken();
        token.setUser(shipment.getCustomer());
        token.setShipment(shipment);
        token.setTokenHash(passwordEncoder.encode(rawOtp));
        token.setTokenType(TokenType.DELIVERY_OTP);
        token.setAttemptCount(0);
        token.setIsUsed(false);
        token.setExpiresAt(Instant.now().plus(24, ChronoUnit.HOURS));
        tokenRepository.save(token);
        return rawOtp;
    }

    @Transactional
    public void verifyAndConsumeDeliveryOtp(Shipment shipment, String rawOtp) {
        VerificationToken token = tokenRepository
                .findFirstByShipment_ShipmentIdAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(
                        shipment.getShipmentId(), TokenType.DELIVERY_OTP)
                .orElseThrow(() -> new BadRequestException("No active delivery OTP exists for this shipment."));

        validateOtpToken(token, rawOtp);
        token.setIsUsed(true);
        tokenRepository.save(token);
    }

    private void validateOtpToken(VerificationToken token, String rawOtp) {
        if (token.getExpiresAt().isBefore(Instant.now())) {
            token.setIsUsed(true);
            tokenRepository.save(token);
            throw new BadRequestException("OTP has expired. Please generate a new OTP.");
        }
        if (token.getAttemptCount() >= maxAttempts) {
            token.setIsUsed(true);
            tokenRepository.save(token);
            throw new BadRequestException("Maximum OTP verification attempts exceeded.");
        }
        if (!passwordEncoder.matches(rawOtp, token.getTokenHash())) {
            int attempts = attemptRecorderService.recordFailedAttempt(token.getTokenId(), maxAttempts);
            int remaining = Math.max(0, maxAttempts - attempts);
            throw new BadRequestException("Invalid OTP code. Remaining attempts: " + remaining);
        }
    }

    private String generateSixDigitCode() {
        int number = 100_000 + secureRandom.nextInt(900_000);
        return String.valueOf(number);
    }

    public int getOtpExpiryMinutes() {
        return otpExpiryMinutes;
    }

    public int getResendCooldownSeconds() {
        return resendCooldownSeconds;
    }
}
