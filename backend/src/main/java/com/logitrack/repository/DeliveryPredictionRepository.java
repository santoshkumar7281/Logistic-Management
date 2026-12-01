package com.logitrack.repository;

import com.logitrack.entity.DeliveryPrediction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DeliveryPredictionRepository extends JpaRepository<DeliveryPrediction, Long> {

    Optional<DeliveryPrediction> findFirstByShipment_ShipmentIdOrderByPredictionCreatedAtDesc(Long shipmentId);

    List<DeliveryPrediction> findByActualDurationIsNotNullOrderByPredictionCreatedAtDesc();

    List<DeliveryPrediction> findByDelayFlaggedTrueOrderByPredictionCreatedAtDesc();
}

