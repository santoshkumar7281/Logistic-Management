package com.logitrack.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.logitrack.entity.enums.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class AuthDtos {

    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank(message = "Full name is required")
            @Size(min = 2, max = 120, message = "Full name must be between 2 and 120 characters")
            String fullName,

            @NotBlank(message = "Email is required")
            @Email(message = "Please provide a valid email address")
            String email,

            String countryCode,

            @NotBlank(message = "Phone number is required")
            @Size(min = 6, max = 24, message = "Phone number must be between 6 and 24 characters")
            String phone,

            @NotBlank(message = "Password is required")
            @Size(min = 8, max = 72, message = "Password must be between 8 and 72 characters")
            String password,

            String emailVerificationToken,
            String emailOtp,
            String phoneVerificationToken,
            String otp
    ) {
        public RegisterRequest(String fullName, String email, String phone, String password) {
            this(fullName, email, "+91", phone, password, null, null, null, null);
        }
    }

    public record LoginRequest(
            @NotBlank(message = "Email or phone number is required")
            String identifier,

            @NotBlank(message = "Password is required")
            String password,

            String countryCode
    ) {
        public LoginRequest(String identifier, String password) {
            this(identifier, password, "+91");
        }
    }

    public record SendEmailOtpRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Please provide a valid email address")
            String email,

            @Size(max = 120)
            String fullName,

            String purpose
    ) {}

    public record VerifyEmailOtpRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Please provide a valid email address")
            String email,

            @NotBlank(message = "6-digit OTP is required")
            @Pattern(regexp = "\\d{6}", message = "OTP must be a 6-digit numeric code")
            String otp,

            String purpose
    ) {}

    public record EmailOtpLoginRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Please provide a valid email address")
            String email,

            @NotBlank(message = "6-digit OTP is required")
            @Pattern(regexp = "\\d{6}", message = "OTP must be a 6-digit numeric code")
            String otp
    ) {}

    public record SendMobileOtpRequest(
            String countryCode,

            @NotBlank(message = "Mobile number is required")
            String phone,

            String purpose
    ) {}

    public record VerifyMobileOtpRequest(
            String countryCode,

            @NotBlank(message = "Mobile number is required")
            String phone,

            @NotBlank(message = "6-digit OTP is required")
            @Pattern(regexp = "\\d{6}", message = "OTP must be a 6-digit numeric code")
            String otp,

            String purpose
    ) {}

    public record MobileOtpLoginRequest(
            String countryCode,

            @NotBlank(message = "Mobile number is required")
            String phone,

            @NotBlank(message = "6-digit OTP is required")
            @Pattern(regexp = "\\d{6}", message = "OTP must be a 6-digit numeric code")
            String otp
    ) {}

    public record MobileResetPasswordRequest(
            String countryCode,

            @NotBlank(message = "Mobile number is required")
            String phone,

            @NotBlank(message = "6-digit OTP is required")
            @Pattern(regexp = "\\d{6}", message = "OTP must be a 6-digit numeric code")
            String otp,

            @NotBlank(message = "New password is required")
            @Size(min = 8, max = 72, message = "New password must be between 8 and 72 characters")
            String newPassword
    ) {}

    /**
     * Never exposes raw or preview OTP codes in any environment.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record OtpSendResponse(
            String message,
            String normalizedEmail,
            String maskedEmail,
            String normalizedPhone,
            String maskedPhone,
            int expiresInSeconds,
            int resendCooldownSeconds,
            String deliveryMode,
            String provider
    ) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record OtpVerifyResponse(
            boolean verified,
            String message,
            String normalizedEmail,
            String emailVerificationToken,
            String normalizedPhone,
            String phoneVerificationToken
    ) {}

    public record RefreshTokenRequest(
            @NotBlank(message = "Refresh token is required")
            String refreshToken
    ) {}

    public record ForgotPasswordRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Please provide a valid email address")
            String email
    ) {}

    public record ResetPasswordRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Please provide a valid email address")
            String email,

            @NotBlank(message = "6-digit OTP is required")
            @Pattern(regexp = "\\d{6}", message = "OTP must be a 6-digit numeric code")
            String otp,

            @NotBlank(message = "New password is required")
            @Size(min = 8, max = 72, message = "New password must be between 8 and 72 characters")
            String newPassword
    ) {}

    public record UpdateProfileRequest(
            @NotBlank(message = "Full name is required")
            @Size(min = 2, max = 120)
            String fullName,

            @NotBlank(message = "Phone number is required")
            @Size(min = 6, max = 24)
            String phone,

            String countryCode,
            String profileImage,
            String emergencyContact
    ) {}

    public record ChangePasswordRequest(
            @NotBlank(message = "Current password is required")
            String currentPassword,

            @NotBlank(message = "New password is required")
            @Size(min = 8, max = 72, message = "New password must be between 8 and 72 characters")
            String newPassword
    ) {}

    public record UserSummaryDto(
            Long userId,
            String fullName,
            String email,
            Boolean emailVerified,
            String phone,
            Boolean phoneVerified,
            Role role,
            String profileImage,
            Boolean isActive,
            Instant createdAt
    ) {
        public UserSummaryDto(
                Long userId,
                String fullName,
                String email,
                String phone,
                Boolean phoneVerified,
                Role role,
                String profileImage,
                Boolean isActive,
                Instant createdAt
        ) {
            this(userId, fullName, email, false, phone, phoneVerified, role, profileImage, isActive, createdAt);
        }

        public UserSummaryDto(
                Long userId,
                String fullName,
                String email,
                String phone,
                Role role,
                String profileImage,
                Boolean isActive,
                Instant createdAt
        ) {
            this(userId, fullName, email, false, phone, false, role, profileImage, isActive, createdAt);
        }
    }

    public record AuthResponse(
            String accessToken,
            String refreshToken,
            String tokenType,
            long expiresInMs,
            UserSummaryDto user
    ) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record MessageResponse(
            String message
    ) {
        public MessageResponse(String message, String ignoredLegacyParam) {
            this(message);
        }
    }
}
