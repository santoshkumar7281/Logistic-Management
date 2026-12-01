import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, Eye, EyeOff, Lock, Mail, RefreshCw, Search, ShieldCheck, Smartphone, Truck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authApi } from '../../services/domainServices';
import PhoneCountryInput, { CountryFlagSvg } from '../../components/PhoneCountryInput';
import {
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY_CODE,
  getCountryByDialCode,
  sanitizeNationalPhoneInput,
  validateAndFormatPhone,
} from '../../utils/phoneUtils';
import { extractErrorMessage, resolveRoleHomePath } from '../../utils/formatters';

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

  // 'PASSWORD' | 'OTP'
  const [authMode, setAuthMode] = useState('PASSWORD');
  // Within OTP tab: 'EMAIL' (primary working Gmail SMTP) | 'SMS' (optional future SMS gateway)
  const [otpChannel, setOtpChannel] = useState('EMAIL');

  // Password Login State (supports Email OR Mobile with default +91 selector)
  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [identifier, setIdentifier] = useState('');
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
  const looksLikePhone = identifier.trim().length > 0 && !identifier.includes('@') && /^[\d+\s()-]+$/.test(identifier.trim());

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
    <div className="flex min-h-screen bg-slate-100">
      {/* Left Brand Showcase (Desktop) */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-gradient-to-br from-navy-900 via-navy-800 to-blue-900 p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 shadow-lg">
            <Truck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">LogiTrack</h1>
            <p className="text-xs text-blue-200">Intelligent Logistics &amp; Delivery Optimization</p>
          </div>
        </div>

        <div className="max-w-md space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-blue-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> AI-Powered Supply Chain Suite
          </span>
          <h2 className="text-3xl font-extrabold leading-tight">
            Unified Fleet Dispatch, Live GPS Telemetry &amp; Smart Route Optimization.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Role-tailored workspaces for Administrators, Operations Managers, Mobile Drivers, and Customers—backed
            by real-time WebSocket tracking and Scikit-learn ETA forecasting.
          </p>
          <div className="pt-2">
            <Link
              to="/track"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              <Search className="h-4 w-4" /> Public Shipment Tracker
            </Link>
          </div>
        </div>

        <p className="text-xs text-slate-400">© {new Date().getFullYear()} LogiTrack Enterprise Platform</p>
      </div>

      {/* Right Login Card */}
      <div className="flex w-full lg:w-1/2 items-center justify-center p-4 sm:p-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl">
          <div className="flex items-center gap-2.5 lg:hidden mb-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Truck className="h-5 w-5" />
            </div>
            <span className="text-lg font-extrabold text-slate-900">LogiTrack</span>
          </div>

          <h2 className="text-2xl font-extrabold text-slate-900">Sign in to LogiTrack</h2>
          <p className="mt-1 text-xs text-slate-500">Authenticate with password or 6-digit Email OTP</p>

          {/* Auth Mode Switcher */}
          <div role="tablist" aria-label="Authentication method" className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'PASSWORD'}
              onClick={() => {
                setAuthMode('PASSWORD');
                setFormError('');
              }}
              className={`rounded-lg py-2 transition ${
                authMode === 'PASSWORD' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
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
                authMode === 'OTP' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className="h-3.5 w-3.5" /> Use OTP
            </button>
          </div>

          {formError && (
            <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          {authMode === 'PASSWORD' ? (
            <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4" noValidate>
              <div>
                <label htmlFor="identifier" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email or Phone Number
                </label>
                <div ref={pickerRef} className="relative flex items-stretch rounded-xl border border-slate-300 bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-500/20">
                  <button
                    type="button"
                    aria-label="Select country code"
                    onClick={() => setCountryMenuOpen((o) => !o)}
                    className="flex shrink-0 items-center gap-1.5 rounded-l-xl border-r border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    {identifier.includes('@') ? (
                      <Mail className="h-4 w-4 text-slate-500" />
                    ) : (
                      <>
                        <CountryFlagSvg iso={selectedCountry.iso} />
                        <span>{selectedCountry.dialCode}</span>
                        <ChevronDown className="h-3 w-3 text-slate-500" />
                      </>
                    )}
                  </button>

                  <input
                    id="identifier"
                    type="text"
                    value={identifier}
                    onChange={handleIdentifierChange}
                    placeholder="name@company.com or 9876543210"
                    className="w-full min-w-0 rounded-r-xl bg-transparent px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    autoComplete="username"
                  />

                  {countryMenuOpen && !identifier.includes('@') && (
                    <ul
                      role="listbox"
                      aria-label="Login country codes"
                      className="absolute left-0 top-full z-30 mt-1.5 max-h-56 w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
                    >
                      {COUNTRY_OPTIONS.map((opt) => (
                        <li key={opt.iso}>
                          <button
                            type="button"
                            onClick={() => {
                              setCountryCode(opt.dialCode);
                              setCountryMenuOpen(false);
                            }}
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                          >
                            <span className="flex items-center gap-2">
                              <CountryFlagSvg iso={opt.iso} />
                              <span>{opt.name}</span>
                            </span>
                            <span className="font-mono font-semibold text-slate-500">{opt.dialCode}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {looksLikePhone && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Signing in with mobile: <span className="font-mono font-semibold">{selectedCountry.dialCode}{identifier}</span>
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="password" className="block text-xs font-semibold text-slate-700">
                    Password
                  </label>
                  <Link to="/forgot-password" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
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
                    className="input-field pl-10 pr-10"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                {submitting ? 'Signing in...' : 'Login'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleOtpLoginSubmit} className="mt-5 space-y-4" noValidate>
              {/* Primary Email OTP vs Optional SMS OTP */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-1 text-[11px] font-semibold border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setOtpChannel('EMAIL');
                    setOtpSent(false);
                    setOtpStatusMessage('');
                    setFormError('');
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 ${
                    otpChannel === 'EMAIL' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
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
                  className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 ${
                    otpChannel === 'SMS' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" /> Mobile SMS (Optional)
                </button>
              </div>

              {otpChannel === 'EMAIL' ? (
                <div>
                  <label htmlFor="otp-login-email" className="block text-xs font-semibold text-slate-700 mb-1">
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
                    className="input-field"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="otp-login-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                    Registered Mobile Number
                  </label>
                  <PhoneCountryInput
                    id="otp-login-phone"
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
                  className="btn-primary w-full py-2.5"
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
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                      {otpStatusMessage}
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="login-otp-input" className="block text-xs font-semibold text-slate-700">
                        6-Digit Verification OTP
                      </label>
                      <button
                        type="button"
                        disabled={sendingOtp || cooldownSec > 0}
                        onClick={handleSendLoginOtp}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:text-slate-400"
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
                      className="input-field font-mono tracking-widest text-center text-base"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">Valid for 5 minutes • Single-use verification</p>
                  </div>

                  <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                    {submitting ? 'Verifying & Signing in...' : 'Verify OTP & Sign In'}
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Dev Sample Account Identifier Picker */}
          {import.meta.env.DEV && authMode === 'PASSWORD' && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Dev Sample Accounts (Select Identifier)
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DEV_SAMPLE_IDENTIFIERS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => setIdentifier(acc.email)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-500 hover:text-blue-600"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-600">
            <span>
              New customer?{' '}
              <Link to="/register" className="font-bold text-blue-600 hover:text-blue-700">
                Create account
              </Link>
            </span>
            <Link to="/track" className="font-semibold text-slate-500 hover:text-slate-800">
              Track Parcel →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
