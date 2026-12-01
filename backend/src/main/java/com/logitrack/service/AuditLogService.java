package com.logitrack.service;

import com.logitrack.entity.AuditLog;
import com.logitrack.entity.User;
import com.logitrack.repository.AuditLogRepository;
import com.logitrack.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;

    public AuditLogService(AuditLogRepository auditLogRepository, UserRepository userRepository) {
        this.auditLogRepository = auditLogRepository;
        this.userRepository = userRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(Long userId, String action, String entityType, String entityId, String description, String ipAddress) {
        AuditLog logEntry = new AuditLog();
        if (userId != null) {
            User actor = userRepository.findById(userId).orElse(null);
            logEntry.setUser(actor);
        }
        logEntry.setAction(action);
        logEntry.setEntityType(entityType);
        logEntry.setEntityId(entityId);
        logEntry.setDescription(description);
        logEntry.setIpAddress(ipAddress);
        auditLogRepository.save(logEntry);
    }

    @Transactional(readOnly = true)
    public Page<AuditLog> searchAuditLogs(String entityType, String action, Pageable pageable) {
        return auditLogRepository.searchLogs(entityType, action, pageable);
    }
}

