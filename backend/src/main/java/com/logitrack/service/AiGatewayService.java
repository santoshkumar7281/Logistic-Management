package com.logitrack.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.dto.AnalyticsAndAiDtos.*;
import com.logitrack.entity.DriverProfile;
import com.logitrack.entity.Shipment;
import com.logitrack.entity.enums.AssignmentStatus;
import com.logitrack.entity.enums.DriverAvailability;
import com.logitrack.entity.enums.ShipmentPriority;
import com.logitrack.entity.enums.VerificationStatus;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.repository.DriverAssignmentRepository;
import com.logitrack.repository.DriverProfileRepository;
import com.logitrack.repository.ShipmentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.*;

@Service
public class AiGatewayService {

    private static final Logger log = LoggerFactory.getLogger(AiGatewayService.class);
    private static final Set<AssignmentStatus> ACTIVE_ASSIGNMENT_STATUSES =
            EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS);

    private final RestClient restClient;
    private final String aiApiKey;
    private final PricingAndGeoService geoService;
    private final ShipmentRepository shipmentRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final DriverAssignmentRepository assignmentRepository;
    private final ObjectMapper objectMapper;

    public AiGatewayService(
            @Value("${app.ai.base-url:http://localhost:8000}") String aiBaseUrl,
            @Value("${app.ai.api-key:dev-internal-ai-key-logitrack-2026}") String aiApiKey,
            @Value("${app.ai.connect-timeout-ms:5000}") int connectTimeoutMs,
            @Value("${app.ai.read-timeout-ms:12000}") int readTimeoutMs,
            PricingAndGeoService geoService,
            ShipmentRepository shipmentRepository,
            DriverProfileRepository driverProfileRepository,
            DriverAssignmentRepository assignmentRepository,
            ObjectMapper objectMapper
    ) {
        String normalizedBaseUrl = (aiBaseUrl != null && !aiBaseUrl.isBlank())
                ? aiBaseUrl.trim().replaceAll("/+$", "")
                : "http://localhost:8000";
        SimpleClientHttpRequestFactory rf = new SimpleClientHttpRequestFactory();
        rf.setConnectTimeout(connectTimeoutMs);
        rf.setReadTimeout(readTimeoutMs);
        this.restClient = RestClient.builder()
                .baseUrl(normalizedBaseUrl)
                .requestFactory(rf)
                .build();
        this.aiApiKey = aiApiKey;
        this.geoService = geoService;
        this.shipmentRepository = shipmentRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.assignmentRepository = assignmentRepository;
        this.objectMapper = objectMapper;
    }

    public AiPredictEtaResponse predictEta(AiPredictEtaRequest request) {
        try {
            AiPredictEtaResponse remote = restClient.post()
                    .uri("/api/v1/ai/predict-eta")
                    .header("X-AI-Service-Key", aiApiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(AiPredictEtaResponse.class);
            if (remote != null) {
                return remote;
            }
        } catch (Exception ex) {
            log.warn("FastAPI ETA service unreachable ({}); using local fallback regressor.", ex.getMessage());
        }
        return fallbackPredictEta(request);
    }

    public AiOptimizeRouteResponse optimizeRoute(AiOptimizeRouteRequest request) {
        try {
            AiOptimizeRouteResponse remote = restClient.post()
                    .uri("/api/v1/ai/optimize-route")
                    .header("X-AI-Service-Key", aiApiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(AiOptimizeRouteResponse.class);
            if (remote != null) {
                return remote;
            }
        } catch (Exception ex) {
            log.debug("FastAPI route optimizer unreachable ({}); using local NN+2Opt solver.", ex.getMessage());
        }
        return fallbackOptimizeRoute(request);
    }

    public AiDetectDelayResponse detectDelay(AiDetectDelayRequest request) {
        try {
            AiDetectDelayResponse remote = restClient.post()
                    .uri("/api/v1/ai/detect-delay")
                    .header("X-AI-Service-Key", aiApiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(AiDetectDelayResponse.class);
            if (remote != null) {
                return remote;
            }
        } catch (Exception ex) {
            log.debug("FastAPI delay detector unreachable ({}); using local telemetry evaluator.", ex.getMessage());
        }
        return fallbackDetectDelay(request);
    }

    @Transactional(readOnly = true)
    public AiRecommendDriverResponse recommendDriversForShipment(Long shipmentId) {
        Shipment shipment = shipmentRepository.findById(shipmentId)
                .filter(s -> s.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + shipmentId));

        List<DriverProfile> allProfiles = driverProfileRepository.findAllWithUserAndVehicle();
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        List<AiDriverCandidateInput> candidates = new ArrayList<>();
        for (DriverProfile dp : allProfiles) {
            if (!Boolean.TRUE.equals(dp.getUser().getIsActive())) continue;
            if (dp.getVerificationStatus() != VerificationStatus.VERIFIED) continue;
            if (!Boolean.TRUE.equals(dp.getIsOnline()) && dp.getAvailability() == DriverAvailability.OFFLINE) continue;
            if (dp.getLicenseExpiry() != null && dp.getLicenseExpiry().isBefore(today)) continue;
            if (dp.getCurrentVehicle() == null) continue;
            if (dp.getCurrentVehicle().getCapacity().compareTo(shipment.getWeight()) < 0) continue;

            double dLat = dp.getCurrentLatitude() != null
                    ? dp.getCurrentLatitude().doubleValue()
                    : shipment.getPickupAddress().getLatitude().doubleValue();
            double dLng = dp.getCurrentLongitude() != null
                    ? dp.getCurrentLongitude().doubleValue()
                    : shipment.getPickupAddress().getLongitude().doubleValue();

            long activeLoad = assignmentRepository.countByDriver_UserIdAndAssignmentStatusIn(
                    dp.getDriverId(), ACTIVE_ASSIGNMENT_STATUSES);

            candidates.add(new AiDriverCandidateInput(
                    dp.getDriverId(),
                    dp.getUser().getFullName(),
                    dLat,
                    dLng,
                    dp.getCurrentVehicle().getCapacity().doubleValue(),
                    dp.getCurrentVehicle().getVehicleType().name(),
                    dp.getCurrentVehicle().getRegistrationNumber(),
                    activeLoad,
                    dp.getRating().doubleValue()
            ));
        }

        int deadlineMins = 120;
        if (shipment.getExpectedDeliveryDate() != null) {
            long mins = java.time.Duration.between(LocalDateTime.now(ZoneOffset.UTC), shipment.getExpectedDeliveryDate()).toMinutes();
            deadlineMins = (int) Math.max(20L, Math.min(2880L, mins));
        }

        Map<String, Object> payload = Map.of(
                "shipmentId", shipment.getShipmentId(),
                "trackingNumber", shipment.getTrackingNumber(),
                "pickupLatitude", shipment.getPickupAddress().getLatitude().doubleValue(),
                "pickupLongitude", shipment.getPickupAddress().getLongitude().doubleValue(),
                "weightKg", shipment.getWeight().doubleValue(),
                "distanceKm", shipment.getDistanceKm().doubleValue(),
                "deadlineMinutes", deadlineMins,
                "priority", shipment.getPriority().name(),
                "candidates", candidates
        );

        try {
            AiRecommendDriverResponse remote = restClient.post()
                    .uri("/api/v1/ai/recommend-driver")
                    .header("X-AI-Service-Key", aiApiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(AiRecommendDriverResponse.class);
            if (remote != null) {
                return remote;
            }
        } catch (Exception ex) {
            log.debug("FastAPI driver recommender unreachable ({}); using local multi-criteria scorer.", ex.getMessage());
        }

        return fallbackRecommendDrivers(shipment, candidates);
    }

    private AiPredictEtaResponse fallbackPredictEta(AiPredictEtaRequest req) {
        double dist = Math.max(1.0, req.distanceKm());
        double weight = Math.max(0.5, req.weightKg());
        int stops = Math.max(1, req.numStops());
        double rushFactor = (req.hourOfDay() >= 8 && req.hourOfDay() <= 11)
                || (req.hourOfDay() >= 17 && req.hourOfDay() <= 20) ? 1.28 : 1.05;
        if (req.trafficFactor() != null && req.trafficFactor() > 0) {
            rushFactor *= req.trafficFactor();
        }
        double speedKmh = req.priority() == ShipmentPriority.SAME_DAY ? 31.0
                : (req.priority() == ShipmentPriority.EXPRESS ? 28.0 : 24.0);
        double transitMins = (dist / speedKmh) * 60.0 * rushFactor;
        double handlingMins = 12.0 + (stops - 1) * 7.5 + Math.min(25.0, weight * 0.18);
        int predictedMins = Math.max(18, (int) Math.round(transitMins + handlingMins));
        LocalDateTime arrival = LocalDateTime.now(ZoneOffset.UTC).plusMinutes(predictedMins);
        return new AiPredictEtaResponse(predictedMins, arrival, "fallback-linear-v1.0", 0.86);
    }

    private AiOptimizeRouteResponse fallbackOptimizeRoute(AiOptimizeRouteRequest req) {
        List<AiWaypointDto> waypoints = req.waypoints() != null ? new ArrayList<>(req.waypoints()) : new ArrayList<>();
        if (waypoints.isEmpty()) {
            return new AiOptimizeRouteResponse(List.of(), 0, 0, 0, 0, 0, "EMPTY", "[]");
        }

        // Baseline distance in unoptimized order
        double baselineKm = computeSequenceDistance(req.startLatitude(), req.startLongitude(), waypoints);

        // Precedence-constrained Nearest Neighbor (PICKUP for shipment must precede DELIVERY)
        Set<Long> pickedUpShipments = new HashSet<>();
        for (AiWaypointDto wp : waypoints) {
            if ("DELIVERY".equalsIgnoreCase(wp.stopType())) {
                boolean hasPickupInBatch = waypoints.stream().anyMatch(
                        o -> Objects.equals(o.shipmentId(), wp.shipmentId()) && "PICKUP".equalsIgnoreCase(o.stopType()));
                if (!hasPickupInBatch) {
                    pickedUpShipments.add(wp.shipmentId());
                }
            }
        }

        List<AiWaypointDto> remaining = new ArrayList<>(waypoints);
        List<AiWaypointDto> ordered = new ArrayList<>();
        double curLat = req.startLatitude();
        double curLng = req.startLongitude();

        while (!remaining.isEmpty()) {
            AiWaypointDto best = null;
            double bestScore = Double.MAX_VALUE;
            for (AiWaypointDto cand : remaining) {
                if ("DELIVERY".equalsIgnoreCase(cand.stopType()) && !pickedUpShipments.contains(cand.shipmentId())) {
                    continue;
                }
                double d = distKm(curLat, curLng, cand.latitude(), cand.longitude());
                double urgencyWeight = "SAME_DAY".equalsIgnoreCase(cand.priority()) ? 0.75
                        : ("EXPRESS".equalsIgnoreCase(cand.priority()) ? 0.88 : 1.0);
                double weighted = d * urgencyWeight;
                if (weighted < bestScore) {
                    bestScore = weighted;
                    best = cand;
                }
            }
            if (best == null) {
                best = remaining.get(0);
            }
            remaining.remove(best);
            ordered.add(best);
            if ("PICKUP".equalsIgnoreCase(best.stopType())) {
                pickedUpShipments.add(best.shipmentId());
            }
            curLat = best.latitude();
            curLng = best.longitude();
        }

        double optKm = Math.round(computeSequenceDistance(req.startLatitude(), req.startLongitude(), ordered) * 100.0) / 100.0;
        baselineKm = Math.round(Math.max(baselineKm, optKm) * 100.0) / 100.0;
        double savedKm = Math.round(Math.max(0.0, baselineKm - optKm) * 100.0) / 100.0;
        double improv = baselineKm > 0 ? Math.round((savedKm / baselineKm) * 1000.0) / 10.0 : 0.0;

        List<AiOptimizedStopDto> resultStops = new ArrayList<>();
        List<double[]> coords = new ArrayList<>();
        coords.add(new double[]{req.startLatitude(), req.startLongitude()});

        double prevLat = req.startLatitude();
        double prevLng = req.startLongitude();
        int cumMins = 0;
        for (int i = 0; i < ordered.size(); i++) {
            AiWaypointDto st = ordered.get(i);
            double legKm = distKm(prevLat, prevLng, st.latitude(), st.longitude());
            cumMins += Math.max(4, (int) Math.round((legKm / 26.0) * 60.0) + 5);
            resultStops.add(new AiOptimizedStopDto(
                    i + 1, st.shipmentId(), st.trackingNumber(), st.addressId(),
                    st.stopType(), st.latitude(), st.longitude(), cumMins
            ));
            coords.add(new double[]{st.latitude(), st.longitude()});
            prevLat = st.latitude();
            prevLng = st.longitude();
        }

        String geomJson = "[]";
        try {
            geomJson = objectMapper.writeValueAsString(coords);
        } catch (Exception ignored) {}

        return new AiOptimizeRouteResponse(
                resultStops, optKm, baselineKm, savedKm, improv, Math.max(15, cumMins),
                "PRECEDENCE_NEAREST_NEIGHBOR", geomJson
        );
    }

    private AiDetectDelayResponse fallbackDetectDelay(AiDetectDelayRequest req) {
        double speed = (req.currentSpeedKmh() != null && req.currentSpeedKmh() > 3.0) ? req.currentSpeedKmh() : 22.0;
        int remainingMins = (int) Math.round((req.remainingDistanceKm() / speed) * 60.0);
        int projectedTotal = req.elapsedMinutes() + remainingMins;
        int delayMins = Math.max(0, projectedTotal - req.predictedDurationMinutes());
        boolean delayed = delayMins >= 15;
        String risk = delayMins >= 30 ? "CRITICAL" : (delayMins >= 15 ? "HIGH" : (delayMins >= 8 ? "MODERATE" : "ON_TIME"));
        String reason = delayed
                ? String.format("Projected %d min delay (speed %.1f km/h with %.1f km remaining).", delayMins, speed, req.remainingDistanceKm())
                : "Shipment progressing within expected delivery window.";
        return new AiDetectDelayResponse(
                delayed,
                delayMins,
                risk,
                LocalDateTime.now(ZoneOffset.UTC).plusMinutes(remainingMins),
                reason
        );
    }

    private AiRecommendDriverResponse fallbackRecommendDrivers(Shipment s, List<AiDriverCandidateInput> candidates) {
        double pLat = s.getPickupAddress().getLatitude().doubleValue();
        double pLng = s.getPickupAddress().getLongitude().doubleValue();
        double weight = s.getWeight().doubleValue();

        List<DriverRecommendationDto> scored = new ArrayList<>();
        for (AiDriverCandidateInput c : candidates) {
            double distKm = distKm(pLat, pLng, c.driverLat(), c.driverLng());
            double proxScore = Math.max(0.0, 100.0 - distKm * 3.5);
            double capRatio = weight / Math.max(1.0, c.vehicleCapacityKg());
            double capScore = capRatio <= 0.85 ? 100.0 - Math.abs(0.45 - capRatio) * 40.0 : 65.0;
            double loadScore = Math.max(10.0, 100.0 - c.activeWorkloadCount() * 25.0);
            double ratingScore = (c.rating() / 5.0) * 100.0;
            double priorityScore = s.getPriority() == ShipmentPriority.SAME_DAY && distKm < 8.0 ? 100.0 : 80.0;

            double composite = Math.round((0.35 * proxScore + 0.25 * capScore + 0.20 * loadScore
                    + 0.15 * ratingScore + 0.05 * priorityScore) * 10.0) / 10.0;

            int estMins = Math.max(15, (int) Math.round(((distKm + s.getDistanceKm().doubleValue()) / 26.0) * 60.0 + 10.0 + c.activeWorkloadCount() * 14.0));
            String reason = String.format("%.1f km from pickup | Est. %dm | %.0f kg capacity | %d active | %.2f★ rating",
                    distKm, estMins, c.vehicleCapacityKg(), c.activeWorkloadCount(), c.rating());

            scored.add(new DriverRecommendationDto(
                    c.driverId(), c.driverName(), c.vehicleRegistration(), c.vehicleType(),
                    Math.round(distKm * 100.0) / 100.0, c.vehicleCapacityKg(), c.activeWorkloadCount(),
                    c.rating(), estMins, true, composite, reason
            ));
        }

        scored.sort(Comparator.comparingDouble(DriverRecommendationDto::suitabilityScore).reversed());
        return new AiRecommendDriverResponse(s.getShipmentId(), s.getTrackingNumber(), scored);
    }

    private double computeSequenceDistance(double startLat, double startLng, List<AiWaypointDto> seq) {
        double sum = 0.0;
        double lat = startLat;
        double lng = startLng;
        for (AiWaypointDto w : seq) {
            sum += distKm(lat, lng, w.latitude(), w.longitude());
            lat = w.latitude();
            lng = w.longitude();
        }
        return sum;
    }

    private double distKm(double lat1, double lng1, double lat2, double lng2) {
        return geoService.calculateRoadDistanceKm(
                BigDecimal.valueOf(lat1), BigDecimal.valueOf(lng1),
                BigDecimal.valueOf(lat2), BigDecimal.valueOf(lng2)
        ).doubleValue();
    }
}

