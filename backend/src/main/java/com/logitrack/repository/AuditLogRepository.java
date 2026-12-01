package com.logitrack.repository;

import com.logitrack.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    @Query("""
            SELECT a FROM AuditLog a
            LEFT JOIN FETCH a.user u
            WHERE (:entityType IS NULL OR :entityType = '' OR a.entityType = :entityType)
              AND (:action IS NULL OR :action = '' OR LOWER(a.action) LIKE LOWER(CONCAT('%', :action, '%')))
            ORDER BY a.createdAt DESC
            """)
    Page<AuditLog> searchLogs(@Param("entityType") String entityType,
                              @Param("action") String action,
                              Pageable pageable);
}

