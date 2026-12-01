package com.logitrack.service;

import com.logitrack.dto.AuthDtos.*;
import com.logitrack.entity.User;
import com.logitrack.entity.VerificationToken;
import com.logitrack.entity.enums.Role;
import com.logitrack.entity.enums.TokenType;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.ConflictException;
import com.logitrack.exception.EmailDeliveryException;
import com.logitrack.exception.ForbiddenOperationException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.exception.UnauthorizedException;
import com.logitrack.mapper.UserMapper;
import com.logitrack.repository.DriverProfileRepository;
import com.logitrack.repository.UserRepository;
import com.logitrack.repository.VerificationTokenRepository;
import com.logitrack.security.JwtTokenProvider;
import com.logitrack.security.UserPrincipal;
import com.logitrack.service.SmsGatewayService.SmsDispatchResult;
import com.logitrack.util.PhoneNumberUtil;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final VerificationTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider jwtTokenProvider;
    private final OtpTokenService otpTokenService;
    private final SmsGatewayService smsGatewayService;
    private final EmailNotificationService emailService;
    private final AuditLogService auditLogService;
    private final UserMapper userMapper;

    public AuthService(
            UserRepository userRepository,
            DriverProfileRepository driverProfileRepository,
            VerificationTokenRepository tokenRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            JwtTokenProvider jwtTokenProvider,
            OtpTokenService otpTokenService,
            SmsGatewayService smsGatewayService,
            EmailNotificationService emailService,
            AuditLogService auditLogService,
            UserMapper userMapper
    ) {
        this.userRepository = userRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.tokenRepository = tokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtTokenProvider = jwtTokenProvider;
        this.otpTokenService = otpTokenService;
        this.smsGatewayService = smsGatewayService;
        this.emailService = emailService;
        this.auditLogService = auditLogService;
        this.userMapper = userMapper;
    }

    /**
     * Generates a cryptographic 6-digit OTP and dispatches it synchronously via Gmail SMTP.
     * Never exposes the OTP in responses or logs; rolls back token creation if SMTP fails.
     */
    @Transactional
    public OtpSendResponse sendEmailOtp(SendEmailOtpRequest request, String clientIp) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String purpose = normalizePurpose(request.purpose());
        String maskedEmail = EmailNotificationService.maskEmail(normalizedEmail);

        Optional<User> existingUser = userRepository.findByEmailIgnoreCaseAndDeletedAtIsNull(normalizedEmail);

        if ("REGISTRATION".equals(purpose)) {
            if (existingUser.isPresent()) {
                throw new ConflictException("An account with this email address already exists. Please sign in instead.");
            }
        } else if ("LOGIN".equals(purpose) || "PASSWORD_RESET".equals(purpose)) {
            User matched = existingUser.orElseThrow(
                    () -> new ResourceNotFoundException("No active account is registered with email " + maskedEmail + ".")
            );
            if (!Boolean.TRUE.equals(matched.getIsActive())) {
                throw new ForbiddenOperationException("Account is deactivated. Contact administrator.");
            }
        }

        String recipientName = existingUser.map(User::getFullName)
                .orElseGet(() -> (request.fullName() != null && !request.fullName().isBlank())
                        ? request.fullName().trim()
                        : "Customer");

        String rawOtp = otpTokenService.generateEmailOtp(normalizedEmail, purpose, existingUser.orElse(null));
        emailService.sendVerificationOtpEmail(
                normalizedEmail,
                recipientName,
                rawOtp,
                purpose,
                otpTokenService.getOtpExpiryMinutes()
        );
        otpTokenService.updateLatestEmailOtpStatus(normalizedEmail, "GMAIL_SMTP");

        auditLogService.record(
                existingUser.map(User::getUserId).orElse(null),
                "EMAIL_OTP_SENT",
                "OTP",
                maskedEmail,
                "6-digit OTP dispatched (" + purpose + ") via Gmail SMTP",
                clientIp
        );

        return new OtpSendResponse(
                "OTP sent successfully to " + maskedEmail + ".",
                normalizedEmail,
                maskedEmail,
                null,
                null,
                otpTokenService.getOtpExpiryMinutes() * 60,
                otpTokenService.getResendCooldownSeconds(),
                "LIVE_EMAIL",
                "GMAIL_SMTP"
        );
    }

    @Transactional
    public OtpVerifyResponse verifyEmailOtp(VerifyEmailOtpRequest request, String clientIp) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String purpose = normalizePurpose(request.purpose());
        String maskedEmail = EmailNotificationService.maskEmail(normalizedEmail);

        otpTokenService.verifyAndConsumeEmailOtp(normalizedEmail, purpose, request.otp().trim());

        userRepository.findByEmailIgnoreCaseAndDeletedAtIsNull(normalizedEmail)
                .ifPresent(u -> {
                    u.setEmailVerified(true);
                    userRepository.save(u);
                });

        String proofToken = jwtTokenProvider.generateEmailVerificationProof(normalizedEmail);

        auditLogService.record(
                null,
                "EMAIL_OTP_VERIFIED",
                "OTP",
                maskedEmail,
                "Email verified via 6-digit OTP (" + purpose + ")",
                clientIp
        );

        return new OtpVerifyResponse(
                true,
                "Email verified successfully.",
                normalizedEmail,
                proofToken,
                null,
                null
        );
    }

    @Transactional
    public AuthResponse loginWithEmailOtp(EmailOtpLoginRequest request, String clientIp) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmailIgnoreCaseAndDeletedAtIsNull(normalizedEmail)
                .orElseThrow(() -> new UnauthorizedException("No active account matches this email address."));

        if (!Boolean.TRUE.equals(user.getIsActive())) {
            throw new ForbiddenOperationException("Account is deactivated. Contact administrator.");
        }

        otpTokenService.verifyAndConsumeEmailOtp(normalizedEmail, "LOGIN", request.otp().trim());

        user.setEmailVerified(true);
        userRepository.save(user);

        auditLogService.record(
                user.getUserId(),
                "USER_EMAIL_OTP_LOGIN",
                "USER",
                String.valueOf(user.getUserId()),
                "User authenticated via Gmail Email OTP with role " + user.getRole(),
                clientIp
        );

        return issueTokensForUser(user);
    }

    @Transactional
    public OtpSendResponse sendMobileOtp(SendMobileOtpRequest request, String clientIp) {
        String e164Phone = PhoneNumberUtil.normalizeToE164(request.phone(), request.countryCode());
        String purpose = normalizePurpose(request.purpose());

        Set<String> lookupPhones = buildPhoneLookupVariants(e164Phone);
        Optional<User> existingUser = userRepository.findFirstByPhoneInAndDeletedAtIsNull(lookupPhones);

        if ("REGISTRATION".equals(purpose)) {
            if (existingUser.isPresent()) {
                throw new ConflictException("An account with this mobile number already exists. Please sign in instead.");
            }
        } else if ("LOGIN".equals(purpose) || "PASSWORD_RESET".equals(purpose)) {
            User matched = existingUser.orElseThrow(
                    () -> new ResourceNotFoundException("No active account is registered with mobile number " + SmsGatewayService.maskPhone(e164Phone) + ".")
            );
            if (!Boolean.TRUE.equals(matched.getIsActive())) {
                throw new ForbiddenOperationException("Account is deactivated. Contact administrator.");
            }
        }

        String rawOtp = otpTokenService.generateMobileOtp(e164Phone, purpose, existingUser.orElse(null));
        SmsDispatchResult smsResult = smsGatewayService.sendOtpSms(
                e164Phone, rawOtp, otpTokenService.getOtpExpiryMinutes()
        );
        otpTokenService.updateLatestMobileOtpStatus(e164Phone, smsResult.deliveryMode());

        auditLogService.record(
                existingUser.map(User::getUserId).orElse(null),
                "MOBILE_OTP_SENT",
                "OTP",
                SmsGatewayService.maskPhone(e164Phone),
                "6-digit OTP dispatched (" + purpose + ") via " + smsResult.providerName(),
                clientIp
        );

        return new OtpSendResponse(
                "OTP sent successfully via SMS to " + smsResult.maskedPhone() + ".",
                null,
                null,
                e164Phone,
                smsResult.maskedPhone(),
                otpTokenService.getOtpExpiryMinutes() * 60,
                otpTokenService.getResendCooldownSeconds(),
                smsResult.deliveryMode(),
                smsResult.providerName()
        );
    }

    @Transactional
    public OtpVerifyResponse verifyMobileOtp(VerifyMobileOtpRequest request, String clientIp) {
        String e164Phone = PhoneNumberUtil.normalizeToE164(request.phone(), request.countryCode());
        String purpose = normalizePurpose(request.purpose());

        otpTokenService.verifyAndConsumeMobileOtp(e164Phone, purpose, request.otp().trim());

        userRepository.findFirstByPhoneInAndDeletedAtIsNull(buildPhoneLookupVariants(e164Phone))
                .ifPresent(u -> {
                    u.setPhone(e164Phone);
                    u.setPhoneVerified(true);
                    userRepository.save(u);
                });

        String proofToken = jwtTokenProvider.generatePhoneVerificationProof(e164Phone);

        auditLogService.record(
                null,
                "MOBILE_OTP_VERIFIED",
                "OTP",
                SmsGatewayService.maskPhone(e164Phone),
                "Mobile number verified via 6-digit OTP (" + purpose + ")",
                clientIp
        );

        return new OtpVerifyResponse(
                true,
                "Mobile number verified successfully.",
                null,
                null,
                e164Phone,
                proofToken
        );
    }

    @Transactional
    public AuthResponse loginWithMobileOtp(MobileOtpLoginRequest request, String clientIp) {
        String e164Phone = PhoneNumberUtil.normalizeToE164(request.phone(), request.countryCode());
        User user = userRepository.findFirstByPhoneInAndDeletedAtIsNull(buildPhoneLookupVariants(e164Phone))
                .orElseThrow(() -> new UnauthorizedException("No active account matches this mobile number."));

        if (!Boolean.TRUE.equals(user.getIsActive())) {
            throw new ForbiddenOperationException("Account is deactivated. Contact administrator.");
        }

        otpTokenService.verifyAndConsumeMobileOtp(e164Phone, "LOGIN", request.otp().trim());

        user.setPhone(e164Phone);
        user.setPhoneVerified(true);
        userRepository.save(user);

        auditLogService.record(
                user.getUserId(),
                "USER_OTP_LOGIN",
                "USER",
                String.valueOf(user.getUserId()),
                "User authenticated via Mobile OTP with role " + user.getRole(),
                clientIp
        );

        return issueTokensForUser(user);
    }

    @Transactional
    public MessageResponse resetPasswordWithMobileOtp(MobileResetPasswordRequest request, String clientIp) {
        String e164Phone = PhoneNumberUtil.normalizeToE164(request.phone(), request.countryCode());
        User user = userRepository.findFirstByPhoneInAndDeletedAtIsNull(buildPhoneLookupVariants(e164Phone))
                .orElseThrow(() -> new BadRequestException("Invalid mobile number or OTP."));

        otpTokenService.verifyAndConsumeMobileOtp(e164Phone, "PASSWORD_RESET", request.otp().trim());

        user.setPhone(e164Phone);
        user.setPhoneVerified(true);
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        tokenRepository.revokeActiveUserTokens(user.getUserId(), TokenType.REFRESH_TOKEN);

        auditLogService.record(
                user.getUserId(),
                "MOBILE_PASSWORD_RESET_COMPLETED",
                "USER",
                String.valueOf(user.getUserId()),
                "Password reset completed via verified Mobile OTP",
                clientIp
        );

        return new MessageResponse("Password has been reset successfully. You may now log in.");
    }

    @Transactional
    public AuthResponse registerCustomer(RegisterRequest request, String clientIp) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("An account with this email address already exists.");
        }

        String e164Phone = PhoneNumberUtil.normalizeToE164(request.phone(), request.countryCode());
        if (userRepository.existsByPhoneInAndDeletedAtIsNull(buildPhoneLookupVariants(e164Phone))) {
            throw new ConflictException("An account with this mobile number already exists.");
        }

        boolean emailVerifiedFlag = false;
        boolean phoneVerifiedFlag = false;

        if (request.emailVerificationToken() != null && !request.emailVerificationToken().isBlank()) {
            if (!jwtTokenProvider.validateEmailVerificationProof(request.emailVerificationToken().trim(), normalizedEmail)) {
                throw new BadRequestException("Invalid or expired email verification token. Please verify your Email OTP again.");
            }
            emailVerifiedFlag = true;
        } else if (request.emailOtp() != null && !request.emailOtp().isBlank()) {
            otpTokenService.verifyAndConsumeEmailOtp(normalizedEmail, "REGISTRATION", request.emailOtp().trim());
            emailVerifiedFlag = true;
        }

        if (request.phoneVerificationToken() != null && !request.phoneVerificationToken().isBlank()) {
            if (!jwtTokenProvider.validatePhoneVerificationProof(request.phoneVerificationToken().trim(), e164Phone)) {
                throw new BadRequestException("Invalid or expired mobile verification token. Please verify your Mobile OTP again.");
            }
            phoneVerifiedFlag = true;
        } else if (request.otp() != null && !request.otp().isBlank()) {
            otpTokenService.verifyAndConsumeMobileOtp(e164Phone, "REGISTRATION", request.otp().trim());
            phoneVerifiedFlag = true;
        }

        User user = new User();
        user.setFullName(request.fullName().trim());
        user.setEmail(normalizedEmail);
        user.setEmailVerified(emailVerifiedFlag);
        user.setPhone(e164Phone);
        user.setPhoneVerified(phoneVerifiedFlag);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(Role.CUSTOMER);
        user.setIsActive(true);
        User saved = userRepository.save(user);

        auditLogService.record(
                saved.getUserId(),
                "CUSTOMER_REGISTERED",
                "USER",
                String.valueOf(saved.getUserId()),
                "New customer registered: " + saved.getEmail() + " (" + e164Phone
                        + ", emailVerified=" + emailVerifiedFlag + ", phoneVerified=" + phoneVerifiedFlag + ")",
                clientIp
        );

        return issueTokensForUser(saved);
    }

    @Transactional
    public AuthResponse login(LoginRequest request, String clientIp) {
        String rawId = request.identifier().trim();
        String effectiveId = rawId;
        if (!rawId.contains("@")) {
            String normalizedPhone = PhoneNumberUtil.tryNormalizeIdentifier(rawId, request.countryCode());
            if (normalizedPhone != null) {
                effectiveId = normalizedPhone;
            }
        }

        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(effectiveId, request.password())
        );

        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        User user = userRepository.findById(principal.getUserId())
                .orElseThrow(() -> new UnauthorizedException("User account not found."));

        auditLogService.record(
                user.getUserId(),
                "USER_LOGIN",
                "USER",
                String.valueOf(user.getUserId()),
                "User authenticated successfully with role " + user.getRole(),
                clientIp
        );

        return issueTokensForUser(user);
    }

    @Transactional
    public AuthResponse refreshAccessToken(RefreshTokenRequest request) {
        String incomingHash = jwtTokenProvider.sha256Hex(request.refreshToken().trim());
        VerificationToken storedToken = tokenRepository
                .findFirstByTokenHashAndTokenTypeAndIsUsedFalse(incomingHash, TokenType.REFRESH_TOKEN)
                .orElseThrow(() -> new UnauthorizedException("Invalid or revoked refresh token."));

        if (storedToken.getExpiresAt().isBefore(Instant.now())) {
            storedToken.setIsUsed(true);
            tokenRepository.save(storedToken);
            throw new UnauthorizedException("Refresh token has expired. Please log in again.");
        }

        User user = storedToken.getUser();
        if (user == null || !Boolean.TRUE.equals(user.getIsActive()) || user.getDeletedAt() != null) {
            storedToken.setIsUsed(true);
            tokenRepository.save(storedToken);
            throw new UnauthorizedException("User account is inactive.");
        }

        storedToken.setIsUsed(true);
        tokenRepository.save(storedToken);

        return issueTokensForUser(user);
    }

    @Transactional
    public void logout(String refreshToken, Long userId) {
        if (refreshToken != null && !refreshToken.isBlank()) {
            String hash = jwtTokenProvider.sha256Hex(refreshToken.trim());
            tokenRepository.findFirstByTokenHashAndTokenTypeAndIsUsedFalse(hash, TokenType.REFRESH_TOKEN)
                    .ifPresent(vt -> {
                        vt.setIsUsed(true);
                        tokenRepository.save(vt);
                    });
        } else if (userId != null) {
            tokenRepository.revokeActiveUserTokens(userId, TokenType.REFRESH_TOKEN);
        }
    }

    @Transactional
    public MessageResponse initiateForgotPassword(ForgotPasswordRequest request, String clientIp) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String maskedEmail = EmailNotificationService.maskEmail(normalizedEmail);

        if (!emailService.isSmtpConfigured()) {
            throw new EmailDeliveryException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "EMAIL_NOT_CONFIGURED",
                    "Email OTP service is not configured on the server. Set MAIL_USERNAME and MAIL_APP_PASSWORD in backend .env."
            );
        }

        User user = userRepository.findByEmailIgnoreCaseAndDeletedAtIsNull(normalizedEmail)
                .orElseThrow(() -> new ResourceNotFoundException("No active account is registered with email " + maskedEmail + "."));

        if (!Boolean.TRUE.equals(user.getIsActive())) {
            throw new ForbiddenOperationException("Account is deactivated. Contact administrator.");
        }

        String otp = otpTokenService.generatePasswordResetOtp(user);
        emailService.sendPasswordResetOtp(
                user.getEmail(),
                user.getFullName(),
                otp,
                otpTokenService.getOtpExpiryMinutes()
        );

        auditLogService.record(
                user.getUserId(),
                "PASSWORD_RESET_REQUESTED",
                "USER",
                String.valueOf(user.getUserId()),
                "Password reset OTP dispatched via Gmail SMTP for " + maskedEmail,
                clientIp
        );

        return new MessageResponse("OTP sent successfully to " + maskedEmail + ".");
    }

    @Transactional
    public MessageResponse resetPassword(ResetPasswordRequest request, String clientIp) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmailIgnoreCaseAndDeletedAtIsNull(normalizedEmail)
                .orElseThrow(() -> new BadRequestException("Invalid email or OTP."));

        otpTokenService.verifyAndConsumePasswordResetOtp(user, request.otp().trim());

        user.setEmailVerified(true);
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        tokenRepository.revokeActiveUserTokens(user.getUserId(), TokenType.REFRESH_TOKEN);

        auditLogService.record(
                user.getUserId(),
                "PASSWORD_RESET_COMPLETED",
                "USER",
                String.valueOf(user.getUserId()),
                "Password reset completed via Gmail Email OTP and active refresh tokens revoked",
                clientIp
        );

        return new MessageResponse("Password has been reset successfully. You may now log in.");
    }

    @Transactional(readOnly = true)
    public UserSummaryDto getCurrentUser(Long userId) {
        User user = userRepository.findById(userId)
                .filter(u -> u.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        return userMapper.toSummaryDto(user);
    }

    @Transactional
    public UserSummaryDto updateProfile(Long userId, UpdateProfileRequest request) {
        User user = userRepository.findById(userId)
                .filter(u -> u.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        String e164Phone = PhoneNumberUtil.normalizeToE164(request.phone(), request.countryCode());
        if (!e164Phone.equals(user.getPhone())) {
            user.setPhoneVerified(false);
        }
        user.setFullName(request.fullName().trim());
        user.setPhone(e164Phone);
        if (request.profileImage() != null) {
            user.setProfileImage(request.profileImage().trim());
        }
        User saved = userRepository.save(user);

        if (saved.getRole() == Role.DRIVER && request.emergencyContact() != null && !request.emergencyContact().isBlank()) {
            driverProfileRepository.findById(userId).ifPresent(dp -> {
                dp.setEmergencyContact(request.emergencyContact().trim());
                driverProfileRepository.save(dp);
            });
        }

        return userMapper.toSummaryDto(saved);
    }

    @Transactional
    public MessageResponse changePassword(Long userId, ChangePasswordRequest request, String clientIp) {
        User user = userRepository.findById(userId)
                .filter(u -> u.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect.");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        tokenRepository.revokeActiveUserTokens(userId, TokenType.REFRESH_TOKEN);

        auditLogService.record(
                userId,
                "PASSWORD_CHANGED",
                "USER",
                String.valueOf(userId),
                "User changed account password",
                clientIp
        );

        return new MessageResponse("Password updated successfully.");
    }

    private AuthResponse issueTokensForUser(User user) {
        UserPrincipal principal = UserPrincipal.fromUser(user);
        String accessToken = jwtTokenProvider.generateAccessToken(principal);
        String rawRefreshToken = jwtTokenProvider.generateOpaqueRefreshToken();

        VerificationToken rt = new VerificationToken();
        rt.setUser(user);
        rt.setTokenHash(jwtTokenProvider.sha256Hex(rawRefreshToken));
        rt.setTokenType(TokenType.REFRESH_TOKEN);
        rt.setAttemptCount(0);
        rt.setIsUsed(false);
        rt.setExpiresAt(Instant.now().plusMillis(jwtTokenProvider.getRefreshExpirationMs()));
        tokenRepository.save(rt);

        return new AuthResponse(
                accessToken,
                rawRefreshToken,
                "Bearer",
                jwtTokenProvider.getAccessExpirationMs(),
                userMapper.toSummaryDto(user)
        );
    }

    private Set<String> buildPhoneLookupVariants(String e164Phone) {
        Set<String> variants = new LinkedHashSet<>();
        variants.add(e164Phone);
        variants.add(PhoneNumberUtil.toLegacyHyphenatedVariant(e164Phone));
        return variants;
    }

    private String normalizePurpose(String rawPurpose) {
        if (rawPurpose == null || rawPurpose.isBlank()) {
            return "REGISTRATION";
        }
        String p = rawPurpose.trim().toUpperCase(Locale.ROOT);
        if (!List.of("REGISTRATION", "LOGIN", "PASSWORD_RESET", "PHONE_VERIFY", "EMAIL_VERIFY").contains(p)) {
            throw new BadRequestException("Unsupported OTP purpose: " + rawPurpose);
        }
        return p;
    }
}
