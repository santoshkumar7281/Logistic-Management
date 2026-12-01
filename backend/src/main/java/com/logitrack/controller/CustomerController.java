package com.logitrack.controller;

import com.logitrack.dto.AnalyticsAndAiDtos.CustomerDashboardDto;
import com.logitrack.dto.AuthDtos.MessageResponse;
import com.logitrack.dto.GeoAndTrackingDtos.*;
import com.logitrack.dto.ShipmentDtos.*;
import com.logitrack.dto.SupportAndConfigDtos.*;
import com.logitrack.entity.enums.ShipmentStatus;
import com.logitrack.security.UserPrincipal;
import com.logitrack.service.CustomerService;
import com.logitrack.service.GeolocationService;
import com.logitrack.service.ReportExportService;
import com.logitrack.service.ShipmentLifecycleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/customer")
@PreAuthorize("hasRole('CUSTOMER')")
@Tag(name = "Customer Portal", description = "Customer GPS geolocation, India PIN auto-fill, pickup/destination addresses, live tracking, quotes, PDF receipts, complaints, and reviews")
public class CustomerController {

    private final CustomerService customerService;
    private final GeolocationService geolocationService;
    private final ShipmentLifecycleService shipmentLifecycleService;
    private final ReportExportService reportExportService;

    public CustomerController(
            CustomerService customerService,
            GeolocationService geolocationService,
            ShipmentLifecycleService shipmentLifecycleService,
            ReportExportService reportExportService
    ) {
        this.customerService = customerService;
        this.geolocationService = geolocationService;
        this.shipmentLifecycleService = shipmentLifecycleService;
        this.reportExportService = reportExportService;
    }

    @GetMapping("/dashboard")
    public ResponseEntity<CustomerDashboardDto> getDashboard(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(customerService.getDashboard(principal.getUserId()));
    }

    // --- Geolocation, Reverse Geocoding, Autocomplete & India 6-Digit PIN Lookup ---

    @GetMapping("/geo/pincode/{pincode}")
    @Operation(summary = "Lookup Indian 6-digit PIN code post offices, locality, district, city, state, and coordinates")
    public ResponseEntity<PincodeLookupResponse> lookupPincode(@PathVariable String pincode) {
        return ResponseEntity.ok(geolocationService.lookupIndianPincode(pincode));
    }

    @GetMapping("/geo/reverse")
    @Operation(summary = "Reverse geocode GPS coordinates (latitude, longitude) into a readable Indian address")
    public ResponseEntity<ReverseGeocodeResponse> reverseGeocode(
            @RequestParam("lat") BigDecimal latitude,
            @RequestParam("lng") BigDecimal longitude
    ) {
        return ResponseEntity.ok(geolocationService.reverseGeocode(latitude, longitude));
    }

    @GetMapping("/geo/autocomplete")
    @Operation(summary = "Autocomplete Indian or global street/locality addresses with geocoded coordinates")
    public ResponseEntity<List<AddressSuggestionDto>> autocompleteAddress(
            @RequestParam("q") String query,
            @RequestParam(value = "countryCode", defaultValue = "IN") String countryCode
    ) {
        return ResponseEntity.ok(geolocationService.autocompleteAddress(query, countryCode));
    }

    @PostMapping("/geo/validate-address")
    @Operation(summary = "Validate structured address, verify PIN-code state consistency, and geocode missing coordinates")
    public ResponseEntity<AddressValidationResponse> validateAddress(
            @Valid @RequestBody AddressValidationRequest request
    ) {
        return ResponseEntity.ok(geolocationService.validateAndResolveAddress(request));
    }

    // --- Pickup & Destination Address Management ---

    @GetMapping("/addresses")
    public ResponseEntity<List<AddressDto>> getAddresses(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(customerService.listAddresses(principal.getUserId()));
    }

    @PostMapping("/addresses")
    public ResponseEntity<AddressDto> addAddress(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody AddressRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(customerService.createAddress(principal.getUserId(), request));
    }

    @PostMapping("/addresses/pickup")
    @Operation(summary = "Save customer pickup / current GPS address")
    public ResponseEntity<AddressDto> savePickupAddress(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody AddressRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(customerService.savePickupAddress(principal.getUserId(), request));
    }

    @PostMapping("/addresses/destination")
    @Operation(summary = "Save separate destination delivery address with recipient details and PIN validation")
    public ResponseEntity<AddressDto> saveDestinationAddress(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody AddressRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(customerService.saveDestinationAddress(principal.getUserId(), request));
    }

