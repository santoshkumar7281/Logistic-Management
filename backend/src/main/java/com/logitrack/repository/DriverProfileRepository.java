package com.logitrack.repository;

import com.logitrack.entity.DriverProfile;
import com.logitrack.entity.enums.DriverAvailability;
import com.logitrack.entity.enums.VerificationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface DriverProfileRepository extends JpaRepository<DriverProfile, Long> {

    boolean existsByLicenseNumberIgnoreCase(String licenseNumber);

    long countByIsOnlineTrue();

    long countByAvailability(DriverAvailability availability);

    List<DriverProfile> findByAvailabilityAndVerificationStatus(
            DriverAvailability availability,
            VerificationStatus verificationStatus
    );

    @Query("""
            SELECT dp FROM DriverProfile dp
            JOIN FETCH dp.user u
            LEFT JOIN FETCH dp.currentVehicle v
            WHERE u.deletedAt IS NULL
            ORDER BY dp.createdAt DESC
            """)
    List<DriverProfile> findAllWithUserAndVehicle();
}

