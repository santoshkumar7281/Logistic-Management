import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, KeyRound, Loader2, Mail, RefreshCw, Smartphone } from 'lucide-react';
import { authApi } from '../../services/domainServices';
import { useToast } from '../../context/ToastContext';
import LogiTrackLogo from '../../components/landing/LogiTrackLogo';
import ThreeErrorBoundary from '../../components/three/ThreeErrorBoundary';
import PhoneCountryInput from '../../components/PhoneCountryInput';
import { DEFAULT_COUNTRY_CODE, validateAndFormatPhone } from '../../utils/phoneUtils';
import { extractErrorMessage } from '../../utils/formatters';

const Auth3DBackground = lazy(() => import('../../components/landing/Auth3DBackground'));

export default function ForgotPasswordPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  // 'EMAIL' (default working Gmail SMTP) | 'MOBILE' (optional SMS gateway, India +91 default)
  const [channel, setChannel] = useState('EMAIL');
  const [step, setStep] = useState(1);

  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statusBanner, setStatusBanner] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (cooldownSec <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSec]);

  const requestOtpCode = async () => {
    setError('');
    if (channel === 'EMAIL') {
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Please enter your registered email address.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await authApi.forgotPassword(email.trim().toLowerCase());
        setCooldownSec(60);
        setStatusBanner(res.message || 'OTP sent successfully.');
        toast.success(res.message || 'OTP sent successfully.');
        setStep(2);
      } catch (err) {
        setError(extractErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
    } else {
      const check = validateAndFormatPhone(phone, countryCode);
      if (!check.valid) {
        setError(check.error);
        return;
      }
      setSubmitting(true);
      try {
        const res = await authApi.sendOtp({
          countryCode,
          phone: check.nationalDigits,
          purpose: 'PASSWORD_RESET',
        });
        setCooldownSec(res.resendCooldownSeconds || 60);
        setStatusBanner(res.message || 'OTP sent successfully.');
        toast.success(res.message || 'OTP sent successfully.');
        setStep(2);
      } catch (err) {
        setError(extractErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    await requestOtpCode();
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter a valid 6-digit numeric OTP.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      let res;
      if (channel === 'MOBILE') {
        const check = validateAndFormatPhone(phone, countryCode);
        if (!check.valid) {
          setError(check.error);
          setSubmitting(false);
          return;
        }
        res = await authApi.resetPasswordWithMobileOtp({
          countryCode,
          phone: check.nationalDigits,
          otp: otp.trim(),
          newPassword,
        });
      } else {
        res = await authApi.resetPassword({
          email: email.trim().toLowerCase(),
          otp: otp.trim(),
          newPassword,
        });
      }
      toast.success(res.message);
      navigate('/login');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#040b18] text-slate-100">
      <ThreeErrorBoundary>
        <Suspense fallback={null}>
          <Auth3DBackground variant="recovery" />
        </Suspense>
      </ThreeErrorBoundary>

      <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link to="/" aria-label="LogiTrack Home">
          <LogiTrackLogo />
        </Link>
        <Link
          to="/login"
          className="lt-glass-pill inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white transition hover:border-cyan-300/60"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Login
        </Link>
      </header>

      <div className="relative z-10 flex flex-1 items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="lt-auth-card lt-glow-border w-full max-w-md rounded-3xl p-6 sm:p-8"
        >
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-extrabold text-white">
            {step === 1 ? 'Forgot Password' : 'Verify OTP & Reset Password'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {step === 1
              ? 'Receive a 6-digit OTP (5-minute validity) via Gmail Email OTP or optional SMS.'
              : `Enter the 6-digit verification code sent to ${channel === 'MOBILE' ? `${countryCode}${phone}` : email}`}
          </p>

          {step === 1 && (
            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/75 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setChannel('EMAIL');
                  setError('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  channel === 'EMAIL'
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Mail className="h-3.5 w-3.5" /> Email OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannel('MOBILE');
                  setError('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  channel === 'MOBILE'
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" /> Mobile SMS (Optional)
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {error}
            </div>
          )}

          {statusBanner && step === 2 && (
            <div className="mt-4 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
              {statusBanner}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleRequestOtp} className="mt-5 space-y-4" noValidate>
              {channel === 'EMAIL' ? (
                <div>
                  <label htmlFor="reset-email" className="mb-1 block text-xs font-semibold text-slate-200">
                    Account Email
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="lt-input-dark"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="reset-phone" className="mb-1 block text-xs font-semibold text-slate-200">
                    Registered Mobile Number
                  </label>
                  <PhoneCountryInput
                    id="reset-phone"
                    theme="dark"
                    countryCode={countryCode}
                    onCountryChange={setCountryCode}
                    phone={phone}
                    onPhoneChange={setPhone}
                  />
                </div>
              )}
              <button type="submit" disabled={submitting} className="lt-btn-electric w-full py-3">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Sending OTP...
                  </>
                ) : (
                  'Send 6-Digit OTP'
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="mt-5 space-y-4" noValidate>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="otp" className="block text-xs font-semibold text-slate-200">
                    6-Digit OTP Code
                  </label>
                  <button
                    type="button"
                    disabled={submitting || cooldownSec > 0}
                    onClick={requestOtpCode}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200 disabled:text-slate-500"
                  >
                    <RefreshCw className="h-3 w-3" />
                    {cooldownSec > 0 ? `Resend in ${cooldownSec}s` : 'Resend OTP'}
                  </button>
                </div>
                <input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="lt-input-dark text-center font-mono text-base tracking-widest"
                />
              </div>
              <div>
                <label htmlFor="newPassword" className="mb-1 block text-xs font-semibold text-slate-200">
                  New Password
                </label>
                <input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="lt-input-dark"
                />
              </div>
              <button type="submit" disabled={submitting} className="lt-btn-electric w-full py-3">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Updating Password...
                  </>
                ) : (
                  'Verify OTP & Reset Password'
                )}
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-slate-800 pt-4 text-center text-xs text-slate-400">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
