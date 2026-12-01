package com.logitrack.repository;

import com.logitrack.entity.DispatchRecommendation;
import com.logitrack.entity.enums.RecommendationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DispatchRecommendationRepository extends JpaRepository<DispatchRecommendation, Long> {

    @Query("""
            SELECT r FROM DispatchRecommendation r
            JOIN FETCH r.shipment s
            LEFT JOIN FETCH r.recommendedDriver d
            LEFT JOIN FETCH r.recommendedVehicle v
            WHERE (:status IS NULL OR r.recommendationStatus = :status)
            ORDER BY r.createdAt DESC
            """)
    List<DispatchRecommendation> findFilteredWithDetails(@Param("status") RecommendationStatus status);

    boolean existsByShipment_ShipmentIdAndRecommendationStatus(Long shipmentId, RecommendationStatus status);

    long countByRecommendationStatus(RecommendationStatus status);
}
