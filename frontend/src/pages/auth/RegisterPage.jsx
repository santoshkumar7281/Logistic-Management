import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Mail, RefreshCw, ShieldCheck, Truck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authApi } from '../../services/domainServices';
import PhoneCountryInput from '../../components/PhoneCountryInput';
import { DEFAULT_COUNTRY_CODE, validateAndFormatPhone } from '../../utils/phoneUtils';
import { extractErrorMessage } from '../../utils/formatters';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  // Real Email OTP Verification State (Gmail SMTP)
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [emailVerificationToken, setEmailVerificationToken] = useState(null);
  const [verifiedEmail, setVerifiedEmail] = useState(null);
  const [otpInfo, setOtpInfo] = useState(null);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldownSec <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSec]);

  const resetEmailVerification = () => {
    setEmailVerificationToken(null);
    setVerifiedEmail(null);
    setOtpSent(false);
    setOtpCode('');
    setOtpInfo(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (name === 'email' && (verifiedEmail || otpSent)) {
      resetEmailVerification();
    }
  };

  const handleCountryChange = (nextDial) => {
    setCountryCode(nextDial);
  };

  const handlePhoneChange = (nationalDigits) => {
    setForm((prev) => ({ ...prev, phone: nationalDigits }));
  };

  const handleSendOtp = async () => {
    setError('');
    const trimmedEmail = form.email.trim().toLowerCase();
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address before requesting an OTP.');
      return;
    }

    setSendingOtp(true);
    try {
      const res = await authApi.sendEmailOtp({
        email: trimmedEmail,
        fullName: form.fullName.trim() || undefined,
        purpose: 'REGISTRATION',
      });
      setOtpSent(true);
      setOtpCode('');
      setCooldownSec(res.resendCooldownSeconds || 60);
      setOtpInfo(res.message);
      toast.success(res.message || 'OTP sent successfully.');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to send verification OTP email.');
      setError(msg);
      toast.error(msg);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    const trimmedEmail = form.email.trim().toLowerCase();
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError('Please enter a valid 6-digit numeric OTP.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await authApi.verifyEmailOtp({
        email: trimmedEmail,
        otp: otpCode.trim(),
        purpose: 'REGISTRATION',
      });
      setEmailVerificationToken(res.emailVerificationToken);
      setVerifiedEmail(res.normalizedEmail || trimmedEmail);
      toast.success('Email address verified!');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Invalid or expired OTP.');
      setError(msg);
      toast.error(msg);
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.fullName.trim() || !form.email.trim() || !form.phone.trim() || !form.password) {
      setError('All fields are required.');
      return;
    }

    if (!EMAIL_PATTERN.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    const phoneCheck = validateAndFormatPhone(form.phone, countryCode);
    if (!phoneCheck.valid) {
      setError(phoneCheck.error);
      return;
    }

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!emailVerificationToken) {
      setError('Please verify your email address using the 6-digit OTP sent to your inbox before registering.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        countryCode,
        phone: phoneCheck.e164,
        password: form.password,
        emailVerificationToken,
      });
      toast.success('Customer account created successfully!');
      navigate('/customer', { replace: true });
    } catch (err) {
      const msg = extractErrorMessage(err, 'Unable to register account.');
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl">
        <div className="flex items-center gap-2.5 mb-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shrink-0">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Create Customer Account</h1>
            <p className="text-xs text-slate-500">Ship, track, and manage deliveries on LogiTrack</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          <div>
            <label htmlFor="fullName" className="block text-xs font-semibold text-slate-700 mb-1">
              Full Name
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              value={form.fullName}
              onChange={handleChange}
              placeholder="Priya Sharma"
              className="input-field"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="email" className="block text-xs font-semibold text-slate-700">
                Email Address
              </label>
              {verifiedEmail ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  disabled={sendingOtp || cooldownSec > 0}
                  onClick={handleSendOtp}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700 disabled:text-slate-400"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {sendingOtp
                    ? 'Sending OTP...'
                    : cooldownSec > 0
                      ? `Resend OTP in ${cooldownSec}s`
                      : otpSent
                        ? 'Resend OTP'
                        : 'Send OTP'}
                </button>
              )}
            </div>
            <input
              id="email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="priya@gmail.com"
              className="input-field"
            />
          </div>

          {/* 6-Digit Email OTP Verification Box (Never displays OTP value) */}
          {otpSent && !verifiedEmail && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-2.5">
              {otpInfo && <p className="text-[11px] font-medium text-slate-700">{otpInfo}</p>}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="register-otp"
                  aria-label="6-Digit Email OTP"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="input-field font-mono tracking-widest text-center sm:flex-1"
                />
                <button
                  type="button"
                  disabled={verifyingOtp || otpCode.length !== 6}
                  onClick={handleVerifyOtp}
                  className="btn-primary py-2 px-4 text-xs shrink-0"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {verifyingOtp ? 'Verifying...' : 'Verify OTP'}
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Check your Gmail inbox • Valid for 5 minutes</span>
                <button
                  type="button"
                  disabled={sendingOtp || cooldownSec > 0}
                  onClick={handleSendOtp}
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 disabled:text-slate-400"
                >
                  <RefreshCw className="h-3 w-3" />
                  {cooldownSec > 0 ? `Resend (${cooldownSec}s)` : 'Resend Code'}
                </button>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="phone" className="block text-xs font-semibold text-slate-700 mb-1">
              Mobile Phone
            </label>
            <PhoneCountryInput
              id="phone"
              countryCode={countryCode}
              onCountryChange={handleCountryChange}
              phone={form.phone}
              onPhoneChange={handlePhoneChange}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                value={form.password}
                onChange={handleChange}
                placeholder="Min 8 characters"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="confirmPassword" className="block text-xs font-semibold text-slate-700 mb-1">
                Confirm Password
              </label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                value={form.confirmPassword}
                onChange={handleChange}
                placeholder="Re-enter password"
                className="input-field"
              />
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full mt-2">
            {submitting ? 'Creating Account...' : 'Register'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-blue-600 hover:text-blue-700">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
