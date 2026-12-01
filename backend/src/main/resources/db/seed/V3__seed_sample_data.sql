-- =====================================================================
-- [DEVELOPMENT & PORTFOLIO DEMO SEED DATA ONLY]
-- Flyway Dev Migration V3 / Seed Script for LogiTrack (logitrack_db)
--
-- IMPORTANT:
-- 1. All passwords and OTPs are stored strictly as BCrypt (cost=12) hashes.
-- 2. In Spring Boot production (`SPRING_PROFILES_ACTIVE=prod`), only
--    `db/migration` (V1, V2 + baseline system_settings) runs; this
--    demo dataset is loaded exclusively in `dev` / `demo` environments.
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------
-- 1. SYSTEM SETTINGS (Shipping Rates & Operational Parameters)
-- ---------------------------------------------------------------------
INSERT INTO system_settings (setting_id, setting_key, setting_value, category, description) VALUES
(1,  'BASE_SHIPPING_FEE',      '60.00',   'PRICING',    'Base flat fee per shipment in INR'),
(2,  'RATE_PER_KM',            '8.50',    'PRICING',    'Distance charge per kilometer in INR'),
(3,  'RATE_PER_KG',            '18.00',   'PRICING',    'Chargeable weight fee per kilogram in INR'),
(4,  'VOLUMETRIC_DIVISOR',     '5000',    'PRICING',    'Divisor for L*W*H cm3 volumetric weight calculation'),
(5,  'MULTIPLIER_STANDARD',    '1.00',    'PRICING',    'Standard delivery tier multiplier'),
(6,  'MULTIPLIER_EXPRESS',     '1.40',    'PRICING',    'Express delivery tier multiplier'),
(7,  'MULTIPLIER_SAME_DAY',    '1.85',    'PRICING',    'Same-day priority tier multiplier'),
(8,  'CURRENCY_CODE',          'INR',     'GENERAL',    'Platform billing currency ISO code'),
(9,  'GPS_UPDATE_INTERVAL_S',  '10',      'TELEMETRY',  'Active driver GPS ping interval in seconds'),
(10, 'DELAY_ALERT_THRESHOLD',  '15',      'OPERATIONS', 'Minutes behind predicted ETA before flagging delay alert'),
(11, 'RETURN_WINDOW_DAYS',     '7',       'OPERATIONS', 'Days post-delivery eligible for return requests'),
(12, 'OTP_EXPIRY_MINUTES',     '30',      'SECURITY',   'Validity window for delivery & reset OTP tokens')
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

-- ---------------------------------------------------------------------
-- 2. USERS (2 Admins, 3 Managers, 8 Drivers, 11 Customers = 24 Users)
-- BCrypt(12) Hashes verified with Spring Security BCrypt:
--   ADMIN    role demo hash -> $2a$12$QFk1DIShk3cItAidZMwd7uut8RHt0nFGgzQ0r9nLJ9.isVv0Soe1i
--   MANAGER  role demo hash -> $2a$12$VYUKB1dcNAB2eQYThxq/9uVChTkvt7nnzB2FMZhrp/yCvLF1b5Noe
--   DRIVER   role demo hash -> $2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi
--   CUSTOMER role demo hash -> $2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G
-- ---------------------------------------------------------------------
INSERT INTO users (user_id, full_name, email, password_hash, phone, role, profile_image, is_active, created_at) VALUES
-- Admins (1-2)
(1,  'Rajesh Verma',      'admin@logitrack.com',           '$2a$12$QFk1DIShk3cItAidZMwd7uut8RHt0nFGgzQ0r9nLJ9.isVv0Soe1i', '+91-9810010001', 'ADMIN',    NULL, TRUE,  '2026-06-01 08:00:00'),
(2,  'Ananya Nair',       'security.admin@logitrack.com',  '$2a$12$QFk1DIShk3cItAidZMwd7uut8RHt0nFGgzQ0r9nLJ9.isVv0Soe1i', '+91-9810010002', 'ADMIN',    NULL, TRUE,  '2026-06-05 09:30:00'),
-- Managers (3-5)
(3,  'Vikram Malhotra',   'manager@logitrack.com',         '$2a$12$VYUKB1dcNAB2eQYThxq/9uVChTkvt7nnzB2FMZhrp/yCvLF1b5Noe', '+91-9810020001', 'MANAGER',  NULL, TRUE,  '2026-06-10 10:00:00'),
(4,  'Meera Krishnan',    'meera.manager@logitrack.com',   '$2a$12$VYUKB1dcNAB2eQYThxq/9uVChTkvt7nnzB2FMZhrp/yCvLF1b5Noe', '+91-9810020002', 'MANAGER',  NULL, TRUE,  '2026-06-12 10:15:00'),
(5,  'Rohan Deshmukh',    'rohan.manager@logitrack.com',   '$2a$12$VYUKB1dcNAB2eQYThxq/9uVChTkvt7nnzB2FMZhrp/yCvLF1b5Noe', '+91-9810020003', 'MANAGER',  NULL, TRUE,  '2026-06-15 11:00:00'),
-- Drivers (6-13)
(6,  'David Kumar',       'david.driver@logitrack.com',    '$2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi', '+91-9810030001', 'DRIVER',   NULL, TRUE,  '2026-06-20 08:30:00'),
(7,  'Arjun Singh',       'arjun.driver@logitrack.com',    '$2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi', '+91-9810030002', 'DRIVER',   NULL, TRUE,  '2026-06-22 09:00:00'),
(8,  'Mohammed Irfan',    'irfan.driver@logitrack.com',    '$2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi', '+91-9810030003', 'DRIVER',   NULL, TRUE,  '2026-06-25 09:45:00'),
(9,  'Suresh Yadav',      'suresh.driver@logitrack.com',   '$2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi', '+91-9810030004', 'DRIVER',   NULL, TRUE,  '2026-07-01 07:30:00'),
(10, 'Karthik Reddy',     'karthik.driver@logitrack.com',  '$2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi', '+91-9810030005', 'DRIVER',   NULL, TRUE,  '2026-07-04 08:15:00'),
(11, 'Prakash Patil',     'prakash.driver@logitrack.com',  '$2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi', '+91-9810030006', 'DRIVER',   NULL, TRUE,  '2026-07-08 08:50:00'),
(12, 'Deepak Chauhan',    'deepak.driver@logitrack.com',   '$2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi', '+91-9810030007', 'DRIVER',   NULL, TRUE,  '2026-07-12 09:10:00'),
(13, 'Naveen Joshi',      'naveen.driver@logitrack.com',   '$2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi', '+91-9810030008', 'DRIVER',   NULL, TRUE,  '2026-11-20 10:00:00'),
-- Customers (14-24)
(14, 'Priya Sharma',      'priya.sharma@example.com',      '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040001', 'CUSTOMER', NULL, TRUE,  '2026-07-15 11:20:00'),
(15, 'Amitabh Gupta',     'amit.gupta@example.com',        '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040002', 'CUSTOMER', NULL, TRUE,  '2026-07-18 12:10:00'),
(16, 'Sneha Iyer',        'sneha.iyer@example.com',        '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040003', 'CUSTOMER', NULL, TRUE,  '2026-07-22 14:00:00'),
(17, 'Karan Mehta',       'karan.mehta@example.com',       '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040004', 'CUSTOMER', NULL, TRUE,  '2026-08-01 09:30:00'),
(18, 'Neha Kapoor',       'neha.kapoor@example.com',       '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040005', 'CUSTOMER', NULL, TRUE,  '2026-08-05 15:40:00'),
(19, 'Siddharth Rao',     'siddharth.rao@example.com',     '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040006', 'CUSTOMER', NULL, TRUE,  '2026-08-11 10:25:00'),
(20, 'Pooja Chatterjee',  'pooja.chatterjee@example.com',  '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040007', 'CUSTOMER', NULL, TRUE,  '2026-08-19 16:05:00'),
(21, 'Rahul Bansal',      'rahul.bansal@example.com',      '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040008', 'CUSTOMER', NULL, TRUE,  '2026-09-02 11:50:00'),
(22, 'Divya Menon',       'divya.menon@example.com',       '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040009', 'CUSTOMER', NULL, TRUE,  '2026-09-14 13:15:00'),
(23, 'Varun Khanna',      'varun.khanna@example.com',      '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040010', 'CUSTOMER', NULL, TRUE,  '2026-10-03 10:10:00'),
(24, 'Ishita Sen',        'ishita.sen@example.com',        '$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G', '+91-9820040011', 'CUSTOMER', NULL, TRUE,  '2026-10-18 17:30:00');

