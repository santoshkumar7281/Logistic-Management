-- =====================================================================
-- Flyway Migration V9: Structured Indian Addresses, Recipient Metadata & Driver Location Timestamp
-- =====================================================================

ALTER TABLE addresses
    ADD COLUMN recipient_name  VARCHAR(120) NULL DEFAULT NULL AFTER label,
    ADD COLUMN recipient_phone VARCHAR(24)  NULL DEFAULT NULL AFTER recipient_name,
    ADD COLUMN house_number    VARCHAR(120) NULL DEFAULT NULL AFTER recipient_phone,
    ADD COLUMN street_name     VARCHAR(160) NULL DEFAULT NULL AFTER house_number,
    ADD COLUMN locality        VARCHAR(160) NULL DEFAULT NULL AFTER street_name,
    ADD COLUMN landmark        VARCHAR(160) NULL DEFAULT NULL AFTER locality,
    ADD COLUMN district        VARCHAR(100) NULL DEFAULT NULL AFTER city;

CREATE INDEX idx_addresses_postal_code
    ON addresses (postal_code);

ALTER TABLE driver_profiles
    ADD COLUMN location_updated_at TIMESTAMP NULL DEFAULT NULL AFTER current_longitude;
