-- =====================================================================
-- LogiTrack – Intelligent Logistics & Delivery Optimization Platform
-- Complete Standalone MySQL 8.0 Schema (Workbench / CLI Ready)
-- Database: logitrack_db
-- =====================================================================

CREATE DATABASE IF NOT EXISTS logitrack_db
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE logitrack_db;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------
-- TABLE 1: users
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id        BIGINT       NOT NULL AUTO_INCREMENT,
    full_name      VARCHAR(120) NOT NULL,
    email          VARCHAR(160) NOT NULL,
    email_verified BOOLEAN      NOT NULL DEFAULT FALSE,
    password_hash  VARCHAR(255) NOT NULL,
    phone          VARCHAR(24)  NOT NULL,
    phone_verified BOOLEAN      NOT NULL DEFAULT FALSE,
    role           ENUM('ADMIN', 'MANAGER', 'DRIVER', 'CUSTOMER') NOT NULL,
    profile_image  VARCHAR(500) NULL DEFAULT NULL,
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    deleted_at     TIMESTAMP    NULL DEFAULT NULL,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_users PRIMARY KEY (user_id),
    CONSTRAINT uk_users_email UNIQUE (email),
    INDEX idx_users_role_active (role, is_active, deleted_at),
    INDEX idx_users_phone (phone),
    INDEX idx_users_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 2: addresses
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS addresses (
    address_id      BIGINT         NOT NULL AUTO_INCREMENT,
    user_id         BIGINT         NOT NULL,
    label           VARCHAR(80)    NULL DEFAULT NULL,
    recipient_name  VARCHAR(120)   NULL DEFAULT NULL,
    recipient_phone VARCHAR(24)    NULL DEFAULT NULL,
    house_number    VARCHAR(120)   NULL DEFAULT NULL,
    street_name     VARCHAR(160)   NULL DEFAULT NULL,
    locality        VARCHAR(160)   NULL DEFAULT NULL,
    landmark        VARCHAR(160)   NULL DEFAULT NULL,
    address_line    VARCHAR(255)   NOT NULL,
    city            VARCHAR(100)   NOT NULL,
    district        VARCHAR(100)   NULL DEFAULT NULL,
    state           VARCHAR(100)   NOT NULL,
    postal_code     VARCHAR(20)    NOT NULL,
    country         VARCHAR(80)    NOT NULL DEFAULT 'India',
    latitude        DECIMAL(10, 7) NOT NULL,
    longitude       DECIMAL(10, 7) NOT NULL,
    address_type    ENUM('HOME', 'WORK', 'WAREHOUSE', 'OTHER') NOT NULL DEFAULT 'HOME',
    is_default      BOOLEAN        NOT NULL DEFAULT FALSE,
    deleted_at      TIMESTAMP      NULL DEFAULT NULL,
    created_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_addresses PRIMARY KEY (address_id),
    CONSTRAINT fk_addresses_user FOREIGN KEY (user_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_addresses_lat CHECK (latitude BETWEEN -90.0000000 AND 90.0000000),
    CONSTRAINT chk_addresses_lng CHECK (longitude BETWEEN -180.0000000 AND 180.0000000),
    INDEX idx_addresses_user_default (user_id, is_default, deleted_at),
    INDEX idx_addresses_city_postal (city, postal_code),
    INDEX idx_addresses_postal_code (postal_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 3: shipments
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shipments (
    shipment_id             BIGINT         NOT NULL AUTO_INCREMENT,
    tracking_number         VARCHAR(32)    NOT NULL,
    customer_id             BIGINT         NOT NULL,
    pickup_address_id       BIGINT         NOT NULL,
    delivery_address_id     BIGINT         NOT NULL,
    recipient_name          VARCHAR(120)   NOT NULL,
    recipient_phone         VARCHAR(20)    NOT NULL,
    package_description     VARCHAR(500)   NOT NULL,
    package_category        ENUM('DOCUMENTS', 'ELECTRONICS', 'FRAGILE', 'PERISHABLE', 'GENERAL', 'HEAVY_FREIGHT') NOT NULL DEFAULT 'GENERAL',
    weight                  DECIMAL(8, 2)  NOT NULL,
    length                  DECIMAL(8, 2)  NOT NULL,
    width                   DECIMAL(8, 2)  NOT NULL,
    height                  DECIMAL(8, 2)  NOT NULL,
    distance_km             DECIMAL(8, 2)  NOT NULL DEFAULT 0.00,
    priority                ENUM('STANDARD', 'EXPRESS', 'SAME_DAY') NOT NULL DEFAULT 'STANDARD',
    shipping_cost           DECIMAL(12, 2) NOT NULL,
    payment_status          ENUM('PENDING', 'PAID', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    shipment_status         ENUM(
                                'CREATED',
                                'PENDING',
                                'VERIFIED',
                                'DRIVER_ASSIGNED',
                                'PICKED_UP',
                                'IN_TRANSIT',
                                'OUT_FOR_DELIVERY',
                                'DELIVERED',
                                'CANCELLED',
                                'DELIVERY_FAILED',
                                'RETURN_REQUESTED',
                                'RETURNED'
                            ) NOT NULL DEFAULT 'CREATED',
    expected_delivery_date  DATETIME       NULL DEFAULT NULL,
    cancellation_requested  BOOLEAN        NOT NULL DEFAULT FALSE,
    cancellation_reason     VARCHAR(300)   NULL DEFAULT NULL,
    version                 BIGINT         NOT NULL DEFAULT 0,
    deleted_at              TIMESTAMP      NULL DEFAULT NULL,
    created_at              TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_shipments PRIMARY KEY (shipment_id),
    CONSTRAINT uk_shipments_tracking_number UNIQUE (tracking_number),
    CONSTRAINT fk_shipments_customer FOREIGN KEY (customer_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_shipments_pickup_address FOREIGN KEY (pickup_address_id)
        REFERENCES addresses (address_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_shipments_delivery_address FOREIGN KEY (delivery_address_id)
        REFERENCES addresses (address_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_shipments_weight CHECK (weight > 0),
    CONSTRAINT chk_shipments_dimensions CHECK (length > 0 AND width > 0 AND height > 0),
    CONSTRAINT chk_shipments_distance CHECK (distance_km >= 0),
    CONSTRAINT chk_shipments_cost CHECK (shipping_cost >= 0),
    INDEX idx_shipments_status_priority (shipment_status, priority, created_at),
    INDEX idx_shipments_customer_created (customer_id, created_at DESC),
    INDEX idx_shipments_expected_delivery (expected_delivery_date, shipment_status),
    INDEX idx_shipments_cancel_req (cancellation_requested, shipment_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 5: vehicles (precedes driver_profiles for FK resolution)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicles (
    vehicle_id           BIGINT        NOT NULL AUTO_INCREMENT,
    registration_number  VARCHAR(30)   NOT NULL,
    vehicle_type         ENUM('BIKE', 'VAN', 'MINI_TRUCK', 'HEAVY_TRUCK') NOT NULL,
    capacity             DECIMAL(8, 2) NOT NULL,
    model                VARCHAR(100)  NOT NULL,
    vehicle_status       ENUM('AVAILABLE', 'IN_USE', 'MAINTENANCE', 'INACTIVE') NOT NULL DEFAULT 'AVAILABLE',
    deleted_at           TIMESTAMP     NULL DEFAULT NULL,
    created_at           TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_vehicles PRIMARY KEY (vehicle_id),
    CONSTRAINT uk_vehicles_registration UNIQUE (registration_number),
    CONSTRAINT chk_vehicles_capacity CHECK (capacity > 0),
    INDEX idx_vehicles_status_type (vehicle_status, vehicle_type, capacity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 4: driver_profiles
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS driver_profiles (
    driver_id            BIGINT         NOT NULL,
    current_vehicle_id   BIGINT         NULL DEFAULT NULL,
    license_number       VARCHAR(50)    NOT NULL,
    license_expiry       DATE           NOT NULL,
    is_online            BOOLEAN        NOT NULL DEFAULT FALSE,
    availability         ENUM('AVAILABLE', 'BUSY', 'OFFLINE') NOT NULL DEFAULT 'OFFLINE',
    verification_status  ENUM('PENDING', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    emergency_contact    VARCHAR(30)    NOT NULL,
    rating               DECIMAL(3, 2)  NOT NULL DEFAULT 5.00,
    total_deliveries     INT            NOT NULL DEFAULT 0,
    current_latitude     DECIMAL(10, 7) NULL DEFAULT NULL,
    current_longitude    DECIMAL(10, 7) NULL DEFAULT NULL,
    location_updated_at  TIMESTAMP      NULL DEFAULT NULL,
    created_at           TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_driver_profiles PRIMARY KEY (driver_id),
    CONSTRAINT uk_driver_profiles_license UNIQUE (license_number),
    CONSTRAINT fk_driver_profiles_user FOREIGN KEY (driver_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_driver_profiles_vehicle FOREIGN KEY (current_vehicle_id)
        REFERENCES vehicles (vehicle_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_driver_rating CHECK (rating BETWEEN 1.00 AND 5.00),
    CONSTRAINT chk_driver_total_deliveries CHECK (total_deliveries >= 0),
    INDEX idx_driver_availability_online (availability, is_online, verification_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 6: driver_assignments
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS driver_assignments (
    assignment_id         BIGINT       NOT NULL AUTO_INCREMENT,
    shipment_id           BIGINT       NOT NULL,
    driver_id             BIGINT       NOT NULL,
    vehicle_id            BIGINT       NOT NULL,
    assigned_by           BIGINT       NOT NULL,
    assigned_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    accepted_at           TIMESTAMP    NULL DEFAULT NULL,
    completed_at          TIMESTAMP    NULL DEFAULT NULL,
    assignment_status     ENUM('PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    rejection_reason      VARCHAR(300) NULL DEFAULT NULL,
    active_shipment_lock  BIGINT GENERATED ALWAYS AS (
        CASE
            WHEN assignment_status IN ('PENDING', 'ACCEPTED', 'IN_PROGRESS') THEN shipment_id
            ELSE NULL
        END
    ) VIRTUAL,
    CONSTRAINT pk_driver_assignments PRIMARY KEY (assignment_id),
    CONSTRAINT uk_active_shipment_assignment UNIQUE (active_shipment_lock),
    CONSTRAINT fk_assignments_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_assignments_driver FOREIGN KEY (driver_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_assignments_vehicle FOREIGN KEY (vehicle_id)
        REFERENCES vehicles (vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_assignments_assigned_by FOREIGN KEY (assigned_by)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_assignments_driver_status (driver_id, assignment_status, assigned_at DESC),
    INDEX idx_assignments_shipment_history (shipment_id, assigned_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 7: shipment_status_history
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shipment_status_history (
    history_id       BIGINT       NOT NULL AUTO_INCREMENT,
    shipment_id      BIGINT       NOT NULL,
    updated_by       BIGINT       NOT NULL,
    previous_status  VARCHAR(30)  NULL DEFAULT NULL,
    new_status       VARCHAR(30)  NOT NULL,
    remarks          VARCHAR(500) NULL DEFAULT NULL,
    created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_shipment_status_history PRIMARY KEY (history_id),
    CONSTRAINT fk_history_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_history_updated_by FOREIGN KEY (updated_by)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_history_shipment_created (shipment_id, created_at ASC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 8: driver_locations
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS driver_locations (
    location_id       BIGINT         NOT NULL AUTO_INCREMENT,
    driver_id         BIGINT         NOT NULL,
    latitude          DECIMAL(10, 7) NOT NULL,
    longitude         DECIMAL(10, 7) NOT NULL,
    speed_kmh         DECIMAL(6, 2)  NULL DEFAULT NULL,
    heading           DECIMAL(5, 2)  NULL DEFAULT NULL,
    telemetry_source  ENUM('REAL_GPS', 'SIMULATED_GPS') NOT NULL DEFAULT 'REAL_GPS',
    recorded_at       TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_driver_locations PRIMARY KEY (location_id),
    CONSTRAINT fk_locations_driver FOREIGN KEY (driver_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_locations_lat CHECK (latitude BETWEEN -90.0000000 AND 90.0000000),
    CONSTRAINT chk_locations_lng CHECK (longitude BETWEEN -180.0000000 AND 180.0000000),
    INDEX idx_locations_driver_recorded (driver_id, recorded_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 9: route_plans
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_plans (
    route_id             BIGINT        NOT NULL AUTO_INCREMENT,
    driver_id            BIGINT        NOT NULL,
    route_name           VARCHAR(120)  NOT NULL,
    total_distance       DECIMAL(8, 2) NOT NULL,
    baseline_distance    DECIMAL(8, 2) NULL DEFAULT NULL,
    estimated_duration   INT           NOT NULL,
    optimization_method  VARCHAR(60)   NOT NULL,
    route_status         ENUM('DRAFT', 'ACTIVE', 'COMPLETED', 'RECALCULATED') NOT NULL DEFAULT 'ACTIVE',
    route_geometry_json  MEDIUMTEXT    NULL DEFAULT NULL,
    created_at           TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_route_plans PRIMARY KEY (route_id),
    CONSTRAINT fk_route_plans_driver FOREIGN KEY (driver_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_route_distance CHECK (total_distance >= 0),
    CONSTRAINT chk_route_duration CHECK (estimated_duration >= 0),
    INDEX idx_routes_driver_status (driver_id, route_status, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 10: route_stops
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_stops (
    stop_id            BIGINT    NOT NULL AUTO_INCREMENT,
    route_id           BIGINT    NOT NULL,
    shipment_id        BIGINT    NOT NULL,
    address_id         BIGINT    NOT NULL,
    stop_sequence      INT       NOT NULL,
    stop_type          ENUM('PICKUP', 'DELIVERY') NOT NULL,
    estimated_arrival  DATETIME  NULL DEFAULT NULL,
    actual_arrival     DATETIME  NULL DEFAULT NULL,
    stop_status        ENUM('PENDING', 'ARRIVED', 'COMPLETED', 'SKIPPED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    CONSTRAINT pk_route_stops PRIMARY KEY (stop_id),
    CONSTRAINT uk_route_stop_sequence UNIQUE (route_id, stop_sequence),
    CONSTRAINT fk_route_stops_route FOREIGN KEY (route_id)
        REFERENCES route_plans (route_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_route_stops_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_route_stops_address FOREIGN KEY (address_id)
        REFERENCES addresses (address_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_stop_sequence CHECK (stop_sequence > 0),
    INDEX idx_route_stops_shipment (shipment_id, stop_type, stop_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 11: delivery_proofs
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS delivery_proofs (
    proof_id         BIGINT       NOT NULL AUTO_INCREMENT,
    shipment_id      BIGINT       NOT NULL,
    driver_id        BIGINT       NOT NULL,
    recipient_name   VARCHAR(120) NULL DEFAULT NULL,
    otp_verified     BOOLEAN      NOT NULL DEFAULT FALSE,
    proof_image_url  VARCHAR(500) NULL DEFAULT NULL,
    delivery_notes   TEXT         NULL DEFAULT NULL,
    failure_reason   VARCHAR(255) NULL DEFAULT NULL,
    delivered_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_delivery_proofs PRIMARY KEY (proof_id),
    CONSTRAINT uk_delivery_proofs_shipment UNIQUE (shipment_id),
    CONSTRAINT fk_proofs_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_proofs_driver FOREIGN KEY (driver_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 12: delivery_predictions
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS delivery_predictions (
    prediction_id            BIGINT        NOT NULL AUTO_INCREMENT,
    shipment_id              BIGINT        NOT NULL,
    predicted_duration       INT           NOT NULL,
    predicted_arrival        DATETIME      NOT NULL,
    actual_duration          INT           NULL DEFAULT NULL,
    model_version            VARCHAR(50)   NOT NULL,
    risk_score               DECIMAL(5, 4) NOT NULL DEFAULT 0.1500,
    risk_level               ENUM('LOW', 'MEDIUM', 'HIGH') NOT NULL DEFAULT 'LOW',
    predicted_delay_minutes  INT           NOT NULL DEFAULT 0,
    risk_factors             VARCHAR(500)  NULL DEFAULT NULL,
    delay_flagged            BOOLEAN       NOT NULL DEFAULT FALSE,
    prediction_created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_delivery_predictions PRIMARY KEY (prediction_id),
    CONSTRAINT fk_predictions_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_predicted_duration CHECK (predicted_duration > 0),
    INDEX idx_predictions_shipment_created (shipment_id, prediction_created_at DESC),
    INDEX idx_predictions_risk_level (risk_level, prediction_created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 13: notifications
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    notification_id    BIGINT       NOT NULL AUTO_INCREMENT,
    user_id            BIGINT       NOT NULL,
    title              VARCHAR(160) NOT NULL,
    message            TEXT         NOT NULL,
    notification_type  ENUM('SHIPMENT', 'ASSIGNMENT', 'DELAY', 'PAYMENT', 'SYSTEM', 'SUPPORT') NOT NULL,
    reference_id       VARCHAR(64)  NULL DEFAULT NULL,
    is_read            BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_notifications PRIMARY KEY (notification_id),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id)
        REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_notifications_user_unread (user_id, is_read, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 14: payments
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
    payment_id             BIGINT         NOT NULL AUTO_INCREMENT,
    shipment_id            BIGINT         NOT NULL,
    customer_id            BIGINT         NOT NULL,
    amount                 DECIMAL(12, 2) NOT NULL,
    currency               VARCHAR(10)    NOT NULL DEFAULT 'INR',
    payment_method         ENUM('UPI', 'CARD', 'NET_BANKING', 'COD', 'WALLET') NOT NULL,
    transaction_reference  VARCHAR(100)   NOT NULL,
    razorpay_order_id      VARCHAR(80)    NULL DEFAULT NULL,
    razorpay_payment_id    VARCHAR(80)    NULL DEFAULT NULL,
    razorpay_signature     VARCHAR(255)   NULL DEFAULT NULL,
    payment_status         ENUM('PENDING', 'COMPLETED', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    failure_reason         VARCHAR(300)   NULL DEFAULT NULL,
    refund_id              VARCHAR(80)    NULL DEFAULT NULL,
    refund_amount          DECIMAL(12, 2) NULL DEFAULT NULL,
    refund_status          ENUM('NONE', 'PENDING', 'PROCESSED', 'FAILED') NOT NULL DEFAULT 'NONE',
    refund_reason          VARCHAR(300)   NULL DEFAULT NULL,
    refunded_at            TIMESTAMP      NULL DEFAULT NULL,
    webhook_event_id       VARCHAR(100)   NULL DEFAULT NULL,
    created_at             TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    payment_date           TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at             TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_payments PRIMARY KEY (payment_id),
    CONSTRAINT uk_payments_txn_reference UNIQUE (transaction_reference),
    CONSTRAINT uk_payments_rzp_order UNIQUE (razorpay_order_id),
    CONSTRAINT uk_payments_rzp_payment UNIQUE (razorpay_payment_id),
    CONSTRAINT fk_payments_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payments_customer FOREIGN KEY (customer_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_payments_amount CHECK (amount >= 0),
    INDEX idx_payments_status_date (payment_status, payment_date DESC),
    INDEX idx_payments_customer (customer_id, payment_date DESC),
    INDEX idx_payments_refund_status (refund_status, payment_date DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 15: complaints
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaints (
    complaint_id      BIGINT    NOT NULL AUTO_INCREMENT,
    shipment_id       BIGINT    NOT NULL,
    customer_id       BIGINT    NOT NULL,
    complaint_type    ENUM('DELAY', 'DAMAGED', 'LOST', 'DRIVER_BEHAVIOR', 'BILLING', 'CANCELLATION', 'OTHER') NOT NULL,
    description       TEXT      NOT NULL,
    resolution        TEXT      NULL DEFAULT NULL,
    complaint_status  ENUM('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_complaints PRIMARY KEY (complaint_id),
    CONSTRAINT fk_complaints_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_complaints_customer FOREIGN KEY (customer_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_complaints_status_created (complaint_status, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 16: reviews
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
    review_id    BIGINT    NOT NULL AUTO_INCREMENT,
    shipment_id  BIGINT    NOT NULL,
    customer_id  BIGINT    NOT NULL,
    driver_id    BIGINT    NOT NULL,
    rating       TINYINT   NOT NULL,
    comments     TEXT      NULL DEFAULT NULL,
    created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_reviews PRIMARY KEY (review_id),
    CONSTRAINT uk_reviews_shipment UNIQUE (shipment_id),
    CONSTRAINT fk_reviews_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_reviews_customer FOREIGN KEY (customer_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_reviews_driver FOREIGN KEY (driver_id)
        REFERENCES users (user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    INDEX idx_reviews_driver_created (driver_id, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 17: service_areas
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS service_areas (
    area_id      BIGINT       NOT NULL AUTO_INCREMENT,
    area_name    VARCHAR(120) NOT NULL,
    city         VARCHAR(100) NOT NULL,
    state        VARCHAR(100) NOT NULL,
    postal_code  VARCHAR(20)  NOT NULL,
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,
    CONSTRAINT pk_service_areas PRIMARY KEY (area_id),
    CONSTRAINT uk_service_areas_postal_code UNIQUE (postal_code),
    INDEX idx_service_areas_city_active (city, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 18: audit_logs
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    log_id       BIGINT       NOT NULL AUTO_INCREMENT,
    user_id      BIGINT       NULL DEFAULT NULL,
    action       VARCHAR(100) NOT NULL,
    entity_type  VARCHAR(80)  NOT NULL,
    entity_id    VARCHAR(64)  NULL DEFAULT NULL,
    description  TEXT         NOT NULL,
    ip_address   VARCHAR(45)  NULL DEFAULT NULL,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_audit_logs PRIMARY KEY (log_id),
    CONSTRAINT fk_audit_logs_user FOREIGN KEY (user_id)
        REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_audit_logs_entity (entity_type, entity_id, created_at DESC),
    INDEX idx_audit_logs_action_date (action, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- SUPPORT TABLE 19: system_settings
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_settings (
    setting_id     BIGINT       NOT NULL AUTO_INCREMENT,
    setting_key    VARCHAR(80)  NOT NULL,
    setting_value  VARCHAR(500) NOT NULL,
    category       VARCHAR(50)  NOT NULL,
    description    VARCHAR(255) NULL DEFAULT NULL,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_system_settings PRIMARY KEY (setting_id),
    CONSTRAINT uk_system_settings_key UNIQUE (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- SUPPORT TABLE 20: verification_tokens
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS verification_tokens (
    token_id        BIGINT       NOT NULL AUTO_INCREMENT,
    user_id         BIGINT       NULL DEFAULT NULL,
    target_email    VARCHAR(160) NULL DEFAULT NULL,
    shipment_id     BIGINT       NULL DEFAULT NULL,
    target_phone    VARCHAR(24)  NULL DEFAULT NULL,
    token_hash      VARCHAR(255) NOT NULL,
    token_type      ENUM('REFRESH_TOKEN', 'PASSWORD_RESET_OTP', 'DELIVERY_OTP', 'MOBILE_OTP', 'EMAIL_OTP') NOT NULL,
    otp_purpose     VARCHAR(30)  NULL DEFAULT NULL,
    provider_status VARCHAR(40)  NULL DEFAULT NULL,
    attempt_count   INT          NOT NULL DEFAULT 0,
    expires_at      TIMESTAMP    NOT NULL,
    is_used         BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_verification_tokens PRIMARY KEY (token_id),
    CONSTRAINT fk_tokens_user FOREIGN KEY (user_id)
        REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_tokens_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_tokens_lookup (token_type, is_used, expires_at),
    INDEX idx_tokens_email_lookup (target_email, token_type, is_used, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TABLE 21: dispatch_recommendations
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dispatch_recommendations (
    recommendation_id       BIGINT         NOT NULL AUTO_INCREMENT,
    shipment_id             BIGINT         NOT NULL,
    action_type             ENUM('ASSIGN_DRIVER', 'REASSIGN_DRIVER', 'SWITCH_VEHICLE', 'OPTIMIZE_ROUTE') NOT NULL,
    recommended_driver_id   BIGINT         NULL DEFAULT NULL,
    recommended_vehicle_id  BIGINT         NULL DEFAULT NULL,
    suitability_score       DECIMAL(5, 2)  NULL DEFAULT NULL,
    estimated_eta_minutes   INT            NULL DEFAULT NULL,
    risk_level              ENUM('LOW', 'MEDIUM', 'HIGH') NOT NULL DEFAULT 'LOW',
    risk_score              DECIMAL(5, 4)  NOT NULL DEFAULT 0.1500,
    reason                  VARCHAR(500)   NOT NULL,
    recommendation_status   ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    manager_remarks         VARCHAR(300)   NULL DEFAULT NULL,
    decided_by              BIGINT         NULL DEFAULT NULL,
    decided_at              TIMESTAMP      NULL DEFAULT NULL,
    created_at              TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_dispatch_recommendations PRIMARY KEY (recommendation_id),
    CONSTRAINT fk_disprec_shipment FOREIGN KEY (shipment_id)
        REFERENCES shipments (shipment_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_disprec_driver FOREIGN KEY (recommended_driver_id)
        REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_disprec_vehicle FOREIGN KEY (recommended_vehicle_id)
        REFERENCES vehicles (vehicle_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_disprec_decider FOREIGN KEY (decided_by)
        REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_disprec_status_created (recommendation_status, created_at DESC),
    INDEX idx_disprec_shipment (shipment_id, recommendation_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

