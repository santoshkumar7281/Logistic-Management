package com.logitrack.service;

import com.logitrack.dto.AnalyticsAndAiDtos.*;
import com.logitrack.dto.FleetAndOpsDtos.*;
import com.logitrack.dto.ShipmentDtos.DeliveryProofDto;
import com.logitrack.dto.ShipmentDtos.ShipmentDetailDto;
import com.logitrack.dto.SupportAndConfigDtos.ReviewDto;
import com.logitrack.entity.*;
import com.logitrack.entity.enums.*;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.ConflictException;
import com.logitrack.exception.ForbiddenOperationException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;

@Service
public class DriverService {

    private static final Set<AssignmentStatus> ACTIVE_ASSIGNMENT_STATUSES =
            EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS);

    private final DriverProfileRepository driverProfileRepository;
    private final DriverAssignmentRepository assignmentRepository;
    private final DriverLocationRepository locationRepository;
    private final ShipmentRepository shipmentRepository;
    private final DeliveryProofRepository proofRepository;
    private final DeliveryPredictionRepository predictionRepository;
    private final PaymentRepository paymentRepository;
    private final RoutePlanRepository routePlanRepository;
    private final RouteStopRepository routeStopRepository;
    private final ReviewRepository reviewRepository;
    private final UserRepository userRepository;
    private final ShipmentLifecycleService shipmentLifecycleService;
    private final PricingAndGeoService geoService;
    private final AiGatewayService aiGatewayService;
    private final DispatchRecommendationService dispatchRecommendationService;
    private final OtpTokenService otpTokenService;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;
    private final RealtimeEventPublisher realtimePublisher;
    private final AuditLogService auditLogService;
    private final DomainMapper mapper;

    public DriverService(
            DriverProfileRepository driverProfileRepository,
            DriverAssignmentRepository assignmentRepository,
            DriverLocationRepository locationRepository,
            ShipmentRepository shipmentRepository,
            DeliveryProofRepository proofRepository,
            DeliveryPredictionRepository predictionRepository,
            PaymentRepository paymentRepository,
            RoutePlanRepository routePlanRepository,
            RouteStopRepository routeStopRepository,
            ReviewRepository reviewRepository,
            UserRepository userRepository,
            ShipmentLifecycleService shipmentLifecycleService,
            PricingAndGeoService geoService,
            AiGatewayService aiGatewayService,
            DispatchRecommendationService dispatchRecommendationService,
            OtpTokenService otpTokenService,
            FileStorageService fileStorageService,
            NotificationService notificationService,
            RealtimeEventPublisher realtimePublisher,
            AuditLogService auditLogService,
            DomainMapper mapper
    ) {
        this.driverProfileRepository = driverProfileRepository;
        this.assignmentRepository = assignmentRepository;
        this.locationRepository = locationRepository;
        this.shipmentRepository = shipmentRepository;
        this.proofRepository = proofRepository;
        this.predictionRepository = predictionRepository;
        this.paymentRepository = paymentRepository;
        this.routePlanRepository = routePlanRepository;
        this.routeStopRepository = routeStopRepository;
        this.reviewRepository = reviewRepository;
        this.userRepository = userRepository;
        this.shipmentLifecycleService = shipmentLifecycleService;
        this.geoService = geoService;
        this.aiGatewayService = aiGatewayService;
        this.dispatchRecommendationService = dispatchRecommendationService;
        this.otpTokenService = otpTokenService;
        this.fileStorageService = fileStorageService;
        this.notificationService = notificationService;
        this.realtimePublisher = realtimePublisher;
        this.auditLogService = auditLogService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public DriverDashboardDto getDashboard(Long driverId) {
        DriverProfile dp = getOrThrowProfile(driverId);
        List<DriverAssignment> allTasks = assignmentRepository.findByDriver_UserIdOrderByAssignedAtDesc(driverId);

        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        long todaysAssigned = allTasks.stream()
                .filter(a -> ACTIVE_ASSIGNMENT_STATUSES.contains(a.getAssignmentStatus())
                        || a.getAssignedAt().atZone(ZoneOffset.UTC).toLocalDate().equals(today))
                .count();
        long pendingPickups = allTasks.stream()
                .filter(a -> EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED).contains(a.getAssignmentStatus())
                        && a.getShipment().getShipmentStatus() == ShipmentStatus.DRIVER_ASSIGNED)
                .count();
        long activeDeliveries = allTasks.stream()
                .filter(a -> ACTIVE_ASSIGNMENT_STATUSES.contains(a.getAssignmentStatus())
                        && EnumSet.of(ShipmentStatus.PICKED_UP, ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY)
                        .contains(a.getShipment().getShipmentStatus()))
                .count();
        long completed = allTasks.stream()
                .filter(a -> a.getShipment().getShipmentStatus() == ShipmentStatus.DELIVERED)
                .count();
        long failed = allTasks.stream()
                .filter(a -> a.getShipment().getShipmentStatus() == ShipmentStatus.DELIVERY_FAILED)
                .count();

        List<AssignmentDto> activeTasks = allTasks.stream()
                .filter(a -> ACTIVE_ASSIGNMENT_STATUSES.contains(a.getAssignmentStatus()))
                .map(mapper::toAssignmentDto)
                .toList();

        RoutePlanDto activeRoute = routePlanRepository
                .findFirstByDriver_UserIdAndRouteStatusOrderByCreatedAtDesc(driverId, RouteStatus.ACTIVE)
                .map(rp -> mapper.toRoutePlanDto(rp, routeStopRepository.findByRoutePlan_RouteIdOrderByStopSequenceAsc(rp.getRouteId())))
                .orElse(null);

        return new DriverDashboardDto(
                driverId,
                dp.getUser().getFullName(),
                dp.getIsOnline(),
                dp.getAvailability().name(),
                dp.getRating(),
                todaysAssigned,
                pendingPickups,
                activeDeliveries,
                completed,
                failed,
                mapper.toVehicleDto(dp.getCurrentVehicle()),
                activeTasks,
                activeRoute
        );
    }

    @Transactional(readOnly = true)
    public DriverDetailDto getDriverProfile(Long driverId) {
        DriverProfile dp = getOrThrowProfile(driverId);
        long active = assignmentRepository.countByDriver_UserIdAndAssignmentStatusIn(driverId, ACTIVE_ASSIGNMENT_STATUSES);
        return mapper.toDriverDetailDto(dp, active);
    }

    @Transactional
    public DriverDetailDto updateAvailability(Long driverId, DriverAvailabilityPatchRequest req) {
        DriverProfile dp = getOrThrowProfile(driverId);
        boolean online = Boolean.TRUE.equals(req.isOnline());
        dp.setIsOnline(online);

        if (!online) {
            dp.setAvailability(DriverAvailability.OFFLINE);
        } else if (req.availability() != null && req.availability() != DriverAvailability.OFFLINE) {
            dp.setAvailability(req.availability());
        } else {
            long inProgress = assignmentRepository.countByDriver_UserIdAndAssignmentStatusIn(
                    driverId, EnumSet.of(AssignmentStatus.IN_PROGRESS));
            dp.setAvailability(inProgress > 0 ? DriverAvailability.BUSY : DriverAvailability.AVAILABLE);
        }
        DriverProfile saved = driverProfileRepository.save(dp);
        long activeCount = assignmentRepository.countByDriver_UserIdAndAssignmentStatusIn(driverId, ACTIVE_ASSIGNMENT_STATUSES);
        return mapper.toDriverDetailDto(saved, activeCount);
    }

    @Transactional(readOnly = true)
    public List<AssignmentDto> getAssignments(Long driverId, boolean activeOnly) {
        List<DriverAssignment> list = activeOnly
                ? assignmentRepository.findByDriver_UserIdAndAssignmentStatusInOrderByAssignedAtDesc(driverId, ACTIVE_ASSIGNMENT_STATUSES)
                : assignmentRepository.findByDriver_UserIdOrderByAssignedAtDesc(driverId);
        return list.stream().map(mapper::toAssignmentDto).toList();
    }

    @Transactional
    public AssignmentDto acceptAssignment(Long assignmentId, Long driverId, String ip) {
        DriverAssignment da = getOwnedAssignment(assignmentId, driverId);
        if (da.getAssignmentStatus() != AssignmentStatus.PENDING) {
            throw new ConflictException("Only PENDING assignments can be accepted (current: " + da.getAssignmentStatus() + ").");
        }
        da.setAssignmentStatus(AssignmentStatus.ACCEPTED);
        da.setAcceptedAt(Instant.now());
        DriverAssignment saved = assignmentRepository.save(da);

        DriverProfile dp = getOrThrowProfile(driverId);
        dp.setIsOnline(true);
        dp.setAvailability(DriverAvailability.BUSY);
        driverProfileRepository.save(dp);

        auditLogService.record(driverId, "ASSIGNMENT_ACCEPTED", "DRIVER_ASSIGNMENT",
                String.valueOf(assignmentId), "Driver accepted assignment for " + da.getShipment().getTrackingNumber(), ip);
        return mapper.toAssignmentDto(saved);
    }

    @Transactional
    public AssignmentDto rejectAssignment(Long assignmentId, String reason, Long driverId, String ip) {
        DriverAssignment da = getOwnedAssignment(assignmentId, driverId);
        if (da.getAssignmentStatus() != AssignmentStatus.PENDING
                && da.getAssignmentStatus() != AssignmentStatus.ACCEPTED) {
            throw new ConflictException("Assignment cannot be rejected once parcel pickup has begun.");
        }

        Shipment s = da.getShipment();
        if (s.getShipmentStatus() != ShipmentStatus.DRIVER_ASSIGNED) {
            throw new ConflictException("Shipment is no longer in DRIVER_ASSIGNED state.");
        }

        da.setAssignmentStatus(AssignmentStatus.REJECTED);
        da.setRejectionReason(reason.trim());
        da.setCompletedAt(Instant.now());
        DriverAssignment saved = assignmentRepository.saveAndFlush(da);

        User driverUser = userRepository.findById(driverId).orElseThrow();
        s.setShipmentStatus(ShipmentStatus.VERIFIED);
        shipmentRepository.save(s);
        shipmentLifecycleService.recordHistory(s, driverUser,
                ShipmentStatus.DRIVER_ASSIGNED.name(), ShipmentStatus.VERIFIED.name(),
                "Driver rejected assignment: " + reason.trim());

        notificationService.notifyAllByRole(
                Role.MANAGER,
                "Assignment Rejected: " + s.getTrackingNumber(),
                "Driver " + driverUser.getFullName() + " rejected assignment (" + reason.trim() + "). Reassignment required.",
                NotificationType.ASSIGNMENT,
                s.getTrackingNumber()
        );

        auditLogService.record(driverId, "ASSIGNMENT_REJECTED", "DRIVER_ASSIGNMENT",
                String.valueOf(assignmentId), "Driver rejected " + s.getTrackingNumber() + ": " + reason.trim(), ip);

        return mapper.toAssignmentDto(saved);
    }

    @Transactional
    public Map<String, Object> recordLiveLocation(Long driverId, LocationUpdateRequest req) {
        DriverProfile dp = getOrThrowProfile(driverId);
        if (!Boolean.TRUE.equals(dp.getIsOnline())) {
            throw new ConflictException("Enable On-Duty / Online mode before streaming GPS coordinates.");
        }

        TelemetrySource source = req.telemetrySource() != null ? req.telemetrySource() : TelemetrySource.REAL_GPS;

        DriverLocation loc = new DriverLocation();
        loc.setDriver(dp.getUser());
        loc.setLatitude(req.latitude());
        loc.setLongitude(req.longitude());
        loc.setSpeedKmh(req.speedKmh());
        loc.setHeading(req.heading());
        loc.setTelemetrySource(source);
        DriverLocation savedLoc = locationRepository.save(loc);

        dp.setCurrentLatitude(req.latitude());
        dp.setCurrentLongitude(req.longitude());
        dp.setLocationUpdatedAt(savedLoc.getRecordedAt());
        driverProfileRepository.save(dp);

        // Broadcast to Manager Fleet Map
        Map<String, Object> fleetEvent = new HashMap<>();
        fleetEvent.put("driverId", driverId);
        fleetEvent.put("driverName", dp.getUser().getFullName());
        fleetEvent.put("latitude", req.latitude());
        fleetEvent.put("longitude", req.longitude());
        fleetEvent.put("speedKmh", req.speedKmh());
        fleetEvent.put("telemetrySource", source.name());
        fleetEvent.put("recordedAt", savedLoc.getRecordedAt().toString());
        realtimePublisher.publishFleetLocation(fleetEvent);

        // Evaluate active transit shipments for live tracking push + AI delay detection
        List<DriverAssignment> activeShipments = assignmentRepository
                .findByDriver_UserIdAndAssignmentStatusInOrderByAssignedAtDesc(
                        driverId, EnumSet.of(AssignmentStatus.IN_PROGRESS));

        int delayAlertsTriggered = 0;
        for (DriverAssignment da : activeShipments) {
            Shipment s = da.getShipment();
            if (!EnumSet.of(ShipmentStatus.PICKED_UP, ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY)
                    .contains(s.getShipmentStatus())) {
                continue;
            }

            BigDecimal remainingKm = geoService.calculateRoadDistanceKm(
                    req.latitude(), req.longitude(),
                    s.getDeliveryAddress().getLatitude(), s.getDeliveryAddress().getLongitude()
            );

            Map<String, Object> trackingWs = new HashMap<>();
            trackingWs.put("event", "DRIVER_LOCATION");
            trackingWs.put("trackingNumber", s.getTrackingNumber());
            trackingWs.put("driverName", dp.getUser().getFullName());
            trackingWs.put("latitude", req.latitude());
            trackingWs.put("longitude", req.longitude());
            trackingWs.put("remainingDistanceKm", remainingKm);
            trackingWs.put("timestamp", savedLoc.getRecordedAt().toString());
            realtimePublisher.publishTrackingUpdate(s.getTrackingNumber(), trackingWs);

            Optional<DeliveryPrediction> optPred = predictionRepository
                    .findFirstByShipment_ShipmentIdOrderByPredictionCreatedAtDesc(s.getShipmentId());
            if (optPred.isPresent()) {
                DeliveryPrediction pred = optPred.get();
                int elapsedMins = (int) Math.max(1, Duration.between(
                        da.getAcceptedAt() != null ? da.getAcceptedAt() : da.getAssignedAt(),
                        Instant.now()
                ).toMinutes());

                AiDetectDelayResponse delayCheck = aiGatewayService.detectDelay(new AiDetectDelayRequest(
                        s.getShipmentId(),
                        s.getTrackingNumber(),
                        s.getDistanceKm().doubleValue(),
                        remainingKm.doubleValue(),
                        elapsedMins,
                        pred.getPredictedDuration(),
                        req.speedKmh() != null ? req.speedKmh().doubleValue() : null
                ));

                if (delayCheck.delayed()) {
                    pred.setRiskLevel(RiskLevel.HIGH);
                    pred.setRiskScore(new BigDecimal("0.8200"));
                    pred.setPredictedDelayMinutes(delayCheck.projectedDelayMinutes());
                    pred.setRiskFactors(delayCheck.reason());
                    if (!Boolean.TRUE.equals(pred.getDelayFlagged())) {
                        pred.setDelayFlagged(true);
                        predictionRepository.save(pred);
                        delayAlertsTriggered++;

                        dispatchRecommendationService.createHighRiskCorrectiveIfNeeded(s, pred);

                        notificationService.notifyUser(
                                s.getCustomer(),
                                "Delay Alert: " + s.getTrackingNumber(),
                                delayCheck.reason(),
                                NotificationType.DELAY,
                                s.getTrackingNumber()
                        );
                        notificationService.notifyAllByRole(
                                Role.MANAGER,
                                "SLA Delay Detected: " + s.getTrackingNumber(),
                                "Driver " + dp.getUser().getFullName() + " — " + delayCheck.reason(),
                                NotificationType.DELAY,
                                s.getTrackingNumber()
                        );
                        realtimePublisher.publishManagerAlert(Map.of(
                                "type", "DELAY_DETECTED",
                                "trackingNumber", s.getTrackingNumber(),
                                "driverName", dp.getUser().getFullName(),
                                "delayMinutes", delayCheck.projectedDelayMinutes(),
                                "reason", delayCheck.reason()
                        ));
                    } else {
                        predictionRepository.save(pred);
                    }
                }
            }
        }

        return Map.of(
                "locationId", savedLoc.getLocationId(),
                "latitude", savedLoc.getLatitude(),
                "longitude", savedLoc.getLongitude(),
                "telemetrySource", source.name(),
                "recordedAt", savedLoc.getRecordedAt().toString(),
                "activeShipmentsBroadcast", activeShipments.size(),
                "delayAlertsTriggered", delayAlertsTriggered
        );
    }

    @Transactional
    public Map<String, Object> simulateRouteStep(Long driverId, SimulateGpsStepRequest req) {
        DriverProfile dp = getOrThrowProfile(driverId);
        if (!Boolean.TRUE.equals(dp.getIsOnline())) {
            throw new ConflictException("Switch On-Duty / Online before running simulated GPS route steps.");
        }

        List<DriverAssignment> activeTasks = assignmentRepository
                .findByDriver_UserIdAndAssignmentStatusInOrderByAssignedAtDesc(driverId, ACTIVE_ASSIGNMENT_STATUSES);

        DriverAssignment target = null;
        if (req != null && req.shipmentId() != null) {
            target = activeTasks.stream()
                    .filter(a -> Objects.equals(a.getShipment().getShipmentId(), req.shipmentId()))
                    .findFirst()
                    .orElse(null);
        }
        if (target == null && !activeTasks.isEmpty()) {
            target = activeTasks.get(0);
        }

        BigDecimal nextLat;
        BigDecimal nextLng;
        if (target != null) {
            Shipment s = target.getShipment();
            double curLat = dp.getCurrentLatitude() != null
                    ? dp.getCurrentLatitude().doubleValue()
                    : s.getPickupAddress().getLatitude().doubleValue();
            double curLng = dp.getCurrentLongitude() != null
                    ? dp.getCurrentLongitude().doubleValue()
                    : s.getPickupAddress().getLongitude().doubleValue();
            double dstLat = s.getDeliveryAddress().getLatitude().doubleValue();
            double dstLng = s.getDeliveryAddress().getLongitude().doubleValue();

            // Advance 28% closer toward destination each simulated step
            double stepFraction = 0.28;
            double steppedLat = curLat + (dstLat - curLat) * stepFraction;
            double steppedLng = curLng + (dstLng - curLng) * stepFraction;
            nextLat = BigDecimal.valueOf(steppedLat).setScale(6, java.math.RoundingMode.HALF_UP);
            nextLng = BigDecimal.valueOf(steppedLng).setScale(6, java.math.RoundingMode.HALF_UP);
        } else {
            double curLat = dp.getCurrentLatitude() != null ? dp.getCurrentLatitude().doubleValue() : 28.5965;
            double curLng = dp.getCurrentLongitude() != null ? dp.getCurrentLongitude().doubleValue() : 77.3452;
            nextLat = BigDecimal.valueOf(curLat + 0.0035).setScale(6, java.math.RoundingMode.HALF_UP);
            nextLng = BigDecimal.valueOf(curLng - 0.0030).setScale(6, java.math.RoundingMode.HALF_UP);
        }

        boolean slowTraffic = req != null && "CONGESTED".equalsIgnoreCase(req.speedProfile());
        BigDecimal simSpeed = slowTraffic ? new BigDecimal("8.50") : new BigDecimal("31.50");

        return recordLiveLocation(driverId, new LocationUpdateRequest(
                nextLat, nextLng, simSpeed, new BigDecimal("195.0"), TelemetrySource.SIMULATED_GPS
        ));
    }

    @Transactional
    public ShipmentDetailDto submitDeliveryProof(
            Long driverId,
            Long shipmentId,
            String otp,
            String recipientName,
            String deliveryNotes,
            boolean failed,
            String failureReason,
            MultipartFile proofImage,
            String ip
    ) {
        Shipment shipment = shipmentRepository.findById(shipmentId)
                .filter(s -> s.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + shipmentId));

        DriverAssignment active = assignmentRepository
                .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                        shipmentId, EnumSet.of(AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS))
                .orElseThrow(() -> new ForbiddenOperationException("No active assignment found for this shipment."));

        if (!active.getDriver().getUserId().equals(driverId)) {
            throw new ForbiddenOperationException("You can only submit delivery proof for shipments assigned to you.");
        }

        if (shipment.getShipmentStatus() != ShipmentStatus.OUT_FOR_DELIVERY) {
            throw new ConflictException("Shipment must be in OUT_FOR_DELIVERY status before recording final proof (current: "
                    + shipment.getShipmentStatus() + ").");
        }

        User driverUser = userRepository.findById(driverId).orElseThrow();
        String storedImageUrl = null;
        if (proofImage != null && !proofImage.isEmpty()) {
            storedImageUrl = fileStorageService.storeValidatedImage(proofImage, "proofs");
        }

        DeliveryProof proof = proofRepository.findByShipment_ShipmentId(shipmentId)
                .orElseGet(DeliveryProof::new);
        proof.setShipment(shipment);
        proof.setDriver(driverUser);
        proof.setProofImageUrl(storedImageUrl);
        proof.setDeliveryNotes(deliveryNotes != null ? deliveryNotes.trim() : null);
        proof.setDeliveredAt(Instant.now());

        if (!failed) {
            if (otp == null || !otp.trim().matches("\\d{6}")) {
                throw new BadRequestException("A valid 6-digit Customer Delivery OTP is required to confirm delivery.");
            }
            if (recipientName == null || recipientName.isBlank()) {
                throw new BadRequestException("Recipient name is required to complete delivery.");
            }
            otpTokenService.verifyAndConsumeDeliveryOtp(shipment, otp.trim());

            proof.setRecipientName(recipientName.trim());
            proof.setOtpVerified(true);
            proof.setFailureReason(null);
            proofRepository.save(proof);

            // Update shipment status -> DELIVERED
            shipment.setShipmentStatus(ShipmentStatus.DELIVERED);
            if (shipment.getPaymentStatus() == ShipmentPaymentStatus.PENDING) {
                shipment.setPaymentStatus(ShipmentPaymentStatus.PAID);
                paymentRepository.findByShipment_ShipmentIdOrderByPaymentDateDesc(shipmentId).forEach(p -> {
                    p.setPaymentStatus(TransactionStatus.COMPLETED);
                    p.setPaymentDate(Instant.now());
                    paymentRepository.save(p);
                });
            }
            shipmentRepository.save(shipment);
            shipmentLifecycleService.recordHistory(shipment, driverUser,
                    ShipmentStatus.OUT_FOR_DELIVERY.name(), ShipmentStatus.DELIVERED.name(),
                    "Delivered to " + recipientName.trim() + " (OTP verified)");

            // Complete assignment & route stop
            active.setAssignmentStatus(AssignmentStatus.COMPLETED);
            active.setCompletedAt(Instant.now());
            assignmentRepository.save(active);
            shipmentLifecycleService.updateRouteStopArrival(shipmentId, StopType.DELIVERY, StopStatus.COMPLETED);

            // Populate actualDuration for ML evaluation
            predictionRepository.findFirstByShipment_ShipmentIdOrderByPredictionCreatedAtDesc(shipmentId)
                    .ifPresent(pred -> {
                        Instant startRef = active.getAcceptedAt() != null ? active.getAcceptedAt() : active.getAssignedAt();
                        int actualMins = (int) Math.max(5, Duration.between(startRef, Instant.now()).toMinutes());
                        pred.setActualDuration(actualMins);
                        predictionRepository.save(pred);
                    });

            DriverProfile dp = getOrThrowProfile(driverId);
            dp.setTotalDeliveries(dp.getTotalDeliveries() + 1);
            refreshDriverAvailabilityAfterTaskClosure(dp, driverId);

            notificationService.notifyUser(
                    shipment.getCustomer(),
                    "Delivered: " + shipment.getTrackingNumber(),
                    "Parcel handed over to " + recipientName.trim() + ". Rate your delivery experience anytime!",
                    NotificationType.SHIPMENT,
                    shipment.getTrackingNumber()
            );
            realtimePublisher.publishTrackingUpdate(shipment.getTrackingNumber(), Map.of(
                    "event", "STATUS_UPDATED",
                    "trackingNumber", shipment.getTrackingNumber(),
                    "newStatus", "DELIVERED",
                    "recipientName", recipientName.trim(),
                    "timestamp", Instant.now().toString()
            ));

            auditLogService.record(driverId, "SHIPMENT_DELIVERED", "SHIPMENT", shipment.getTrackingNumber(),
                    "Completed OTP-verified delivery for " + shipment.getTrackingNumber(), ip);

            realtimePublisher.publishTrackingUpdate(shipment.getTrackingNumber(), Map.of(
                    "event", "TRACKING_STOPPED",
                    "trackingNumber", shipment.getTrackingNumber(),
                    "newStatus", ShipmentStatus.DELIVERED.name(),
                    "liveTrackingActive", false,
                    "timestamp", Instant.now().toString()
            ));
        } else {
            if (failureReason == null || failureReason.isBlank()) {
                throw new BadRequestException("Failure reason is required when reporting a failed delivery attempt.");
            }
            proof.setOtpVerified(false);
            proof.setFailureReason(failureReason.trim());
            proofRepository.save(proof);

            shipment.setShipmentStatus(ShipmentStatus.DELIVERY_FAILED);
            shipmentRepository.save(shipment);
            shipmentLifecycleService.recordHistory(shipment, driverUser,
                    ShipmentStatus.OUT_FOR_DELIVERY.name(), ShipmentStatus.DELIVERY_FAILED.name(),
                    "Delivery attempt failed: " + failureReason.trim());

            active.setAssignmentStatus(AssignmentStatus.COMPLETED);
            active.setCompletedAt(Instant.now());
            assignmentRepository.save(active);
            shipmentLifecycleService.updateRouteStopArrival(shipmentId, StopType.DELIVERY, StopStatus.FAILED);

            DriverProfile dp = getOrThrowProfile(driverId);
            refreshDriverAvailabilityAfterTaskClosure(dp, driverId);

            notificationService.notifyUser(
                    shipment.getCustomer(),
                    "Delivery Attempt Unsuccessful: " + shipment.getTrackingNumber(),
                    "Reason: " + failureReason.trim() + ". Our operations team will arrange next steps.",
                    NotificationType.SHIPMENT,
                    shipment.getTrackingNumber()
            );
            notificationService.notifyAllByRole(
                    Role.MANAGER,
                    "Failed Delivery: " + shipment.getTrackingNumber(),
                    "Driver " + driverUser.getFullName() + " logged failure: " + failureReason.trim(),
                    NotificationType.SHIPMENT,
                    shipment.getTrackingNumber()
            );

            auditLogService.record(driverId, "DELIVERY_FAILED", "SHIPMENT", shipment.getTrackingNumber(),
                    "Recorded failed delivery: " + failureReason.trim(), ip);

            realtimePublisher.publishTrackingUpdate(shipment.getTrackingNumber(), Map.of(
                    "event", "TRACKING_STOPPED",
                    "trackingNumber", shipment.getTrackingNumber(),
                    "newStatus", ShipmentStatus.DELIVERY_FAILED.name(),
                    "liveTrackingActive", false,
                    "timestamp", Instant.now().toString()
            ));
        }

        return shipmentLifecycleService.getShipmentDetailAuthorized(shipmentId, driverId, Role.DRIVER);
    }

    @Transactional(readOnly = true)
    public DriverHistoryDto getHistory(Long driverId) {
        DriverProfile dp = getOrThrowProfile(driverId);
        List<AssignmentDto> past = assignmentRepository.findByDriver_UserIdOrderByAssignedAtDesc(driverId).stream()
                .map(mapper::toAssignmentDto)
                .toList();
        long comp = past.stream().filter(a -> a.shipmentStatus() == ShipmentStatus.DELIVERED).count();
        long fail = past.stream().filter(a -> a.shipmentStatus() == ShipmentStatus.DELIVERY_FAILED).count();
        double rate = (comp + fail) > 0 ? (comp * 100.0) / (comp + fail) : 100.0;
        List<ReviewDto> reviews = reviewRepository.findByDriver_UserIdOrderByCreatedAtDesc(driverId).stream()
                .map(mapper::toReviewDto).toList();
        return new DriverHistoryDto(comp, fail, dp.getRating(), Math.round(rate * 10.0) / 10.0, past, reviews);
    }

    private DriverProfile getOrThrowProfile(Long driverId) {
        return driverProfileRepository.findById(driverId)
                .orElseThrow(() -> new ResourceNotFoundException("Driver profile not found for ID: " + driverId));
    }

    private DriverAssignment getOwnedAssignment(Long assignmentId, Long driverId) {
        DriverAssignment da = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Assignment not found: " + assignmentId));
        if (!da.getDriver().getUserId().equals(driverId)) {
            throw new ForbiddenOperationException("Assignment belongs to another driver.");
        }
        return da;
    }

    private void refreshDriverAvailabilityAfterTaskClosure(DriverProfile dp, Long driverId) {
        long remaining = assignmentRepository.countByDriver_UserIdAndAssignmentStatusIn(
                driverId, ACTIVE_ASSIGNMENT_STATUSES);
        if (Boolean.TRUE.equals(dp.getIsOnline()) && remaining == 0) {
            dp.setAvailability(DriverAvailability.AVAILABLE);
        }
        driverProfileRepository.save(dp);
    }
}

