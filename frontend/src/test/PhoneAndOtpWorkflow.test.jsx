import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import RegisterPage from '../pages/auth/RegisterPage';
import LoginPage from '../pages/auth/LoginPage';
import * as domainServices from '../services/domainServices';
import { sanitizeNationalPhoneInput, validateAndFormatPhone } from '../utils/phoneUtils';

describe('Gmail Email OTP Verification, Non-Exposure & India (+91) Default Phone Workflow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('prevents duplicate +91 country codes and validates Indian vs international numbers', () => {
    expect(sanitizeNationalPhoneInput('+91-9876543210', '+91')).toEqual({
      dialCode: '+91',
      nationalDigits: '9876543210',
    });
    expect(sanitizeNationalPhoneInput('09876543210', '+91')).toEqual({
      dialCode: '+91',
      nationalDigits: '9876543210',
    });
    expect(sanitizeNationalPhoneInput('919876543210', '+91')).toEqual({
      dialCode: '+91',
      nationalDigits: '9876543210',
    });

    expect(validateAndFormatPhone('9876543210', '+91')).toEqual({
      valid: true,
      e164: '+919876543210',
      nationalDigits: '9876543210',
      error: null,
    });

    // Rejects invalid Indian number starting with 4
    expect(validateAndFormatPhone('4876543210', '+91').valid).toBe(false);

    // Accepts US (+1) 10-digit number
    expect(validateAndFormatPhone('4155552671', '+1')).toEqual({
      valid: true,
      e164: '+14155552671',
      nationalDigits: '4155552671',
      error: null,
    });
  });

  it('defaults RegisterPage to India (+91), sends Email OTP with 60s cooldown, never displays OTP on website, and registers', async () => {
    const sendEmailSpy = vi.spyOn(domainServices.authApi, 'sendEmailOtp').mockResolvedValue({
      message: 'OTP sent successfully to p***a@gmail.com.',
      normalizedEmail: 'priya@gmail.com',
      maskedEmail: 'p***a@gmail.com',
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
      deliveryMode: 'LIVE_EMAIL',
      provider: 'GMAIL_SMTP',
    });
    const verifyEmailSpy = vi.spyOn(domainServices.authApi, 'verifyEmailOtp').mockResolvedValue({
      verified: true,
      message: 'Email verified successfully.',
      normalizedEmail: 'priya@gmail.com',
      emailVerificationToken: 'signed-email-proof-token',
    });
    const registerSpy = vi.spyOn(domainServices.authApi, 'register').mockResolvedValue({
      accessToken: 'acc-tok',
      refreshToken: 'ref-tok',
      user: {
        userId: 55,
        fullName: 'Priya Sharma',
        email: 'priya@gmail.com',
        emailVerified: true,
        phone: '+919876501234',
        phoneVerified: false,
        role: 'CUSTOMER',
      },
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/register']}>
        <ToastProvider>
          <AuthProvider>
            <RegisterPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    // Verify default +91 and Indian Flag SVG are rendered immediately
    expect(screen.getByLabelText('India Flag')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /select country code/i })).toHaveTextContent('+91');

    await user.type(screen.getByLabelText(/full name/i), 'Priya Sharma');
    await user.type(screen.getByLabelText(/email address/i), 'priya@gmail.com');
    await user.type(screen.getByLabelText(/mobile phone/i), '+919876501234');
    expect(screen.getByLabelText(/mobile phone/i)).toHaveValue('9876501234');

    await user.type(screen.getByLabelText(/^password$/i), 'Secret@123');
    await user.type(screen.getByLabelText(/confirm password/i), 'Secret@123');

    // Attempt register before Email OTP verification -> blocked
    await user.click(screen.getByRole('button', { name: /^register$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/verify your email address/i);

    // Request Email OTP
    await user.click(screen.getByRole('button', { name: /send otp/i }));
    expect(sendEmailSpy).toHaveBeenCalledWith({
      email: 'priya@gmail.com',
      fullName: 'Priya Sharma',
      purpose: 'REGISTRATION',
    });

    // Confirm 60s cooldown is active AND OTP is NEVER rendered anywhere on the page
    expect(await screen.findByText(/Resend \(60s\)/i)).toBeInTheDocument();
    expect(screen.queryByTestId('dev-otp-code')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('654321');
    expect(document.body.textContent).not.toMatch(/Development Mode OTP/i);

    // Enter & Verify 6-digit OTP received in Gmail inbox
    await user.type(screen.getByLabelText(/6-digit email otp/i), '654321');
    await user.click(screen.getByRole('button', { name: /verify otp/i }));
    await waitFor(() => {
      expect(verifyEmailSpy).toHaveBeenCalledWith({
        email: 'priya@gmail.com',
        otp: '654321',
        purpose: 'REGISTRATION',
      });
      expect(screen.getByText('Verified')).toBeInTheDocument();
    });

    // Complete Registration
    await user.click(screen.getByRole('button', { name: /^register$/i }));
    await waitFor(() => {
      expect(registerSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'priya@gmail.com',
          countryCode: '+91',
          phone: '+919876501234',
          emailVerificationToken: 'signed-email-proof-token',
        })
      );
    });
  });

  it('supports Email OTP Login without exposing OTP and handles optional SMS provider error honestly', async () => {
    vi.spyOn(domainServices.authApi, 'sendEmailOtp').mockResolvedValue({
      message: 'OTP sent successfully to p***a@gmail.com.',
      normalizedEmail: 'priya@gmail.com',
      maskedEmail: 'p***a@gmail.com',
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
      deliveryMode: 'LIVE_EMAIL',
      provider: 'GMAIL_SMTP',
    });
    const emailOtpLoginSpy = vi.spyOn(domainServices.authApi, 'loginWithEmailOtp').mockResolvedValue({
      accessToken: 'acc',
      refreshToken: 'ref',
      user: { userId: 9, fullName: 'Priya Sharma', email: 'priya@gmail.com', role: 'CUSTOMER' },
    });
    vi.spyOn(domainServices.authApi, 'sendOtp').mockRejectedValue({
      response: {
        data: {
          errorCode: 'SMS_PROVIDER_NOT_CONFIGURED',
          message: 'SMS gateway is not configured. Please use Email OTP verification.',
        },
      },
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('tab', { name: /use otp/i }));

    // Test optional SMS honesty first (+1 US country dropdown switch -> honest error when unconfigured)
    await user.click(screen.getByRole('button', { name: /mobile sms/i }));
    await user.click(screen.getByRole('button', { name: /select country code/i }));
    await user.click(screen.getByRole('option', { name: /united states/i }));
    await user.type(screen.getByLabelText(/registered mobile number/i), '4155552671');
    await user.click(screen.getByRole('button', { name: /send login otp/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/SMS gateway is not configured/i);

    // Switch back to primary Email OTP -> sends cleanly without displaying OTP
    await user.click(screen.getByRole('button', { name: /^email otp$/i }));
    await user.type(screen.getByLabelText(/registered email address/i), 'priya@gmail.com');
    await user.click(screen.getByRole('button', { name: /send login otp/i }));

    expect((await screen.findAllByText(/OTP sent successfully/i)).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('dev-login-otp')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('778899');

    await user.type(screen.getByLabelText(/6-digit verification otp/i), '778899');
    await user.click(screen.getByRole('button', { name: /verify otp & sign in/i }));

    await waitFor(() => {
      expect(emailOtpLoginSpy).toHaveBeenCalledWith({
        email: 'priya@gmail.com',
        otp: '778899',
      });
    });
  });
});
