package com.logitrack.config;

import com.logitrack.service.AuditLogService;
import org.springframework.stereotype.Component;

@Component
public class AuditLogServiceInitializerHelper {

    private final AuditLogService auditLogService;

    public AuditLogServiceInitializerHelper(AuditLogService auditLogService) {
        this.auditLogService = auditLogService;
    }

    public void seedInitialLog(Long adminId) {
        auditLogService.record(
                adminId,
                "PLATFORM_INITIALIZED",
                "SYSTEM",
                "BOOT",
                "Initialized LogiTrack operational demo environment",
                "127.0.0.1"
        );
    }
}

