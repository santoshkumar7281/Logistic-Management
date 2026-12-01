package com.logitrack.repository;

import com.logitrack.entity.RouteStop;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RouteStopRepository extends JpaRepository<RouteStop, Long> {

    List<RouteStop> findByRoutePlan_RouteIdOrderByStopSequenceAsc(Long routeId);

    List<RouteStop> findByShipment_ShipmentIdOrderByStopSequenceAsc(Long shipmentId);
}

