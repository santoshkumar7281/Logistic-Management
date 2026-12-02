import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authApi } from '../../services/domainServices';
import LogiTrackLogo from '../../components/landing/LogiTrackLogo';
import ThreeErrorBoundary from '../../components/three/ThreeErrorBoundary';
import PhoneCountryInput, { CountryFlagSvg } from '../../components/PhoneCountryInput';
import {
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY_CODE,
  getCountryByDialCode,
  sanitizeNationalPhoneInput,
  validateAndFormatPhone,
} from '../../utils/phoneUtils';
import { extractErrorMessage, resolveRoleHomePath } from '../../utils/formatters';

const Auth3DBackground = lazy(() => import('../../components/landing/Auth3DBackground'));

const REMEMBERED_ID_KEY = 'logitrack_remembered_identifier';

const DEV_SAMPLE_IDENTIFIERS = [
  { label: 'Admin', email: 'admin@logitrack.com' },
  { label: 'Manager', email: 'manager@logitrack.com' },
  { label: 'Driver (David)', email: 'david.driver@logitrack.com' },
  { label: 'Customer (Priya)', email: 'priya.sharma@example.com' },
];

export default function LoginPage() {
  const { login, loginWithOtp, loginWithEmailOtp } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  // 'PASSWORD' | 'OTP'
  const [authMode, setAuthMode] = useState('PASSWORD');
  // Within OTP tab: 'EMAIL' (primary working Gmail SMTP) | 'SMS' (optional future SMS gateway)
  const [otpChannel, setOtpChannel] = useState('EMAIL');

  // Password Login State (supports Email OR Mobile with default +91 selector)
  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [identifier, setIdentifier] = useState(() => localStorage.getItem(REMEMBERED_ID_KEY) || '');
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem(REMEMBERED_ID_KEY)));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const pickerRef = useRef(null);

  // OTP Login State (never displays OTP on website)
  const [otpEmail, setOtpEmail] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpStatusMessage, setOtpStatusMessage] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const selectedCountry = getCountryByDialCode(countryCode);
  const looksLikePhone =
    identifier.trim().length > 0 && !identifier.includes('@') && /^[\d+\s()-]+$/.test(identifier.trim());

  useEffect(() => {
    if (cooldownSec <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSec]);

  useEffect(() => {
    const onOutside = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) {
        setCountryMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleIdentifierChange = (e) => {
    const val = e.target.value;
    if (val && !val.includes('@') && /^[\d+\s()-]+$/.test(val)) {
      const { dialCode: detectedDial, nationalDigits } = sanitizeNationalPhoneInput(val, countryCode);
      if (detectedDial !== countryCode) {
        setCountryCode(detectedDial);
      }
      setIdentifier(nationalDigits);
      return;
    }
    setIdentifier(val);
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const raw = identifier.trim();
    if (!raw || !password) {
      setFormError('Please enter your email or phone number and password.');
      return;
    }

    let finalIdentifier = raw;
    if (!raw.includes('@')) {
      const check = validateAndFormatPhone(raw, countryCode);
      if (!check.valid) {
        setFormError(check.error);
        return;
      }
      finalIdentifier = check.e164;
    }

    setSubmitting(true);
    try {
      const loggedInUser = await login(finalIdentifier, password, countryCode);
      if (rememberMe) {
        localStorage.setItem(REMEMBERED_ID_KEY, raw);
      } else {
        localStorage.removeItem(REMEMBERED_ID_KEY);
      }
      toast.success(`Welcome back, ${loggedInUser.fullName}!`);
      navigate(resolveRoleHomePath(loggedInUser.role), { replace: true });
    } catch (err) {
      const msg = extractErrorMessage(err, 'Invalid credentials.');
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendLoginOtp = async () => {
    setFormError('');
    setOtpStatusMessage('');

    if (otpChannel === 'EMAIL') {
      const cleanEmail = otpEmail.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setFormError('Please enter your registered email address.');
        return;
      }

      setSendingOtp(true);
      try {
        const res = await authApi.sendEmailOtp({
          email: cleanEmail,
          purpose: 'LOGIN',
        });
        setOtpSent(true);
        setOtpCode('');
        setCooldownSec(res.resendCooldownSeconds || 60);
        setOtpStatusMessage(res.message || 'OTP sent successfully.');
        toast.success(res.message || 'OTP sent successfully.');
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to send login OTP email.');
        setFormError(msg);
        toast.error(msg);
      } finally {
        setSendingOtp(false);
      }
      return;
    }

    const check = validateAndFormatPhone(otpPhone, countryCode);
    if (!check.valid) {
      setFormError(check.error);
      return;
    }

    setSendingOtp(true);
    try {
      const res = await authApi.sendOtp({
        countryCode,
        phone: check.nationalDigits,
        purpose: 'LOGIN',
      });
      setOtpSent(true);
      setOtpCode('');
      setCooldownSec(res.resendCooldownSeconds || 60);
      setOtpStatusMessage(res.message || 'OTP sent successfully.');
      toast.success(res.message || 'OTP sent successfully.');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Unable to send login SMS OTP.');
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleOtpLoginSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setFormError('Please enter the 6-digit numeric OTP.');
      return;
    }

    if (otpChannel === 'EMAIL') {
      const cleanEmail = otpEmail.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setFormError('Please enter a valid registered email address.');
        return;
      }
      setSubmitting(true);
      try {
        const loggedInUser = await loginWithEmailOtp({
          email: cleanEmail,
          otp: otpCode.trim(),
        });
        toast.success(`Welcome back, ${loggedInUser.fullName}!`);
        navigate(resolveRoleHomePath(loggedInUser.role), { replace: true });
      } catch (err) {
        const msg = extractErrorMessage(err, 'Invalid or expired OTP.');
        setFormError(msg);
        toast.error(msg);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const check = validateAndFormatPhone(otpPhone, countryCode);
    if (!check.valid) {
      setFormError(check.error);
      return;
    }

    setSubmitting(true);
    try {
      const loggedInUser = await loginWithOtp({
        countryCode,
        phone: check.nationalDigits,
        otp: otpCode.trim(),
      });
      toast.success(`Welcome back, ${loggedInUser.fullName}!`);
      navigate(resolveRoleHomePath(loggedInUser.role), { replace: true });
    } catch (err) {
      const msg = extractErrorMessage(err, 'Invalid or expired OTP.');
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#040b18] text-slate-100">
      {/* Live Interactive 3D Logistics Backdrop */}
      <ThreeErrorBoundary>
        <Suspense fallback={null}>
          <Auth3DBackground variant="login" />
        </Suspense>
      </ThreeErrorBoundary>

      {/* Top Glass Header Bar */}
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
            to="/register"
            className="rounded-full bg-gradient-to-r from-blue-600 to-cyan-400 px-4 py-2 font-bold text-white shadow-[0_0_20px_rgba(56,189,248,0.4)] transition hover:brightness-110"
          >
            Register
          </Link>
        </div>
      </header>

      {/* Main Split 3D Showcase + Glassmorphism Login Card */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-10 px-4 py-6 sm:px-6 lg:flex-row lg:justify-between lg:px-8">
        {/* Left Futuristic Showcase Copy */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="hidden max-w-lg space-y-6 lg:block"
        >
          <div className="lt-glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-cyan-300">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>JWT &amp; Gmail OTP Secured Control Plane</span>
          </div>

          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-white">
            Welcome Back to{' '}
            <span className="bg-gradient-to-r from-cyan-300 to-blue-500 bg-clip-text text-transparent">
              LogiTrack
            </span>{' '}
            Command Center.
          </h1>

          <p className="text-sm leading-relaxed text-slate-300">
            Access your role-tailored workspace—from Executive Fleet Analytics and AI Delay Risk
            Triage to Live Driver Route Guidance and Smart Customer Delivery Tracking.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
            <div className="lt-glass-panel rounded-xl p-3.5">
              <p className="font-bold text-cyan-300">Instant Role Routing</p>
              <p className="mt-1 text-slate-400">Admin, Manager, Driver &amp; Customer portals</p>
            </div>
            <div className="lt-glass-panel rounded-xl p-3.5">
              <p className="font-bold text-cyan-300">Gmail SMTP OTP</p>
              <p className="mt-1 text-slate-400">Sign in with password or 6-digit email OTP</p>
            </div>
          </div>

          <div>
            <Link
              to="/track"
              className="lt-glass-pill inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition hover:border-cyan-300/60 hover:text-cyan-200"
            >
              <Search className="h-4 w-4 text-cyan-400" /> Public Shipment Tracker →
            </Link>
          </div>
        </motion.div>

        {/* Right 3D Glassmorphism Login Card */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md"
        >
          <div className="lt-auth-card lt-glow-border rounded-3xl p-6 sm:p-8">
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-bold text-cyan-300">
              <Sparkles className="h-3 w-3" /> Welcome Back
            </div>
            <h2 className="mt-1 text-2xl font-extrabold text-white">Sign in to LogiTrack</h2>
            <p className="mt-1 text-xs text-slate-400">
              Authenticate with password or 6-digit Email OTP
            </p>

            {/* Auth Mode Switcher */}
            <div
              role="tablist"
              aria-label="Authentication method"
              className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/75 p-1 text-xs font-bold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'PASSWORD'}
                onClick={() => {
                  setAuthMode('PASSWORD');
                  setFormError('');
                }}
                className={`rounded-lg py-2 transition ${
                  authMode === 'PASSWORD'
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Use Password
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'OTP'}
                onClick={() => {
                  setAuthMode('OTP');
                  setFormError('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  authMode === 'OTP'
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Mail className="h-3.5 w-3.5" /> Use OTP
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200"
              >
                {formError}
              </div>
            )}

            {authMode === 'PASSWORD' ? (
              <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="identifier" className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Email or Phone Number
                  </label>
                  <div
                    ref={pickerRef}
                    className="relative flex items-stretch rounded-xl border border-slate-700/80 bg-slate-950/75 transition focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-400/25"
                  >
                    <button
                      type="button"
                      aria-label="Select country code"
                      onClick={() => setCountryMenuOpen((o) => !o)}
                      className="flex shrink-0 items-center gap-1.5 rounded-l-xl border-r border-slate-700/80 bg-slate-900/90 px-2.5 py-2 text-xs font-bold text-slate-100 hover:bg-slate-800"
                    >
                      {identifier.includes('@') ? (
                        <Mail className="h-4 w-4 text-cyan-300" />
                      ) : (
                        <>
                          <CountryFlagSvg iso={selectedCountry.iso} />
                          <span>{selectedCountry.dialCode}</span>
                          <ChevronDown className="h-3 w-3 text-cyan-300" />
                        </>
                      )}
                    </button>

                    <input
                      id="identifier"
                      type="text"
                      value={identifier}
                      onChange={handleIdentifierChange}
                      placeholder="name@company.com or 9876543210"
                      className="w-full min-w-0 rounded-r-xl bg-transparent px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
                      autoComplete="username"
                    />

                    {countryMenuOpen && !identifier.includes('@') && (
                      <ul
                        role="listbox"
                        aria-label="Login country codes"
                        className="absolute left-0 top-full z-30 mt-1.5 max-h-56 w-64 overflow-y-auto rounded-xl border border-cyan-400/25 bg-[#07142b] py-1 shadow-xl"
                      >
                        {COUNTRY_OPTIONS.map((opt) => (
                          <li key={opt.iso}>
                            <button
                              type="button"
                              onClick={() => {
                                setCountryCode(opt.dialCode);
                                setCountryMenuOpen(false);
                              }}
                              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/5"
                            >
                              <span className="flex items-center gap-2">
                                <CountryFlagSvg iso={opt.iso} />
                                <span>{opt.name}</span>
                              </span>
                              <span className="font-mono font-semibold text-cyan-300">{opt.dialCode}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {looksLikePhone && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Signing in with mobile:{' '}
                      <span className="font-mono font-semibold text-cyan-300">
                        {selectedCountry.dialCode}
                        {identifier}
                      </span>
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label htmlFor="password" className="block text-xs font-semibold text-slate-200">
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs font-semibold text-cyan-300 transition hover:text-cyan-200"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="lt-input-dark pl-10 pr-10"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-cyan-300"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-400"
                    />
                    <span>Remember my email / phone</span>
                  </label>
                </div>

                <button type="submit" disabled={submitting} className="lt-btn-electric w-full py-3">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Signing in...
                    </>
                  ) : (
                    'Login'
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleOtpLoginSubmit} className="mt-5 space-y-4" noValidate>
                {/* Primary Email OTP vs Optional SMS OTP */}
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/75 p-1 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpChannel('EMAIL');
                      setOtpSent(false);
                      setOtpStatusMessage('');
                      setFormError('');
                    }}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
                      otpChannel === 'EMAIL' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" /> Email OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpChannel('SMS');
                      setOtpSent(false);
                      setOtpStatusMessage('');
                      setFormError('');
                    }}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
                      otpChannel === 'SMS' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" /> Mobile SMS (Optional)
                  </button>
                </div>

                {otpChannel === 'EMAIL' ? (
                  <div>
                    <label htmlFor="otp-login-email" className="mb-1.5 block text-xs font-semibold text-slate-200">
                      Registered Email Address
                    </label>
                    <input
                      id="otp-login-email"
                      type="email"
                      value={otpEmail}
                      onChange={(e) => {
                        setOtpEmail(e.target.value);
                        setOtpSent(false);
                        setOtpStatusMessage('');
                      }}
                      placeholder="priya@gmail.com"
                      className="lt-input-dark"
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="otp-login-phone" className="mb-1.5 block text-xs font-semibold text-slate-200">
                      Registered Mobile Number
                    </label>
                    <PhoneCountryInput
                      id="otp-login-phone"
                      theme="dark"
                      countryCode={countryCode}
                      onCountryChange={(next) => {
                        setCountryCode(next);
                        setOtpSent(false);
                        setOtpStatusMessage('');
                      }}
                      phone={otpPhone}
                      onPhoneChange={(digits) => {
                        setOtpPhone(digits);
                        setOtpSent(false);
                        setOtpStatusMessage('');
                      }}
                    />
                  </div>
                )}

                {!otpSent ? (
                  <button
                    type="button"
                    disabled={sendingOtp || cooldownSec > 0}
                    onClick={handleSendLoginOtp}
                    className="lt-btn-electric w-full py-3"
                  >
                    {sendingOtp
                      ? 'Sending 6-Digit OTP...'
                      : cooldownSec > 0
                        ? `Wait ${cooldownSec}s to Resend`
                        : 'Send Login OTP'}
                  </button>
                ) : (
                  <div className="space-y-3">
                    {otpStatusMessage && (
                      <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
                        {otpStatusMessage}
                      </div>
                    )}

                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label htmlFor="login-otp-input" className="block text-xs font-semibold text-slate-200">
                          6-Digit Verification OTP
                        </label>
                        <button
                          type="button"
                          disabled={sendingOtp || cooldownSec > 0}
                          onClick={handleSendLoginOtp}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200 disabled:text-slate-500"
                        >
                          <RefreshCw className="h-3 w-3" />
                          {cooldownSec > 0 ? `Resend in ${cooldownSec}s` : 'Resend OTP'}
                        </button>
                      </div>
                      <input
                        id="login-otp-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        className="lt-input-dark text-center font-mono text-base tracking-widest"
                      />
                      <p className="mt-1 text-[11px] text-slate-400">
                        Valid for 5 minutes • Single-use verification
                      </p>
                    </div>

                    <button type="submit" disabled={submitting} className="lt-btn-electric w-full py-3">
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Verifying &amp; Signing in...
                        </>
                      ) : (
                        'Verify OTP & Sign In'
                      )}
                    </button>
                  </div>
                )}
              </form>
            )}

            {/* Dev Sample Account Identifier Picker */}
            {import.meta.env.DEV && authMode === 'PASSWORD' && (
              <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/65 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Dev Sample Accounts (Select Identifier)
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DEV_SAMPLE_IDENTIFIERS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => setIdentifier(acc.email)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400 hover:text-cyan-300"
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400">
              <span>
                New customer?{' '}
                <Link to="/register" className="font-bold text-cyan-300 hover:text-cyan-200">
                  Create account
                </Link>
              </span>
              <Link to="/track" className="font-semibold text-slate-300 hover:text-cyan-300">
                Track Parcel →
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