-- ---------------------------------------------------------------------
-- 3. VEHICLES (10 Fleet Vehicles across all 4 Vehicle Classes)
-- ---------------------------------------------------------------------
INSERT INTO vehicles (vehicle_id, registration_number, vehicle_type, capacity, model, vehicle_status, created_at) VALUES
(1,  'UP16AB4821', 'VAN',         850.00,  'Maruti Suzuki Eeco Cargo', 'IN_USE',      '2026-06-18 09:00:00'),
(2,  'DL01CA9034', 'BIKE',         35.00,  'Bajaj Pulsar 150 Courier', 'AVAILABLE',   '2026-06-18 09:15:00'),
(3,  'HR26DK7712', 'MINI_TRUCK', 1500.00,  'Tata Ace Gold',            'IN_USE',      '2026-06-19 10:00:00'),
(4,  'DL04MN3320', 'VAN',         900.00,  'Mahindra Supro Profit',    'AVAILABLE',   '2026-06-20 11:00:00'),
(5,  'KA01MJ5541', 'MINI_TRUCK', 1800.00,  'Ashok Leyland Dost+',      'AVAILABLE',   '2026-06-25 11:30:00'),
(6,  'MH02ER8890', 'HEAVY_TRUCK',5000.00,  'Eicher Pro 2049',          'IN_USE',      '2026-07-01 08:30:00'),
(7,  'UP14GH2109', 'BIKE',         30.00,  'TVS Apache RTR Fleet',     'AVAILABLE',   '2026-07-05 09:45:00'),
(8,  'DL09TR6615', 'HEAVY_TRUCK',7500.00,  'Tata Ultra T.7',           'MAINTENANCE', '2026-07-10 14:00:00'),
(9,  'HR55AC4402', 'MINI_TRUCK', 1600.00,  'Mahindra Bolero Pik-Up',   'AVAILABLE',   '2026-08-01 10:00:00'),
(10, 'KA51BD1198', 'BIKE',         35.00,  'Hero Xtreme Courier',      'AVAILABLE',   '2026-08-10 10:30:00');

-- ---------------------------------------------------------------------
-- 4. DRIVER PROFILES (8 Drivers mapped 1:1 to users 6..13)
-- ---------------------------------------------------------------------
INSERT INTO driver_profiles (driver_id, current_vehicle_id, license_number, license_expiry, is_online, availability, verification_status, emergency_contact, rating, total_deliveries, current_latitude, current_longitude, created_at) VALUES
(6,  1,    'DL-UP16-2019004821', '2031-05-19', TRUE,  'BUSY',      'VERIFIED', '+91-9810090001', 4.85, 42, 28.5965400, 77.3452100, '2026-06-20 08:35:00'),
(7,  2,    'DL-DL01-2020009034', '2032-08-14', TRUE,  'AVAILABLE', 'VERIFIED', '+91-9810090002', 4.72, 31, 28.5841200, 77.3124500, '2026-06-22 09:05:00'),
(8,  3,    'DL-HR26-2018007712', '2030-11-30', TRUE,  'BUSY',      'VERIFIED', '+91-9810090003', 4.90, 58, 28.4721900, 77.0723400, '2026-06-25 09:50:00'),
(9,  4,    'DL-DL04-2021003320', '2033-03-22', TRUE,  'AVAILABLE', 'VERIFIED', '+91-9810090004', 4.60, 27, 28.6289100, 77.2195400, '2026-07-01 07:35:00'),
(10, 5,    'DL-KA01-2019005541', '2031-09-10', TRUE,  'AVAILABLE', 'VERIFIED', '+91-9810090005', 4.80, 36, 12.9612400, 77.6941200, '2026-07-04 08:20:00'),
(11, 6,    'DL-MH02-2017008890', '2029-12-05', TRUE,  'BUSY',      'VERIFIED', '+91-9810090006', 4.75, 49, 19.0924500, 72.8682100, '2026-07-08 08:55:00'),
(12, 7,    'DL-UP14-2022002109', '2034-01-18', FALSE, 'OFFLINE',   'VERIFIED', '+91-9810090007', 4.50, 19, 28.6415290, 77.3713820, '2026-07-12 09:15:00'),
(13, NULL, 'DL-DL08-2024009912', '2035-06-30', FALSE, 'OFFLINE',   'PENDING',  '+91-9810090008', 5.00, 0,  NULL,       NULL,       '2026-11-20 10:05:00');

-- ---------------------------------------------------------------------
-- 5. SERVICE AREAS (15 Postal Zones across NCR, Bengaluru, Mumbai)
-- ---------------------------------------------------------------------
INSERT INTO service_areas (area_id, area_name, city, state, postal_code, is_active) VALUES
(1,  'Sector 18 Commercial Hub',     'Noida',      'Uttar Pradesh', '201301', TRUE),
(2,  'Sector 62 IT & Logistics Park','Noida',      'Uttar Pradesh', '201309', TRUE),
(3,  'Sector 142 Expressway Zone',   'Noida',      'Uttar Pradesh', '201304', TRUE),
(4,  'Connaught Place Central',      'New Delhi',  'Delhi',         '110001', TRUE),
(5,  'Nehru Place & Okhla Hub',      'New Delhi',  'Delhi',         '110019', TRUE),
(6,  'Aerocity & IGI Cargo Zone',    'New Delhi',  'Delhi',         '110037', TRUE),
(7,  'DLF Cyber City',               'Gurugram',   'Haryana',       '122002', TRUE),
(8,  'Sohna Road & Sector 49',       'Gurugram',   'Haryana',       '122018', TRUE),
(9,  'Indirapuram Township',         'Ghaziabad',  'Uttar Pradesh', '201014', TRUE),
(10, 'Whitefield EPIP Zone',         'Bengaluru',  'Karnataka',     '560066', TRUE),
(11, 'Koramangala Tech Corridor',    'Bengaluru',  'Karnataka',     '560034', TRUE),
(12, 'MG Road Central District',     'Bengaluru',  'Karnataka',     '560001', TRUE),
(13, 'Andheri East MIDC',            'Mumbai',     'Maharashtra',   '400069', TRUE),
(14, 'Bandra Kurla Complex (BKC)',   'Mumbai',     'Maharashtra',   '400051', TRUE),
(15, 'Nariman Point Business Zone',  'Mumbai',     'Maharashtra',   '400001', TRUE);

