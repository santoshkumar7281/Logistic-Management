package com.logitrack.controller;

import com.logitrack.dto.ShipmentDtos.PublicTrackingDto;
import com.logitrack.dto.ShipmentDtos.StatusHistoryDto;
import com.logitrack.service.ShipmentLifecycleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tracking")
@Tag(name = "Public Shipment Tracking", description = "Rate-limited, privacy-safe tracking status and timeline lookup")
public class TrackingController {

    private final ShipmentLifecycleService shipmentLifecycleService;

    public TrackingController(ShipmentLifecycleService shipmentLifecycleService) {
        this.shipmentLifecycleService = shipmentLifecycleService;
    }

    @GetMapping("/{trackingNumber}")
    @Operation(summary = "Lookup sanitized shipment status by tracking number")
    public ResponseEntity<PublicTrackingDto> trackByNumber(@PathVariable String trackingNumber) {
        return ResponseEntity.ok(shipmentLifecycleService.getPublicTracking(trackingNumber));
    }

    @GetMapping("/{trackingNumber}/history")
    @Operation(summary = "Lookup chronological status timeline by tracking number")
    public ResponseEntity<List<StatusHistoryDto>> getTrackingHistory(@PathVariable String trackingNumber) {
        return ResponseEntity.ok(shipmentLifecycleService.getPublicTracking(trackingNumber).timeline());
    }
}

