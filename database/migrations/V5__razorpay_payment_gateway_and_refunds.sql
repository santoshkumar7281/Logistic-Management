-- =====================================================================
-- Flyway Migration V5: Razorpay Order/Signature, Webhooks & Refunds
-- =====================================================================

ALTER TABLE payments
    ADD COLUMN currency            VARCHAR(10)    NOT NULL DEFAULT 'INR' AFTER amount,
    ADD COLUMN razorpay_order_id   VARCHAR(80)    NULL DEFAULT NULL AFTER transaction_reference,
    ADD COLUMN razorpay_payment_id VARCHAR(80)    NULL DEFAULT NULL AFTER razorpay_order_id,
    ADD COLUMN razorpay_signature  VARCHAR(255)   NULL DEFAULT NULL AFTER razorpay_payment_id,
    ADD COLUMN failure_reason      VARCHAR(300)   NULL DEFAULT NULL AFTER payment_status,
    ADD COLUMN refund_id           VARCHAR(80)    NULL DEFAULT NULL AFTER failure_reason,
    ADD COLUMN refund_amount       DECIMAL(12, 2) NULL DEFAULT NULL AFTER refund_id,
    ADD COLUMN refund_status       ENUM('NONE', 'PENDING', 'PROCESSED', 'FAILED') NOT NULL DEFAULT 'NONE' AFTER refund_amount,
    ADD COLUMN refund_reason       VARCHAR(300)   NULL DEFAULT NULL AFTER refund_status,
    ADD COLUMN refunded_at         TIMESTAMP      NULL DEFAULT NULL AFTER refund_reason,
    ADD COLUMN webhook_event_id    VARCHAR(100)   NULL DEFAULT NULL AFTER refunded_at,
    ADD COLUMN updated_at          TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER payment_date,
    ADD CONSTRAINT uk_payments_rzp_order UNIQUE (razorpay_order_id),
    ADD CONSTRAINT uk_payments_rzp_payment UNIQUE (razorpay_payment_id);

CREATE INDEX idx_payments_refund_status
    ON payments (refund_status, payment_date DESC);
