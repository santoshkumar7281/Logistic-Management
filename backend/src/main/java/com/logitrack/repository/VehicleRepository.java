package com.logitrack.repository;

import com.logitrack.entity.Vehicle;
import com.logitrack.entity.enums.VehicleStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VehicleRepository extends JpaRepository<Vehicle, Long> {

    boolean existsByRegistrationNumberIgnoreCase(String registrationNumber);

    Optional<Vehicle> findByRegistrationNumberIgnoreCase(String registrationNumber);

    List<Vehicle> findByDeletedAtIsNullOrderByCreatedAtDesc();

    List<Vehicle> findByVehicleStatusAndDeletedAtIsNull(VehicleStatus status);
}

