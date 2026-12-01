package com.logitrack.service;

import com.logitrack.dto.AnalyticsAndAiDtos.*;
import com.logitrack.dto.FleetAndOpsDtos.*;
import com.logitrack.dto.ShipmentDtos.*;
import com.logitrack.dto.SupportAndConfigDtos.*;
import com.logitrack.entity.*;
import com.logitrack.entity.enums.*;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.ConflictException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.TextStyle;
import java.util.*;

@Service
public class ManagerService {

    private static final Set<AssignmentStatus> ACTIVE_ASSIGNMENT_STATUSES =
            EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS);

    private final ShipmentRepository shipmentRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final DriverLocationRepository driverLocationRepository;
    private final VehicleRepository vehicleRepository;
    private final DriverAssignmentRepository assignmentRepository;
    private final DeliveryPredictionRepository predictionRepository;
    private final DispatchRecommendationRepository recommendationRepository;
    private final ComplaintRepository complaintRepository;
    private final UserRepository userRepository;
    private final PricingAndGeoService geoService;
    private final ShipmentLifecycleService shipmentLifecycleService;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;
    private final AdminService adminService;
    private final DomainMapper mapper;

    public ManagerService(
            ShipmentRepository shipmentRepository,
            DriverProfileRepository driverProfileRepository,
            DriverLocationRepository driverLocationRepository,
            VehicleRepository vehicleRepository,
            DriverAssignmentRepository assignmentRepository,
            DeliveryPredictionRepository predictionRepository,
            DispatchRecommendationRepository recommendationRepository,
            ComplaintRepository complaintRepository,
            UserRepository userRepository,
            PricingAndGeoService geoService,
            ShipmentLifecycleService shipmentLifecycleService,
            NotificationService notificationService,
            AuditLogService auditLogService,
            AdminService adminService,
            DomainMapper mapper
    ) {
        this.shipmentRepository = shipmentRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.driverLocationRepository = driverLocationRepository;
        this.vehicleRepository = vehicleRepository;
        this.assignmentRepository = assignmentRepository;
        this.predictionRepository = predictionRepository;
        this.recommendationRepository = recommendationRepository;
        this.complaintRepository = complaintRepository;
        this.userRepository = userRepository;
        this.geoService = geoService;
        this.shipmentLifecycleService = shipmentLifecycleService;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
        this.adminService = adminService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public ManagerDashboardDto getDashboard() {
        List<Shipment> all = shipmentRepository.findAll().stream()
                .filter(s -> s.getDeletedAt() == null)
                .toList();

        long total = all.size();
        long pending = all.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.CREATED
                || s.getShipmentStatus() == ShipmentStatus.PENDING).count();
        long verifiedUnassigned = all.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.VERIFIED).count();
        long assigned = all.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.DRIVER_ASSIGNED).count();
        long inTransit = all.stream().filter(s -> EnumSet.of(
                ShipmentStatus.PICKED_UP, ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY
        ).contains(s.getShipmentStatus())).count();
        long delivered = all.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERED).count();
        long failed = all.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERY_FAILED).count();

        // Fleet & Vehicle utilization metrics
        List<Vehicle> activeFleet = vehicleRepository.findAll().stream()
                .filter(v -> v.getDeletedAt() == null)
                .toList();
        long totalVehicles = activeFleet.size();
        long availableVehicles = activeFleet.stream()
                .filter(v -> v.getVehicleStatus() == VehicleStatus.AVAILABLE)
                .count();
        long inUseVehicles = activeFleet.stream()
                .filter(v -> v.getVehicleStatus() == VehicleStatus.IN_USE)
                .count();
        long operationalPool = activeFleet.stream()
                .filter(v -> v.getVehicleStatus() != VehicleStatus.MAINTENANCE)
                .count();
        double fleetUtilPct = operationalPool > 0
                ? Math.round((inUseVehicles * 1000.0) / operationalPool) / 10.0
                : 0.0;

        long availDrivers = driverProfileRepository.countByAvailability(DriverAvailability.AVAILABLE);
        long busyDrivers = driverProfileRepository.countByAvailability(DriverAvailability.BUSY);
        long offlineDrivers = driverProfileRepository.countByAvailability(DriverAvailability.OFFLINE);

        long openComplaints = complaintRepository.countByComplaintStatus(ComplaintStatus.OPEN)
                + complaintRepository.countByComplaintStatus(ComplaintStatus.IN_PROGRESS);
        long cancelReqs = shipmentRepository.findByCancellationRequestedTrueAndDeletedAtIsNullOrderByUpdatedAtDesc().size();
        long pendingRecs = recommendationRepository.countByRecommendationStatus(RecommendationStatus.PENDING);

        // Risk distribution & delayed count across active (non-closed) shipments
        long lowRisk = 0;
        long medRisk = 0;
        long highRisk = 0;
        long delayedCount = failed;
        Set<ShipmentStatus> closedStatuses = EnumSet.of(
                ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED, ShipmentStatus.RETURNED);

        for (Shipment s : all) {
            if (closedStatuses.contains(s.getShipmentStatus())) {
                continue;
            }
            DeliveryPrediction p = predictionRepository
                    .findFirstByShipment_ShipmentIdOrderByPredictionCreatedAtDesc(s.getShipmentId())
                    .orElse(null);
            RiskLevel level = (p != null && p.getRiskLevel() != null) ? p.getRiskLevel() : RiskLevel.LOW;
            if (level == RiskLevel.HIGH) {
                highRisk++;
            } else if (level == RiskLevel.MEDIUM) {
                medRisk++;
            } else {
                lowRisk++;
            }
            if (p != null && (Boolean.TRUE.equals(p.getDelayFlagged()) || level == RiskLevel.HIGH)) {
                if (s.getShipmentStatus() != ShipmentStatus.DELIVERY_FAILED) {
                    delayedCount++;
                }
            }
        }

        long activeRiskTotal = Math.max(1L, lowRisk + medRisk + highRisk);
        List<StatusSliceDto> riskDist = List.of(
                new StatusSliceDto("LOW", lowRisk, Math.round((lowRisk * 1000.0) / activeRiskTotal) / 10.0),
                new StatusSliceDto("MEDIUM", medRisk, Math.round((medRisk * 1000.0) / activeRiskTotal) / 10.0),
                new StatusSliceDto("HIGH", highRisk, Math.round((highRisk * 1000.0) / activeRiskTotal) / 10.0)
        );

        // Shipment status breakdown
        Map<String, Long> statusMap = new LinkedHashMap<>();
        statusMap.put("PENDING", pending + verifiedUnassigned);
        statusMap.put("IN_TRANSIT", assigned + inTransit);
        statusMap.put("DELIVERED", delivered);
        statusMap.put("DELAYED_OR_FAILED", failed);
        long statusDenom = Math.max(1L, total);
        List<StatusSliceDto> statusDist = statusMap.entrySet().stream()
                .map(e -> new StatusSliceDto(
                        e.getKey(),
                        e.getValue(),
                        Math.round((e.getValue() * 1000.0) / statusDenom) / 10.0
                ))
                .toList();

        List<DailyPerfPointDto> weekly = buildWeeklyPerformance(all);
        List<FleetMapMarkerDto> markers = getActiveDeliveriesMonitor();

        return new ManagerDashboardDto(
                total, pending, verifiedUnassigned, assigned, inTransit, delivered, failed, delayedCount,
                availDrivers, busyDrivers, offlineDrivers,
                availableVehicles, totalVehicles, fleetUtilPct,
                openComplaints, cancelReqs, pendingRecs,
                weekly, statusDist, riskDist, markers
        );
    }

    @Transactional
    public ShipmentDetailDto updateShipmentDetails(Long shipmentId, UpdateShipmentRequest req, Long managerId, Role role) {
        Shipment s = shipmentRepository.findById(shipmentId)
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + shipmentId));
        s.setRecipientName(req.recipientName().trim());
        s.setRecipientPhone(req.recipientPhone().trim());
        s.setPackageDescription(req.packageDescription().trim());
        s.setPackageCategory(req.packageCategory());
        s.setPriority(req.priority());
        if (req.expectedDeliveryDate() != null) {
            s.setExpectedDeliveryDate(req.expectedDeliveryDate());
        }
        shipmentRepository.save(s);
        return shipmentLifecycleService.getShipmentDetailAuthorized(shipmentId, managerId, role);
    }

    @Transactional
    public AssignmentDto assignDriverToShipment(AssignDriverRequest req, Long managerId, String ip) {
        Shipment shipment = shipmentRepository.findById(req.shipmentId())
                .filter(s -> s.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + req.shipmentId()));

        if (shipment.getShipmentStatus() != ShipmentStatus.VERIFIED
                && shipment.getShipmentStatus() != ShipmentStatus.PENDING) {
            throw new ConflictException("Shipment must be in PENDING or VERIFIED state before driver assignment (current: "
                    + shipment.getShipmentStatus() + ").");
        }

        if (assignmentRepository.existsByShipment_ShipmentIdAndAssignmentStatusIn(
                shipment.getShipmentId(), ACTIVE_ASSIGNMENT_STATUSES)) {
            throw new ConflictException("This shipment already has an active driver assignment.");
        }

        DriverProfile dp = driverProfileRepository.findById(req.driverId())
                .orElseThrow(() -> new ResourceNotFoundException("Driver profile not found: " + req.driverId()));

        if (!Boolean.TRUE.equals(dp.getUser().getIsActive())) {
            throw new BadRequestException("Cannot assign deactivated driver.");
        }
        if (dp.getVerificationStatus() != VerificationStatus.VERIFIED) {
            throw new BadRequestException("Driver compliance status is not VERIFIED.");
        }
        if (dp.getLicenseExpiry() != null && dp.getLicenseExpiry().isBefore(LocalDate.now(ZoneOffset.UTC))) {
            throw new BadRequestException("Driver's license has expired.");
        }

        Vehicle vehicle;
        if (req.vehicleId() != null) {
            vehicle = vehicleRepository.findById(req.vehicleId())
                    .filter(v -> v.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + req.vehicleId()));
        } else if (dp.getCurrentVehicle() != null) {
            vehicle = dp.getCurrentVehicle();
        } else {
            throw new BadRequestException("No vehicle specified or currently linked to the selected driver.");
        }

        if (vehicle.getCapacity().compareTo(shipment.getWeight()) < 0) {
            throw new BadRequestException(String.format(
                    "Vehicle %s capacity (%s kg) is insufficient for shipment weight (%s kg).",
                    vehicle.getRegistrationNumber(), vehicle.getCapacity(), shipment.getWeight()
            ));
        }

        User manager = userRepository.findById(managerId)
                .orElseThrow(() -> new ResourceNotFoundException("Manager not found."));

        if (shipment.getShipmentStatus() == ShipmentStatus.PENDING) {
            shipment.setShipmentStatus(ShipmentStatus.VERIFIED);
            shipmentLifecycleService.recordHistory(shipment, manager,
                    ShipmentStatus.PENDING.name(), ShipmentStatus.VERIFIED.name(),
                    "Verified during manager dispatch");
        }

        DriverAssignment assignment = new DriverAssignment();
        assignment.setShipment(shipment);
        assignment.setDriver(dp.getUser());
        assignment.setVehicle(vehicle);
        assignment.setAssignedBy(manager);
        assignment.setAssignmentStatus(AssignmentStatus.PENDING);
        DriverAssignment savedAssignment = assignmentRepository.save(assignment);

        if (vehicle.getVehicleStatus() == VehicleStatus.AVAILABLE) {
            vehicle.setVehicleStatus(VehicleStatus.IN_USE);
            vehicleRepository.save(vehicle);
        }

        ShipmentStatus prev = shipment.getShipmentStatus();
        shipment.setShipmentStatus(ShipmentStatus.DRIVER_ASSIGNED);
        shipmentRepository.save(shipment);

        shipmentLifecycleService.recordHistory(shipment, manager, prev.name(),
                ShipmentStatus.DRIVER_ASSIGNED.name(),
                "Assigned to driver " + dp.getUser().getFullName() + " (" + vehicle.getRegistrationNumber() + ")");

        notificationService.notifyUser(
                dp.getUser(),
                "New Delivery Assignment: " + shipment.getTrackingNumber(),
                "Pickup from " + shipment.getPickupAddress().getCity() + " -> "
                        + shipment.getDeliveryAddress().getCity() + ". Please accept or respond.",
                NotificationType.ASSIGNMENT,
                shipment.getTrackingNumber()
        );
        notificationService.notifyUser(
                shipment.getCustomer(),
                "Driver Assigned: " + shipment.getTrackingNumber(),
                "Driver " + dp.getUser().getFullName() + " has been assigned to your shipment.",
                NotificationType.SHIPMENT,
                shipment.getTrackingNumber()
        );

        auditLogService.record(managerId, "DRIVER_ASSIGNED", "DRIVER_ASSIGNMENT",
                String.valueOf(savedAssignment.getAssignmentId()),
                "Assigned " + shipment.getTrackingNumber() + " to driver " + dp.getUser().getEmail(), ip);

        return mapper.toAssignmentDto(savedAssignment);
    }

    @Transactional
    public AssignmentDto reassignDriver(Long assignmentId, AssignDriverRequest req, Long managerId, String ip) {
        DriverAssignment existing = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Assignment not found: " + assignmentId));

        Shipment shipment = existing.getShipment();
        if (EnumSet.of(ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED, ShipmentStatus.RETURNED)
                .contains(shipment.getShipmentStatus())) {
            throw new ConflictException("Cannot reassign a closed shipment (" + shipment.getShipmentStatus() + ").");
        }

        existing.setAssignmentStatus(AssignmentStatus.CANCELLED);
        existing.setCompletedAt(Instant.now());
        assignmentRepository.saveAndFlush(existing);

        User manager = userRepository.findById(managerId).orElseThrow();
        String prevStatus = shipment.getShipmentStatus().name();
        shipment.setShipmentStatus(ShipmentStatus.VERIFIED);
        shipmentRepository.saveAndFlush(shipment);
        shipmentLifecycleService.recordHistory(shipment, manager, prevStatus, ShipmentStatus.VERIFIED.name(),
                "Previous assignment cancelled by manager for reassignment");

        return assignDriverToShipment(new AssignDriverRequest(
                shipment.getShipmentId(), req.driverId(), req.vehicleId()), managerId, ip);
    }

    @Transactional(readOnly = true)
    public List<FleetMapMarkerDto> getActiveDeliveriesMonitor() {
        List<DriverAssignment> activeList = assignmentRepository.findByStatusesWithDetails(
                EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS));

        List<FleetMapMarkerDto> markers = new ArrayList<>();
        for (DriverAssignment da : activeList) {
            Shipment s = da.getShipment();
            Long drvId = da.getDriver().getUserId();
            DriverProfile dp = driverProfileRepository.findById(drvId).orElse(null);
            DriverLocation latestLoc = driverLocationRepository
                    .findFirstByDriver_UserIdOrderByRecordedAtDesc(drvId)
                    .orElse(null);
            DeliveryPrediction pred = predictionRepository
                    .findFirstByShipment_ShipmentIdOrderByPredictionCreatedAtDesc(s.getShipmentId())
                    .orElse(null);

            BigDecimal drvLat = dp != null && dp.getCurrentLatitude() != null
                    ? dp.getCurrentLatitude()
                    : s.getPickupAddress().getLatitude();
            BigDecimal drvLng = dp != null && dp.getCurrentLongitude() != null
                    ? dp.getCurrentLongitude()
                    : s.getPickupAddress().getLongitude();

            BigDecimal remKm = geoService.calculateRoadDistanceKm(
                    drvLat, drvLng,
                    s.getDeliveryAddress().getLatitude(), s.getDeliveryAddress().getLongitude()
            );

            Instant startRef = da.getAcceptedAt() != null ? da.getAcceptedAt() : da.getAssignedAt();
            int elapsedMins = startRef != null
                    ? (int) Math.max(1L, Duration.between(startRef, Instant.now()).toMinutes())
                    : 5;

            BigDecimal speed = (latestLoc != null && latestLoc.getSpeedKmh() != null)
                    ? latestLoc.getSpeedKmh()
                    : new BigDecimal("26.00");
            TelemetrySource telSource = latestLoc != null && latestLoc.getTelemetrySource() != null
                    ? latestLoc.getTelemetrySource()
                    : TelemetrySource.SIMULATED_GPS;

            int etaMins = pred != null ? pred.getPredictedDuration() : 45;
            LocalDateTime estArr = pred != null && pred.getPredictedArrival() != null
                    ? pred.getPredictedArrival()
                    : s.getExpectedDeliveryDate();
            BigDecimal rScore = pred != null && pred.getRiskScore() != null
                    ? pred.getRiskScore()
                    : new BigDecimal("0.1500");
            RiskLevel rLevel = pred != null && pred.getRiskLevel() != null
                    ? pred.getRiskLevel()
                    : RiskLevel.LOW;
            boolean flagged = pred != null && (Boolean.TRUE.equals(pred.getDelayFlagged()) || rLevel == RiskLevel.HIGH);

            markers.add(new FleetMapMarkerDto(
                    s.getShipmentId(),
                    drvId,
                    da.getDriver().getFullName(),
                    da.getDriver().getPhone(),
                    da.getVehicle().getRegistrationNumber(),
                    s.getTrackingNumber(),
                    s.getShipmentStatus(),
                    drvLat,
                    drvLng,
                    s.getPickupAddress().getLatitude(),
                    s.getPickupAddress().getLongitude(),
                    s.getPickupAddress().getAddressLine() + ", " + s.getPickupAddress().getCity(),
                    s.getDeliveryAddress().getLatitude(),
                    s.getDeliveryAddress().getLongitude(),
                    s.getDeliveryAddress().getAddressLine() + ", " + s.getDeliveryAddress().getCity(),
                    s.getDistanceKm(),
                    remKm,
                    elapsedMins,
                    speed,
                    telSource,
                    etaMins,
                    estArr,
                    rScore,
                    rLevel,
                    flagged
            ));
        }
        return markers;
    }

    @Transactional
    public ComplaintDto respondToComplaint(Long complaintId, ComplaintResolveRequest req) {
        Complaint c = complaintRepository.findById(complaintId)
                .orElseThrow(() -> new ResourceNotFoundException("Complaint not found: " + complaintId));
        c.setComplaintStatus(req.complaintStatus());
        c.setResolution(req.resolution().trim());
        Complaint saved = complaintRepository.save(c);

        notificationService.notifyUser(
                c.getCustomer(),
                "Support Ticket Updated (#" + saved.getComplaintId() + ")",
                "Status: " + saved.getComplaintStatus() + " — " + saved.getResolution(),
                NotificationType.SUPPORT,
                c.getShipment().getTrackingNumber()
        );
        return mapper.toComplaintDto(saved);
    }

    @Transactional(readOnly = true)
    public ReportSummaryDto getOperationalReport(String period) {
        return adminService.generateReport(period);
    }

    @Transactional(readOnly = true)
    public List<DriverDetailDto> listFleetDrivers() {
        return adminService.listDrivers();
    }

    @Transactional(readOnly = true)
    public PageResponse<ShipmentSummaryDto> searchShipments(ShipmentStatus status, String search, Pageable pageable) {
        Page<Shipment> page = shipmentRepository.searchShipments(status, search, pageable);
        return mapper.toPageResponse(page, s ->
                mapper.toShipmentSummaryDto(s, shipmentLifecycleService.resolveAssignedDriverName(s.getShipmentId())));
    }

    private List<DailyPerfPointDto> buildWeeklyPerformance(List<Shipment> shipments) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        List<DailyPerfPointDto> result = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            long deliv = shipments.stream()
                    .filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERED
                            && s.getUpdatedAt().atZone(ZoneOffset.UTC).toLocalDate().equals(d))
                    .count();
            long fail = shipments.stream()
                    .filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERY_FAILED
                            && s.getUpdatedAt().atZone(ZoneOffset.UTC).toLocalDate().equals(d))
                    .count();
            String label = d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH);
            result.add(new DailyPerfPointDto(label, deliv, fail));
        }
        return result;
    }
}
