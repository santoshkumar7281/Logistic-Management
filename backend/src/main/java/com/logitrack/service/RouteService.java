package com.logitrack.service;

import com.logitrack.dto.AnalyticsAndAiDtos.*;
import com.logitrack.dto.FleetAndOpsDtos.RouteOptimizeRequest;
import com.logitrack.dto.FleetAndOpsDtos.RoutePlanDto;
import com.logitrack.entity.*;
import com.logitrack.entity.enums.*;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.ForbiddenOperationException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;

@Service
public class RouteService {

    private final RoutePlanRepository routePlanRepository;
    private final RouteStopRepository routeStopRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final ShipmentRepository shipmentRepository;
    private final AddressRepository addressRepository;
    private final AiGatewayService aiGatewayService;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;
    private final DomainMapper mapper;

    public RouteService(
            RoutePlanRepository routePlanRepository,
            RouteStopRepository routeStopRepository,
            DriverProfileRepository driverProfileRepository,
            ShipmentRepository shipmentRepository,
            AddressRepository addressRepository,
            AiGatewayService aiGatewayService,
            NotificationService notificationService,
            AuditLogService auditLogService,
            DomainMapper mapper
    ) {
        this.routePlanRepository = routePlanRepository;
        this.routeStopRepository = routeStopRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.shipmentRepository = shipmentRepository;
        this.addressRepository = addressRepository;
        this.aiGatewayService = aiGatewayService;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
        this.mapper = mapper;
    }

    @Transactional
    public RoutePlanDto optimizeAndSaveRoute(RouteOptimizeRequest req, Long actorId, String ip) {
        DriverProfile dp = driverProfileRepository.findById(req.driverId())
                .orElseThrow(() -> new ResourceNotFoundException("Driver profile not found: " + req.driverId()));

        List<Shipment> shipments = shipmentRepository.findAllById(req.shipmentIds()).stream()
                .filter(s -> s.getDeletedAt() == null)
                .toList();
        if (shipments.isEmpty()) {
            throw new BadRequestException("No valid shipments provided for route optimization.");
        }

        double startLat = dp.getCurrentLatitude() != null
                ? dp.getCurrentLatitude().doubleValue()
                : shipments.get(0).getPickupAddress().getLatitude().doubleValue();
        double startLng = dp.getCurrentLongitude() != null
                ? dp.getCurrentLongitude().doubleValue()
                : shipments.get(0).getPickupAddress().getLongitude().doubleValue();
        double capacityKg = dp.getCurrentVehicle() != null
                ? dp.getCurrentVehicle().getCapacity().doubleValue()
                : 1000.0;

        List<AiWaypointDto> waypoints = new ArrayList<>();
        for (Shipment s : shipments) {
            boolean alreadyPickedUp = EnumSet.of(
                    ShipmentStatus.PICKED_UP, ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY
            ).contains(s.getShipmentStatus());

            if (!alreadyPickedUp) {
                waypoints.add(new AiWaypointDto(
                        s.getShipmentId(),
                        s.getTrackingNumber(),
                        s.getPickupAddress().getAddressId(),
                        "PICKUP",
                        s.getPickupAddress().getLatitude().doubleValue(),
                        s.getPickupAddress().getLongitude().doubleValue(),
                        s.getWeight().doubleValue(),
                        s.getPriority().name()
                ));
            }
            waypoints.add(new AiWaypointDto(
                    s.getShipmentId(),
                    s.getTrackingNumber(),
                    s.getDeliveryAddress().getAddressId(),
                    "DELIVERY",
                    s.getDeliveryAddress().getLatitude().doubleValue(),
                    s.getDeliveryAddress().getLongitude().doubleValue(),
                    s.getWeight().doubleValue(),
                    s.getPriority().name()
            ));
        }

        AiOptimizeRouteResponse optimized = aiGatewayService.optimizeRoute(
                new AiOptimizeRouteRequest(startLat, startLng, capacityKg, waypoints)
        );

        // Supersede previous active route for this driver
        routePlanRepository.findFirstByDriver_UserIdAndRouteStatusOrderByCreatedAtDesc(
                dp.getDriverId(), RouteStatus.ACTIVE
        ).ifPresent(prev -> {
            prev.setRouteStatus(RouteStatus.RECALCULATED);
            routePlanRepository.save(prev);
        });

        RoutePlan plan = new RoutePlan();
        plan.setDriver(dp.getUser());
        plan.setRouteName(req.routeName().trim());
        plan.setTotalDistance(BigDecimal.valueOf(optimized.optimizedDistanceKm()).setScale(2, RoundingMode.HALF_UP));
        plan.setBaselineDistance(BigDecimal.valueOf(optimized.baselineDistanceKm()).setScale(2, RoundingMode.HALF_UP));
        plan.setEstimatedDuration(optimized.estimatedDurationMinutes());
        plan.setOptimizationMethod(optimized.optimizationMethod());
        plan.setRouteStatus(RouteStatus.ACTIVE);
        plan.setRouteGeometryJson(optimized.routeGeometryJson());
        RoutePlan savedPlan = routePlanRepository.save(plan);

        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);
        List<RouteStop> savedStops = new ArrayList<>();
        for (AiOptimizedStopDto stDto : optimized.orderedStops()) {
            Shipment s = shipmentRepository.findById(stDto.shipmentId()).orElseThrow();
            Address addr = addressRepository.findById(stDto.addressId()).orElseThrow();

            RouteStop stop = new RouteStop();
            stop.setRoutePlan(savedPlan);
            stop.setShipment(s);
            stop.setAddress(addr);
            stop.setStopSequence(stDto.sequence());
            stop.setStopType(StopType.valueOf(stDto.stopType().toUpperCase()));
            stop.setEstimatedArrival(nowUtc.plusMinutes(stDto.cumulativeEtaMinutes()));
            stop.setStopStatus(StopStatus.PENDING);
            savedStops.add(routeStopRepository.save(stop));
        }

