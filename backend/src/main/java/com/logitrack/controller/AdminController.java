package com.logitrack.controller;

import com.logitrack.dto.AnalyticsAndAiDtos.AdminDashboardDto;
import com.logitrack.dto.AnalyticsAndAiDtos.DriverHistoryDto;
import com.logitrack.dto.AnalyticsAndAiDtos.ReportSummaryDto;
import com.logitrack.dto.AuthDtos.UserSummaryDto;
import com.logitrack.dto.FleetAndOpsDtos.*;
import com.logitrack.dto.ShipmentDtos.*;
import com.logitrack.dto.SupportAndConfigDtos.*;
import com.logitrack.entity.Complaint;
import com.logitrack.entity.enums.ComplaintStatus;
import com.logitrack.entity.enums.Role;
import com.logitrack.entity.enums.ShipmentStatus;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.repository.ComplaintRepository;
import com.logitrack.security.UserPrincipal;
import com.logitrack.service.AdminService;
import com.logitrack.service.AuditLogService;
import com.logitrack.service.ReportExportService;
import com.logitrack.service.ShipmentLifecycleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Operations", description = "Executive analytics, user/driver/vehicle governance, reports, settings, and audit logs")
public class AdminController {

        private final AdminService adminService;
        private final ShipmentLifecycleService shipmentLifecycleService;
        private final AuditLogService auditLogService;
        private final ReportExportService reportExportService;
        private final ComplaintRepository complaintRepository;
        private final DomainMapper mapper;

        public AdminController(
                        AdminService adminService,
                        ShipmentLifecycleService shipmentLifecycleService,
                        AuditLogService auditLogService,
                        ReportExportService reportExportService,
                        ComplaintRepository complaintRepository,
                        DomainMapper mapper) {
                this.adminService = adminService;
                this.shipmentLifecycleService = shipmentLifecycleService;
                this.auditLogService = auditLogService;
                this.reportExportService = reportExportService;
                this.complaintRepository = complaintRepository;
                this.mapper = mapper;
        }

        @GetMapping("/dashboard")
        @Operation(summary = "Get Admin executive KPIs, monthly series, status breakdown, and recent activity")
        public ResponseEntity<AdminDashboardDto> getDashboard() {
                return ResponseEntity.ok(adminService.getDashboard());
        }