-- ---------------------------------------------------------------------
-- 6. ADDRESSES (16 Geocoded Customer & Hub Locations)
-- ---------------------------------------------------------------------
INSERT INTO addresses (address_id, user_id, label, address_line, city, state, postal_code, country, latitude, longitude, address_type, is_default, created_at) VALUES
(1,  3,  'ABC Warehouse Noida',       'ABC Warehouse, Plot C-14, Sector 62',           'Noida',     'Uttar Pradesh', '201309', 'India', 28.6279810, 77.3648560, 'WAREHOUSE', TRUE,  '2026-06-15 09:00:00'),
(2,  14, 'Priya Home',                'H-28, Pocket A, Sector 18',                     'Noida',     'Uttar Pradesh', '201301', 'India', 28.5707840, 77.3260750, 'HOME',      TRUE,  '2026-07-15 11:25:00'),
(3,  14, 'Priya Office',              'Tower B, Advant Navis Park, Sector 142',        'Noida',     'Uttar Pradesh', '201304', 'India', 28.4998120, 77.4063190, 'WORK',      FALSE, '2026-07-16 10:00:00'),
(4,  3,  'Okhla Regional Hub',        'Plot 82, Okhla Industrial Phase III, Nehru Pl', 'New Delhi', 'Delhi',         '110019', 'India', 28.5494480, 77.2519360, 'WAREHOUSE', FALSE, '2026-06-15 09:30:00'),
(5,  15, 'Amitabh CP Office',         'M-44, Outer Circle, Connaught Place',           'New Delhi', 'Delhi',         '110001', 'India', 28.6314510, 77.2166670, 'WORK',      TRUE,  '2026-07-18 12:15:00'),
(6,  16, 'Sneha CyberHub',            'Building 10B, DLF Cyber City',                  'Gurugram',  'Haryana',       '122002', 'India', 28.4949760, 77.0895420, 'WORK',      TRUE,  '2026-07-22 14:10:00'),
(7,  17, 'Karan Residence',           'Orchid Petals, Sector 49, Sohna Road',          'Gurugram',  'Haryana',       '122018', 'India', 28.4126030, 77.0436510, 'HOME',      TRUE,  '2026-08-01 09:35:00'),
(8,  18, 'Neha Residence',            'ATS Advantage, Ahinsa Khand 2, Indirapuram',    'Ghaziabad', 'Uttar Pradesh', '201014', 'India', 28.6415290, 77.3713820, 'HOME',      TRUE,  '2026-08-05 15:45:00'),
(9,  4,  'Whitefield Fulfillment Hub','Plot 19, EPIP Industrial Area, Whitefield',     'Bengaluru', 'Karnataka',     '560066', 'India', 12.9855120, 77.7369880, 'WAREHOUSE', TRUE,  '2026-06-20 10:00:00'),
(10, 19, 'Siddharth Home',            '412, 80 Feet Road, Koramangala 4th Block',      'Bengaluru', 'Karnataka',     '560034', 'India', 12.9345330, 77.6265790, 'HOME',      TRUE,  '2026-08-11 10:30:00'),
(11, 20, 'Pooja Studio',              'Suite 504, Barton Centre, MG Road',             'Bengaluru', 'Karnataka',     '560001', 'India', 12.9756140, 77.6066350, 'WORK',      TRUE,  '2026-08-19 16:10:00'),
(12, 5,  'Mumbai MIDC Cargo Hub',     'Gate 3, SEEPZ MIDC, Andheri East',              'Mumbai',    'Maharashtra',   '400069', 'India', 19.1178550, 72.8697340, 'WAREHOUSE', TRUE,  '2026-06-22 10:00:00'),
(13, 21, 'Rahul BKC HQ',              'One BKC, Tower A, Bandra Kurla Complex',        'Mumbai',    'Maharashtra',   '400051', 'India', 19.0659870, 72.8679660, 'WORK',      TRUE,  '2026-09-02 12:00:00'),
(14, 22, 'Divya Chambers',            '14th Floor, Express Towers, Nariman Point',     'Mumbai',    'Maharashtra',   '400001', 'India', 18.9255730, 72.8242220, 'WORK',      TRUE,  '2026-09-14 13:20:00'),
(15, 23, 'Varun Aerocity',            'Worldmark 2, Asset Area 8, Aerocity',           'New Delhi', 'Delhi',         '110037', 'India', 28.5503670, 77.1213490, 'WORK',      TRUE,  '2026-10-03 10:15:00'),
(16, 24, 'Ishita Boutique',           'C-112, Sector 18 Main Market',                  'Noida',     'Uttar Pradesh', '201301', 'India', 28.5689120, 77.3231980, 'WORK',      TRUE,  '2026-10-18 17:35:00');

-- ---------------------------------------------------------------------
-- 7. SHIPMENTS (26 Realistic Shipments across all 12 Lifecycle States)
-- ---------------------------------------------------------------------
INSERT INTO shipments (
    shipment_id, tracking_number, customer_id, pickup_address_id, delivery_address_id,
    recipient_name, recipient_phone, package_description, package_category,
    weight, length, width, height, distance_km, priority, shipping_cost,
    payment_status, shipment_status, expected_delivery_date,
    cancellation_requested, cancellation_reason, created_at, updated_at
) VALUES
-- 1..10: DELIVERED Historical Shipments (June..November 2026 for rich charts & ML training)
(1,  'LT100245', 14, 1,  2,  'Priya Sharma',    '+91-9820040001', 'Dell Latitude 5440 Laptop & Dock',      'ELECTRONICS',    4.50,  45.0, 32.0, 14.0,  9.80, 'EXPRESS',  418.50, 'PAID',     'DELIVERED',        '2026-07-20 16:00:00', FALSE, NULL, '2026-07-20 09:00:00', '2026-07-20 14:42:00'),
(2,  'LT100287', 14, 4,  2,  'Priya Sharma',    '+91-9820040001', 'Handcrafted Ceramic Dinnerware Set',    'FRAGILE',        8.20,  50.0, 40.0, 30.0, 11.40, 'STANDARD', 435.20, 'PAID',     'DELIVERED',        '2026-08-12 18:00:00', FALSE, NULL, '2026-08-12 08:30:00', '2026-08-12 16:50:00'),
(3,  'LT100298', 14, 1,  3,  'Priya Sharma',    '+91-9820040001', 'Corporate Annual Filing Binders',       'DOCUMENTS',      3.00,  35.0, 28.0, 12.0, 16.50, 'STANDARD', 254.25, 'PAID',     'DELIVERED',        '2026-09-10 17:00:00', FALSE, NULL, '2026-09-10 09:15:00', '2026-09-10 15:30:00'),
(4,  'LT100301', 15, 1,  5,  'Amitabh Gupta',   '+91-9820040002', 'Cisco Catalyst Enterprise Switch',      'ELECTRONICS',   12.00,  55.0, 45.0, 20.0, 18.60, 'SAME_DAY', 941.80, 'PAID',     'DELIVERED',        '2026-09-18 15:00:00', FALSE, NULL, '2026-09-18 08:00:00', '2026-09-18 13:55:00'),
(5,  'LT100302', 16, 4,  6,  'Sneha Iyer',      '+91-9820040003', 'Architectural Blueprints & Contracts',  'DOCUMENTS',      1.80,  40.0, 12.0, 12.0, 21.30, 'EXPRESS',  382.90, 'PAID',     'DELIVERED',        '2026-09-25 16:30:00', FALSE, NULL, '2026-09-25 09:30:00', '2026-09-25 15:10:00'),
(6,  'LT100303', 19, 9,  10, 'Siddharth Rao',   '+91-9820040006', 'Ergonomic Monitor Arm & Mechanical KB', 'ELECTRONICS',    6.40,  48.0, 30.0, 18.0, 15.80, 'STANDARD', 384.50, 'PAID',     'DELIVERED',        '2026-10-04 18:00:00', FALSE, NULL, '2026-10-04 10:00:00', '2026-10-04 16:22:00'),
(7,  'LT100304', 20, 9,  11, 'Pooja Chatterjee','+91-9820040007', 'Studio Lighting Softbox Kit',           'FRAGILE',        9.50,  65.0, 25.0, 25.0, 17.20, 'EXPRESS',  668.10, 'PAID',     'DELIVERED',        '2026-10-14 17:30:00', FALSE, NULL, '2026-10-14 09:00:00', '2026-10-14 16:40:00'),
(8,  'LT100305', 21, 12, 13, 'Rahul Bansal',    '+91-9820040008', 'Industrial Server Rack UPS Pallets',    'HEAVY_FREIGHT',180.00, 120.0, 80.0, 90.0,  8.40, 'STANDARD',3621.40, 'PAID',     'DELIVERED',        '2026-10-24 19:00:00', FALSE, NULL, '2026-10-24 08:30:00', '2026-10-24 17:15:00'),
(9,  'LT100306', 22, 12, 14, 'Divya Menon',     '+91-9820040009', 'Cold-Chain Artisan Confectionery Box',  'PERISHABLE',     5.00,  36.0, 28.0, 22.0, 24.60, 'SAME_DAY', 886.30, 'PAID',     'DELIVERED',        '2026-11-05 14:30:00', FALSE, NULL, '2026-11-05 08:00:00', '2026-11-05 13:48:00'),
(10, 'LT100307', 18, 1,  8,  'Neha Kapoor',     '+91-9820040005', 'Home Espresso Machine',                 'FRAGILE',        7.80,  42.0, 34.0, 38.0,  6.20, 'STANDARD', 385.10, 'PAID',     'DELIVERED',        '2026-11-18 17:00:00', FALSE, NULL, '2026-11-18 10:00:00', '2026-11-18 15:20:00'),

