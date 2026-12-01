-- =====================================================================
-- Flyway Migration V2: Composite Performance Indexes & Operational Views
-- Optimizes dashboard aggregations, live tracking lookups, and filtering.
-- =====================================================================

-- 1. Users: Role filtering, active lookups, and phone search
CREATE INDEX idx_users_role_active ON users (role, is_active, deleted_at);
CREATE INDEX idx_users_phone ON users (phone);
CREATE INDEX idx_users_created_at ON users (created_at);

-- 2. Addresses: Fast default address & city/postal lookup
CREATE INDEX idx_addresses_user_default ON addresses (user_id, is_default, deleted_at);
CREATE INDEX idx_addresses_city_postal ON addresses (city, postal_code);

-- 3. Shipments: Tracking dashboard filters, customer history, and SLA monitoring
CREATE INDEX idx_shipments_status_priority ON shipments (shipment_status, priority, created_at);
CREATE INDEX idx_shipments_customer_created ON shipments (customer_id, created_at DESC);
CREATE INDEX idx_shipments_expected_delivery ON shipments (expected_delivery_date, shipment_status);
CREATE INDEX idx_shipments_cancel_req ON shipments (cancellation_requested, shipment_status);

-- 4. Driver Profiles & Vehicles: Fast available driver recommendation queries
CREATE INDEX idx_driver_availability_online ON driver_profiles (availability, is_online, verification_status);
CREATE INDEX idx_vehicles_status_type ON vehicles (vehicle_status, vehicle_type, capacity);

-- 5. Driver Assignments: Active driver queue & history queries
CREATE INDEX idx_assignments_driver_status ON driver_assignments (driver_id, assignment_status, assigned_at DESC);
CREATE INDEX idx_assignments_shipment_history ON driver_assignments (shipment_id, assigned_at DESC);

-- 6. Shipment Status History: Chronological timeline query
CREATE INDEX idx_history_shipment_created ON shipment_status_history (shipment_id, created_at ASC);

-- 7. Driver Locations: Latest telemetry point & breadcrumb trail per driver
CREATE INDEX idx_locations_driver_recorded ON driver_locations (driver_id, recorded_at DESC);

-- 8. Route Plans & Stops: Active driver route & shipment stop lookup
CREATE INDEX idx_routes_driver_status ON route_plans (driver_id, route_status, created_at DESC);
CREATE INDEX idx_route_stops_shipment ON route_stops (shipment_id, stop_type, stop_status);

-- 9. Predictions, Notifications, Payments, Complaints, Reviews, Audit Logs
CREATE INDEX idx_predictions_shipment_created ON delivery_predictions (shipment_id, prediction_created_at DESC);
CREATE INDEX idx_notifications_user_unread ON notifications (user_id, is_read, created_at DESC);
CREATE INDEX idx_payments_status_date ON payments (payment_status, payment_date DESC);
CREATE INDEX idx_payments_customer ON payments (customer_id, payment_date DESC);
CREATE INDEX idx_complaints_status_created ON complaints (complaint_status, created_at DESC);
CREATE INDEX idx_reviews_driver_created ON reviews (driver_id, created_at DESC);
CREATE INDEX idx_service_areas_city_active ON service_areas (city, is_active);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_logs_action_date ON audit_logs (action, created_at DESC);
CREATE INDEX idx_tokens_lookup ON verification_tokens (token_type, is_used, expires_at);

