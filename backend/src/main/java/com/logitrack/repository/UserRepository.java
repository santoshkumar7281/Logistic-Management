package com.logitrack.repository;

import com.logitrack.entity.User;
import com.logitrack.entity.enums.Role;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long>, JpaSpecificationExecutor<User> {

    Optional<User> findByEmailIgnoreCaseAndDeletedAtIsNull(String email);

    Optional<User> findByPhoneAndDeletedAtIsNull(String phone);

    Optional<User> findFirstByPhoneInAndDeletedAtIsNull(Collection<String> phones);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByPhoneInAndDeletedAtIsNull(Collection<String> phones);

    long countByRoleAndDeletedAtIsNull(Role role);

    long countByRoleAndIsActiveTrueAndDeletedAtIsNull(Role role);

    List<User> findByRoleAndDeletedAtIsNullOrderByCreatedAtDesc(Role role);

    @Query("""
            SELECT u FROM User u
            WHERE u.deletedAt IS NULL
              AND (:role IS NULL OR u.role = :role)
              AND (:active IS NULL OR u.isActive = :active)
              AND (:search IS NULL OR :search = ''
                   OR LOWER(u.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(u.email) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR u.phone LIKE CONCAT('%', :search, '%'))
            """)
    Page<User> searchUsers(@Param("role") Role role,
                           @Param("active") Boolean active,
                           @Param("search") String search,
                           Pageable pageable);
}