        @GetMapping("/users")
        @Operation(summary = "Search and filter platform users across all roles")
        public ResponseEntity<PageResponse<UserSummaryDto>> getUsers(
                        @RequestParam(required = false) Role role,
                        @RequestParam(required = false) Boolean active,
                        @RequestParam(required = false) String search,
                        @RequestParam(defaultValue = "0") int page,
                        @RequestParam(defaultValue = "15") int size) {
                return ResponseEntity.ok(adminService.searchUsers(
                                role, active, search,
                                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"))));
        }

        @GetMapping("/users/{id}")
        public ResponseEntity<UserSummaryDto> getUser(@PathVariable Long id) {
                return ResponseEntity.ok(adminService.getUserById(id));
        }

        @PostMapping("/managers")
        @Operation(summary = "Create a new Operations Manager account")
        public ResponseEntity<UserSummaryDto> createManager(
                        @Valid @RequestBody CreateManagerRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.status(HttpStatus.CREATED)
                                .body(adminService.createManager(request, principal.getUserId(),
                                                servletRequest.getRemoteAddr()));
        }

        @PutMapping("/users/{id}")
        public ResponseEntity<UserSummaryDto> updateUser(
                        @PathVariable Long id,
                        @Valid @RequestBody UpdateUserRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.ok(adminService.updateUser(id, request, principal.getUserId(),
                                servletRequest.getRemoteAddr()));
        }

        @PatchMapping("/users/{id}/status")
        public ResponseEntity<UserSummaryDto> patchUserStatus(
                        @PathVariable Long id,
                        @Valid @RequestBody UserStatusPatchRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.ok(adminService.setUserActiveStatus(
                                id, request.isActive(), principal.getUserId(), servletRequest.getRemoteAddr()));
        }

        @GetMapping("/drivers")
        public ResponseEntity<List<DriverDetailDto>> getDrivers() {
                return ResponseEntity.ok(adminService.listDrivers());
        }

        @PostMapping("/drivers")
        public ResponseEntity<DriverDetailDto> createDriver(
                        @Valid @RequestBody CreateDriverRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.status(HttpStatus.CREATED)
                                .body(adminService.createDriver(request, principal.getUserId(),
                                                servletRequest.getRemoteAddr()));
        }

        @PutMapping("/drivers/{id}")
        public ResponseEntity<DriverDetailDto> updateDriver(
                        @PathVariable Long id,
                        @Valid @RequestBody UpdateDriverRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.ok(adminService.updateDriver(
                                id, request, principal.getUserId(), servletRequest.getRemoteAddr()));
        }

        @GetMapping("/drivers/{id}/history")
        public ResponseEntity<DriverHistoryDto> getDriverHistory(@PathVariable Long id) {
                return ResponseEntity.ok(adminService.getDriverHistory(id));
        }

        @GetMapping("/vehicles")
        public ResponseEntity<List<VehicleDto>> getVehicles() {
                return ResponseEntity.ok(adminService.listVehicles());
        }

        @PostMapping("/vehicles")
        public ResponseEntity<VehicleDto> createVehicle(
                        @Valid @RequestBody VehicleRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.status(HttpStatus.CREATED)
                                .body(adminService.createVehicle(request, principal.getUserId(),
                                                servletRequest.getRemoteAddr()));
        }

        @PutMapping("/vehicles/{id}")
        public ResponseEntity<VehicleDto> updateVehicle(
                        @PathVariable Long id,
                        @Valid @RequestBody VehicleRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.ok(adminService.updateVehicle(
                                id, request, principal.getUserId(), servletRequest.getRemoteAddr()));
        }

        @GetMapping("/shipments")
        public ResponseEntity<PageResponse<ShipmentSummaryDto>> getShipments(
                        @RequestParam(required = false) ShipmentStatus status,
                        @RequestParam(required = false) String search,
                        @RequestParam(defaultValue = "0") int page,
                        @RequestParam(defaultValue = "15") int size) {
                return ResponseEntity.ok(adminService.searchShipments(
                                status, search, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"))));
        }

        @GetMapping("/shipments/{id}")
        public ResponseEntity<ShipmentDetailDto> getShipmentDetail(
                        @PathVariable Long id,
                        @AuthenticationPrincipal UserPrincipal principal) {
                return ResponseEntity.ok(shipmentLifecycleService.getShipmentDetailAuthorized(id, principal.getUserId(),
                                principal.getRole()));
        }

        @PutMapping("/shipments/{id}/cancel-decision")
        public ResponseEntity<ShipmentDetailDto> decideCancellation(
                        @PathVariable Long id,
                        @Valid @RequestBody CancellationDecisionRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.ok(adminService.decideCancellation(
                                id, request, principal.getUserId(), principal.getRole(),
                                servletRequest.getRemoteAddr()));
        }

        @GetMapping("/service-areas")
        public ResponseEntity<List<ServiceAreaDto>> getServiceAreas() {
                return ResponseEntity.ok(adminService.listServiceAreas());
        }

        @PostMapping("/service-areas")
        public ResponseEntity<ServiceAreaDto> createServiceArea(
                        @Valid @RequestBody ServiceAreaRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.status(HttpStatus.CREATED)
                                .body(adminService.saveServiceArea(null, request, principal.getUserId(),
                                                servletRequest.getRemoteAddr()));
        }

        @PutMapping("/service-areas/{id}")
        public ResponseEntity<ServiceAreaDto> updateServiceArea(
                        @PathVariable Long id,
                        @Valid @RequestBody ServiceAreaRequest request,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.ok(adminService.saveServiceArea(id, request, principal.getUserId(),
                                servletRequest.getRemoteAddr()));
        }

        @GetMapping("/settings")
        public ResponseEntity<List<SystemSettingDto>> getSettings() {
                return ResponseEntity.ok(adminService.listSettings());
        }

        @PutMapping("/settings")
        public ResponseEntity<List<SystemSettingDto>> updateSettings(
                        @Valid @RequestBody List<SettingUpdateItem> updates,
                        @AuthenticationPrincipal UserPrincipal principal,
                        HttpServletRequest servletRequest) {
                return ResponseEntity.ok(adminService.updateSettings(updates, principal.getUserId(),
                                servletRequest.getRemoteAddr()));
        }

        @GetMapping("/complaints")
        public ResponseEntity<PageResponse<ComplaintDto>> getComplaints(
                        @RequestParam(required = false) ComplaintStatus status,
                        @RequestParam(defaultValue = "0") int page,
                        @RequestParam(defaultValue = "15") int size) {
                Page<Complaint> res = status != null
                                ? complaintRepository.findByComplaintStatusOrderByCreatedAtDesc(status,
                                                PageRequest.of(page, size))
                                : complaintRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size));
                return ResponseEntity.ok(mapper.toPageResponse(res, mapper::toComplaintDto));
        }

        @PutMapping("/complaints/{id}")
        public ResponseEntity<ComplaintDto> resolveComplaint(
                        @PathVariable Long id,
                        @Valid @RequestBody ComplaintResolveRequest request) {
                Complaint c = complaintRepository.findById(id)
                                .orElseThrow(() -> new ResourceNotFoundException("Complaint not found: " + id));
                c.setComplaintStatus(request.complaintStatus());
                c.setResolution(request.resolution().trim());
                return ResponseEntity.ok(mapper.toComplaintDto(complaintRepository.save(c)));
        }

        @GetMapping("/audit-logs")
        public ResponseEntity<PageResponse<AuditLogDto>> getAuditLogs(
                        @RequestParam(required = false) String entityType,
                        @RequestParam(required = false) String action,
                        @RequestParam(defaultValue = "0") int page,
                        @RequestParam(defaultValue = "20") int size) {
                return ResponseEntity.ok(mapper.toPageResponse(
                                auditLogService.searchAuditLogs(entityType, action, PageRequest.of(page, size)),
                                mapper::toAuditLogDto));
        }

        @GetMapping("/reports")
        public ResponseEntity<ReportSummaryDto> getReports(@RequestParam(defaultValue = "MONTHLY") String period) {
                return ResponseEntity.ok(adminService.generateReport(period));
        }

        @GetMapping("/reports/export")
        @Operation(summary = "Export report in CSV or PDF binary format")
        public ResponseEntity<byte[]> exportReport(
                        @RequestParam(defaultValue = "MONTHLY") String period,
                        @RequestParam(defaultValue = "CSV") String format) {
                ReportSummaryDto summary = adminService.generateReport(period);
                if ("PDF".equalsIgnoreCase(format)) {
                        byte[] pdf = reportExportService.exportReportPdf(summary);
                        return ResponseEntity.ok()
                                        .header(HttpHeaders.CONTENT_DISPOSITION,
                                                        "attachment; filename=\"logitrack-report-"
                                                                        + period.toLowerCase() + ".pdf\"")
                                        .contentType(MediaType.APPLICATION_PDF)
                                        .body(pdf);
                }
                byte[] csv = reportExportService.exportReportCsv(summary);
                return ResponseEntity.ok()
                                .header(HttpHeaders.CONTENT_DISPOSITION,
                                                "attachment; filename=\"logitrack-report-" + period.toLowerCase()
                                                                + ".csv\"")
                                .contentType(MediaType.parseMediaType("text/csv"))
                                .body(csv);
        }
}