-- 11..13: IN_TRANSIT Active Shipments (including LT100312 featured on UI Mockup)
(11, 'LT100312', 14, 1,  2,  'Priya Sharma',    '+91-9820040001', 'Apple MacBook Pro 16 & ThunderBolt Hub','ELECTRONICS',    5.20,  44.0, 32.0, 15.0, 12.40, 'SAME_DAY', 618.20, 'PAID',     'IN_TRANSIT',       '2026-11-28 12:00:00', FALSE, NULL, '2026-11-28 04:30:00', '2026-11-28 06:35:00'),
(12, 'LT100313', 17, 4,  7,  'Karan Mehta',     '+91-9820040004', 'Smart Home Automation Hub & Sensors',   'ELECTRONICS',    8.60,  50.0, 38.0, 24.0, 27.50, 'EXPRESS',  732.90, 'PAID',     'IN_TRANSIT',       '2026-11-28 14:30:00', FALSE, NULL, '2026-11-28 05:00:00', '2026-11-28 07:10:00'),
(13, 'LT100314', 21, 12, 14, 'Divya Menon',     '+91-9820040009', 'Commercial Textile Sample Trunks',      'HEAVY_FREIGHT',240.00, 130.0, 90.0, 85.0, 24.80, 'STANDARD',4840.80, 'PAID',     'IN_TRANSIT',       '2026-11-28 16:00:00', FALSE, NULL, '2026-11-28 04:45:00', '2026-11-28 07:20:00'),

-- 14..15: OUT_FOR_DELIVERY Shipments (with active Delivery OTPs in verification_tokens)
(14, 'LT100315', 24, 1,  16, 'Ishita Sen',      '+91-9820040011', 'Designer Apparel Seasonal Stock Box',   'GENERAL',       14.00,  60.0, 45.0, 35.0, 10.20, 'EXPRESS',  593.20, 'PAID',     'OUT_FOR_DELIVERY', '2026-11-28 11:30:00', FALSE, NULL, '2026-11-28 03:30:00', '2026-11-28 08:00:00'),
(15, 'LT100316', 16, 4,  6,  'Sneha Iyer',      '+91-9820040003', 'Medical Diagnostic Calibration Kit',    'FRAGILE',        6.00,  40.0, 30.0, 25.0, 21.30, 'SAME_DAY', 830.75, 'PAID',     'OUT_FOR_DELIVERY', '2026-11-28 11:45:00', FALSE, NULL, '2026-11-28 03:45:00', '2026-11-28 08:10:00'),

-- 16..17: PICKED_UP Shipments
(16, 'LT100317', 23, 4,  15, 'Varun Khanna',    '+91-9820040010', 'Trade Show Display Banners & Stands',   'GENERAL',       18.50,  90.0, 30.0, 30.0, 16.40, 'EXPRESS',  780.35, 'PAID',     'PICKED_UP',        '2026-11-28 15:30:00', FALSE, NULL, '2026-11-28 05:30:00', '2026-11-28 08:15:00'),
(17, 'LT100318', 19, 9,  10, 'Siddharth Rao',   '+91-9820040006', 'Specialty Roasted Coffee Batch (12kg)', 'PERISHABLE',    12.00,  45.0, 35.0, 30.0, 15.80, 'EXPRESS',  742.40, 'PAID',     'PICKED_UP',        '2026-11-28 16:00:00', FALSE, NULL, '2026-11-28 06:00:00', '2026-11-28 08:20:00'),

-- 18..19: DRIVER_ASSIGNED Shipments (awaiting pickup / driver acceptance)
(18, 'LT100319', 15, 1,  5,  'Amitabh Gupta',   '+91-9820040002', 'Legal Notarized Property Deeds',        'DOCUMENTS',      1.20,  34.0, 25.0,  6.0, 18.60, 'SAME_DAY', 443.45, 'PAID',     'DRIVER_ASSIGNED',  '2026-11-28 15:00:00', FALSE, NULL, '2026-11-28 06:15:00', '2026-11-28 08:25:00'),
(19, 'LT100320', 18, 1,  8,  'Neha Kapoor',     '+91-9820040005', 'Air Purifier HEPA Replacement TwinPk',  'GENERAL',        4.80,  40.0, 30.0, 30.0,  6.20, 'STANDARD', 267.90, 'PENDING',  'DRIVER_ASSIGNED',  '2026-11-29 14:00:00', TRUE,  'Need to change delivery address to office', '2026-11-28 06:30:00', '2026-11-28 08:30:00'),

-- 20..21: VERIFIED Shipments (ready for Manager AI Driver Recommendation & Dispatch)
(20, 'LT100321', 14, 2,  6,  'Sneha Iyer',      '+91-9820040003', 'Prototype PCB Hardware Boards',         'ELECTRONICS',    3.40,  32.0, 24.0, 14.0, 25.40, 'SAME_DAY', 762.40, 'PAID',     'VERIFIED',         '2026-11-28 17:30:00', FALSE, NULL, '2026-11-28 07:00:00', '2026-11-28 08:15:00'),
(21, 'LT100322', 20, 9,  11, 'Pooja Chatterjee','+91-9820040007', 'Framed Gallery Art Prints (Set of 3)',  'FRAGILE',       11.00,  75.0, 55.0, 15.0, 17.20, 'EXPRESS',  747.80, 'PAID',     'VERIFIED',         '2026-11-29 13:00:00', FALSE, NULL, '2026-11-28 07:20:00', '2026-11-28 08:20:00'),

-- 22: PENDING Shipment (awaiting Manager verification)
(22, 'LT100323', 17, 7,  5,  'Amitabh Gupta',   '+91-9820040002', 'Automotive Spare Brake Caliper Kit',    'GENERAL',        9.20,  38.0, 30.0, 22.0, 29.10, 'STANDARD', 497.95, 'PAID',     'PENDING',          '2026-11-29 18:00:00', FALSE, NULL, '2026-11-28 07:50:00', '2026-11-28 07:55:00'),

-- 23: CREATED Shipment (newly created by Customer)
(23, 'LT100324', 14, 2,  3,  'Riya Malhotra',   '+91-9820040099', 'Marketing Welcome Swag Kits (5 Boxes)', 'GENERAL',       10.50,  50.0, 40.0, 30.0, 11.10, 'STANDARD', 398.35, 'PENDING',  'CREATED',          '2026-11-30 16:00:00', FALSE, NULL, '2026-11-28 08:20:00', '2026-11-28 08:20:00'),

-- 24: DELIVERY_FAILED Shipment (recipient unavailable on first attempt)
(24, 'LT100325', 23, 4,  15, 'Varun Khanna',    '+91-9820040010', 'Confidential Tender Bid Envelopes',     'DOCUMENTS',      2.10,  35.0, 26.0,  8.0, 16.40, 'SAME_DAY', 438.80, 'PAID',     'DELIVERY_FAILED',  '2026-11-27 16:00:00', FALSE, NULL, '2026-11-27 07:00:00', '2026-11-27 16:45:00'),

-- 25: CANCELLED Shipment
(25, 'LT100326', 14, 2,  5,  'Amitabh Gupta',   '+91-9820040002', 'Duplicate Stationery Order',            'GENERAL',        4.00,  30.0, 25.0, 20.0, 14.80, 'STANDARD', 282.80, 'REFUNDED', 'CANCELLED',        '2026-11-15 18:00:00', TRUE,  'Ordered duplicate shipment by mistake', '2026-11-14 10:00:00', '2026-11-14 11:10:00'),

-- 26: RETURN_REQUESTED Shipment
(26, 'LT100327', 16, 4,  6,  'Sneha Iyer',      '+91-9820040003', 'Optical Fiber Patch Cord Reel',         'ELECTRONICS',    5.50,  38.0, 38.0, 20.0, 21.30, 'STANDARD', 415.05, 'PAID',     'RETURN_REQUESTED', '2026-11-24 17:00:00', FALSE, NULL, '2026-11-24 08:00:00', '2026-11-26 11:00:00');