        notificationService.notifyUser(
                dp.getUser(),
                "Optimized Route Assigned: " + savedPlan.getRouteName(),
                String.format("%d stops | %.2f km (%.1f%% shorter than baseline)",
                        savedStops.size(), optimized.optimizedDistanceKm(), optimized.improvementPercent()),
                NotificationType.ASSIGNMENT,
                String.valueOf(savedPlan.getRouteId())
        );

        auditLogService.record(actorId, "ROUTE_OPTIMIZED", "ROUTE_PLAN", String.valueOf(savedPlan.getRouteId()),
                "Optimized route " + savedPlan.getRouteName() + " for driver " + dp.getUser().getEmail(), ip);

        return mapper.toRoutePlanDto(savedPlan, savedStops);
    }

    @Transactional(readOnly = true)
    public RoutePlanDto getRouteById(Long routeId, Long viewerId, Role viewerRole) {
        RoutePlan plan = routePlanRepository.findById(routeId)
                .orElseThrow(() -> new ResourceNotFoundException("Route plan not found: " + routeId));
        if (viewerRole == Role.DRIVER && !plan.getDriver().getUserId().equals(viewerId)) {
            throw new ForbiddenOperationException("Drivers can only view their own assigned routes.");
        }
        List<RouteStop> stops = routeStopRepository.findByRoutePlan_RouteIdOrderByStopSequenceAsc(routeId);
        return mapper.toRoutePlanDto(plan, stops);
    }

    @Transactional(readOnly = true)
    public List<RoutePlanDto> listRoutes(Long viewerId, Role viewerRole) {
        List<RoutePlan> plans = viewerRole == Role.DRIVER
                ? routePlanRepository.findByDriver_UserIdOrderByCreatedAtDesc(viewerId)
                : routePlanRepository.findAllByOrderByCreatedAtDesc();
        return plans.stream()
                .map(rp -> mapper.toRoutePlanDto(rp,
                        routeStopRepository.findByRoutePlan_RouteIdOrderByStopSequenceAsc(rp.getRouteId())))
                .toList();
    }
}

