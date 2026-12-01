package com.logitrack.util;

import com.logitrack.exception.BadRequestException;

import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Normalizes and validates mobile numbers into strict international E.164 format
 * (e.g., +919876543210 for India), preventing duplicate country-code prefixes.
 */
public final class PhoneNumberUtil {

    public static final String DEFAULT_COUNTRY_CODE = "+91";

    private static final Pattern INDIAN_NATIONAL_PATTERN = Pattern.compile("^[6-9]\\d{9}$");
    private static final Pattern GENERIC_E164_PATTERN = Pattern.compile("^\\+[1-9]\\d{6,14}$");

    private record CountryRule(String dialCode, int minDigits, int maxDigits, Pattern nationalRegex, boolean stripTrunkZero, String label) {}

    private static final List<CountryRule> COUNTRY_RULES = List.of(
            new CountryRule("+971", 9, 9, Pattern.compile("^[2-9]\\d{8}$"), true, "UAE (+971)"),
            new CountryRule("+91", 10, 10, INDIAN_NATIONAL_PATTERN, true, "India (+91)"),
            new CountryRule("+44", 10, 10, Pattern.compile("^[1-9]\\d{9}$"), true, "UK (+44)"),
            new CountryRule("+61", 9, 9, Pattern.compile("^[2-9]\\d{8}$"), true, "Australia (+61)"),
            new CountryRule("+65", 8, 8, Pattern.compile("^[689]\\d{7}$"), false, "Singapore (+65)"),
            new CountryRule("+49", 10, 11, Pattern.compile("^[1-9]\\d{9,10}$"), true, "Germany (+49)"),
            new CountryRule("+81", 10, 10, Pattern.compile("^[1-9]\\d{9}$"), true, "Japan (+81)"),
            new CountryRule("+1", 10, 10, Pattern.compile("^[2-9]\\d{9}$"), false, "US/Canada (+1)")
    );

    private static final Map<String, CountryRule> BY_DIAL_CODE = Map.of(
            "+91", COUNTRY_RULES.get(1),
            "+1", COUNTRY_RULES.get(7),
            "+44", COUNTRY_RULES.get(2),
            "+971", COUNTRY_RULES.get(0),
            "+65", COUNTRY_RULES.get(4),
            "+61", COUNTRY_RULES.get(3),
            "+49", COUNTRY_RULES.get(5),
            "+81", COUNTRY_RULES.get(6)
    );

    private PhoneNumberUtil() {}

