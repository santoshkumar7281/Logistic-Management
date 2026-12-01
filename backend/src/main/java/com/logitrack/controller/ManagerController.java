package com.logitrack.controller;

import com.logitrack.dto.AnalyticsAndAiDtos.FleetMapMarkerDto;
import com.logitrack.dto.AnalyticsAndAiDtos.ManagerDashboardDto;
import com.logitrack.dto.AnalyticsAndAiDtos.ReportSummaryDto;
import com.logitrack.dto.AuthDtos.UserSummaryDto;
import com.logitrack.dto.FleetAndOpsDtos.*;
import com.logitrack.dto.ShipmentDtos.*;
import com.logitrack.dto.SupportAndConfigDtos.*;
import com.logitrack.entity.Address;
import com.logitrack.entity.Complaint;
import com.logitrack.entity.enums.ComplaintStatus;
import com.logitrack.entity.enums.RecommendationStatus;
import com.logitrack.entity.enums.Role;
import com.logitrack.entity.enums.ShipmentStatus;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.mapper.UserMapper;
import com.logitrack.repository.AddressRepository;
import com.logitrack.repository.ComplaintRepository;
import com.logitrack.repository.UserRepository;
import com.logitrack.security.UserPrincipal;
import com.logitrack.service.AdminService;
import com.logitrack.service.DispatchRecommendationService;
import com.logitrack.service.ManagerService;
import com.logitrack.service.ShipmentLifecycleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/manager")
@PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
@Tag(name = "Manager Operations", description = "Shipment dispatch, conflict-free driver assignment, live fleet monitoring, and complaint resolution")
public class ManagerController {

    private final ManagerService managerService;
    private final DispatchRecommendationService recommendationService;
    private final AdminService adminService;
    private final ShipmentLifecycleService shipmentLifecycleService;
    private final ComplaintRepository complaintRepository;
    private final UserRepository userRepository;
    private final AddressRepository addressRepository;
    private final DomainMapper mapper;
    private final UserMapper userMapper;

    public ManagerController(
            ManagerService managerService,
            DispatchRecommendationService recommendationService,
            AdminService adminService,
            ShipmentLifecycleService shipmentLifecycleService,
            ComplaintRepository complaintRepository,
            UserRepository userRepository,
            AddressRepository addressRepository,
            DomainMapper mapper,
            UserMapper userMapper
    ) {
        this.managerService = managerService;
        this.recommendationService = recommendationService;
        this.adminService = adminService;
        this.shipmentLifecycleService = shipmentLifecycleService;
        this.complaintRepository = complaintRepository;
        this.userRepository = userRepository;
        this.addressRepository = addressRepository;
        this.mapper = mapper;
        this.userMapper = userMapper;
    }

    @GetMapping("/dashboard")
    @Operation(summary = "Get Logistics Operations Manager dashboard KPIs, weekly performance, and fleet markers")
    public ResponseEntity<ManagerDashboardDto> getDashboard() {
        return ResponseEntity.ok(managerService.getDashboard());
    }

    @GetMapping("/shipments")
    public ResponseEntity<PageResponse<ShipmentSummaryDto>> getShipments(
            @RequestParam(required = false) ShipmentStatus status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        return ResponseEntity.ok(managerService.searchShipments(
                status, search, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"))));
    }

    @GetMapping("/shipments/{id}")
    public ResponseEntity<ShipmentDetailDto> getShipmentDetail(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(shipmentLifecycleService.getShipmentDetailAuthorized(
                id, principal.getUserId(), principal.getRole()));
    }

    @PostMapping("/shipments")
    @Operation(summary = "Create a manager-verified shipment")
    public ResponseEntity<ShipmentDetailDto> createShipment(
            @Valid @RequestBody CreateShipmentRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                shipmentLifecycleService.createShipment(
                        request, principal.getUserId(), principal.getRole(), servletRequest.getRemoteAddr()));
    }

    @PutMapping("/shipments/{id}")
    public ResponseEntity<ShipmentDetailDto> updateShipment(
            @PathVariable Long id,
            @Valid @RequestBody UpdateShipmentRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(managerService.updateShipmentDetails(
                id, request, principal.getUserId(), principal.getRole()));
    }

    @PutMapping("/shipments/{id}/status")
    public ResponseEntity<ShipmentDetailDto> updateShipmentStatus(
            @PathVariable Long id,
            @Valid @RequestBody StatusTransitionRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(shipmentLifecycleService.transitionShipmentStatus(
                id, request.newStatus(), request.remarks(),
                principal.getUserId(), principal.getRole(), servletRequest.getRemoteAddr()));
    }

    @PutMapping("/shipments/{id}/cancel-decision")
    public ResponseEntity<ShipmentDetailDto> decideCancellation(
            @PathVariable Long id,
            @Valid @RequestBody CancellationDecisionRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(adminService.decideCancellation(
                id, request, principal.getUserId(), principal.getRole(), servletRequest.getRemoteAddr()));
    }

    @GetMapping("/drivers")
    public ResponseEntity<List<DriverDetailDto>> getDrivers() {
        return ResponseEntity.ok(managerService.listFleetDrivers());
    }

    @GetMapping("/vehicles")
    public ResponseEntity<List<VehicleDto>> getVehicles() {
        return ResponseEntity.ok(adminService.listVehicles());
    }

    @GetMapping("/customers")
    public ResponseEntity<List<UserSummaryDto>> getCustomers() {
        return ResponseEntity.ok(userRepository.findByRoleAndDeletedAtIsNullOrderByCreatedAtDesc(Role.CUSTOMER)
                .stream().map(userMapper::toSummaryDto).toList());
    }

    @GetMapping("/addresses")
    public ResponseEntity<List<AddressDto>> getOperationalAddresses(@RequestParam(required = false) Long userId) {
        List<Address> list = userId != null
                ? addressRepository.findByUser_UserIdAndDeletedAtIsNullOrderByIsDefaultDescCreatedAtDesc(userId)
                : addressRepository.findAll().stream().filter(a -> a.getDeletedAt() == null).toList();
        return ResponseEntity.ok(list.stream().map(mapper::toAddressDto).toList());
    }

    @PostMapping("/assignments")
    @Operation(summary = "Assign a verified shipment to an available driver and vehicle")
    public ResponseEntity<AssignmentDto> assignDriver(
            @Valid @RequestBody AssignDriverRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                managerService.assignDriverToShipment(request, principal.getUserId(), servletRequest.getRemoteAddr()));
    }