-- ---------------------------------------------------------------------
-- 8. DRIVER ASSIGNMENTS
-- Includes completed historical assignments, active in-progress tasks,
-- and a REJECTED -> REASSIGNED workflow on shipment 18!
-- ---------------------------------------------------------------------
INSERT INTO driver_assignments (
    assignment_id, shipment_id, driver_id, vehicle_id, assigned_by,
    assigned_at, accepted_at, completed_at, assignment_status, rejection_reason
) VALUES
-- Completed Historical Assignments (1..10 & 26)
(1,  1,  6,  1, 3, '2026-07-20 09:30:00', '2026-07-20 09:35:00', '2026-07-20 14:42:00', 'COMPLETED', NULL),
(2,  2,  6,  1, 3, '2026-08-12 09:15:00', '2026-08-12 09:22:00', '2026-08-12 16:50:00', 'COMPLETED', NULL),
(3,  3,  7,  2, 3, '2026-09-10 09:45:00', '2026-09-10 09:50:00', '2026-09-10 15:30:00', 'COMPLETED', NULL),
(4,  4,  9,  4, 3, '2026-09-18 08:25:00', '2026-09-18 08:30:00', '2026-09-18 13:55:00', 'COMPLETED', NULL),
(5,  5,  8,  3, 3, '2026-09-25 10:00:00', '2026-09-25 10:08:00', '2026-09-25 15:10:00', 'COMPLETED', NULL),
(6,  6,  10, 5, 4, '2026-10-04 10:30:00', '2026-10-04 10:40:00', '2026-10-04 16:22:00', 'COMPLETED', NULL),
(7,  7,  10, 5, 4, '2026-10-14 09:30:00', '2026-10-14 09:38:00', '2026-10-14 16:40:00', 'COMPLETED', NULL),
(8,  8,  11, 6, 5, '2026-10-24 09:00:00', '2026-10-24 09:12:00', '2026-10-24 17:15:00', 'COMPLETED', NULL),
(9,  9,  11, 6, 5, '2026-11-05 08:20:00', '2026-11-05 08:25:00', '2026-11-05 13:48:00', 'COMPLETED', NULL),
(10, 10, 6,  1, 3, '2026-11-18 10:30:00', '2026-11-18 10:36:00', '2026-11-18 15:20:00', 'COMPLETED', NULL),

-- Active In-Progress Assignments (11..17)
(11, 11, 6,  1, 3, '2026-11-28 04:50:00', '2026-11-28 04:55:00', NULL, 'IN_PROGRESS', NULL),
(12, 12, 8,  3, 3, '2026-11-28 05:25:00', '2026-11-28 05:32:00', NULL, 'IN_PROGRESS', NULL),
(13, 13, 11, 6, 5, '2026-11-28 05:10:00', '2026-11-28 05:18:00', NULL, 'IN_PROGRESS', NULL),
(14, 14, 6,  1, 3, '2026-11-28 04:00:00', '2026-11-28 04:06:00', NULL, 'IN_PROGRESS', NULL),
(15, 15, 8,  3, 3, '2026-11-28 04:10:00', '2026-11-28 04:15:00', NULL, 'IN_PROGRESS', NULL),
(16, 16, 8,  3, 3, '2026-11-28 06:00:00', '2026-11-28 06:08:00', NULL, 'IN_PROGRESS', NULL),
(17, 17, 10, 5, 4, '2026-11-28 06:25:00', '2026-11-28 06:32:00', NULL, 'IN_PROGRESS', NULL),

-- Reassignment Example on Shipment 18: Driver 12 REJECTED -> Reassigned to Driver 7 (ACCEPTED)
(18, 18, 12, 7, 3, '2026-11-28 06:40:00', NULL,                  '2026-11-28 06:55:00', 'REJECTED',  'Ending shift early due to personal medical appointment'),
(19, 18, 7,  2, 3, '2026-11-28 07:05:00', '2026-11-28 07:12:00', NULL,                  'ACCEPTED',  NULL),

-- Pending Acceptance on Shipment 19
(20, 19, 7,  2, 3, '2026-11-28 07:30:00', NULL,                  NULL,                  'PENDING',   NULL),

-- Closed Failed & Return-Requested Historical Assignments
(21, 24, 9,  4, 3, '2026-11-27 07:40:00', '2026-11-27 07:45:00', '2026-11-27 16:45:00', 'COMPLETED', NULL),
(22, 26, 8,  3, 3, '2026-11-24 08:30:00', '2026-11-24 08:38:00', '2026-11-24 16:15:00', 'COMPLETED', NULL);

-- ---------------------------------------------------------------------
-- 9. SHIPMENT STATUS HISTORY (Chronological Ledger Entries)
-- ---------------------------------------------------------------------
INSERT INTO shipment_status_history (shipment_id, updated_by, previous_status, new_status, remarks, created_at) VALUES
-- Full chain for LT100245 (Shipment 1 - Delivered)
(1,  14, NULL,               'CREATED',          'Shipment booked online by customer',                '2026-07-20 09:00:00'),
(1,  14, 'CREATED',          'PENDING',          'Payment confirmed via UPI',                         '2026-07-20 09:02:00'),
(1,  3,  'PENDING',          'VERIFIED',         'Verified Noida Sector 62 -> Sector 18 route',       '2026-07-20 09:20:00'),
(1,  3,  'VERIFIED',         'DRIVER_ASSIGNED',  'Assigned to Driver David Kumar (UP16AB4821)',       '2026-07-20 09:30:00'),
(1,  6,  'DRIVER_ASSIGNED',  'PICKED_UP',        'Parcel scanned at ABC Warehouse Sector 62',         '2026-07-20 10:15:00'),
(1,  6,  'PICKED_UP',        'IN_TRANSIT',       'En route via NH-24 & Atta Market corridor',         '2026-07-20 11:00:00'),
(1,  6,  'IN_TRANSIT',       'OUT_FOR_DELIVERY', 'Arrived in Sector 18 delivery zone; OTP dispatched','2026-07-20 14:10:00'),
(1,  6,  'OUT_FOR_DELIVERY', 'DELIVERED',        'OTP verified and handed over to Priya Sharma',      '2026-07-20 14:42:00'),

-- Summary chains for Historical Delivered Shipments 2..10
(2,  14, NULL,               'CREATED',          'Customer shipment created',                         '2026-08-12 08:30:00'),
(2,  6,  'OUT_FOR_DELIVERY', 'DELIVERED',        'Delivered intact with fragile handling',            '2026-08-12 16:50:00'),
(3,  14, NULL,               'CREATED',          'Customer shipment created',                         '2026-09-10 09:15:00'),
(3,  7,  'OUT_FOR_DELIVERY', 'DELIVERED',        'Documents delivered and signed',                    '2026-09-10 15:30:00'),
(4,  15, NULL,               'CREATED',          'Same-day IT hardware booking',                      '2026-09-18 08:00:00'),
(4,  9,  'OUT_FOR_DELIVERY', 'DELIVERED',        'Delivered to Connaught Place reception',            '2026-09-18 13:55:00'),
(5,  16, NULL,               'CREATED',          'Express document dispatch',                         '2026-09-25 09:30:00'),
(5,  8,  'OUT_FOR_DELIVERY', 'DELIVERED',        'Delivered at Cyber City desk',                      '2026-09-25 15:10:00'),
(6,  19, NULL,               'CREATED',          'Bengaluru electronics booking',                     '2026-10-04 10:00:00'),
(6,  10, 'OUT_FOR_DELIVERY', 'DELIVERED',        'Delivered with OTP verification',                   '2026-10-04 16:22:00'),
(7,  20, NULL,               'CREATED',          'Fragile studio gear booking',                       '2026-10-14 09:00:00'),
(7,  10, 'OUT_FOR_DELIVERY', 'DELIVERED',        'Delivered safely at MG Road studio',                '2026-10-14 16:40:00'),
(8,  21, NULL,               'CREATED',          'B2B Heavy freight booking',                         '2026-10-24 08:30:00'),
(8,  11, 'OUT_FOR_DELIVERY', 'DELIVERED',        'Unloaded at One BKC loading bay',                   '2026-10-24 17:15:00'),
(9,  22, NULL,               'CREATED',          'Cold-chain same-day booking',                       '2026-11-05 08:00:00'),
(9,  11, 'OUT_FOR_DELIVERY', 'DELIVERED',        'Delivered within temperature SLA',                  '2026-11-05 13:48:00'),
(10, 18, NULL,               'CREATED',          'Customer shipment created',                         '2026-11-18 10:00:00'),
(10, 6,  'OUT_FOR_DELIVERY', 'DELIVERED',        'Delivered at Indirapuram residence',                '2026-11-18 15:20:00'),

