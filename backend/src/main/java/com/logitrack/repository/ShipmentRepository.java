package com.logitrack.repository;

import com.logitrack.entity.Shipment;
import com.logitrack.entity.enums.ShipmentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ShipmentRepository extends JpaRepository<Shipment, Long>, JpaSpecificationExecutor<Shipment> {

    Optional<Shipment> findByTrackingNumberIgnoreCaseAndDeletedAtIsNull(String trackingNumber);

    boolean existsByTrackingNumberIgnoreCase(String trackingNumber);

    long countByDeletedAtIsNull();

    long countByShipmentStatusAndDeletedAtIsNull(ShipmentStatus status);

    long countByShipmentStatusInAndDeletedAtIsNull(Collection<ShipmentStatus> statuses);

    long countByCustomer_UserIdAndDeletedAtIsNull(Long customerId);

    long countByCustomer_UserIdAndShipmentStatusInAndDeletedAtIsNull(Long customerId, Collection<ShipmentStatus> statuses);

    Page<Shipment> findByCustomer_UserIdAndDeletedAtIsNullOrderByCreatedAtDesc(Long customerId, Pageable pageable);

    Page<Shipment> findByCustomer_UserIdAndShipmentStatusAndDeletedAtIsNullOrderByCreatedAtDesc(
            Long customerId, ShipmentStatus status, Pageable pageable);

    List<Shipment> findTop8ByCustomer_UserIdAndDeletedAtIsNullOrderByCreatedAtDesc(Long customerId);

    List<Shipment> findByCancellationRequestedTrueAndDeletedAtIsNullOrderByUpdatedAtDesc();

    @Query("""
            SELECT COALESCE(SUM(s.shippingCost), 0)
            FROM Shipment s
            WHERE s.deletedAt IS NULL
              AND s.paymentStatus = com.logitrack.entity.enums.ShipmentPaymentStatus.PAID
            """)
    BigDecimal sumPaidRevenue();

    @Query("""
            SELECT s FROM Shipment s
            WHERE s.deletedAt IS NULL
              AND (:status IS NULL OR s.shipmentStatus = :status)
              AND (:search IS NULL OR :search = ''
                   OR LOWER(s.trackingNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(s.recipientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(s.packageDescription) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<Shipment> searchShipments(@Param("status") ShipmentStatus status,
                                   @Param("search") String search,
                                   Pageable pageable);
}

