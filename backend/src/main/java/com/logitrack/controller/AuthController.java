package com.logitrack.controller;

import com.logitrack.dto.AuthDtos.*;
import com.logitrack.security.UserPrincipal;
import com.logitrack.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentication & Identity", description = "JWT login, registration, Gmail SMTP Email OTP, optional E.164 SMS OTP, refresh rotation, profile, and password recovery")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/email-otp/send")
    @Operation(summary = "Generate and send a 6-digit Email OTP via Gmail SMTP (5-min expiry, 60s resend cooldown)")
    public ResponseEntity<OtpSendResponse> sendEmailOtp(
            @Valid @RequestBody SendEmailOtpRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.sendEmailOtp(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/email-otp/verify")
    @Operation(summary = "Verify a 6-digit Email OTP and obtain a short-lived emailVerificationToken")
    public ResponseEntity<OtpVerifyResponse> verifyEmailOtp(
            @Valid @RequestBody VerifyEmailOtpRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.verifyEmailOtp(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/email-otp/login")
    @Operation(summary = "Authenticate directly using registered email address and verified 6-digit Email OTP")
    public ResponseEntity<AuthResponse> loginWithEmailOtp(
            @Valid @RequestBody EmailOtpLoginRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.loginWithEmailOtp(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/otp/send")
    @Operation(summary = "Optional SMS OTP dispatch (requires SMS_ENABLED=true and configured SMS provider)")
    public ResponseEntity<OtpSendResponse> sendMobileOtp(
            @Valid @RequestBody SendMobileOtpRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.sendMobileOtp(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/otp/verify")
    @Operation(summary = "Verify a 6-digit mobile OTP and obtain a short-lived phoneVerificationToken")
    public ResponseEntity<OtpVerifyResponse> verifyMobileOtp(
            @Valid @RequestBody VerifyMobileOtpRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.verifyMobileOtp(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/otp/login")
    @Operation(summary = "Authenticate directly using registered mobile number and verified 6-digit SMS OTP")
    public ResponseEntity<AuthResponse> loginWithMobileOtp(
            @Valid @RequestBody MobileOtpLoginRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.loginWithMobileOtp(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/otp/reset-password")
    @Operation(summary = "Reset account password using registered mobile number and 6-digit SMS OTP")
    public ResponseEntity<MessageResponse> resetPasswordWithMobileOtp(
            @Valid @RequestBody MobileResetPasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.resetPasswordWithMobileOtp(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/register")
    @Operation(summary = "Register a new Customer account with verified Email OTP and E.164 (+91 default) mobile number")
    public ResponseEntity<AuthResponse> register(
            @Valid @RequestBody RegisterRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(authService.registerCustomer(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate with email or phone number and password")
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.login(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/refresh")
    @Operation(summary = "Rotate refresh token and obtain a new JWT access token")
    public ResponseEntity<AuthResponse> refresh(@Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(authService.refreshAccessToken(request));
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke refresh token and sign out")
    public ResponseEntity<MessageResponse> logout(
            @RequestBody(required = false) Map<String, String> body,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        String rt = body != null ? body.get("refreshToken") : null;
        Long userId = principal != null ? principal.getUserId() : null;
        authService.logout(rt, userId);
        return ResponseEntity.ok(new MessageResponse("Logged out successfully."));
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Request a 6-digit OTP to reset forgotten password via Gmail SMTP")
    public ResponseEntity<MessageResponse> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.initiateForgotPassword(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Verify 6-digit email OTP and set a new password")
    public ResponseEntity<MessageResponse> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(authService.resetPassword(request, extractClientIp(servletRequest)));
    }

    @GetMapping("/me")
    @Operation(summary = "Get currently authenticated user profile")
    public ResponseEntity<UserSummaryDto> getCurrentUser(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(authService.getCurrentUser(principal.getUserId()));
    }

    @PutMapping("/profile")
    @Operation(summary = "Update authenticated user profile details")
    public ResponseEntity<UserSummaryDto> updateProfile(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdateProfileRequest request
    ) {
        return ResponseEntity.ok(authService.updateProfile(principal.getUserId(), request));
    }

    @PutMapping("/change-password")
    @Operation(summary = "Change password for authenticated user")
    public ResponseEntity<MessageResponse> changePassword(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ChangePasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(
                authService.changePassword(principal.getUserId(), request, extractClientIp(servletRequest)));
    }

    private String extractClientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
