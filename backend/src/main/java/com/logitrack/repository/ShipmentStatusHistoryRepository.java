package com.logitrack.repository;

import com.logitrack.entity.ShipmentStatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ShipmentStatusHistoryRepository extends JpaRepository<ShipmentStatusHistory, Long> {

    List<ShipmentStatusHistory> findByShipment_ShipmentIdOrderByCreatedAtAsc(Long shipmentId);

    List<ShipmentStatusHistory> findTop15ByOrderByCreatedAtDesc();
}