    /**
     * Normalizes raw phone input + optional selected country code into canonical E.164 (+919876543210).
     * Prevents country code duplication (+91+91..., 919876543210, 09876543210) and validates digits.
     */
    public static String normalizeToE164(String rawPhone, String selectedCountryCode) {
        if (rawPhone == null || rawPhone.isBlank()) {
            throw new BadRequestException("Mobile phone number is required.");
        }

        String dialCode = sanitizeDialCode(selectedCountryCode);
        String trimmed = rawPhone.trim();

        // Reject alphabetic characters early
        for (int i = 0; i < trimmed.length(); i++) {
            char c = trimmed.charAt(i);
            if (Character.isLetter(c)) {
                throw new BadRequestException("Mobile phone number must contain digits only.");
            }
        }

        // Convert 00 international prefix to +
        if (trimmed.startsWith("00")) {
            trimmed = "+" + trimmed.substring(2);
        }

        String nationalDigits;

        if (trimmed.startsWith("+")) {
            // Input explicitly includes a '+' prefix — detect matching country rule so we never duplicate
            String plusAndDigits = "+" + trimmed.substring(1).replaceAll("\\D", "");
            CountryRule detected = detectRuleFromPlusString(plusAndDigits);

            if (detected != null) {
                dialCode = detected.dialCode();
                nationalDigits = plusAndDigits.substring(dialCode.length());
                // Handle accidental double prefix like +91+919876543210 -> +91919876543210
                String dialDigits = dialCode.substring(1);
                if (nationalDigits.startsWith(dialDigits)
                        && nationalDigits.length() == detected.maxDigits() + dialDigits.length()) {
                    nationalDigits = nationalDigits.substring(dialDigits.length());
                }
            } else {
                // Unknown valid ITU-T country code
                if (!GENERIC_E164_PATTERN.matcher(plusAndDigits).matches()) {
                    throw new BadRequestException("Invalid international phone number format.");
                }
                return plusAndDigits;
            }
        } else {
            nationalDigits = trimmed.replaceAll("\\D", "");
            CountryRule rule = BY_DIAL_CODE.get(dialCode);
            String dialDigits = dialCode.substring(1);

            if (rule != null) {
                // Strip leading trunk '0' (e.g., 09876543210 -> 9876543210)
                if (rule.stripTrunkZero() && nationalDigits.startsWith("0")
                        && nationalDigits.length() == rule.maxDigits() + 1) {
                    nationalDigits = nationalDigits.substring(1);
                }
                // Strip un-plussed duplicate country code (e.g., 919876543210 when +91 is selected)
                if (nationalDigits.startsWith(dialDigits)
                        && nationalDigits.length() == rule.maxDigits() + dialDigits.length()) {
                    String candidate = nationalDigits.substring(dialDigits.length());
                    if (rule.nationalRegex().matcher(candidate).matches()) {
                        nationalDigits = candidate;
                    }
                }
            }
        }

        CountryRule activeRule = BY_DIAL_CODE.get(dialCode);
        if (activeRule != null) {
            if (activeRule.stripTrunkZero() && nationalDigits.startsWith("0")
                    && nationalDigits.length() == activeRule.maxDigits() + 1) {
                nationalDigits = nationalDigits.substring(1);
            }
            if (nationalDigits.length() < activeRule.minDigits() || nationalDigits.length() > activeRule.maxDigits()) {
                throw new BadRequestException(String.format(
                        "Invalid mobile number length for %s. Expected %d digits.",
                        activeRule.label(), activeRule.maxDigits()
                ));
            }
            if (!activeRule.nationalRegex().matcher(nationalDigits).matches()) {
                if ("+91".equals(dialCode)) {
                    throw new BadRequestException(
                            "Invalid Indian mobile number. Must be a valid 10-digit number starting with 6, 7, 8, or 9."
                    );
                }
                throw new BadRequestException("Invalid mobile number format for " + activeRule.label() + ".");
            }
            return dialCode + nationalDigits;
        }

        String combined = dialCode + nationalDigits;
        if (!GENERIC_E164_PATTERN.matcher(combined).matches()) {
            throw new BadRequestException("Invalid international mobile phone number.");
        }
        return combined;
    }

    /**
     * Best-effort normalization for login identifiers that look like phone numbers (no '@').
     * Returns null if input cannot be normalized cleanly so caller can fall back safely.
     */
    public static String tryNormalizeIdentifier(String identifier, String defaultCountryCode) {
        if (identifier == null || identifier.isBlank() || identifier.contains("@")) {
            return null;
        }
        try {
            return normalizeToE164(identifier, defaultCountryCode);
        } catch (BadRequestException ex) {
            return null;
        }
    }

    /**
     * Converts +919888877777 -> +91-9888877777 to match any pre-seeded legacy database rows seamlessly.
     */
    public static String toLegacyHyphenatedVariant(String e164Phone) {
        if (e164Phone != null && e164Phone.startsWith("+91") && e164Phone.length() == 13) {
            return "+91-" + e164Phone.substring(3);
        }
        return e164Phone;
    }

    private static String sanitizeDialCode(String selectedCountryCode) {
        if (selectedCountryCode == null || selectedCountryCode.isBlank()) {
            return DEFAULT_COUNTRY_CODE;
        }
        String digits = selectedCountryCode.trim().replaceAll("\\D", "");
        if (digits.isEmpty() || digits.length() > 4) {
            throw new BadRequestException("Invalid country code selection.");
        }
        return "+" + digits;
    }

    private static CountryRule detectRuleFromPlusString(String plusAndDigits) {
        for (CountryRule rule : COUNTRY_RULES) {
            if (plusAndDigits.startsWith(rule.dialCode())) {
                return rule;
            }
        }
        return null;
    }
}

