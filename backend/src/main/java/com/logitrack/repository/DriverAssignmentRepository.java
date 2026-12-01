package com.logitrack.repository;

import com.logitrack.entity.DriverAssignment;
import com.logitrack.entity.enums.AssignmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DriverAssignmentRepository extends JpaRepository<DriverAssignment, Long> {

    boolean existsByShipment_ShipmentIdAndAssignmentStatusIn(
            Long shipmentId,
            Collection<AssignmentStatus> statuses
    );

    Optional<DriverAssignment> findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
            Long shipmentId,
            Collection<AssignmentStatus> statuses
    );

    List<DriverAssignment> findByDriver_UserIdOrderByAssignedAtDesc(Long driverId);

    List<DriverAssignment> findByDriver_UserIdAndAssignmentStatusInOrderByAssignedAtDesc(
            Long driverId,
            Collection<AssignmentStatus> statuses
    );

    List<DriverAssignment> findByShipment_ShipmentIdOrderByAssignedAtDesc(Long shipmentId);

    long countByDriver_UserIdAndAssignmentStatusIn(Long driverId, Collection<AssignmentStatus> statuses);

    @Query("""
            SELECT da FROM DriverAssignment da
            JOIN FETCH da.shipment s
            JOIN FETCH da.driver d
            JOIN FETCH da.vehicle v
            WHERE da.assignmentStatus IN :statuses
            ORDER BY da.assignedAt DESC
            """)
    List<DriverAssignment> findByStatusesWithDetails(@Param("statuses") Collection<AssignmentStatus> statuses);
}

