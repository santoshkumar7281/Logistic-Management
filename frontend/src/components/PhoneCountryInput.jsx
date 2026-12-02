import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY_CODE,
  getCountryByDialCode,
  sanitizeNationalPhoneInput,
  validateAndFormatPhone,
} from '../utils/phoneUtils';

/**
 * Renders crisp inline SVG flags so the Indian Tricolor and international flags
 * display accurately on Windows, macOS, Android, and iOS browsers.
 */
export function CountryFlagSvg({ iso, className = 'h-4 w-6 rounded-[2px] shadow-sm shrink-0' }) {
  switch (iso) {
    case 'IN':
      return (
        <svg viewBox="0 0 24 16" aria-label="India Flag" className={className}>
          <rect width="24" height="5.33" y="0" fill="#FF9933" />
          <rect width="24" height="5.34" y="5.33" fill="#FFFFFF" />
          <rect width="24" height="5.33" y="10.67" fill="#138808" />
          <circle cx="12" cy="8" r="2.1" fill="none" stroke="#000080" strokeWidth="0.65" />
          <circle cx="12" cy="8" r="0.45" fill="#000080" />
        </svg>
      );
    case 'US':
      return (
        <svg viewBox="0 0 24 16" aria-label="US Flag" className={className}>
          <rect width="24" height="16" fill="#B22234" />
          <rect width="24" height="2.2" y="2.3" fill="#FFFFFF" />
          <rect width="24" height="2.2" y="6.8" fill="#FFFFFF" />
          <rect width="24" height="2.2" y="11.3" fill="#FFFFFF" />
          <rect width="10.5" height="8.8" fill="#3C3B6E" />
        </svg>
      );
    case 'GB':
      return (
        <svg viewBox="0 0 24 16" aria-label="UK Flag" className={className}>
          <rect width="24" height="16" fill="#012169" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.4" />
          <path d="M12,0 V16 M0,8 H24" stroke="#FFFFFF" strokeWidth="4.6" />
          <path d="M12,0 V16 M0,8 H24" stroke="#C8102E" strokeWidth="2.6" />
        </svg>
      );
    case 'AE':
      return (
        <svg viewBox="0 0 24 16" aria-label="UAE Flag" className={className}>
          <rect width="24" height="5.33" y="0" fill="#00732F" />
          <rect width="24" height="5.34" y="5.33" fill="#FFFFFF" />
          <rect width="24" height="5.33" y="10.67" fill="#000000" />
          <rect width="6" height="16" x="0" fill="#FF0000" />
        </svg>
      );
    case 'SG':
      return (
        <svg viewBox="0 0 24 16" aria-label="Singapore Flag" className={className}>
          <rect width="24" height="8" y="0" fill="#EF3340" />
          <rect width="24" height="8" y="8" fill="#FFFFFF" />
          <circle cx="5.8" cy="4" r="2.5" fill="#FFFFFF" />
          <circle cx="6.8" cy="4" r="2.2" fill="#EF3340" />
        </svg>
      );
    case 'AU':
      return (
        <svg viewBox="0 0 24 16" aria-label="Australia Flag" className={className}>
          <rect width="24" height="16" fill="#00008B" />
          <rect width="11" height="8" fill="#012169" />
          <path d="M5.5,0 V8 M0,4 H11" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M5.5,0 V8 M0,4 H11" stroke="#C8102E" strokeWidth="1" />
          <circle cx="18" cy="11" r="1.3" fill="#FFFFFF" />
          <circle cx="19" cy="4.5" r="0.9" fill="#FFFFFF" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 16" aria-label="Germany Flag" className={className}>
          <rect width="24" height="5.33" y="0" fill="#000000" />
          <rect width="24" height="5.34" y="5.33" fill="#DD0000" />
          <rect width="24" height="5.33" y="10.67" fill="#FFCE00" />
        </svg>
      );
  }
}

