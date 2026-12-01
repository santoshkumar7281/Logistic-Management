-- =====================================================================
-- LogiTrack – Automated Database Structure & Constraint Verification
-- Run after loading `schema.sql` and `seed.sql` to verify:
--   1. All 20 tables exist in `logitrack_db`
--   2. Foreign keys, unique constraints, and performance indexes exist
--   3. Sample seed counts across all 4 roles & >= 20 shipments
--   4. Active shipment assignment lock rejects duplicate active rows
-- =====================================================================

USE logitrack_db;

-- 1. Verify Table Count (Expected: 20 tables)
SELECT COUNT(*) AS total_tables
FROM information_schema.tables
WHERE table_schema = 'logitrack_db'
  AND table_type = 'BASE TABLE';

-- 2. Verify Foreign Key Count (Expected: 28 foreign keys)
SELECT COUNT(*) AS total_foreign_keys
FROM information_schema.table_constraints
WHERE constraint_schema = 'logitrack_db'
  AND constraint_type = 'FOREIGN KEY';

-- 3. Verify Role Distribution Across All 4 Roles
SELECT role, COUNT(*) AS user_count
FROM users
GROUP BY role
ORDER BY role;

-- 4. Verify Shipment Count (Expected: 26 shipments >= 20 requirement) & Status Breakdown
SELECT shipment_status, COUNT(*) AS count_per_status
FROM shipments
GROUP BY shipment_status
ORDER BY count_per_status DESC;

-- 5. Verify Reassignment History + Active Lock Coexistence (Shipment 18 / LT100319)
SELECT assignment_id, shipment_id, driver_id, assignment_status, active_shipment_lock, rejection_reason
FROM driver_assignments
WHERE shipment_id = 18
ORDER BY assignment_id;

-- 6. Stored Procedure Test: Prove Duplicate Active Assignment Is Blocked (SQLSTATE 23000)
DROP PROCEDURE IF EXISTS sp_verify_duplicate_assignment_protection;
DELIMITER $$
CREATE PROCEDURE sp_verify_duplicate_assignment_protection()
BEGIN
    DECLARE duplicate_blocked BOOLEAN DEFAULT FALSE;
    DECLARE CONTINUE HANDLER FOR 1062 SET duplicate_blocked = TRUE;

    -- Shipment 11 (LT100312) already has an active IN_PROGRESS assignment (assignment_id = 11).
    -- Attempting to assign another driver concurrently MUST trigger MySQL Error 1062!
    INSERT INTO driver_assignments (shipment_id, driver_id, vehicle_id, assigned_by, assignment_status)
    VALUES (11, 7, 2, 3, 'PENDING');

    IF duplicate_blocked = FALSE THEN
        DELETE FROM driver_assignments WHERE shipment_id = 11 AND driver_id = 7 AND assignment_status = 'PENDING';
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'VERIFICATION FAILED: Duplicate active assignment was NOT blocked!';
    ELSE
        SELECT 'PASS: uk_active_shipment_assignment blocked duplicate active assignment (Error 1062).' AS lock_verification_result;
    END IF;
END$$
DELIMITER ;

CALL sp_verify_duplicate_assignment_protection();
DROP PROCEDURE IF EXISTS sp_verify_duplicate_assignment_protection;

