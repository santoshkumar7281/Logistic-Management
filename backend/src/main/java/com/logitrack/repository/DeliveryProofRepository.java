package com.logitrack.repository;

import com.logitrack.entity.DeliveryProof;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DeliveryProofRepository extends JpaRepository<DeliveryProof, Long> {

    Optional<DeliveryProof> findByShipment_ShipmentId(Long shipmentId);

    List<DeliveryProof> findByDriver_UserIdOrderByDeliveredAtDesc(Long driverId);
}