export default function PhoneCountryInput({
  id = 'phone',
  countryCode = DEFAULT_COUNTRY_CODE,
  onCountryChange,
  phone = '',
  onPhoneChange,
  disabled = false,
  showFormattedPreview = true,
  theme = 'light',
}) {
  const isDark = theme === 'dark';
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const selectedCountry = getCountryByDialCode(countryCode);
  const validation = phone ? validateAndFormatPhone(phone, countryCode) : null;

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleInputChange = (e) => {
    const raw = e.target.value;
    const { dialCode: nextDial, nationalDigits } = sanitizeNationalPhoneInput(raw, countryCode);
    if (nextDial !== countryCode && onCountryChange) {
      onCountryChange(nextDial);
    }
    if (onPhoneChange) {
      onPhoneChange(nationalDigits);
    }
  };

  const handleSelectCountry = (option) => {
    setOpen(false);
    if (onCountryChange) {
      onCountryChange(option.dialCode);
    }
    if (phone && onPhoneChange) {
      const { nationalDigits } = sanitizeNationalPhoneInput(phone, option.dialCode);
      onPhoneChange(nationalDigits);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        className={`flex w-full items-stretch rounded-xl border transition focus-within:ring-2 ${
          isDark
            ? 'border-slate-700/80 bg-slate-950/75 focus-within:border-cyan-400 focus-within:ring-cyan-400/25'
            : 'border-slate-300 bg-white focus-within:border-blue-600 focus-within:ring-blue-500/20'
        }`}
      >
        <button
          type="button"
          disabled={disabled}
          aria-label="Select country code"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className={`flex shrink-0 items-center gap-1.5 rounded-l-xl border-r px-2.5 sm:px-3 py-2 text-xs font-bold disabled:opacity-60 ${
            isDark
              ? 'border-slate-700/80 bg-slate-900/90 text-slate-100 hover:bg-slate-800'
              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
          }`}
        >
          <CountryFlagSvg iso={selectedCountry.iso} />
          <span>{selectedCountry.dialCode}</span>
          <ChevronDown className={`h-3.5 w-3.5 ${isDark ? 'text-cyan-300' : 'text-slate-500'}`} />
        </button>

        <input
          id={id}
          name={id}
          type="tel"
          inputMode="numeric"
          disabled={disabled}
          value={phone}
          onChange={handleInputChange}
          placeholder={selectedCountry.placeholder}
          autoComplete="tel-national"
          className={`w-full min-w-0 rounded-r-xl bg-transparent px-3 py-2 text-sm focus:outline-none ${
            isDark
              ? 'text-white placeholder:text-slate-500 disabled:bg-slate-900'
              : 'text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50'
          }`}
        />
      </div>

      {open && (
        <ul
          role="listbox"
          aria-label="Country codes"
          className={`absolute left-0 z-30 mt-1.5 max-h-56 w-64 sm:w-72 overflow-y-auto rounded-xl border py-1 shadow-xl ${
            isDark ? 'border-cyan-400/25 bg-[#07142b] text-slate-200' : 'border-slate-200 bg-white'
          }`}
        >
          {COUNTRY_OPTIONS.map((opt) => {
            const isSelected = opt.dialCode === selectedCountry.dialCode && opt.iso === selectedCountry.iso;
            return (
              <li key={opt.iso}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelectCountry(opt)}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition ${
                    isDark
                      ? isSelected
                        ? 'bg-cyan-500/20 font-bold text-cyan-200'
                        : 'text-slate-200 hover:bg-white/5'
                      : isSelected
                        ? 'bg-blue-50 font-bold text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <CountryFlagSvg iso={opt.iso} />
                    <span>{opt.name}</span>
                  </span>
                  <span className={`font-mono font-semibold ${isDark ? 'text-cyan-300/80' : 'text-slate-500'}`}>
                    {opt.dialCode}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {showFormattedPreview && validation?.valid && (
        <p className={`mt-1 text-[11px] font-medium ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
          Formatted E.164: <span className="font-mono font-bold">{validation.e164}</span>
        </p>
      )}
    </div>
  );
}

