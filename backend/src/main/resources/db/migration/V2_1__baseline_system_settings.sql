-- =====================================================================
-- Flyway Migration V2.1: Baseline System Configuration Parameters
-- Ensures both dev and prod environments start with valid pricing rules.
-- =====================================================================

INSERT INTO system_settings (setting_key, setting_value, category, description) VALUES
('BASE_SHIPPING_FEE',     '60.00',  'PRICING',    'Base flat fee per shipment in INR'),
('RATE_PER_KM',           '8.50',   'PRICING',    'Distance charge per kilometer in INR'),
('RATE_PER_KG',           '18.00',  'PRICING',    'Chargeable weight fee per kilogram in INR'),
('VOLUMETRIC_DIVISOR',    '5000',   'PRICING',    'Divisor for L*W*H cm3 volumetric weight calculation'),
('MULTIPLIER_STANDARD',   '1.00',   'PRICING',    'Standard delivery tier multiplier'),
('MULTIPLIER_EXPRESS',    '1.40',   'PRICING',    'Express delivery tier multiplier'),
('MULTIPLIER_SAME_DAY',   '1.85',   'PRICING',    'Same-day priority tier multiplier'),
('CURRENCY_CODE',         'INR',    'GENERAL',    'Platform billing currency ISO code'),
('GPS_UPDATE_INTERVAL_S', '10',     'TELEMETRY',  'Active driver GPS ping interval in seconds'),
('DELAY_ALERT_THRESHOLD', '15',     'OPERATIONS', 'Minutes behind predicted ETA before flagging delay alert'),
('RETURN_WINDOW_DAYS',    '7',      'OPERATIONS', 'Days post-delivery eligible for return requests'),
('OTP_EXPIRY_MINUTES',    '30',     'SECURITY',   'Validity window for delivery & reset OTP tokens')
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

