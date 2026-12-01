import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound, Mail, RefreshCw, Smartphone } from 'lucide-react';
import { authApi } from '../../services/domainServices';
import { useToast } from '../../context/ToastContext';
import PhoneCountryInput from '../../components/PhoneCountryInput';
import { DEFAULT_COUNTRY_CODE, validateAndFormatPhone } from '../../utils/phoneUtils';
import { extractErrorMessage } from '../../utils/formatters';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const navigate = useNavigate();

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
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 mb-4">
          <KeyRound className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">
          {step === 1 ? 'Forgot Password' : 'Verify OTP & Reset Password'}
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          {step === 1
            ? 'Receive a 6-digit OTP (5-minute validity) via Gmail Email OTP or optional SMS.'
            : `Enter the 6-digit verification code sent to ${channel === 'MOBILE' ? `${countryCode}${phone}` : email}`}
        </p>

        {step === 1 && (
          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setChannel('EMAIL');
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                channel === 'EMAIL' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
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
                channel === 'MOBILE' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" /> Mobile SMS (Optional)
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        {statusBanner && step === 2 && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            {statusBanner}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleRequestOtp} className="mt-5 space-y-4" noValidate>
            {channel === 'EMAIL' ? (
              <div>
                <label htmlFor="reset-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Account Email
                </label>
                <input
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="input-field"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="reset-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                  Registered Mobile Number
                </label>
                <PhoneCountryInput
                  id="reset-phone"
                  countryCode={countryCode}
                  onCountryChange={setCountryCode}
                  phone={phone}
                  onPhoneChange={setPhone}
                />
              </div>
            )}
            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? 'Sending OTP...' : 'Send 6-Digit OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="mt-5 space-y-4" noValidate>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="otp" className="block text-xs font-semibold text-slate-700">
                  6-Digit OTP Code
                </label>
                <button
                  type="button"
                  disabled={submitting || cooldownSec > 0}
                  onClick={requestOtpCode}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:text-slate-400"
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
                className="input-field tracking-widest font-mono text-center text-base"
              />
            </div>
            <div>
              <label htmlFor="newPassword" className="block text-xs font-semibold text-slate-700 mb-1">
                New Password
              </label>
              <input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="input-field"
              />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? 'Updating Password...' : 'Reset Password'}
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-slate-100 pt-4">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
