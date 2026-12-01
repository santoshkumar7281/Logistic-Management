package com.logitrack.service;

import com.logitrack.dto.AnalyticsAndAiDtos.AiRecommendDriverResponse;
import com.logitrack.dto.AnalyticsAndAiDtos.DriverRecommendationDto;
import com.logitrack.dto.FleetAndOpsDtos.AssignDriverRequest;
import com.logitrack.dto.FleetAndOpsDtos.DispatchRecommendationDto;
import com.logitrack.dto.FleetAndOpsDtos.RouteOptimizeRequest;
import com.logitrack.entity.*;
import com.logitrack.entity.enums.*;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.ConflictException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;

/**
 * Generates explainable AI dispatch and high-risk corrective recommendations
 * (ASSIGN_DRIVER, REASSIGN_DRIVER, SWITCH_VEHICLE, OPTIMIZE_ROUTE).
 *
 * Governance Guarantee:
 * Recommendations NEVER mutate driver assignments, vehicles, or routes automatically.
 * Every recommendation remains PENDING until explicitly APPROVED or REJECTED by a Manager/Admin.
 */
@Service
public class DispatchRecommendationService {

    private static final Set<AssignmentStatus> ACTIVE_ASSIGNMENTS =
            EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS);

    private final DispatchRecommendationRepository recommendationRepository;
    private final ShipmentRepository shipmentRepository;
    private final DeliveryPredictionRepository predictionRepository;
    private final DriverAssignmentRepository assignmentRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final VehicleRepository vehicleRepository;
    private final UserRepository userRepository;
    private final AiGatewayService aiGatewayService;
    private final ManagerService managerService;
    private final RouteService routeService;
    private final AuditLogService auditLogService;

    public DispatchRecommendationService(
            DispatchRecommendationRepository recommendationRepository,
            ShipmentRepository shipmentRepository,
            DeliveryPredictionRepository predictionRepository,
            DriverAssignmentRepository assignmentRepository,
            DriverProfileRepository driverProfileRepository,
            VehicleRepository vehicleRepository,
            UserRepository userRepository,
            AiGatewayService aiGatewayService,
            ManagerService managerService,
            RouteService routeService,
            AuditLogService auditLogService
    ) {
        this.recommendationRepository = recommendationRepository;
        this.shipmentRepository = shipmentRepository;
        this.predictionRepository = predictionRepository;
        this.assignmentRepository = assignmentRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.vehicleRepository = vehicleRepository;
        this.userRepository = userRepository;
        this.aiGatewayService = aiGatewayService;
        this.managerService = managerService;
        this.routeService = routeService;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public List<DispatchRecommendationDto> listRecommendations(RecommendationStatus status) {
        return recommendationRepository.findFilteredWithDetails(status).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public List<DispatchRecommendationDto> scanAndGenerateRecommendations() {
        List<Shipment> openShipments = shipmentRepository.findAll().stream()
                .filter(s -> s.getDeletedAt() == null)
                .filter(s -> !EnumSet.of(ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED, ShipmentStatus.RETURNED)
                        .contains(s.getShipmentStatus()))
                .toList();

        for (Shipment s : openShipments) {
            if (recommendationRepository.existsByShipment_ShipmentIdAndRecommendationStatus(
                    s.getShipmentId(), RecommendationStatus.PENDING)) {
                continue;
            }
            DeliveryPrediction pred = predictionRepository
                    .findFirstByShipment_ShipmentIdOrderByPredictionCreatedAtDesc(s.getShipmentId())
                    .orElse(null);

            RiskLevel rLevel = pred != null && pred.getRiskLevel() != null ? pred.getRiskLevel() : RiskLevel.LOW;
            BigDecimal rScore = pred != null && pred.getRiskScore() != null ? pred.getRiskScore() : new BigDecimal("0.1500");

            if (s.getShipmentStatus() == ShipmentStatus.VERIFIED || s.getShipmentStatus() == ShipmentStatus.PENDING) {
                createInitialAssignRecommendation(s, rLevel, rScore);
            } else if (rLevel == RiskLevel.HIGH || (pred != null && Boolean.TRUE.equals(pred.getDelayFlagged()))) {
                createHighRiskCorrectiveIfNeeded(s, pred);
            }
        }

        return listRecommendations(RecommendationStatus.PENDING);
    }

    @Transactional
    public void createHighRiskCorrectiveIfNeeded(Shipment s, DeliveryPrediction pred) {
        if (recommendationRepository.existsByShipment_ShipmentIdAndRecommendationStatus(
                s.getShipmentId(), RecommendationStatus.PENDING)) {
            return;
        }

        RiskLevel rLevel = pred != null && pred.getRiskLevel() != null ? pred.getRiskLevel() : RiskLevel.HIGH;
        BigDecimal rScore = pred != null && pred.getRiskScore() != null ? pred.getRiskScore() : new BigDecimal("0.7500");
        int delayMins = pred != null && pred.getPredictedDelayMinutes() != null ? pred.getPredictedDelayMinutes() : 18;

        Optional<DriverAssignment> activeOpt = assignmentRepository
                .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                        s.getShipmentId(), ACTIVE_ASSIGNMENTS);

        if (activeOpt.isEmpty()) {
            createInitialAssignRecommendation(s, rLevel, rScore);
            return;
        }

        DriverAssignment currentAssignment = activeOpt.get();
        Long currentDriverId = currentAssignment.getDriver().getUserId();

        // Pre-pickup HIGH risk: propose a closer/idle driver OR faster available vehicle
        if (s.getShipmentStatus() == ShipmentStatus.DRIVER_ASSIGNED) {
            AiRecommendDriverResponse ranked = aiGatewayService.recommendDriversForShipment(s.getShipmentId());
            Optional<DriverRecommendationDto> altDriver = ranked.recommendations().stream()
                    .filter(r -> !Objects.equals(r.driverId(), currentDriverId))
                    .findFirst();

            if (altDriver.isPresent()) {
                DriverRecommendationDto bestAlt = altDriver.get();
                DriverProfile dp = driverProfileRepository.findById(bestAlt.driverId()).orElse(null);
                DispatchRecommendation rec = new DispatchRecommendation();
                rec.setShipment(s);
                rec.setActionType(RecommendationActionType.REASSIGN_DRIVER);
                rec.setRecommendedDriver(dp != null ? dp.getUser() : null);
                rec.setRecommendedVehicle(dp != null ? dp.getCurrentVehicle() : null);
                rec.setSuitabilityScore(BigDecimal.valueOf(bestAlt.suitabilityScore()).setScale(2, RoundingMode.HALF_UP));
                rec.setEstimatedEtaMinutes(bestAlt.estimatedDeliveryMinutes());
                rec.setRiskLevel(rLevel);
                rec.setRiskScore(rScore);
                rec.setReason("High delay risk (+" + delayMins + "m): Reassign pre-pickup order to closer available driver "
                        + bestAlt.driverName() + " (" + bestAlt.recommendationReason() + ").");
                recommendationRepository.save(rec);
                return;
            }

            Optional<Vehicle> altVehicle = vehicleRepository.findAll().stream()
                    .filter(v -> v.getDeletedAt() == null && v.getVehicleStatus() == VehicleStatus.AVAILABLE)
                    .filter(v -> v.getCapacity().compareTo(s.getWeight()) >= 0)
                    .filter(v -> !Objects.equals(v.getVehicleId(), currentAssignment.getVehicle().getVehicleId()))
                    .findFirst();

            if (altVehicle.isPresent()) {
                Vehicle v = altVehicle.get();
                DispatchRecommendation rec = new DispatchRecommendation();
                rec.setShipment(s);
                rec.setActionType(RecommendationActionType.SWITCH_VEHICLE);
                rec.setRecommendedDriver(currentAssignment.getDriver());
                rec.setRecommendedVehicle(v);
                rec.setSuitabilityScore(new BigDecimal("88.00"));
                rec.setEstimatedEtaMinutes(pred != null ? pred.getPredictedDuration() : 40);
                rec.setRiskLevel(rLevel);
                rec.setRiskScore(rScore);
                rec.setReason("High delay risk (+" + delayMins + "m): Switch to available " + v.getVehicleType()
                        + " " + v.getRegistrationNumber() + " (" + v.getCapacity() + " kg capacity) before departure.");
                recommendationRepository.save(rec);
                return;
            }
        }

        // In-transit HIGH risk: propose 2-Opt alternative route optimization for the active driver
        DispatchRecommendation routeRec = new DispatchRecommendation();
        routeRec.setShipment(s);
        routeRec.setActionType(RecommendationActionType.OPTIMIZE_ROUTE);
        routeRec.setRecommendedDriver(currentAssignment.getDriver());
        routeRec.setRecommendedVehicle(currentAssignment.getVehicle());
        routeRec.setSuitabilityScore(new BigDecimal("91.50"));
        routeRec.setEstimatedEtaMinutes(pred != null ? Math.max(15, pred.getPredictedDuration() - 8) : 35);
        routeRec.setRiskLevel(rLevel);
        routeRec.setRiskScore(rScore);
        routeRec.setReason("High in-transit delay risk (+" + delayMins + "m): Recalculate optimized 2-Opt stop sequence for driver "
                + currentAssignment.getDriver().getFullName() + " to reduce remaining road distance.");
        recommendationRepository.save(routeRec);
    }

    private void createInitialAssignRecommendation(Shipment s, RiskLevel rLevel, BigDecimal rScore) {
        AiRecommendDriverResponse ranked = aiGatewayService.recommendDriversForShipment(s.getShipmentId());
        if (ranked.recommendations().isEmpty()) {
            return;
        }
        DriverRecommendationDto top = ranked.recommendations().get(0);
        DriverProfile dp = driverProfileRepository.findById(top.driverId()).orElse(null);
        if (dp == null) return;

        DispatchRecommendation rec = new DispatchRecommendation();
        rec.setShipment(s);
        rec.setActionType(RecommendationActionType.ASSIGN_DRIVER);
        rec.setRecommendedDriver(dp.getUser());
        rec.setRecommendedVehicle(dp.getCurrentVehicle());
        rec.setSuitabilityScore(BigDecimal.valueOf(top.suitabilityScore()).setScale(2, RoundingMode.HALF_UP));
        rec.setEstimatedEtaMinutes(top.estimatedDeliveryMinutes());
        rec.setRiskLevel(rLevel);
        rec.setRiskScore(rScore);
        rec.setReason("Top AI match (" + top.suitabilityScore() + "/100): " + top.recommendationReason());
        recommendationRepository.save(rec);
    }

    @Transactional
    public DispatchRecommendationDto approveRecommendation(Long recommendationId, String remarks, Long managerId, String ip) {
        DispatchRecommendation rec = recommendationRepository.findById(recommendationId)
                .orElseThrow(() -> new ResourceNotFoundException("Recommendation not found: " + recommendationId));

        if (rec.getRecommendationStatus() != RecommendationStatus.PENDING) {
            throw new ConflictException("Recommendation has already been " + rec.getRecommendationStatus() + ".");
        }

        User manager = userRepository.findById(managerId)
                .orElseThrow(() -> new ResourceNotFoundException("Manager not found."));
        Shipment shipment = rec.getShipment();

        switch (rec.getActionType()) {
            case ASSIGN_DRIVER -> {
                if (rec.getRecommendedDriver() == null) {
                    throw new BadRequestException("Recommended driver is missing.");
                }
                Long vehId = rec.getRecommendedVehicle() != null ? rec.getRecommendedVehicle().getVehicleId() : null;
                managerService.assignDriverToShipment(
                        new AssignDriverRequest(shipment.getShipmentId(), rec.getRecommendedDriver().getUserId(), vehId),
                        managerId, ip
                );
            }
            case REASSIGN_DRIVER -> {
                if (rec.getRecommendedDriver() == null) {
                    throw new BadRequestException("Recommended replacement driver is missing.");
                }
                Long vehId = rec.getRecommendedVehicle() != null ? rec.getRecommendedVehicle().getVehicleId() : null;
                Optional<DriverAssignment> activeOpt = assignmentRepository
                        .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                                shipment.getShipmentId(), ACTIVE_ASSIGNMENTS);
                if (activeOpt.isPresent()) {
                    managerService.reassignDriver(
                            activeOpt.get().getAssignmentId(),
                            new AssignDriverRequest(shipment.getShipmentId(), rec.getRecommendedDriver().getUserId(), vehId),
                            managerId, ip
                    );
                } else {
                    managerService.assignDriverToShipment(
                            new AssignDriverRequest(shipment.getShipmentId(), rec.getRecommendedDriver().getUserId(), vehId),
                            managerId, ip
                    );
                }
            }
            case SWITCH_VEHICLE -> {
                Vehicle newVeh = rec.getRecommendedVehicle();
                if (newVeh == null) {
                    throw new BadRequestException("Recommended alternative vehicle is missing.");
                }
                Optional<DriverAssignment> activeOpt = assignmentRepository
                        .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                                shipment.getShipmentId(), ACTIVE_ASSIGNMENTS);
                if (activeOpt.isPresent()) {
                    DriverAssignment da = activeOpt.get();
                    Vehicle oldVeh = da.getVehicle();
                    if (oldVeh != null && !Objects.equals(oldVeh.getVehicleId(), newVeh.getVehicleId())) {
                        oldVeh.setVehicleStatus(VehicleStatus.AVAILABLE);
                        vehicleRepository.save(oldVeh);
                    }
                    newVeh.setVehicleStatus(VehicleStatus.IN_USE);
                    vehicleRepository.save(newVeh);

                    da.setVehicle(newVeh);
                    assignmentRepository.save(da);

                    driverProfileRepository.findById(da.getDriver().getUserId()).ifPresent(dp -> {
                        dp.setCurrentVehicle(newVeh);
                        driverProfileRepository.save(dp);
                    });
                }
            }
            case OPTIMIZE_ROUTE -> {
                Long drvId = rec.getRecommendedDriver() != null ? rec.getRecommendedDriver().getUserId() : null;
                if (drvId == null) {
                    Optional<DriverAssignment> activeOpt = assignmentRepository
                            .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                                    shipment.getShipmentId(), ACTIVE_ASSIGNMENTS);
                    if (activeOpt.isPresent()) {
                        drvId = activeOpt.get().getDriver().getUserId();
                    }
                }
                if (drvId == null) {
                    throw new BadRequestException("No active driver linked to optimize route.");
                }
                List<Long> driverShipIds = assignmentRepository
                        .findByDriver_UserIdAndAssignmentStatusInOrderByAssignedAtDesc(drvId, ACTIVE_ASSIGNMENTS)
                        .stream()
                        .map(a -> a.getShipment().getShipmentId())
                        .distinct()
                        .toList();
                List<Long> targetIds = driverShipIds.isEmpty() ? List.of(shipment.getShipmentId()) : driverShipIds;
                routeService.optimizeAndSaveRoute(
                        new RouteOptimizeRequest(drvId, "AI Corrective Route — " + shipment.getTrackingNumber(), targetIds),
                        managerId, ip
                );
            }
        }

        rec.setRecommendationStatus(RecommendationStatus.APPROVED);
        rec.setManagerRemarks(remarks != null && !remarks.isBlank() ? remarks.trim() : "Approved by Operations Manager");
        rec.setDecidedBy(manager);
        rec.setDecidedAt(Instant.now());
        DispatchRecommendation saved = recommendationRepository.save(rec);

        auditLogService.record(
                managerId,
                "AI_RECOMMENDATION_APPROVED",
                "DISPATCH_RECOMMENDATION",
                String.valueOf(saved.getRecommendationId()),
                "Approved " + saved.getActionType() + " for shipment " + shipment.getTrackingNumber(),
                ip
        );

        return toDto(saved);
    }

    @Transactional
    public DispatchRecommendationDto rejectRecommendation(Long recommendationId, String remarks, Long managerId, String ip) {
        DispatchRecommendation rec = recommendationRepository.findById(recommendationId)
                .orElseThrow(() -> new ResourceNotFoundException("Recommendation not found: " + recommendationId));

        if (rec.getRecommendationStatus() != RecommendationStatus.PENDING) {
            throw new ConflictException("Recommendation has already been " + rec.getRecommendationStatus() + ".");
        }

        User manager = userRepository.findById(managerId)
                .orElseThrow(() -> new ResourceNotFoundException("Manager not found."));

        rec.setRecommendationStatus(RecommendationStatus.REJECTED);
        rec.setManagerRemarks(remarks != null && !remarks.isBlank() ? remarks.trim() : "Rejected by Operations Manager");
        rec.setDecidedBy(manager);
        rec.setDecidedAt(Instant.now());
        DispatchRecommendation saved = recommendationRepository.save(rec);

        auditLogService.record(
                managerId,
                "AI_RECOMMENDATION_REJECTED",
                "DISPATCH_RECOMMENDATION",
                String.valueOf(saved.getRecommendationId()),
                "Rejected " + saved.getActionType() + " for shipment " + rec.getShipment().getTrackingNumber(),
                ip
        );

        return toDto(saved);
    }

    private DispatchRecommendationDto toDto(DispatchRecommendation r) {
        Shipment s = r.getShipment();
        User drv = r.getRecommendedDriver();
        Vehicle veh = r.getRecommendedVehicle();
        return new DispatchRecommendationDto(
                r.getRecommendationId(),
                s.getShipmentId(),
                s.getTrackingNumber(),
                s.getPickupAddress().getCity(),
                s.getDeliveryAddress().getCity(),
                s.getPriority(),
                s.getShipmentStatus(),
                r.getActionType(),
                drv != null ? drv.getUserId() : null,
                drv != null ? drv.getFullName() : null,
                veh != null ? veh.getVehicleId() : null,
                veh != null ? veh.getRegistrationNumber() : null,
                veh != null ? veh.getVehicleType().name() : null,
                r.getSuitabilityScore(),
                r.getEstimatedEtaMinutes(),
                r.getRiskLevel(),
                r.getRiskScore(),
                r.getReason(),
                r.getRecommendationStatus(),
                r.getManagerRemarks(),
                r.getDecidedBy() != null ? r.getDecidedBy().getFullName() : null,
                r.getDecidedAt(),
                r.getCreatedAt()
        );
    }
}