-- Full Active Timeline for LT100312 (Shipment 11 - Live In Transit on UI Mockup)
(11, 14, NULL,               'CREATED',          'Booked by Priya Sharma for Same-Day delivery',      '2026-11-28 04:30:00'),
(11, 14, 'CREATED',          'PENDING',          'Online card payment verified',                      '2026-11-28 04:32:00'),
(11, 3,  'PENDING',          'VERIFIED',         'Verified by Operations Manager Vikram Malhotra',    '2026-11-28 04:45:00'),
(11, 3,  'VERIFIED',         'DRIVER_ASSIGNED',  'Driver David Kumar assigned via AI Recommendation', '2026-11-28 04:50:00'),
(11, 6,  'DRIVER_ASSIGNED',  'PICKED_UP',        'Picked up from ABC Warehouse, Sector 62, Noida',    '2026-11-28 04:54:00'),
(11, 6,  'PICKED_UP',        'IN_TRANSIT',       'Departed Sector 62 hub towards Sector 18, Noida',   '2026-11-28 06:35:00'),

-- Active Shipments 12..26 Status Entries
(12, 8,  'PICKED_UP',        'IN_TRANSIT',       'Crossing NH-48 towards Gurugram Sector 49',         '2026-11-28 07:10:00'),
(13, 11, 'PICKED_UP',        'IN_TRANSIT',       'Moving south on Western Express Highway',           '2026-11-28 07:20:00'),
(14, 6,  'IN_TRANSIT',       'OUT_FOR_DELIVERY', 'Driver 1.8 km away in Sector 18; OTP sent',         '2026-11-28 08:00:00'),
(15, 8,  'IN_TRANSIT',       'OUT_FOR_DELIVERY', 'Entering DLF Cyber City gate; OTP sent',            '2026-11-28 08:10:00'),
(16, 8,  'DRIVER_ASSIGNED',  'PICKED_UP',        'Loaded at Okhla Regional Hub',                      '2026-11-28 08:15:00'),
(17, 10, 'DRIVER_ASSIGNED',  'PICKED_UP',        'Picked up at Whitefield Fulfillment Hub',           '2026-11-28 08:20:00'),
(18, 3,  'VERIFIED',         'DRIVER_ASSIGNED',  'Initial assignment to Deepak Chauhan',              '2026-11-28 06:40:00'),
(18, 12, 'DRIVER_ASSIGNED',  'VERIFIED',         'Driver rejected assignment; returned to queue',     '2026-11-28 06:55:00'),
(18, 3,  'VERIFIED',         'DRIVER_ASSIGNED',  'Reassigned to Arjun Singh (DL01CA9034)',            '2026-11-28 07:05:00'),
(19, 3,  'VERIFIED',         'DRIVER_ASSIGNED',  'Assigned to Arjun Singh; awaiting acceptance',      '2026-11-28 07:30:00'),
(20, 3,  'PENDING',          'VERIFIED',         'Verified dimensions and Same-Day NCR zone',         '2026-11-28 08:15:00'),
(21, 4,  'PENDING',          'VERIFIED',         'Verified fragile packaging requirements',           '2026-11-28 08:20:00'),
(22, 17, 'CREATED',          'PENDING',          'Awaiting manager verification',                     '2026-11-28 07:55:00'),
(23, 14, NULL,               'CREATED',          'Shipment draft submitted by customer',              '2026-11-28 08:20:00'),
(24, 9,  'OUT_FOR_DELIVERY', 'DELIVERY_FAILED',  'Office reception closed after 6 PM; premises locked','2026-11-27 16:45:00'),
(25, 14, 'PENDING',          'CANCELLED',        'Cancelled by customer prior to dispatch',           '2026-11-14 11:10:00'),
(26, 16, 'DELIVERED',        'RETURN_REQUESTED', 'Connector specification mismatch reported',         '2026-11-26 11:00:00');

-- ---------------------------------------------------------------------
-- 10. DRIVER LOCATIONS (Breadcrumb GPS Trail for Active Drivers)
-- ---------------------------------------------------------------------
INSERT INTO driver_locations (driver_id, latitude, longitude, speed_kmh, heading, recorded_at) VALUES
-- Driver 6 (David Kumar) moving from Sector 62 (28.6279, 77.3648) -> Sector 18 (28.5707, 77.3260)
(6,  28.6279810, 77.3648560,  0.00, 215.0, '2026-11-28 06:35:00'),
(6,  28.6184200, 77.3591000, 34.50, 212.0, '2026-11-28 07:05:00'),
(6,  28.6078500, 77.3523400, 38.20, 218.5, '2026-11-28 07:40:00'),
(6,  28.5965400, 77.3452100, 29.80, 220.0, '2026-11-28 08:25:00'),
-- Driver 7 (Arjun Singh) Idle Available in Noida
(7,  28.5841200, 77.3124500,  0.00,  90.0, '2026-11-28 08:20:00'),
-- Driver 8 (Mohammed Irfan) in Gurugram corridor
(8,  28.5123400, 77.1542100, 46.00, 235.0, '2026-11-28 07:45:00'),
(8,  28.4949760, 77.0895420, 22.40, 210.0, '2026-11-28 08:15:00'),
(8,  28.4721900, 77.0723400, 31.00, 198.0, '2026-11-28 08:28:00'),
-- Driver 9 (Suresh Yadav) Available in Central Delhi
(9,  28.6289100, 77.2195400,  0.00,   0.0, '2026-11-28 08:18:00'),
-- Driver 10 (Karthik Reddy) Active in Bengaluru
(10, 12.9855120, 77.7369880, 18.50, 245.0, '2026-11-28 08:10:00'),
(10, 12.9612400, 77.6941200, 27.60, 240.0, '2026-11-28 08:27:00'),
-- Driver 11 (Prakash Patil) Active in Mumbai
(11, 19.1178550, 72.8697340, 24.00, 182.0, '2026-11-28 07:50:00'),
(11, 19.0924500, 72.8682100, 19.50, 185.0, '2026-11-28 08:26:00');

-- ---------------------------------------------------------------------
-- 11. ROUTE PLANS & ROUTE STOPS (Multi-Stop Optimized Active Routes)
-- ---------------------------------------------------------------------
INSERT INTO route_plans (
    route_id, driver_id, route_name, total_distance, baseline_distance,
    estimated_duration, optimization_method, route_status, route_geometry_json, created_at
) VALUES
(1, 6, 'Noida Morning Express Batch #101', 14.20, 18.90, 42, 'NEAREST_NEIGHBOR_2OPT', 'ACTIVE',
 '[[28.627981,77.364856],[28.60785,77.35234],[28.59654,77.34521],[28.568912,77.323198],[28.570784,77.326075]]',
 '2026-11-28 04:52:00'),
(2, 8, 'South Delhi to Gurugram Corridor #102', 41.80, 52.40, 96, 'NEAREST_NEIGHBOR_2OPT', 'ACTIVE',
 '[[28.549448,77.251936],[28.550367,77.121349],[28.494976,77.089542],[28.412603,77.043651]]',
 '2026-11-28 05:35:00');

INSERT INTO route_stops (route_id, shipment_id, address_id, stop_sequence, stop_type, estimated_arrival, actual_arrival, stop_status) VALUES
-- Route 1 (Driver David Kumar: Pickup at ABC Warehouse -> Drop Shipment 14 -> Drop Shipment 11)
(1, 14, 1,  1, 'PICKUP',   '2026-11-28 04:55:00', '2026-11-28 04:53:00', 'COMPLETED'),
(1, 11, 1,  2, 'PICKUP',   '2026-11-28 04:56:00', '2026-11-28 04:54:00', 'COMPLETED'),
(1, 14, 16, 3, 'DELIVERY', '2026-11-28 11:15:00', NULL,                  'PENDING'),
(1, 11, 2,  4, 'DELIVERY', '2026-11-28 11:45:00', NULL,                  'PENDING'),
-- Route 2 (Driver Mohammed Irfan: Okhla Hub -> Aerocity -> Cyber City -> Sector 49)
(2, 15, 4,  1, 'PICKUP',   '2026-11-28 05:45:00', '2026-11-28 05:42:00', 'COMPLETED'),
(2, 12, 4,  2, 'PICKUP',   '2026-11-28 05:48:00', '2026-11-28 05:46:00', 'COMPLETED'),
(2, 16, 4,  3, 'PICKUP',   '2026-11-28 08:15:00', '2026-11-28 08:15:00', 'COMPLETED'),
(2, 16, 15, 4, 'DELIVERY', '2026-11-28 10:30:00', NULL,                  'PENDING'),
(2, 15, 6,  5, 'DELIVERY', '2026-11-28 11:30:00', NULL,                  'PENDING'),
(2, 12, 7,  6, 'DELIVERY', '2026-11-28 13:45:00', NULL,                  'PENDING');

