-- =====================================================================
-- Flyway Migration V7: Honest GPS Telemetry Source & AI Dispatch Approvals
-- =====================================================================

ALTER TABLE driver_locations
    ADD COLUMN telemetry_source ENUM('REAL_GPS', 'SIMULATED_GPS') NOT NULL DEFAULT 'REAL_GPS' AFTER heading;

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
