import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authApi } from '../../services/domainServices';
import LogiTrackLogo from '../../components/landing/LogiTrackLogo';
import ThreeErrorBoundary from '../../components/three/ThreeErrorBoundary';
import PhoneCountryInput from '../../components/PhoneCountryInput';
import { DEFAULT_COUNTRY_CODE, validateAndFormatPhone } from '../../utils/phoneUtils';
import { extractErrorMessage } from '../../utils/formatters';

const Auth3DBackground = lazy(() => import('../../components/landing/Auth3DBackground'));

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);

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
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#040b18] text-slate-100">
      {/* Live 3D Fulfillment & Route Environment */}
      <ThreeErrorBoundary>
        <Suspense fallback={null}>
          <Auth3DBackground variant="register" />
        </Suspense>
      </ThreeErrorBoundary>

      {/* Top Navigation */}
      <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link to="/" aria-label="LogiTrack Home">
          <LogiTrackLogo />
        </Link>
        <div className="flex items-center gap-2.5 text-xs">
          <Link
            to="/"
            className="lt-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-semibold text-slate-200 transition hover:border-cyan-300/60 hover:text-cyan-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
          <Link
            to="/login"
            className="lt-glass-pill rounded-full px-4 py-2 font-bold text-white transition hover:border-cyan-300/60 hover:text-cyan-200"
          >
            Login
          </Link>
        </div>
      </header>

      {/* Main Split Showcase + Glassmorphism Registration Card */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-10 px-4 py-6 sm:px-6 lg:flex-row lg:justify-between lg:px-8">
        {/* Left Value Highlight (Desktop) */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, x: -22 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="hidden max-w-md space-y-5 lg:block"
        >
          <div className="lt-glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" /> Verified Customer Onboarding
          </div>
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight text-white">
            Start Shipping with{' '}
            <span className="bg-gradient-to-r from-cyan-300 to-blue-500 bg-clip-text text-transparent">
              Smart GPS &amp; AI ETA
            </span>
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Create your Customer account with real Gmail 6-digit OTP verification to unlock 6-digit
            India PIN auto-fill, interactive map pin booking, Razorpay Checkout, and live driver
            tracking.
          </p>
          <ul className="space-y-2.5 text-xs text-slate-300">
            {[
              'One-click "Use My Current Location" pickup detection',
              'Multi-post-office 6-digit India PIN auto-fill',
              'Razorpay Online & Cash on Delivery options',
              'Doorstep OTP + Proof-of-Delivery security',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-cyan-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        {/* Right 3D Glassmorphism Registration Form Card */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md"
        >
          <div className="lt-auth-card lt-glow-border rounded-3xl p-6 sm:p-8">
            <div className="mb-4">
              <h1 className="text-xl font-extrabold text-white">Create Customer Account</h1>
              <p className="mt-1 text-xs text-slate-400">
                Ship, track, and manage deliveries on LogiTrack
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              <div>
                <label htmlFor="fullName" className="mb-1 block text-xs font-semibold text-slate-200">
                  Full Name
                </label>
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  value={form.fullName}
                  onChange={handleChange}
                  placeholder="Priya Sharma"
                  className="lt-input-dark"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="email" className="block text-xs font-semibold text-slate-200">
                    Email Address
                  </label>
                  {verifiedEmail ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={sendingOtp || cooldownSec > 0}
                      onClick={handleSendOtp}
                      className="inline-flex items-center gap-1 text-xs font-bold text-cyan-300 hover:text-cyan-200 disabled:text-slate-500"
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
                  className="lt-input-dark"
                />
              </div>

              {/* 6-Digit Email OTP Verification Box (Never displays OTP value) */}
              {otpSent && !verifiedEmail && (
                <div className="space-y-2.5 rounded-xl border border-cyan-400/35 bg-cyan-950/35 p-3.5">
                  {otpInfo && <p className="text-[11px] font-medium text-cyan-100">{otpInfo}</p>}

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="register-otp"
                      aria-label="6-Digit Email OTP"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="lt-input-dark text-center font-mono tracking-widest sm:flex-1"
                    />
                    <button
                      type="button"
                      disabled={verifyingOtp || otpCode.length !== 6}
                      onClick={handleVerifyOtp}
                      className="lt-btn-electric shrink-0 px-4 py-2 text-xs"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      {verifyingOtp ? 'Verifying...' : 'Verify OTP'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>Check your Gmail inbox • Valid for 5 minutes</span>
                    <button
                      type="button"
                      disabled={sendingOtp || cooldownSec > 0}
                      onClick={handleSendOtp}
                      className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200 disabled:text-slate-500"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {cooldownSec > 0 ? `Resend (${cooldownSec}s)` : 'Resend Code'}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="phone" className="mb-1 block text-xs font-semibold text-slate-200">
                  Mobile Phone
                </label>
                <PhoneCountryInput
                  id="phone"
                  theme="dark"
                  countryCode={countryCode}
                  onCountryChange={handleCountryChange}
                  phone={form.phone}
                  onPhoneChange={handlePhoneChange}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="password" className="block text-xs font-semibold text-slate-200">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide characters' : 'Show characters'}
                      className="text-slate-400 hover:text-cyan-300"
                    >
                      {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Min 8 characters"
                    className="lt-input-dark"
                  />
                </div>
                <div>
                  <label htmlFor="confirmPassword" className="mb-1 block text-xs font-semibold text-slate-200">
                    Confirm Password
                  </label>
                  <input
                    id="confirmPassword"
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    value={form.confirmPassword}
                    onChange={handleChange}
                    placeholder="Re-enter password"
                    className="lt-input-dark"
                  />
                </div>
              </div>

              <button type="submit" disabled={submitting} className="lt-btn-electric mt-2 w-full py-3">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Creating Account...
                  </>
                ) : (
                  'Register'
                )}
              </button>
            </form>

            <p className="mt-5 border-t border-slate-800 pt-4 text-center text-xs text-slate-400">
              Already have an account?{' '}
              <Link to="/login" className="font-bold text-cyan-300 hover:text-cyan-200">
                Sign in
              </Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
