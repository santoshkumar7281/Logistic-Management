package com.logitrack.repository;

import com.logitrack.entity.VerificationToken;
import com.logitrack.entity.enums.TokenType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface VerificationTokenRepository extends JpaRepository<VerificationToken, Long> {

    Optional<VerificationToken> findFirstByTokenHashAndTokenTypeAndIsUsedFalse(String tokenHash, TokenType tokenType);

    List<VerificationToken> findByUser_UserIdAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(Long userId, TokenType tokenType);

    Optional<VerificationToken> findFirstByShipment_ShipmentIdAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(
            Long shipmentId, TokenType tokenType);

    List<VerificationToken> findByTargetPhoneAndTokenTypeOrderByCreatedAtDesc(String targetPhone, TokenType tokenType);

    List<VerificationToken> findByTargetPhoneAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(String targetPhone, TokenType tokenType);

    long countByTargetPhoneAndTokenTypeAndCreatedAtAfter(String targetPhone, TokenType tokenType, Instant since);

    List<VerificationToken> findByTargetEmailAndTokenTypeOrderByCreatedAtDesc(String targetEmail, TokenType tokenType);

    List<VerificationToken> findByTargetEmailAndTokenTypeAndIsUsedFalseOrderByCreatedAtDesc(String targetEmail, TokenType tokenType);

    long countByTargetEmailAndTokenTypeAndCreatedAtAfter(String targetEmail, TokenType tokenType, Instant since);

    @Modifying
    @Query("""
            UPDATE VerificationToken vt
            SET vt.isUsed = true
            WHERE vt.user.userId = :userId
              AND vt.tokenType = :tokenType
              AND vt.isUsed = false
            """)
    int revokeActiveUserTokens(@Param("userId") Long userId, @Param("tokenType") TokenType tokenType);

    @Modifying
    @Query("""
            UPDATE VerificationToken vt
            SET vt.isUsed = true
            WHERE vt.targetPhone = :targetPhone
              AND vt.tokenType = :tokenType
              AND vt.isUsed = false
            """)
    int revokeActivePhoneTokens(@Param("targetPhone") String targetPhone, @Param("tokenType") TokenType tokenType);

    @Modifying
    @Query("""
            UPDATE VerificationToken vt
            SET vt.isUsed = true
            WHERE vt.targetEmail = :targetEmail
              AND vt.tokenType = :tokenType
              AND vt.isUsed = false
            """)
    int revokeActiveEmailTokens(@Param("targetEmail") String targetEmail, @Param("tokenType") TokenType tokenType);

    @Modifying
    @Query("""
            UPDATE VerificationToken vt
            SET vt.isUsed = true
            WHERE vt.shipment.shipmentId = :shipmentId
              AND vt.tokenType = :tokenType
              AND vt.isUsed = false
            """)
    int revokeActiveShipmentTokens(@Param("shipmentId") Long shipmentId, @Param("tokenType") TokenType tokenType);

    @Modifying
    @Query("DELETE FROM VerificationToken vt WHERE vt.expiresAt < :cutoff")
    int purgeExpiredBefore(@Param("cutoff") Instant cutoff);
}