    @PutMapping("/assignments/{id}")
    @Operation(summary = "Reassign an existing shipment assignment to another driver/vehicle")
    public ResponseEntity<AssignmentDto> reassignDriver(
            @PathVariable Long id,
            @Valid @RequestBody AssignDriverRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(managerService.reassignDriver(
                id, request, principal.getUserId(), servletRequest.getRemoteAddr()));
    }

    @GetMapping("/deliveries")
    @Operation(summary = "Live fleet & active delivery monitoring feed")
    public ResponseEntity<List<FleetMapMarkerDto>> getActiveDeliveries() {
        return ResponseEntity.ok(managerService.getActiveDeliveriesMonitor());
    }

    @GetMapping("/recommendations")
    @Operation(summary = "List AI dispatch and high-risk corrective recommendations")
    public ResponseEntity<List<DispatchRecommendationDto>> getRecommendations(
            @RequestParam(required = false) RecommendationStatus status
    ) {
        return ResponseEntity.ok(recommendationService.listRecommendations(status));
    }

    @PostMapping("/recommendations/generate")
    @Operation(summary = "Scan active shipments and generate PENDING AI dispatch/corrective recommendations")
    public ResponseEntity<List<DispatchRecommendationDto>> generateRecommendations() {
        return ResponseEntity.ok(recommendationService.scanAndGenerateRecommendations());
    }

    @PostMapping("/recommendations/{id}/approve")
    @Operation(summary = "Approve an AI recommendation and execute driver/vehicle/route action")
    public ResponseEntity<DispatchRecommendationDto> approveRecommendation(
            @PathVariable Long id,
            @RequestBody(required = false) RecommendationDecisionRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        String remarks = request != null ? request.remarks() : null;
        return ResponseEntity.ok(recommendationService.approveRecommendation(
                id, remarks, principal.getUserId(), servletRequest.getRemoteAddr()));
    }

    @PostMapping("/recommendations/{id}/reject")
    @Operation(summary = "Reject an AI recommendation without altering current driver assignment")
    public ResponseEntity<DispatchRecommendationDto> rejectRecommendation(
            @PathVariable Long id,
            @RequestBody(required = false) RecommendationDecisionRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        String remarks = request != null ? request.remarks() : null;
        return ResponseEntity.ok(recommendationService.rejectRecommendation(
                id, remarks, principal.getUserId(), servletRequest.getRemoteAddr()));
    }

    @GetMapping("/complaints")
    public ResponseEntity<PageResponse<ComplaintDto>> getComplaints(
            @RequestParam(required = false) ComplaintStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        Page<Complaint> res = status != null
                ? complaintRepository.findByComplaintStatusOrderByCreatedAtDesc(status, PageRequest.of(page, size))
                : complaintRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size));
        return ResponseEntity.ok(mapper.toPageResponse(res, mapper::toComplaintDto));
    }

    @PutMapping("/complaints/{id}")
    public ResponseEntity<ComplaintDto> resolveComplaint(
            @PathVariable Long id,
            @Valid @RequestBody ComplaintResolveRequest request
    ) {
        return ResponseEntity.ok(managerService.respondToComplaint(id, request));
    }

    @GetMapping("/reports")
    public ResponseEntity<ReportSummaryDto> getOperationalReports(
            @RequestParam(defaultValue = "WEEKLY") String period
    ) {
        return ResponseEntity.ok(managerService.getOperationalReport(period));
    }
}

