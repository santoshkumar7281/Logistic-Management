-- =====================================================================
-- Flyway Migration V4: Mobile OTP Authentication & E.164 Phone Support
-- =====================================================================

ALTER TABLE users
    MODIFY COLUMN phone VARCHAR(24) NOT NULL,
    ADD COLUMN phone_verified BOOLEAN NOT NULL DEFAULT FALSE AFTER phone;

ALTER TABLE verification_tokens
    MODIFY COLUMN token_type ENUM(
        'REFRESH_TOKEN',
        'PASSWORD_RESET_OTP',
        'DELIVERY_OTP',
        'MOBILE_OTP'
    ) NOT NULL,
    ADD COLUMN target_phone VARCHAR(24) NULL DEFAULT NULL AFTER shipment_id,
    ADD COLUMN otp_purpose VARCHAR(30) NULL DEFAULT NULL AFTER token_type,
    ADD COLUMN provider_status VARCHAR(40) NULL DEFAULT NULL AFTER otp_purpose;

CREATE INDEX idx_tokens_target_phone
    ON verification_tokens (target_phone, token_type, is_used, created_at DESC);

