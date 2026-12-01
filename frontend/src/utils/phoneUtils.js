export const DEFAULT_COUNTRY_CODE = '+91';

export const COUNTRY_OPTIONS = [
  {
    iso: 'IN',
    name: 'India',
    dialCode: '+91',
    minDigits: 10,
    maxDigits: 10,
    regex: /^[6-9]\d{9}$/,
    stripTrunkZero: true,
    placeholder: '9876543210',
  },
  {
    iso: 'US',
    name: 'United States',
    dialCode: '+1',
    minDigits: 10,
    maxDigits: 10,
    regex: /^[2-9]\d{9}$/,
    stripTrunkZero: false,
    placeholder: '4155552671',
  },
  {
    iso: 'GB',
    name: 'United Kingdom',
    dialCode: '+44',
    minDigits: 10,
    maxDigits: 10,
    regex: /^[1-9]\d{9}$/,
    stripTrunkZero: true,
    placeholder: '7911123456',
  },
  {
    iso: 'AE',
    name: 'United Arab Emirates',
    dialCode: '+971',
    minDigits: 9,
    maxDigits: 9,
    regex: /^[2-9]\d{8}$/,
    stripTrunkZero: true,
    placeholder: '501234567',
  },
  {
    iso: 'SG',
    name: 'Singapore',
    dialCode: '+65',
    minDigits: 8,
    maxDigits: 8,
    regex: /^[689]\d{7}$/,
    stripTrunkZero: false,
    placeholder: '91234567',
  },
  {
    iso: 'AU',
    name: 'Australia',
    dialCode: '+61',
    minDigits: 9,
    maxDigits: 9,
    regex: /^[2-9]\d{8}$/,
    stripTrunkZero: true,
    placeholder: '412345678',
  },
  {
    iso: 'DE',
    name: 'Germany',
    dialCode: '+49',
    minDigits: 10,
    maxDigits: 11,
    regex: /^[1-9]\d{9,10}$/,
    stripTrunkZero: true,
    placeholder: '15123456789',
  },
];

export function getCountryByDialCode(dialCode) {
  return COUNTRY_OPTIONS.find((c) => c.dialCode === dialCode) || COUNTRY_OPTIONS[0];
}

/**
 * Cleans user input (both character-by-character typing and full copy-paste) so the
 * country code is NEVER duplicated (+919876543210, +91-9876543210, 919876543210, 09876543210 -> 9876543210).
 */
export function sanitizeNationalPhoneInput(rawValue, currentDialCode = DEFAULT_COUNTRY_CODE) {
  if (!rawValue) {
    return { dialCode: currentDialCode, nationalDigits: '' };
  }

  let trimmed = String(rawValue).trim();
  if (trimmed.startsWith('00') && trimmed.length > 2) {
    trimmed = '+' + trimmed.slice(2);
  }

  let resolvedDial = currentDialCode;

  if (trimmed.startsWith('+')) {
    const plusAndDigits = '+' + trimmed.slice(1).replace(/\D/g, '');
    const sorted = [...COUNTRY_OPTIONS].sort((a, b) => b.dialCode.length - a.dialCode.length);
    const matched = sorted.find((c) => plusAndDigits.startsWith(c.dialCode));

    if (matched) {
      resolvedDial = matched.dialCode;
      let rest = plusAndDigits.slice(matched.dialCode.length);
      const dialDigits = matched.dialCode.slice(1);
      if (rest.startsWith(dialDigits) && rest.length >= matched.maxDigits + dialDigits.length) {
        rest = rest.slice(dialDigits.length);
      }
      if (matched.stripTrunkZero && rest.startsWith('0') && rest.length === matched.maxDigits + 1) {
        rest = rest.slice(1);
      }
      return { dialCode: resolvedDial, nationalDigits: rest.slice(0, matched.maxDigits) };
    }

    // Partial '+' prefix still being typed (e.g. '+' or '+9' before '+91' completes)
    if (plusAndDigits.length <= 4 && COUNTRY_OPTIONS.some((c) => c.dialCode.startsWith(plusAndDigits))) {
      return { dialCode: resolvedDial, nationalDigits: plusAndDigits };
    }
  }

  const rule = getCountryByDialCode(resolvedDial);
  let digits = trimmed.replace(/\D/g, '');
  const dialDigits = rule.dialCode.slice(1);

  if (rule.stripTrunkZero && digits.startsWith('0')) {
    if (digits.length === rule.maxDigits + 1) {
      digits = digits.slice(1);
    } else if (digits.length <= rule.maxDigits + 1) {
      return { dialCode: resolvedDial, nationalDigits: digits };
    }
  }

  if (digits.startsWith(dialDigits)) {
    if (digits.length === rule.maxDigits + dialDigits.length) {
      const candidate = digits.slice(dialDigits.length);
      if (rule.regex.test(candidate)) {
        return { dialCode: resolvedDial, nationalDigits: candidate };
      }
    } else if (digits.length < rule.maxDigits + dialDigits.length) {
      return { dialCode: resolvedDial, nationalDigits: digits };
    }
  }

  return {
    dialCode: resolvedDial,
    nationalDigits: digits.slice(0, rule.maxDigits),
  };
}

/**
 * Validates and formats national digits + country code into canonical E.164 (+91XXXXXXXXXX).
 */
export function validateAndFormatPhone(rawNationalOrFull, dialCode = DEFAULT_COUNTRY_CODE) {
  const { dialCode: effectiveDial, nationalDigits: rawSanitized } = sanitizeNationalPhoneInput(
    rawNationalOrFull,
    dialCode
  );
  const rule = getCountryByDialCode(effectiveDial);
  const nationalDigits = rawSanitized.replace(/\D/g, '');

  if (!nationalDigits) {
    return {
      valid: false,
      e164: '',
      nationalDigits: '',
      error: 'Please enter your mobile phone number.',
    };
  }

  if (nationalDigits.length < rule.minDigits || nationalDigits.length > rule.maxDigits) {
    return {
      valid: false,
      e164: '',
      nationalDigits,
      error: `Please enter a valid ${rule.maxDigits}-digit mobile number for ${rule.name} (${rule.dialCode}).`,
    };
  }

  if (!rule.regex.test(nationalDigits)) {
    if (rule.dialCode === '+91') {
      return {
        valid: false,
        e164: '',
        nationalDigits,
        error: 'Invalid Indian mobile number. Enter a 10-digit number starting with 6, 7, 8, or 9.',
      };
    }
    return {
      valid: false,
      e164: '',
      nationalDigits,
      error: `Invalid mobile number format for ${rule.name} (${rule.dialCode}).`,
    };
  }

  return {
    valid: true,
    e164: `${rule.dialCode}${nationalDigits}`,
    nationalDigits,
    error: null,
  };
}
