# LogiTrack Database Architecture & Entity-Relationship Guide
**Database Name**: `logitrack_db`  
**Engine**: MySQL 8.0+ (`InnoDB`, `utf8mb4_unicode_ci`, UTC Timestamps)  
**Migration Tooling**: Flyway (`database/migrations/V1..V3`) + Standalone Workbench Scripts (`schema.sql`, `seed.sql`)

---

## 1. Complete Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ addresses : "owns"
    users ||--o| driver_profiles : "1:1 shared PK"
    users ||--o{ shipments : "books as customer"
    users ||--o{ driver_assignments : "assigned as driver"
    users ||--o{ driver_assignments : "dispatches as manager"
    users ||--o{ shipment_status_history : "logs transition"
    users ||--o{ driver_locations : "streams GPS"
    users ||--o{ route_plans : "drives route"
    users ||--o{ delivery_proofs : "submits POD"
    users ||--o{ notifications : "receives"
    users ||--o{ payments : "pays"
    users ||--o{ complaints : "files"
    users ||--o{ reviews : "authors"
    users ||--o{ reviews : "receives rating"
    users ||--o{ audit_logs : "audited actor"
    users ||--o{ verification_tokens : "owns token"

    addresses ||--o{ shipments : "pickup_address_id"
    addresses ||--o{ shipments : "delivery_address_id"
    addresses ||--o{ route_stops : "waypoint address"

    vehicles ||--o{ driver_profiles : "current_vehicle_id"
    vehicles ||--o{ driver_assignments : "vehicle_id"

    shipments ||--o{ driver_assignments : "assignment history"
    shipments ||--o{ shipment_status_history : "status ledger"
    shipments ||--o{ route_stops : "pickup & drop stops"
    shipments ||--o| delivery_proofs : "1:1 POD"
    shipments ||--o{ delivery_predictions : "ML ETA forecasts"
    shipments ||--o{ payments : "payment records"
    shipments ||--o{ complaints : "support tickets"
    shipments ||--o| reviews : "1:1 customer review"
    shipments ||--o{ verification_tokens : "delivery OTP"

    route_plans ||--o{ route_stops : "ordered stops"
```

---

## 2. Table Catalog & Relationship Design

| # | Table | Primary Key | Key Foreign Keys & Cardinality | Purpose & Architectural Notes |
| :- | :--- | :--- | :--- | :--- |
| 1 | `users` | `user_id` | — | Unified identity table for `ADMIN`, `MANAGER`, `DRIVER`, and `CUSTOMER`. Supports soft deletion (`is_active`, `deleted_at`). |
| 2 | `addresses` | `address_id` | `user_id -> users` (N:1) | Geocoded (`DECIMAL(10,7)`) saved customer addresses and operational warehouses. Soft-deleted to preserve historical shipment references. |
| 3 | `shipments` | `shipment_id` | `customer_id -> users`, `pickup_address_id -> addresses`, `delivery_address_id -> addresses` | Core parcel lifecycle record (`LT100xxx` unique tracking code), dimensions, `DECIMAL(12,2)` shipping cost, 12-state status enum, and JPA `@Version` optimistic lock. |
| 4 | `driver_profiles` | `driver_id` | `driver_id -> users` (1:1), `current_vehicle_id -> vehicles` (N:1) | Shared-PK extension of `users` storing unique driving license, expiry, duty toggle (`is_online`), `availability`, rolling `rating`, and latest cached GPS fix. |
| 5 | `vehicles` | `vehicle_id` | — | Fleet registry (`BIKE`, `VAN`, `MINI_TRUCK`, `HEAVY_TRUCK`) with payload `capacity` (kg) and maintenance status. |
| 6 | `driver_assignments` | `assignment_id` | `shipment_id -> shipments`, `driver_id -> users`, `vehicle_id -> vehicles`, `assigned_by -> users` | Preserves full rejection/reassignment history while enforcing **at most one active assignment per shipment** via virtual column `active_shipment_lock`. |
| 7 | `shipment_status_history` | `history_id` | `shipment_id -> shipments`, `updated_by -> users` | Append-only audit trail created atomically whenever `shipments.shipment_status` changes. |
| 8 | `driver_locations` | `location_id` | `driver_id -> users` | Time-series GPS breadcrumb telemetry indexed on `(driver_id, recorded_at DESC)`. |
| 9 | `route_plans` | `route_id` | `driver_id -> users` | Stores AI-optimized multi-stop tours, comparing `total_distance` against `baseline_distance` alongside OSRM polyline JSON. |
| 10 | `route_stops` | `stop_id` | `route_id -> route_plans` (`CASCADE`), `shipment_id -> shipments`, `address_id -> addresses` | Sequenced pickup and delivery stops (`UNIQUE(route_id, stop_sequence)`). |
| 11 | `delivery_proofs` | `proof_id` | `shipment_id -> shipments` (1:1 `UNIQUE`), `driver_id -> users` | Captures recipient name, OTP verification flag, doorstep photo path, handover notes, or failure reason. |
| 12 | `delivery_predictions` | `prediction_id` | `shipment_id -> shipments` | Logs FastAPI Scikit-learn ETA predictions and post-delivery `actual_duration` for continuous MAE/RMSE tracking. |
| 13 | `notifications` | `notification_id` | `user_id -> users` (`CASCADE`) | Persistent user notifications synchronized with WebSocket push events. |
| 14 | `payments` | `payment_id` | `shipment_id -> shipments`, `customer_id -> users` | Financial ledger with unique `transaction_reference` and `DECIMAL(12,2)` currency precision. |
| 15 | `complaints` | `complaint_id` | `shipment_id -> shipments`, `customer_id -> users` | Customer dispute/issue tickets resolved by Managers and Admins. |
| 16 | `reviews` | `review_id` | `shipment_id -> shipments` (1:1 `UNIQUE`), `customer_id -> users`, `driver_id -> users` | Verified `1..5` star ratings (`CHECK (rating BETWEEN 1 AND 5)`) tied to delivered shipments. |
| 17 | `service_areas` | `area_id` | — | Admin-managed serviceable postal codes (`UNIQUE(postal_code)`). |
| 18 | `audit_logs` | `log_id` | `user_id -> users` (`SET NULL`) | Immutable security & governance log capturing actor, entity, action, description, and IP address. |
| 19 | `system_settings` | `setting_id` | — | Database-driven pricing rates and operational thresholds editable from Admin Settings. |
| 20 | `verification_tokens` | `token_id` | `user_id -> users`, `shipment_id -> shipments` | Stores BCrypt/SHA-256 hashes for JWT Refresh Tokens, Forgot-Password OTPs, and 6-digit Delivery OTPs. |

---

## 3. Preventing Duplicate Active Shipment Assignments

MySQL 8.0 enforces single-active-assignment integrity directly in the storage engine using a `VIRTUAL` generated column on `driver_assignments`:

```sql
active_shipment_lock BIGINT GENERATED ALWAYS AS (
    CASE
        WHEN assignment_status IN ('PENDING', 'ACCEPTED', 'IN_PROGRESS') THEN shipment_id
        ELSE NULL
    END
) VIRTUAL,
CONSTRAINT uk_active_shipment_assignment UNIQUE (active_shipment_lock)
```

- Because SQL `UNIQUE` constraints permit multiple `NULL` values, historical rows with `REJECTED`, `CANCELLED`, or `COMPLETED` statuses evaluate to `NULL` and coexist freely (for example, `shipment_id = 18` in `seed.sql` has a `REJECTED` row from Driver 12 and an `ACCEPTED` row from Driver 7).
- Any concurrent attempt to insert a second `PENDING`, `ACCEPTED`, or `IN_PROGRESS` assignment for the same `shipment_id` evaluates to the non-null `shipment_id` and is immediately rejected by InnoDB (`ERROR 1062: Duplicate entry`).

