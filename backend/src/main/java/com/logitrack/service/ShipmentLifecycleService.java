package com.logitrack.service;

import com.logitrack.dto.AnalyticsAndAiDtos.AiPredictEtaRequest;
import com.logitrack.dto.AnalyticsAndAiDtos.AiPredictEtaResponse;
import com.logitrack.dto.GeoAndTrackingDtos.CustomerLiveTrackingDto;
import com.logitrack.dto.ShipmentDtos.*;
import com.logitrack.entity.*;
import com.logitrack.entity.enums.*;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.ConflictException;
import com.logitrack.exception.ForbiddenOperationException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.repository.*;
import com.logitrack.service.PricingAndGeoService.QuoteCalculation;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.*;

@Service
public class ShipmentLifecycleService {

    private static final Set<AssignmentStatus> ACTIVE_ASSIGNMENT_STATUSES =
            EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS);
    private static final Set<ShipmentStatus> LIVE_GPS_VISIBLE_STATUSES =
            EnumSet.of(ShipmentStatus.DRIVER_ASSIGNED, ShipmentStatus.PICKED_UP, ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY);
    private static final Set<ShipmentStatus> TERMINAL_TRACKING_STOPPED_STATUSES =
            EnumSet.of(ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED, ShipmentStatus.DELIVERY_FAILED, ShipmentStatus.RETURNED, ShipmentStatus.RETURN_REQUESTED);

    private final ShipmentRepository shipmentRepository;
    private final AddressRepository addressRepository;
    private final UserRepository userRepository;
    private final ServiceAreaRepository serviceAreaRepository;
    private final DriverAssignmentRepository assignmentRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final DriverLocationRepository driverLocationRepository;
    private final RoutePlanRepository routePlanRepository;
    private final ShipmentStatusHistoryRepository historyRepository;
    private final DeliveryPredictionRepository predictionRepository;
    private final DeliveryProofRepository proofRepository;
    private final PaymentRepository paymentRepository;
    private final ReviewRepository reviewRepository;
    private final RouteStopRepository routeStopRepository;
    private final PricingAndGeoService pricingService;
    private final ShipmentWorkflowValidator workflowValidator;
    private final AiGatewayService aiGatewayService;
    private final DeliveryRiskService deliveryRiskService;
    private final OtpTokenService otpTokenService;
    private final NotificationService notificationService;
    private final EmailNotificationService emailService;
    private final RealtimeEventPublisher realtimePublisher;
    private final AuditLogService auditLogService;
    private final DomainMapper mapper;

    public ShipmentLifecycleService(
            ShipmentRepository shipmentRepository,
            AddressRepository addressRepository,
            UserRepository userRepository,
            ServiceAreaRepository serviceAreaRepository,
            DriverAssignmentRepository assignmentRepository,
            DriverProfileRepository driverProfileRepository,
            DriverLocationRepository driverLocationRepository,
            RoutePlanRepository routePlanRepository,
            ShipmentStatusHistoryRepository historyRepository,
            DeliveryPredictionRepository predictionRepository,
            DeliveryProofRepository proofRepository,
            PaymentRepository paymentRepository,
            ReviewRepository reviewRepository,
            RouteStopRepository routeStopRepository,
            PricingAndGeoService pricingService,
            ShipmentWorkflowValidator workflowValidator,
            AiGatewayService aiGatewayService,
            DeliveryRiskService deliveryRiskService,
            OtpTokenService otpTokenService,
            NotificationService notificationService,
            EmailNotificationService emailService,
            RealtimeEventPublisher realtimePublisher,
            AuditLogService auditLogService,
            DomainMapper mapper
    ) {
        this.shipmentRepository = shipmentRepository;
        this.addressRepository = addressRepository;
        this.userRepository = userRepository;
        this.serviceAreaRepository = serviceAreaRepository;
        this.assignmentRepository = assignmentRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.driverLocationRepository = driverLocationRepository;
        this.routePlanRepository = routePlanRepository;
        this.historyRepository = historyRepository;
        this.predictionRepository = predictionRepository;
        this.proofRepository = proofRepository;
        this.paymentRepository = paymentRepository;
        this.reviewRepository = reviewRepository;
        this.routeStopRepository = routeStopRepository;
        this.pricingService = pricingService;
        this.workflowValidator = workflowValidator;
        this.aiGatewayService = aiGatewayService;
        this.deliveryRiskService = deliveryRiskService;
        this.otpTokenService = otpTokenService;
        this.notificationService = notificationService;
        this.emailService = emailService;
        this.realtimePublisher = realtimePublisher;
        this.auditLogService = auditLogService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public QuoteResponse calculateQuote(QuoteRequest request, Long actorId, Role actorRole) {
        Address pickup = loadAccessibleAddress(request.pickupAddressId(), actorId, actorRole);
        Address delivery = loadAccessibleAddress(request.deliveryAddressId(), actorId, actorRole);
        validateServiceAreaIfConfigured(pickup.getPostalCode(), delivery.getPostalCode());

        BigDecimal distKm = pricingService.calculateRoadDistanceKm(
                pickup.getLatitude(), pickup.getLongitude(),
                delivery.getLatitude(), delivery.getLongitude()
        );

        QuoteCalculation calc = pricingService.calculateQuote(
                distKm, request.weight(), request.length(), request.width(), request.height(),
                request.packageCategory(), request.priority()
        );

        ZonedDateTime nowUtc = ZonedDateTime.now(ZoneOffset.UTC);
        AiPredictEtaResponse eta = aiGatewayService.predictEta(new AiPredictEtaRequest(
                distKm.doubleValue(),
                request.weight().doubleValue(),
                1,
                nowUtc.getHour(),
                nowUtc.getDayOfWeek().getValue() - 1,
                request.priority(),
                null,
                1.0
        ));

        return new QuoteResponse(
                calc.distanceKm(),
                calc.volumetricWeightKg(),
                calc.chargeableWeightKg(),
                calc.baseFee(),
                calc.distanceCharge(),
                calc.weightCharge(),
                calc.categorySurcharge(),
                calc.priorityMultiplier(),
                calc.totalCost(),
                calc.currency(),
                eta.predictedDurationMinutes(),
                eta.estimatedArrivalTime(),
                eta.modelVersion()
        );
    }

    @Transactional
    public ShipmentDetailDto createShipment(CreateShipmentRequest request, Long actorId, Role actorRole, String ip) {
        User actor = userRepository.findById(actorId)
                .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found."));

        User customer;
        if (actorRole == Role.CUSTOMER) {
            customer = actor;
        } else if (request.customerId() != null) {
            customer = userRepository.findById(request.customerId())
                    .orElseThrow(() -> new ResourceNotFoundException("Customer not found: " + request.customerId()));
        } else {
            customer = actor;
        }

        Address pickup = loadAccessibleAddress(request.pickupAddressId(), customer.getUserId(), actorRole);
        Address delivery = loadAccessibleAddress(request.deliveryAddressId(), customer.getUserId(), actorRole);
        validateServiceAreaIfConfigured(pickup.getPostalCode(), delivery.getPostalCode());

        BigDecimal distKm = pricingService.calculateRoadDistanceKm(
                pickup.getLatitude(), pickup.getLongitude(),
                delivery.getLatitude(), delivery.getLongitude()
        );

        QuoteCalculation quote = pricingService.calculateQuote(
                distKm, request.weight(), request.length(), request.width(), request.height(),
                request.packageCategory(), request.priority()
        );

        ZonedDateTime nowUtc = ZonedDateTime.now(ZoneOffset.UTC);
        AiPredictEtaResponse eta = aiGatewayService.predictEta(new AiPredictEtaRequest(
                distKm.doubleValue(),
                request.weight().doubleValue(),
                1,
                nowUtc.getHour(),
                nowUtc.getDayOfWeek().getValue() - 1,
                request.priority(),
                null,
                1.0
        ));

        PaymentMethod method = request.paymentMethod() != null ? request.paymentMethod() : PaymentMethod.UPI;
        boolean paidUpfront = method != PaymentMethod.COD && !Boolean.TRUE.equals(request.deferOnlinePayment());

        Shipment shipment = new Shipment();
        shipment.setTrackingNumber(pricingService.generateUniqueTrackingNumber());
        shipment.setCustomer(customer);
        shipment.setPickupAddress(pickup);
        shipment.setDeliveryAddress(delivery);
        shipment.setRecipientName(request.recipientName().trim());
        shipment.setRecipientPhone(request.recipientPhone().trim());
        shipment.setPackageDescription(request.packageDescription().trim());
        shipment.setPackageCategory(request.packageCategory());
        shipment.setWeight(request.weight());
        shipment.setLength(request.length());
        shipment.setWidth(request.width());
        shipment.setHeight(request.height());
        shipment.setDistanceKm(distKm);
        shipment.setPriority(request.priority());
        shipment.setShippingCost(quote.totalCost());
        shipment.setPaymentStatus(paidUpfront ? ShipmentPaymentStatus.PAID : ShipmentPaymentStatus.PENDING);
        shipment.setShipmentStatus(ShipmentStatus.PENDING);
        shipment.setExpectedDeliveryDate(request.expectedDeliveryDate() != null
                ? request.expectedDeliveryDate()
                : eta.estimatedArrivalTime());
        Shipment saved = shipmentRepository.save(shipment);

        // Record CREATED -> PENDING status history entries
        recordHistory(saved, actor, null, ShipmentStatus.CREATED.name(), "Shipment booking created");
        String paymentNote = paidUpfront
                ? "Payment confirmed (" + method + "); awaiting verification"
                : (method == PaymentMethod.COD
                    ? "COD shipment queued for verification"
                    : "Online payment initiated via Razorpay; awaiting settlement");
        recordHistory(saved, actor, ShipmentStatus.CREATED.name(), ShipmentStatus.PENDING.name(), paymentNote);

        // Create Payment record
        Payment payment = new Payment();
        payment.setShipment(saved);
        payment.setCustomer(customer);
        payment.setAmount(quote.totalCost());
        payment.setCurrency("INR");
        payment.setPaymentMethod(method);
        payment.setTransactionReference("TXN-" + saved.getTrackingNumber() + "-" + (System.currentTimeMillis() % 100000));
        payment.setPaymentStatus(paidUpfront ? TransactionStatus.COMPLETED : TransactionStatus.PENDING);
        payment.setRefundStatus(RefundStatus.NONE);
        paymentRepository.save(payment);

        // Save initial AI ETA & ML Delay Risk prediction
        DeliveryPrediction pred = new DeliveryPrediction();
        pred.setShipment(saved);
        pred.setPredictedDuration(eta.predictedDurationMinutes());
        pred.setPredictedArrival(eta.estimatedArrivalTime());
        pred.setModelVersion(eta.modelVersion());
        pred.setDelayFlagged(false);
        predictionRepository.save(pred);
        deliveryRiskService.evaluateAndSaveShipmentRisk(saved.getShipmentId());

        notificationService.notifyUser(
                customer,
                "Shipment Booked: " + saved.getTrackingNumber(),
                "Your shipment to " + delivery.getCity() + " has been created and queued for hub verification.",
                NotificationType.SHIPMENT,
                saved.getTrackingNumber()
        );
        notificationService.notifyAllByRole(
                Role.MANAGER,
                "New Shipment Request: " + saved.getTrackingNumber(),
                "Priority " + saved.getPriority() + " shipment booked from " + pickup.getCity() + " to " + delivery.getCity(),
                NotificationType.SHIPMENT,
                saved.getTrackingNumber()
        );

        auditLogService.record(
                actorId,
                "SHIPMENT_CREATED",
                "SHIPMENT",
                saved.getTrackingNumber(),
                "Created shipment " + saved.getTrackingNumber() + " with cost INR " + saved.getShippingCost(),
                ip
        );

        return getShipmentDetailAuthorized(saved.getShipmentId(), actorId, actorRole);
    }

    @Transactional
    public ShipmentDetailDto transitionShipmentStatus(
            Long shipmentId,
            ShipmentStatus targetStatus,
            String remarks,
            Long actorId,
            Role actorRole,
            String ip
    ) {
        Shipment shipment = shipmentRepository.findById(shipmentId)
                .filter(s -> s.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + shipmentId));

        User actor = userRepository.findById(actorId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        if (targetStatus == ShipmentStatus.DELIVERED && actorRole == Role.DRIVER) {
            throw new BadRequestException("Use /api/driver/delivery-proof with OTP and proof details to mark DELIVERED.");
        }

        if (actorRole == Role.DRIVER) {
            DriverAssignment active = assignmentRepository
                    .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                            shipmentId, EnumSet.of(AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS))
                    .orElseThrow(() -> new ForbiddenOperationException("No accepted active assignment found for this shipment."));
            if (!active.getDriver().getUserId().equals(actorId)) {
                throw new ForbiddenOperationException("You can only update shipments assigned to you.");
            }
            if (targetStatus == ShipmentStatus.PICKED_UP) {
                active.setAssignmentStatus(AssignmentStatus.IN_PROGRESS);
                assignmentRepository.save(active);
                updateRouteStopArrival(shipmentId, StopType.PICKUP, StopStatus.COMPLETED);
            }
        }

        ShipmentStatus previous = shipment.getShipmentStatus();
        workflowValidator.validateTransition(previous, targetStatus, actorRole);

        shipment.setShipmentStatus(targetStatus);
        if (targetStatus == ShipmentStatus.CANCELLED) {
            releaseAnyActiveAssignmentOnCancel(shipmentId);
            if (shipment.getPaymentStatus() == ShipmentPaymentStatus.PAID) {
                shipment.setPaymentStatus(ShipmentPaymentStatus.REFUNDED);
                String cancelRefundReason = (remarks != null && !remarks.isBlank())
                        ? remarks.trim()
                        : "Auto-refund triggered by shipment cancellation";
                paymentRepository.findByShipment_ShipmentIdOrderByPaymentDateDesc(shipmentId)
                        .forEach(p -> {
                            if (p.getPaymentStatus() == TransactionStatus.COMPLETED) {
                                p.setPaymentStatus(TransactionStatus.REFUNDED);
                                p.setRefundAmount(p.getAmount());
                                p.setRefundStatus(RefundStatus.PROCESSED);
                                p.setRefundReason(cancelRefundReason);
                                p.setRefundedAt(Instant.now());
                                if (p.getRefundId() == null) {
                                    p.setRefundId("rfnd_cancel_" + p.getPaymentId());
                                }
                                paymentRepository.save(p);
                            }
                        });
            }
        }
        Shipment saved = shipmentRepository.save(shipment);

        String effectiveRemarks = (remarks != null && !remarks.isBlank())
                ? remarks.trim()
                : "Status updated to " + targetStatus;
        recordHistory(saved, actor, previous.name(), targetStatus.name(), effectiveRemarks);

        // Issue Customer 6-digit Delivery OTP when entering OUT_FOR_DELIVERY
        if (targetStatus == ShipmentStatus.OUT_FOR_DELIVERY) {
            String otp = otpTokenService.generateDeliveryOtp(saved);
            emailService.sendDeliveryOtp(
                    saved.getCustomer().getEmail(),
                    saved.getRecipientName(),
                    saved.getTrackingNumber(),
                    otp
            );
            notificationService.notifyUser(
                    saved.getCustomer(),
                    "Out for Delivery – OTP: " + otp,
                    "Shipment " + saved.getTrackingNumber() + " is Out for Delivery! Share Delivery OTP "
                            + otp + " with your LogiTrack driver upon parcel handover.",
                    NotificationType.SHIPMENT,
                    saved.getTrackingNumber()
            );
        } else {
            notificationService.notifyUser(
                    saved.getCustomer(),
                    "Shipment " + saved.getTrackingNumber() + ": " + targetStatus,
                    effectiveRemarks,
                    NotificationType.SHIPMENT,
                    saved.getTrackingNumber()
            );
            emailService.sendShipmentStatusUpdate(
                    saved.getCustomer().getEmail(),
                    saved.getCustomer().getFullName(),
                    saved.getTrackingNumber(),
                    targetStatus.name(),
                    effectiveRemarks
            );
        }

        boolean terminalStop = TERMINAL_TRACKING_STOPPED_STATUSES.contains(targetStatus);
        realtimePublisher.publishTrackingUpdate(saved.getTrackingNumber(), Map.of(
                "event", terminalStop ? "TRACKING_STOPPED" : "STATUS_UPDATED",
                "trackingNumber", saved.getTrackingNumber(),
                "previousStatus", previous.name(),
                "newStatus", targetStatus.name(),
                "liveTrackingActive", !terminalStop,
                "remarks", effectiveRemarks,
                "timestamp", Instant.now().toString()
        ));

        auditLogService.record(
                actorId,
                "SHIPMENT_STATUS_" + targetStatus.name(),
                "SHIPMENT",
                saved.getTrackingNumber(),
                "Transitioned " + saved.getTrackingNumber() + " from " + previous + " to " + targetStatus,
                ip
        );

        return getShipmentDetailAuthorized(saved.getShipmentId(), actorId, actorRole);
    }

    @Transactional
    public ShipmentDetailDto handleCustomerCancelOrReturn(Long shipmentId, Long customerId, String reason, String ip) {
        Shipment shipment = shipmentRepository.findById(shipmentId)
                .filter(s -> s.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found."));

        if (!shipment.getCustomer().getUserId().equals(customerId)) {
            throw new ForbiddenOperationException("You can only manage your own shipments.");
        }

        ShipmentStatus st = shipment.getShipmentStatus();
        if (st == ShipmentStatus.CREATED || st == ShipmentStatus.PENDING || st == ShipmentStatus.VERIFIED) {
            shipment.setCancellationRequested(true);
            shipment.setCancellationReason(reason);
            shipmentRepository.save(shipment);
            return transitionShipmentStatus(shipmentId, ShipmentStatus.CANCELLED,
                    "Cancelled by customer: " + reason, customerId, Role.CUSTOMER, ip);
        }

        if (st == ShipmentStatus.DRIVER_ASSIGNED) {
            shipment.setCancellationRequested(true);
            shipment.setCancellationReason(reason);
            shipmentRepository.save(shipment);
            notificationService.notifyAllByRole(
                    Role.MANAGER,
                    "Cancellation Requested: " + shipment.getTrackingNumber(),
                    "Customer requested cancellation before pickup: " + reason,
                    NotificationType.SUPPORT,
                    shipment.getTrackingNumber()
            );
            return getShipmentDetailAuthorized(shipmentId, customerId, Role.CUSTOMER);
        }

        if (st == ShipmentStatus.DELIVERED || st == ShipmentStatus.DELIVERY_FAILED) {
            return transitionShipmentStatus(shipmentId, ShipmentStatus.RETURN_REQUESTED,
                    "Return requested by customer: " + reason, customerId, Role.CUSTOMER, ip);
        }

        throw new ConflictException("Shipment cannot be cancelled while in status " + st);
    }

    @Transactional(readOnly = true)
    public ShipmentDetailDto getShipmentDetailAuthorized(Long shipmentId, Long viewerId, Role viewerRole) {
        Shipment s = shipmentRepository.findById(shipmentId)
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + shipmentId));
        return hydrateDetailAuthorized(s, viewerId, viewerRole);
    }

    @Transactional(readOnly = true)
    public ShipmentDetailDto getShipmentByTrackingAuthorized(String trackingNumber, Long viewerId, Role viewerRole) {
        Shipment s = shipmentRepository.findByTrackingNumberIgnoreCaseAndDeletedAtIsNull(trackingNumber.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found for tracking number: " + trackingNumber));
        return hydrateDetailAuthorized(s, viewerId, viewerRole);
    }

    @Transactional(readOnly = true)
    public CustomerLiveTrackingDto getCustomerLiveTracking(Long shipmentId, Long viewerId, Role viewerRole) {
        Shipment s = shipmentRepository.findById(shipmentId)
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + shipmentId));

        ShipmentDetailDto detail = hydrateDetailAuthorized(s, viewerId, viewerRole);
        AssignedDriverSummaryDto drv = detail.assignedDriver();
        boolean active = drv != null && Boolean.TRUE.equals(drv.liveLocationActive());

        String stoppedReason = null;
        if (!active) {
            if (s.getShipmentStatus() == ShipmentStatus.DELIVERED) {
                stoppedReason = "Delivery completed — live driver location sharing has ended.";
            } else if (s.getShipmentStatus() == ShipmentStatus.CANCELLED) {
                stoppedReason = "Shipment cancelled — live driver location sharing has stopped.";
            } else if (s.getShipmentStatus() == ShipmentStatus.DELIVERY_FAILED) {
                stoppedReason = "Delivery attempt closed — live tracking paused pending reschedule.";
            } else if (drv == null) {
                stoppedReason = "Awaiting driver dispatch assignment.";
            } else {
                stoppedReason = "Driver GPS stream will activate once parcel pickup / transit begins.";
            }
        }

        String routeGeoJson = null;
        if (active && drv.driverId() != null) {
            routeGeoJson = routePlanRepository
                    .findFirstByDriver_UserIdAndRouteStatusOrderByCreatedAtDesc(drv.driverId(), RouteStatus.ACTIVE)
                    .map(RoutePlan::getRouteGeometryJson)
                    .orElse(null);
        }

        Address pick = s.getPickupAddress();
        Address drop = s.getDeliveryAddress();
        String pickText = pick.getAddressLine() + ", " + pick.getCity() + ", " + pick.getState() + " - " + pick.getPostalCode();
        String dropText = drop.getAddressLine() + ", " + drop.getCity() + ", " + drop.getState() + " - " + drop.getPostalCode();

        return new CustomerLiveTrackingDto(
                s.getShipmentId(),
                s.getTrackingNumber(),
                s.getShipmentStatus().name(),
                s.getPriority().name(),
                active,
                stoppedReason,
                pick.getLatitude(),
                pick.getLongitude(),
                pickText,
                drop.getLatitude(),
                drop.getLongitude(),
                dropText,
                s.getRecipientName(),
                drv != null ? drv.driverName() : null,
                drv != null ? drv.driverPhone() : null,
                drv != null ? drv.vehicleRegistration() : null,
                drv != null ? drv.vehicleModel() : null,
                active ? drv.liveLatitude() : null,
                active ? drv.liveLongitude() : null,
                active ? drv.liveSpeedKmh() : null,
                active && drv.telemetrySource() != null ? drv.telemetrySource().name() : null,
                active ? drv.liveLocationUpdatedAt() : null,
                active ? drv.remainingDistanceKm() : null,
                s.getExpectedDeliveryDate(),
                routeGeoJson
        );
    }

    @Transactional(readOnly = true)
    public PublicTrackingDto getPublicTracking(String trackingNumber) {
        Shipment s = shipmentRepository.findByTrackingNumberIgnoreCaseAndDeletedAtIsNull(trackingNumber.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Tracking number not found: " + trackingNumber));
        List<StatusHistoryDto> timeline = historyRepository
                .findByShipment_ShipmentIdOrderByCreatedAtAsc(s.getShipmentId())
                .stream()
                .map(mapper::toStatusHistoryDto)
                .toList();

        return new PublicTrackingDto(
                s.getTrackingNumber(),
                s.getShipmentStatus(),
                s.getPriority(),
                s.getPackageCategory(),
                s.getPickupAddress().getCity(),
                s.getPickupAddress().getState(),
                s.getDeliveryAddress().getCity(),
                s.getDeliveryAddress().getState(),
                s.getDistanceKm(),
                s.getExpectedDeliveryDate(),
                timeline,
                s.getUpdatedAt()
        );
    }

    public String resolveAssignedDriverName(Long shipmentId) {
        return assignmentRepository
                .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                        shipmentId, EnumSet.of(
                                AssignmentStatus.PENDING,
                                AssignmentStatus.ACCEPTED,
                                AssignmentStatus.IN_PROGRESS,
                                AssignmentStatus.COMPLETED))
                .map(da -> da.getDriver().getFullName())
                .orElse(null);
    }

    public void recordHistory(Shipment shipment, User actor, String prevStatus, String newStatus, String remarks) {
        ShipmentStatusHistory h = new ShipmentStatusHistory();
        h.setShipment(shipment);
        h.setUpdatedBy(actor);
        h.setPreviousStatus(prevStatus);
        h.setNewStatus(newStatus);
        h.setRemarks(remarks);
        historyRepository.save(h);
    }

    public void updateRouteStopArrival(Long shipmentId, StopType stopType, StopStatus status) {
        List<RouteStop> stops = routeStopRepository.findByShipment_ShipmentIdOrderByStopSequenceAsc(shipmentId);
        for (RouteStop st : stops) {
            if (st.getStopType() == stopType && st.getStopStatus() != StopStatus.COMPLETED) {
                st.setStopStatus(status);
                st.setActualArrival(LocalDateTime.now(ZoneOffset.UTC));
                routeStopRepository.save(st);
            }
        }
    }

    private ShipmentDetailDto hydrateDetailAuthorized(Shipment s, Long viewerId, Role viewerRole) {
        if (viewerRole == Role.CUSTOMER && !s.getCustomer().getUserId().equals(viewerId)) {
            throw new ForbiddenOperationException("Customers can only view their own shipments.");
        }
        if (viewerRole == Role.DRIVER) {
            boolean assignedToDriver = assignmentRepository.findByShipment_ShipmentIdOrderByAssignedAtDesc(s.getShipmentId())
                    .stream()
                    .anyMatch(da -> da.getDriver().getUserId().equals(viewerId));
            if (!assignedToDriver) {
                throw new ForbiddenOperationException("Drivers can only access shipments assigned to them.");
            }
        }

        Optional<DriverAssignment> latestRelevant = assignmentRepository
                .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                        s.getShipmentId(),
                        EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED,
                                AssignmentStatus.IN_PROGRESS, AssignmentStatus.COMPLETED)
                );

        AssignedDriverSummaryDto driverDto = null;
        if (latestRelevant.isPresent()) {
            DriverAssignment da = latestRelevant.get();
            DriverProfile dp = driverProfileRepository.findById(da.getDriver().getUserId()).orElse(null);
            boolean activeAssignmentWindow = EnumSet.of(AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS)
                    .contains(da.getAssignmentStatus());
            boolean notTerminal = !TERMINAL_TRACKING_STOPPED_STATUSES.contains(s.getShipmentStatus());
            boolean shareLiveGps = dp != null
                    && Boolean.TRUE.equals(dp.getIsOnline())
                    && dp.getCurrentLatitude() != null
                    && dp.getCurrentLongitude() != null
                    && notTerminal
                    && (viewerRole == Role.ADMIN || viewerRole == Role.MANAGER
                        || (LIVE_GPS_VISIBLE_STATUSES.contains(s.getShipmentStatus()) && activeAssignmentWindow));

            DriverLocation latestPing = shareLiveGps
                    ? driverLocationRepository.findFirstByDriver_UserIdOrderByRecordedAtDesc(da.getDriver().getUserId()).orElse(null)
                    : null;
            Instant updatedAt = shareLiveGps
                    ? (dp.getLocationUpdatedAt() != null
                        ? dp.getLocationUpdatedAt()
                        : (latestPing != null ? latestPing.getRecordedAt() : null))
                    : null;
            BigDecimal remainingKm = shareLiveGps
                    ? pricingService.calculateRoadDistanceKm(
                        dp.getCurrentLatitude(), dp.getCurrentLongitude(),
                        s.getDeliveryAddress().getLatitude(), s.getDeliveryAddress().getLongitude())
                    : null;

            driverDto = new AssignedDriverSummaryDto(
                    da.getAssignmentId(),
                    da.getDriver().getUserId(),
                    da.getDriver().getFullName(),
                    da.getDriver().getPhone(),
                    dp != null ? dp.getRating() : new BigDecimal("5.00"),
                    da.getVehicle().getRegistrationNumber(),
                    da.getVehicle().getVehicleType(),
                    da.getVehicle().getModel(),
                    da.getAssignmentStatus(),
                    shareLiveGps,
                    shareLiveGps ? dp.getCurrentLatitude() : null,
                    shareLiveGps ? dp.getCurrentLongitude() : null,
                    latestPing != null ? latestPing.getSpeedKmh() : null,
                    latestPing != null ? latestPing.getTelemetrySource() : null,
                    updatedAt,
                    remainingKm
            );
        }

        PredictionDto predDto = predictionRepository
                .findFirstByShipment_ShipmentIdOrderByPredictionCreatedAtDesc(s.getShipmentId())
                .map(mapper::toPredictionDto)
                .orElse(null);

        DeliveryProofDto proofDto = proofRepository.findByShipment_ShipmentId(s.getShipmentId())
                .map(mapper::toDeliveryProofDto)
                .orElse(null);

        List<StatusHistoryDto> timeline = historyRepository
                .findByShipment_ShipmentIdOrderByCreatedAtAsc(s.getShipmentId())
                .stream()
                .map(mapper::toStatusHistoryDto)
                .toList();

        boolean reviewed = reviewRepository.existsByShipment_ShipmentId(s.getShipmentId());

        return new ShipmentDetailDto(
                s.getShipmentId(),
                s.getTrackingNumber(),
                s.getCustomer().getUserId(),
                s.getCustomer().getFullName(),
                s.getCustomer().getEmail(),
                s.getCustomer().getPhone(),
                s.getRecipientName(),
                s.getRecipientPhone(),
                mapper.toAddressDto(s.getPickupAddress()),
                mapper.toAddressDto(s.getDeliveryAddress()),
                s.getPackageDescription(),
                s.getPackageCategory(),
                s.getWeight(),
                s.getLength(),
                s.getWidth(),
                s.getHeight(),
                s.getDistanceKm(),
                s.getPriority(),
                s.getShippingCost(),
                s.getPaymentStatus(),
                s.getShipmentStatus(),
                s.getExpectedDeliveryDate(),
                s.getCancellationRequested(),
                s.getCancellationReason(),
                driverDto,
                predDto,
                proofDto,
                timeline,
                reviewed,
                s.getCreatedAt(),
                s.getUpdatedAt()
        );
    }

    private Address loadAccessibleAddress(Long addressId, Long ownerCustomerId, Role actorRole) {
        Address address = addressRepository.findById(addressId)
                .filter(a -> a.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Address not found: " + addressId));

        if (actorRole == Role.CUSTOMER) {
            boolean ownsAddress = address.getUser().getUserId().equals(ownerCustomerId);
            boolean isHubWarehouse = address.getAddressType() == AddressType.WAREHOUSE
                    && (address.getUser().getRole() == Role.MANAGER || address.getUser().getRole() == Role.ADMIN);
            if (!ownsAddress && !isHubWarehouse) {
                throw new ForbiddenOperationException("Address does not belong to your account.");
            }
        }
        return address;
    }

    private void validateServiceAreaIfConfigured(String pickupPostal, String deliveryPostal) {
        if (serviceAreaRepository.count() == 0) {
            return;
        }
        serviceAreaRepository.findByPostalCode(pickupPostal.trim()).ifPresent(sa -> {
            if (!Boolean.TRUE.equals(sa.getIsActive())) {
                throw new BadRequestException("Pickup postal code " + pickupPostal + " is currently inactive.");
            }
        });
        serviceAreaRepository.findByPostalCode(deliveryPostal.trim()).ifPresent(sa -> {
            if (!Boolean.TRUE.equals(sa.getIsActive())) {
                throw new BadRequestException("Delivery postal code " + deliveryPostal + " is currently inactive.");
            }
        });
    }

    private void releaseAnyActiveAssignmentOnCancel(Long shipmentId) {
        assignmentRepository.findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                shipmentId, ACTIVE_ASSIGNMENT_STATUSES
        ).ifPresent(da -> {
            da.setAssignmentStatus(AssignmentStatus.CANCELLED);
            da.setCompletedAt(Instant.now());
            assignmentRepository.save(da);
        });
    }
}

