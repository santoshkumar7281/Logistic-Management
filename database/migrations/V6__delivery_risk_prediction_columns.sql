-- =====================================================================
-- Flyway Migration V6: AI Delivery Risk Score, Category & Factors
-- =====================================================================

ALTER TABLE delivery_predictions
    ADD COLUMN risk_score              DECIMAL(5, 4) NOT NULL DEFAULT 0.1500 AFTER model_version,
    ADD COLUMN risk_level              ENUM('LOW', 'MEDIUM', 'HIGH') NOT NULL DEFAULT 'LOW' AFTER risk_score,
    ADD COLUMN predicted_delay_minutes INT           NOT NULL DEFAULT 0 AFTER risk_level,
    ADD COLUMN risk_factors            VARCHAR(500)  NULL DEFAULT NULL AFTER predicted_delay_minutes;

CREATE INDEX idx_predictions_risk_level
    ON delivery_predictions (risk_level, prediction_created_at DESC);