-- ---------------------------------------------------------------------
-- 12. DELIVERY PROOFS (Completed PODs + Failed Attempt Documentation)
-- ---------------------------------------------------------------------
INSERT INTO delivery_proofs (shipment_id, driver_id, recipient_name, otp_verified, proof_image_url, delivery_notes, failure_reason, delivered_at) VALUES
(1,  6,  'Priya Sharma',       TRUE,  '/uploads/proofs/pod_lt100245.jpg', 'Handed directly to customer at doorstep',      NULL, '2026-07-20 14:42:00'),
(2,  6,  'Priya Sharma',       TRUE,  '/uploads/proofs/pod_lt100287.jpg', 'Inspected fragile seal with customer',         NULL, '2026-08-12 16:50:00'),
(3,  7,  'Front Desk - Ravi',  TRUE,  '/uploads/proofs/pod_lt100298.jpg', 'Received at Advant Tower B security desk',     NULL, '2026-09-10 15:30:00'),
(4,  9,  'Amitabh Gupta',      TRUE,  '/uploads/proofs/pod_lt100301.jpg', 'Signed by IT admin with OTP verification',     NULL, '2026-09-18 13:55:00'),
(5,  8,  'Sneha Iyer',         TRUE,  '/uploads/proofs/pod_lt100302.jpg', 'Delivered on 8th floor reception',             NULL, '2026-09-25 15:10:00'),
(6,  10, 'Siddharth Rao',      TRUE,  '/uploads/proofs/pod_lt100303.jpg', 'Left with recipient after OTP match',          NULL, '2026-10-04 16:22:00'),
(7,  10, 'Pooja Chatterjee',   TRUE,  '/uploads/proofs/pod_lt100304.jpg', 'Delivered studio kit intact',                  NULL, '2026-10-14 16:40:00'),
(8,  11, 'Warehouse Supv.',    TRUE,  '/uploads/proofs/pod_lt100305.jpg', 'Forklift bay unloading signed off',            NULL, '2026-10-24 17:15:00'),
(9,  11, 'Divya Menon',        TRUE,  '/uploads/proofs/pod_lt100306.jpg', 'Cold pack verified at 4C upon handover',       NULL, '2026-11-05 13:48:00'),
(10, 6,  'Neha Kapoor',        TRUE,  '/uploads/proofs/pod_lt100307.jpg', 'Delivered at apartment concierge with OTP',    NULL, '2026-11-18 15:20:00'),
(24, 9,  NULL,                 FALSE, '/uploads/proofs/fail_lt100325.jpg','Called recipient twice; office shutter closed', 'RECIPIENT_UNAVAILABLE_PREMISES_CLOSED', '2026-11-27 16:45:00'),
(26, 8,  'Sneha Iyer',         TRUE,  '/uploads/proofs/pod_lt100327.jpg', 'Original delivery completed prior to return',  NULL, '2026-11-24 16:15:00');

-- ---------------------------------------------------------------------
-- 13. DELIVERY PREDICTIONS (Historical Actuals + Live Forecasts)
-- Provides real ground-truth data for Python Scikit-learn MAE/RMSE!
-- ---------------------------------------------------------------------
INSERT INTO delivery_predictions (shipment_id, predicted_duration, predicted_arrival, actual_duration, model_version, delay_flagged, prediction_created_at) VALUES
(1,  44,  '2026-07-20 14:40:00', 46,  'gbr-v1.0.0', FALSE, '2026-07-20 09:05:00'),
(2,  52,  '2026-08-12 16:45:00', 55,  'gbr-v1.0.0', FALSE, '2026-08-12 08:35:00'),
(3,  58,  '2026-09-10 15:25:00', 61,  'gbr-v1.0.0', FALSE, '2026-09-10 09:20:00'),
(4,  64,  '2026-09-18 13:50:00', 67,  'gbr-v1.0.0', FALSE, '2026-09-18 08:05:00'),
(5,  72,  '2026-09-25 15:00:00', 78,  'gbr-v1.0.0', FALSE, '2026-09-25 09:35:00'),
(6,  60,  '2026-10-04 16:20:00', 62,  'gbr-v1.0.0', FALSE, '2026-10-04 10:05:00'),
(7,  68,  '2026-10-14 16:30:00', 74,  'gbr-v1.0.0', FALSE, '2026-10-14 09:05:00'),
(8,  55,  '2026-10-24 17:00:00', 65,  'gbr-v1.0.0', FALSE, '2026-10-24 08:35:00'),
(9,  82,  '2026-11-05 13:45:00', 85,  'gbr-v1.0.0', FALSE, '2026-11-05 08:05:00'),
(10, 34,  '2026-11-18 15:15:00', 37,  'gbr-v1.0.0', FALSE, '2026-11-18 10:05:00'),
(11, 48,  '2026-11-28 11:45:00', NULL,'gbr-v1.0.0', FALSE, '2026-11-28 04:35:00'),
(12, 92,  '2026-11-28 13:45:00', NULL,'gbr-v1.0.0', TRUE,  '2026-11-28 05:05:00'),
(13, 98,  '2026-11-28 15:30:00', NULL,'gbr-v1.0.0', FALSE, '2026-11-28 04:50:00'),
(14, 42,  '2026-11-28 11:15:00', NULL,'gbr-v1.0.0', FALSE, '2026-11-28 03:35:00'),
(15, 74,  '2026-11-28 11:30:00', NULL,'gbr-v1.0.0', FALSE, '2026-11-28 03:50:00');

-- ---------------------------------------------------------------------
-- 14. PAYMENTS (26 Financial Records Matching Shipment Totals)
-- ---------------------------------------------------------------------
INSERT INTO payments (shipment_id, customer_id, amount, payment_method, transaction_reference, payment_status, payment_date) VALUES
(1,  14,  418.50, 'UPI',         'TXN-LT-20260720-001', 'COMPLETED', '2026-07-20 09:02:00'),
(2,  14,  435.20, 'CARD',        'TXN-LT-20260812-002', 'COMPLETED', '2026-08-12 08:32:00'),
(3,  14,  254.25, 'UPI',         'TXN-LT-20260910-003', 'COMPLETED', '2026-09-10 09:17:00'),
(4,  15,  941.80, 'NET_BANKING', 'TXN-LT-20260918-004', 'COMPLETED', '2026-09-18 08:03:00'),
(5,  16,  382.90, 'CARD',        'TXN-LT-20260925-005', 'COMPLETED', '2026-09-25 09:33:00'),
(6,  19,  384.50, 'UPI',         'TXN-LT-20261004-006', 'COMPLETED', '2026-10-04 10:02:00'),
(7,  20,  668.10, 'CARD',        'TXN-LT-20261014-007', 'COMPLETED', '2026-10-14 09:03:00'),
(8,  21, 3621.40, 'NET_BANKING', 'TXN-LT-20261024-008', 'COMPLETED', '2026-10-24 08:34:00'),
(9,  22,  886.30, 'WALLET',      'TXN-LT-20261105-009', 'COMPLETED', '2026-11-05 08:02:00'),
(10, 18,  385.10, 'UPI',         'TXN-LT-20261118-010', 'COMPLETED', '2026-11-18 10:02:00'),
(11, 14,  618.20, 'CARD',        'TXN-LT-20261128-011', 'COMPLETED', '2026-11-28 04:32:00'),
(12, 17,  732.90, 'UPI',         'TXN-LT-20261128-012', 'COMPLETED', '2026-11-28 05:02:00'),
(13, 21, 4840.80, 'NET_BANKING', 'TXN-LT-20261128-013', 'COMPLETED', '2026-11-28 04:48:00'),
(14, 24,  593.20, 'UPI',         'TXN-LT-20261128-014', 'COMPLETED', '2026-11-28 03:32:00'),
(15, 16,  830.75, 'CARD',        'TXN-LT-20261128-015', 'COMPLETED', '2026-11-28 03:47:00'),
(16, 23,  780.35, 'NET_BANKING', 'TXN-LT-20261128-016', 'COMPLETED', '2026-11-28 05:32:00'),
(17, 19,  742.40, 'UPI',         'TXN-LT-20261128-017', 'COMPLETED', '2026-11-28 06:02:00'),
(18, 15,  443.45, 'WALLET',      'TXN-LT-20261128-018', 'COMPLETED', '2026-11-28 06:17:00'),
(19, 18,  267.90, 'COD',         'TXN-LT-20261128-019', 'PENDING',   '2026-11-28 06:30:00'),
(20, 14,  762.40, 'UPI',         'TXN-LT-20261128-020', 'COMPLETED', '2026-11-28 07:02:00'),
(21, 20,  747.80, 'CARD',        'TXN-LT-20261128-021', 'COMPLETED', '2026-11-28 07:22:00'),
(22, 17,  497.95, 'UPI',         'TXN-LT-20261128-022', 'COMPLETED', '2026-11-28 07:52:00'),
(23, 14,  398.35, 'COD',         'TXN-LT-20261128-023', 'PENDING',   '2026-11-28 08:20:00'),
(24, 23,  438.80, 'CARD',        'TXN-LT-20261127-024', 'COMPLETED', '2026-11-27 07:03:00'),
(25, 14,  282.80, 'UPI',         'TXN-LT-20261114-025', 'REFUNDED',  '2026-11-14 11:15:00'),
(26, 16,  415.05, 'CARD',        'TXN-LT-20261124-026', 'COMPLETED', '2026-11-24 08:03:00');

