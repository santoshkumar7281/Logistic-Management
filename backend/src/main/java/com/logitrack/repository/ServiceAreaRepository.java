package com.logitrack.repository;

import com.logitrack.entity.ServiceArea;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ServiceAreaRepository extends JpaRepository<ServiceArea, Long> {

    Optional<ServiceArea> findByPostalCode(String postalCode);

    boolean existsByPostalCodeAndIsActiveTrue(String postalCode);

    List<ServiceArea> findAllByOrderByCityAscAreaNameAsc();
}