    @PutMapping("/addresses/{id}")
    public ResponseEntity<AddressDto> updateAddress(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody AddressRequest request
    ) {
        return ResponseEntity.ok(customerService.updateAddress(principal.getUserId(), id, request));
    }

    @PatchMapping("/addresses/{id}/default")
    public ResponseEntity<AddressDto> setDefaultAddress(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(customerService.setDefaultAddress(principal.getUserId(), id));
    }

    @DeleteMapping("/addresses/{id}")
    public ResponseEntity<MessageResponse> deleteAddress(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        customerService.softDeleteAddress(principal.getUserId(), id);
        return ResponseEntity.ok(new MessageResponse("Address removed from address book."));
    }

    // --- Shipments, Quotes & Live Delivery Tracking ---

    @PostMapping("/shipments/quote")
    @Operation(summary = "Calculate live shipping cost and AI ETA preview before confirming")
    public ResponseEntity<QuoteResponse> getQuote(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody QuoteRequest request
    ) {
        return ResponseEntity.ok(shipmentLifecycleService.calculateQuote(
                request, principal.getUserId(), principal.getRole()));
    }

    @PostMapping("/shipments")
    @Operation(summary = "Create and confirm a new customer shipment request")
    public ResponseEntity<ShipmentDetailDto> createShipment(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CreateShipmentRequest request,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                shipmentLifecycleService.createShipment(
                        request, principal.getUserId(), principal.getRole(), servletRequest.getRemoteAddr()));
    }

    @GetMapping("/shipments")
    public ResponseEntity<PageResponse<ShipmentSummaryDto>> getShipments(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) ShipmentStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size
    ) {
        return ResponseEntity.ok(customerService.listCustomerShipments(
                principal.getUserId(), status, PageRequest.of(page, size)));
    }

    @GetMapping("/shipments/{id}")
    public ResponseEntity<ShipmentDetailDto> getShipmentDetail(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(shipmentLifecycleService.getShipmentDetailAuthorized(
                id, principal.getUserId(), principal.getRole()));
    }

    @GetMapping("/shipments/{id}/live-tracking")
    @Operation(summary = "Retrieve authorized active delivery GPS tracking, route, and last-updated timestamp")
    public ResponseEntity<CustomerLiveTrackingDto> getLiveTracking(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(shipmentLifecycleService.getCustomerLiveTracking(
                id, principal.getUserId(), principal.getRole()));
    }

    @GetMapping("/shipments/{id}/receipt")
    @Operation(summary = "Download official PDF shipment receipt/invoice")
    public ResponseEntity<byte[]> downloadReceipt(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        ShipmentDetailDto detail = shipmentLifecycleService.getShipmentDetailAuthorized(
                id, principal.getUserId(), principal.getRole());
        byte[] pdf = reportExportService.generateShipmentReceiptPdf(detail);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"receipt-" + detail.trackingNumber().toLowerCase() + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }

    @PostMapping("/shipments/{id}/cancel")
    public ResponseEntity<ShipmentDetailDto> cancelOrRequestReturn(
            @PathVariable Long id,
            @Valid @RequestBody CancelShipmentRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.ok(shipmentLifecycleService.handleCustomerCancelOrReturn(
                id, principal.getUserId(), request.reason(), servletRequest.getRemoteAddr()));
    }

    @GetMapping("/tracking/{trackingNumber}")
    public ResponseEntity<ShipmentDetailDto> trackOwnShipment(
            @PathVariable String trackingNumber,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(shipmentLifecycleService.getShipmentByTrackingAuthorized(
                trackingNumber, principal.getUserId(), principal.getRole()));
    }

    @GetMapping("/complaints")
    public ResponseEntity<List<ComplaintDto>> getComplaints(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(customerService.listComplaints(principal.getUserId()));
    }

    @PostMapping("/complaints")
    public ResponseEntity<ComplaintDto> createComplaint(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ComplaintRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(customerService.submitComplaint(principal.getUserId(), request));
    }

    @GetMapping("/reviews")
    public ResponseEntity<List<ReviewDto>> getReviews(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(customerService.listCustomerReviews(principal.getUserId()));
    }

    @PostMapping("/reviews")
    public ResponseEntity<ReviewDto> createReview(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ReviewRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(customerService.submitReview(principal.getUserId(), request));
    }
}
