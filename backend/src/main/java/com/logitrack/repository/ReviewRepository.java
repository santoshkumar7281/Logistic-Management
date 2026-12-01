package com.logitrack.repository;

import com.logitrack.entity.Review;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    boolean existsByShipment_ShipmentId(Long shipmentId);

    Optional<Review> findByShipment_ShipmentId(Long shipmentId);

    List<Review> findByDriver_UserIdOrderByCreatedAtDesc(Long driverId);

    List<Review> findByCustomer_UserIdOrderByCreatedAtDesc(Long customerId);

    @Query("SELECT AVG(r.rating) FROM Review r WHERE r.driver.userId = :driverId")
    Double calculateAverageRatingForDriver(@Param("driverId") Long driverId);
}

