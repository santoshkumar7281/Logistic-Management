package com.logitrack.repository;

import com.logitrack.entity.Payment;
import com.logitrack.entity.enums.PaymentMethod;
import com.logitrack.entity.enums.TransactionStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    @Query("""
            SELECT p FROM Payment p
            JOIN FETCH p.shipment s
            JOIN FETCH p.customer c
            WHERE s.shipmentId = :shipmentId
            ORDER BY p.paymentDate DESC
            """)
    List<Payment> findByShipment_ShipmentIdOrderByPaymentDateDesc(@Param("shipmentId") Long shipmentId);

    @Query("""
            SELECT p FROM Payment p
            JOIN FETCH p.shipment s
            JOIN FETCH p.customer c
            WHERE c.userId = :customerId
            ORDER BY p.paymentDate DESC
            """)
    List<Payment> findByCustomer_UserIdOrderByPaymentDateDesc(@Param("customerId") Long customerId);

    Optional<Payment> findByTransactionReference(String transactionReference);

    Optional<Payment> findByRazorpayOrderId(String razorpayOrderId);

    Optional<Payment> findByRazorpayPaymentId(String razorpayPaymentId);

    boolean existsByRazorpayPaymentId(String razorpayPaymentId);

    boolean existsByWebhookEventId(String webhookEventId);

    @Query("SELECT COALESCE(SUM(p.amount), 0) FROM Payment p WHERE p.paymentStatus = :status")
    BigDecimal sumAmountByStatus(@Param("status") TransactionStatus status);

    @Query("SELECT COALESCE(SUM(p.refundAmount), 0) FROM Payment p WHERE p.paymentStatus = com.logitrack.entity.enums.TransactionStatus.REFUNDED")
    BigDecimal sumRefundedAmount();

    long countByPaymentStatus(TransactionStatus status);

    @Query(
            value = """
                    SELECT p FROM Payment p
                    JOIN FETCH p.shipment s
                    JOIN FETCH p.customer c
                    WHERE (:status IS NULL OR p.paymentStatus = :status)
                      AND (:method IS NULL OR p.paymentMethod = :method)
                      AND (:search IS NULL OR :search = ''
                           OR LOWER(s.trackingNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(c.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(p.transactionReference) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR (p.razorpayOrderId IS NOT NULL AND LOWER(p.razorpayOrderId) LIKE LOWER(CONCAT('%', :search, '%')))
                           OR (p.razorpayPaymentId IS NOT NULL AND LOWER(p.razorpayPaymentId) LIKE LOWER(CONCAT('%', :search, '%'))))
                    ORDER BY p.paymentDate DESC
                    """,
            countQuery = """
                    SELECT COUNT(p) FROM Payment p
                    JOIN p.shipment s
                    JOIN p.customer c
                    WHERE (:status IS NULL OR p.paymentStatus = :status)
                      AND (:method IS NULL OR p.paymentMethod = :method)
                      AND (:search IS NULL OR :search = ''
                           OR LOWER(s.trackingNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(c.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(p.transactionReference) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR (p.razorpayOrderId IS NOT NULL AND LOWER(p.razorpayOrderId) LIKE LOWER(CONCAT('%', :search, '%')))
                           OR (p.razorpayPaymentId IS NOT NULL AND LOWER(p.razorpayPaymentId) LIKE LOWER(CONCAT('%', :search, '%'))))
                    """
    )
    Page<Payment> searchTransactions(
            @Param("status") TransactionStatus status,
            @Param("method") PaymentMethod method,
            @Param("search") String search,
            Pageable pageable
    );
}
