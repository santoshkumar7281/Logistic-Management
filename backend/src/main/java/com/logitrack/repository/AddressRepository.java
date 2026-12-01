package com.logitrack.repository;

import com.logitrack.entity.Address;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface AddressRepository extends JpaRepository<Address, Long> {

    List<Address> findByUser_UserIdAndDeletedAtIsNullOrderByIsDefaultDescCreatedAtDesc(Long userId);

    Optional<Address> findByAddressIdAndUser_UserIdAndDeletedAtIsNull(Long addressId, Long userId);

    @Modifying
    @Query("UPDATE Address a SET a.isDefault = false WHERE a.user.userId = :userId AND a.deletedAt IS NULL")
    void clearDefaultForUser(@Param("userId") Long userId);
}

