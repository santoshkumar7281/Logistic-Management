package com.logitrack.repository;

import com.logitrack.entity.RoutePlan;
import com.logitrack.entity.enums.RouteStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RoutePlanRepository extends JpaRepository<RoutePlan, Long> {

    List<RoutePlan> findByDriver_UserIdOrderByCreatedAtDesc(Long driverId);

    Optional<RoutePlan> findFirstByDriver_UserIdAndRouteStatusOrderByCreatedAtDesc(Long driverId, RouteStatus status);

    List<RoutePlan> findAllByOrderByCreatedAtDesc();
}

