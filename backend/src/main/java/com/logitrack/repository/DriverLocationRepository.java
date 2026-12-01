package com.logitrack.repository;

import com.logitrack.entity.DriverLocation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DriverLocationRepository extends JpaRepository<DriverLocation, Long> {

    Optional<DriverLocation> findFirstByDriver_UserIdOrderByRecordedAtDesc(Long driverId);

    List<DriverLocation> findTop30ByDriver_UserIdOrderByRecordedAtDesc(Long driverId);
}

