package com.logitrack.controller;

import com.logitrack.dto.AnalyticsAndAiDtos.DriverDashboardDto;
import com.logitrack.dto.AnalyticsAndAiDtos.DriverHistoryDto;
import com.logitrack.dto.FleetAndOpsDtos.*;
import com.logitrack.dto.ShipmentDtos.ShipmentDetailDto;
import com.logitrack.dto.ShipmentDtos.StatusTransitionRequest;
import com.logitrack.security.UserPrincipal;
import com.logitrack.service.DriverService;
import com.logitrack.service.ShipmentLifecycleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/driver")
@PreAuthorize("hasRole('DRIVER')")
@Tag(name = "Driver Mobile Operations", description = "Mobile-first driver tasks, duty toggle, GPS telemetry, and OTP/photo Proof of Delivery")
public class DriverController {

    private final DriverService driverService;
    private final ShipmentLifecycleService shipmentLifecycleService;

    public record JsonDeliveryProofPayload(
            Long shipmentId,
            String otp,
            String recipientName,
            String deliveryNotes,
            Boolean failed,
            String failureReason
    ) {}

    public DriverController(DriverService driverService, ShipmentLifecycleService shipmentLifecycleService) {
        this.driverService = driverService;
        this.shipmentLifecycleService = shipmentLifecycleService;
    }

    @GetMapping("/dashboard")
    @Operation(summary = "Get mobile Driver dashboard summary, active tasks, and active route")
    public ResponseEntity<DriverDashboardDto> getDashboard(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(driverService.getDashboard(principal.getUserId()));
    }

    @GetMapping("/profile")
    public ResponseEntity<DriverDetailDto> getProfile(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(driverService.getDriverProfile(principal.getUserId()));
    }

    @PatchMapping("/availability")
    @Operation(summary = "Toggle Online/Offline duty mode and Available/Busy status")
    public ResponseEntity<DriverDetailDto> updateAvailability(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody DriverAvailabilityPatchRequest request
    ) {
        return ResponseEntity.ok(driverService.updateAvailability(principal.getUserId(), request));
    }

    @GetMapping("/assignments")
    public ResponseEntity<List<AssignmentDto>> getAssignments(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "false") boolean activeOnly
    ) {
        return ResponseEntity.ok(driverService.getAssignments(principal.getUserId(), activeOnly));
    }

    @GetMapping("/shipments/{id}")
    public ResponseEntity<ShipmentDetailDto> getAssignedShipmentDetail(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(shipmentLifecycleService.getShipmentDetailAuthorized(
                id, principal.getUserId(), principal.getRole()));
    }

    @PutMapping("/assignments/{id}/accept")
    public ResponseEntity<AssignmentDto> acceptAssignment(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(driverService.acceptAssignment(
                id, principal.getUserId(), servletRequest.getRemoteAddr()));
    }

    @PutMapping("/assignments/{id}/reject")
    public ResponseEntity<AssignmentDto> rejectAssignment(
            @PathVariable Long id,
            @Valid @RequestBody RejectAssignmentRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(driverService.rejectAssignment(
                id, request.reason(), principal.getUserId(), servletRequest.getRemoteAddr()));
    }

    @PutMapping("/shipments/{id}/status")
    @Operation(summary = "Advance assigned shipment status (PICKED_UP -> IN_TRANSIT -> OUT_FOR_DELIVERY)")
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

    @PostMapping("/location")
    @Operation(summary = "Submit periodic live GPS coordinates while On Duty")
    public ResponseEntity<Map<String, Object>> pushLocation(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody LocationUpdateRequest request
    ) {
        return ResponseEntity.ok(driverService.recordLiveLocation(principal.getUserId(), request));
    }

    @PostMapping("/location/simulate-step")
    @Operation(summary = "Advance simulated demo GPS step along active route (explicitly tagged SIMULATED_GPS)")
    public ResponseEntity<Map<String, Object>> simulateGpsStep(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody(required = false) SimulateGpsStepRequest request
    ) {
        return ResponseEntity.ok(driverService.simulateRouteStep(principal.getUserId(), request));
    }

    @PostMapping(value = "/delivery-proof", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Submit Multipart Proof of Delivery (OTP + Photo + Recipient Name) or Failure Reason")
    public ResponseEntity<ShipmentDetailDto> submitMultipartDeliveryProof(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam("shipmentId") Long shipmentId,
            @RequestParam(value = "otp", required = false) String otp,
            @RequestParam(value = "recipientName", required = false) String recipientName,
            @RequestParam(value = "deliveryNotes", required = false) String deliveryNotes,
            @RequestParam(value = "failed", defaultValue = "false") boolean failed,
            @RequestParam(value = "failureReason", required = false) String failureReason,
            @RequestPart(value = "proofImage", required = false) MultipartFile proofImage,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(driverService.submitDeliveryProof(
                principal.getUserId(), shipmentId, otp, recipientName, deliveryNotes,
                failed, failureReason, proofImage, servletRequest.getRemoteAddr()));
    }

    @PostMapping(value = "/delivery-proof", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Submit JSON Proof of Delivery (OTP + Recipient Name) or Failure Reason")
    public ResponseEntity<ShipmentDetailDto> submitJsonDeliveryProof(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody JsonDeliveryProofPayload payload,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(driverService.submitDeliveryProof(
                principal.getUserId(),
                payload.shipmentId(),
                payload.otp(),
                payload.recipientName(),
                payload.deliveryNotes(),
                Boolean.TRUE.equals(payload.failed()),
                payload.failureReason(),
                null,
                servletRequest.getRemoteAddr()
        ));
    }

    @GetMapping("/history")
    public ResponseEntity<DriverHistoryDto> getHistory(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(driverService.getHistory(principal.getUserId()));
    }
}