-- ---------------------------------------------------------------------
-- 15. COMPLAINTS (Customer Tickets across Open, In Progress, Resolved)
-- ---------------------------------------------------------------------
INSERT INTO complaints (shipment_id, customer_id, complaint_type, description, resolution, complaint_status, created_at, updated_at) VALUES
(24, 23, 'DELAY',        'Driver arrived after office hours at Aerocity; need priority morning re-attempt.', 'Scheduled priority morning re-dispatch and alerted hub manager.', 'IN_PROGRESS', '2026-11-27 17:15:00', '2026-11-28 06:00:00'),
(12, 17, 'DELAY',        'Tracking shows slow movement near NH-48 toll; please confirm revised ETA.',        NULL,                                                             'OPEN',        '2026-11-28 08:05:00', '2026-11-28 08:05:00'),
(19, 18, 'CANCELLATION', 'Requested cancellation before pickup as destination shifted to office.',           NULL,                                                             'OPEN',        '2026-11-28 08:12:00', '2026-11-28 08:12:00'),
(2,  14, 'OTHER',        'Outer carton had minor scuff marks, though ceramic items inside were safe.',       'Issued ₹100 goodwill credit voucher and briefed hub packers.',   'RESOLVED',    '2026-08-13 10:00:00', '2026-08-14 14:20:00');

-- ---------------------------------------------------------------------
-- 16. REVIEWS (Verified Post-Delivery Ratings for Drivers)
-- ---------------------------------------------------------------------
INSERT INTO reviews (shipment_id, customer_id, driver_id, rating, comments, created_at) VALUES
(1,  14, 6,  5, 'David delivered the laptop ahead of schedule and verified OTP politely.', '2026-07-20 16:00:00'),
(2,  14, 6,  5, 'Handled fragile dinnerware box with great care.',                         '2026-08-12 18:10:00'),
(3,  14, 7,  4, 'Prompt delivery to office reception.',                                    '2026-09-10 17:00:00'),
(4,  15, 9,  5, 'Same-day switch delivery saved our server migration window!',             '2026-09-18 15:30:00'),
(5,  16, 8,  5, 'Super smooth express courier service.',                                   '2026-09-25 16:45:00'),
(6,  19, 10, 5, 'Real-time map tracking was spot on.',                                     '2026-10-04 17:30:00'),
(8,  21, 11, 4, 'Professional heavy cargo handling at BKC loading dock.',                  '2026-10-24 18:45:00'),
(10, 18, 6,  5, 'Quick and courteous handover.',                                           '2026-11-18 16:30:00');

-- ---------------------------------------------------------------------
-- 17. NOTIFICATIONS (Role-Specific Alerts for Immediate UI Display)
-- ---------------------------------------------------------------------
INSERT INTO notifications (user_id, title, message, notification_type, reference_id, is_read, created_at) VALUES
(1,  'Monthly Volume Milestone',     'Platform processed 26 tracked shipments across 3 metro clusters.',              'SYSTEM',     NULL,       FALSE, '2026-11-28 08:00:00'),
(3,  'Delay Risk Alert: LT100313',   'AI Delay Detector flagged 18 min congestion delay on NH-48 for Driver Irfan.',  'DELAY',      'LT100313', FALSE, '2026-11-28 08:15:00'),
(3,  'Cancellation Requested',       'Customer Neha Kapoor requested cancellation on shipment LT100320.',             'SUPPORT',    'LT100320', FALSE, '2026-11-28 08:12:00'),
(6,  'Active Route Updated',         'Route Noida Morning Express Batch #101 is active with 2 remaining drops.',      'ASSIGNMENT', 'LT100312', FALSE, '2026-11-28 06:36:00'),
(7,  'New Assignment: LT100320',     'You have a pending pickup assignment from ABC Warehouse Sector 62.',            'ASSIGNMENT', 'LT100320', FALSE, '2026-11-28 07:30:00'),
(14, 'Shipment LT100312 In Transit', 'Driver David Kumar is en route to H-28, Sector 18, Noida. Live map is active.', 'SHIPMENT',   'LT100312', FALSE, '2026-11-28 06:35:00'),
(24, 'Out for Delivery OTP Issued',  'Shipment LT100315 is out for delivery. Share your 6-digit OTP upon handover.',  'SHIPMENT',   'LT100315', FALSE, '2026-11-28 08:00:00');

-- ---------------------------------------------------------------------
-- 18. VERIFICATION TOKENS (Active Hashed Delivery OTPs for Shipments 14 & 15)
-- BCrypt(12) Hashes:
--   Shipment 14 (LT100315) demo OTP = 482910 -> $2a$12$BQLpmd6.ZWOke2n608jY9.Js/6xwT4rE7oRXNr4chgRvMHBApB7F.
--   Shipment 15 (LT100316) demo OTP = 739204 -> $2a$12$y.q0YnnOqCBpAobyHEfaNuc7X67xyuRc9u64Ad.L5uLTNuakFhUyq
-- ---------------------------------------------------------------------
INSERT INTO verification_tokens (user_id, shipment_id, token_hash, token_type, attempt_count, expires_at, is_used, created_at) VALUES
(24, 14, '$2a$12$BQLpmd6.ZWOke2n608jY9.Js/6xwT4rE7oRXNr4chgRvMHBApB7F.', 'DELIVERY_OTP', 0, '2027-01-01 00:00:00', FALSE, '2026-11-28 08:00:00'),
(16, 15, '$2a$12$y.q0YnnOqCBpAobyHEfaNuc7X67xyuRc9u64Ad.L5uLTNuakFhUyq', 'DELIVERY_OTP', 0, '2027-01-01 00:00:00', FALSE, '2026-11-28 08:10:00');

-- ---------------------------------------------------------------------
-- 19. AUDIT LOGS (Sample Immutable Governance Trail)
-- ---------------------------------------------------------------------
INSERT INTO audit_logs (user_id, action, entity_type, entity_id, description, ip_address, created_at) VALUES
(1,  'SYSTEM_SETTINGS_INIT',  'SYSTEM_SETTINGS',   'ALL',      'Initialized dynamic shipping pricing formula parameters',         '127.0.0.1',    '2026-06-01 08:05:00'),
(1,  'MANAGER_CREATED',       'USER',              '3',        'Created Operations Manager account for Vikram Malhotra',          '10.10.14.21',  '2026-06-10 10:00:00'),
(1,  'DRIVER_VERIFIED',       'DRIVER_PROFILE',    '6',        'Verified driving license DL-UP16-2019004821 for David Kumar',     '10.10.14.21',  '2026-06-20 09:00:00'),
(3,  'ROUTE_OPTIMIZED',       'ROUTE_PLAN',        '1',        'Generated optimized route #101 (saved 4.70 km / 24.9% vs base)',  '10.10.22.105', '2026-11-28 04:52:00'),
(12, 'ASSIGNMENT_REJECTED',   'DRIVER_ASSIGNMENT', '18',       'Driver Deepak Chauhan rejected LT100319 with documented reason',  '192.168.1.44', '2026-11-28 06:55:00'),
(3,  'ASSIGNMENT_REASSIGNED', 'DRIVER_ASSIGNMENT', '19',       'Manager Vikram Malhotra reassigned LT100319 to Driver Arjun Singh','10.10.22.105','2026-11-28 07:05:00');

