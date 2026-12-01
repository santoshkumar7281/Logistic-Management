-- =====================================================================
-- Flyway Migration V8: Genuine Email OTP Verification & Payment Audit Timestamps
-- =====================================================================

ALTER TABLE users
    ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT FALSE AFTER email;

UPDATE users
SET email_verified = TRUE
WHERE role IN ('ADMIN', 'MANAGER', 'DRIVER');

ALTER TABLE verification_tokens
    ADD COLUMN target_email VARCHAR(160) NULL DEFAULT NULL AFTER user_id,
    MODIFY COLUMN token_type ENUM(
        'REFRESH_TOKEN',
        'PASSWORD_RESET_OTP',
        'DELIVERY_OTP',
        'MOBILE_OTP',
        'EMAIL_OTP'
    ) NOT NULL;

CREATE INDEX idx_tokens_email_lookup
    ON verification_tokens (target_email, token_type, is_used, created_at DESC);

ALTER TABLE payments
    ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER webhook_event_id;
