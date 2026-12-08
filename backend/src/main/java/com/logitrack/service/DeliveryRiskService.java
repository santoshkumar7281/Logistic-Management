package com.logitrack.service;

import com.logitrack.dto.AnalyticsAndAiDtos.*;
import com.logitrack.dto.ShipmentDtos.PredictionDto;
import com.logitrack.entity.DeliveryPrediction;
import com.logitrack.entity.DriverAssignment;
import com.logitrack.entity.DriverProfile;
import com.logitrack.entity.Shipment;
import com.logitrack.entity.enums.AssignmentStatus;
import com.logitrack.entity.enums.RiskLevel;
import com.logitrack.entity.enums.ShipmentPriority;
import com.logitrack.entity.enums.ShipmentStatus;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.repository.DeliveryPredictionRepository;
import com.logitrack.repository.DriverAssignmentRepository;
import com.logitrack.repository.DriverProfileRepository;
import com.logitrack.repository.ShipmentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.*;

@Service
public class DeliveryRiskService {

    private static final Logger log = LoggerFactory.getLogger(DeliveryRiskService.class);
    private static final Set<ShipmentStatus> CLOSED_STATUSES =
            EnumSet.of(ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED, ShipmentStatus.RETURNED);
    private static final Set<AssignmentStatus> ACTIVE_ASSIGNMENTS =
            EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS);

    private final RestClient restClient;
    private final String aiApiKey;
    private final ShipmentRepository shipmentRepository;
    private final DeliveryPredictionRepository predictionRepository;
    private final DriverAssignmentRepository assignmentRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final PricingAndGeoService geoService;
    private final DomainMapper mapper;

    public DeliveryRiskService(
            @Value("${app.ai.base-url:http://localhost:8000}") String aiBaseUrl,
            @Value("${app.ai.api-key:dev-internal-ai-key-logitrack-2026}") String aiApiKey,
            @Value("${app.ai.connect-timeout-ms:5000}") int connectTimeoutMs,
            @Value("${app.ai.read-timeout-ms:12000}") int readTimeoutMs,
            ShipmentRepository shipmentRepository,
            DeliveryPredictionRepository predictionRepository,
            DriverAssignmentRepository assignmentRepository,
            DriverProfileRepository driverProfileRepository,
            PricingAndGeoService geoService,
            DomainMapper mapper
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
        this.shipmentRepository = shipmentRepository;
        this.predictionRepository = predictionRepository;
        this.assignmentRepository = assignmentRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.geoService = geoService;
        this.mapper = mapper;
    }

    public AiPredictRiskResponse predictAdHocRisk(AiPredictRiskRequest request) {
        try {
            AiPredictRiskResponse remote = restClient.post()
                    .uri("/api/v1/ai/predict-risk")
                    .header("X-AI-Service-Key", aiApiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(AiPredictRiskResponse.class);
            if (remote != null) {
                return remote;
            }
        } catch (Exception ex) {
            log.debug("FastAPI risk classifier unreachable ({}); using local fallback classifier.", ex.getMessage());
        }
        return fallbackPredictRisk(request);
    }

    @Transactional
    public PredictionDto evaluateAndSaveShipmentRisk(Long shipmentId) {
        Shipment s = shipmentRepository.findById(shipmentId)
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + shipmentId));

        ZonedDateTime createdUtc = s.getCreatedAt() != null
                ? s.getCreatedAt().atZone(ZoneOffset.UTC)
                : ZonedDateTime.now(ZoneOffset.UTC);
        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);

        int deadlineMins = 120;
        if (s.getExpectedDeliveryDate() != null) {
            long diff = Duration.between(createdUtc.toLocalDateTime(), s.getExpectedDeliveryDate()).toMinutes();
            deadlineMins = (int) Math.max(15L, Math.min(10000L, diff));
        }

        Double remainingKm = null;
        Integer elapsedMins = null;
        if (EnumSet.of(ShipmentStatus.PICKED_UP, ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY)
                .contains(s.getShipmentStatus())) {
            elapsedMins = (int) Math.max(1L, Duration.between(createdUtc.toInstant(), Instant.now()).toMinutes());
            Optional<DriverAssignment> active = assignmentRepository
                    .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(shipmentId, ACTIVE_ASSIGNMENTS);
            if (active.isPresent()) {
                DriverProfile dp = driverProfileRepository.findById(active.get().getDriver().getUserId()).orElse(null);
                if (dp != null && dp.getCurrentLatitude() != null && dp.getCurrentLongitude() != null) {
                    remainingKm = geoService.calculateRoadDistanceKm(
                            dp.getCurrentLatitude(), dp.getCurrentLongitude(),
                            s.getDeliveryAddress().getLatitude(), s.getDeliveryAddress().getLongitude()
                    ).doubleValue();
                }
            }
        }

        AiPredictRiskRequest req = new AiPredictRiskRequest(
                s.getDistanceKm().doubleValue(),
                s.getWeight().doubleValue(),
                deadlineMins,
                1,
                createdUtc.getHour(),
                createdUtc.getDayOfWeek().getValue() - 1,
                s.getPriority(),
                computeHistoricalDelayRate(),
                remainingKm,
                elapsedMins,
                null
        );

        AiPredictRiskResponse res = predictAdHocRisk(req);

        DeliveryPrediction pred = predictionRepository
                .findFirstByShipment_ShipmentIdOrderByPredictionCreatedAtDesc(shipmentId)
                .orElseGet(() -> {
                    DeliveryPrediction np = new DeliveryPrediction();
                    np.setShipment(s);
                    return np;
                });

        pred.setPredictedDuration(res.predictedDurationMinutes());
        pred.setPredictedArrival(nowUtc.plusMinutes(res.predictedDurationMinutes()));
        pred.setModelVersion(res.modelVersion());
        pred.setRiskScore(BigDecimal.valueOf(res.riskScore()).setScale(4, RoundingMode.HALF_UP));
        pred.setRiskLevel(res.riskLevel());
        pred.setPredictedDelayMinutes(res.predictedDelayMinutes());
        String joinedFactors = String.join("; ", res.riskFactors() != null ? res.riskFactors() : List.of());
        pred.setRiskFactors(joinedFactors.length() > 495 ? joinedFactors.substring(0, 495) : joinedFactors);
        pred.setDelayFlagged(res.riskLevel() == RiskLevel.HIGH);

        return mapper.toPredictionDto(predictionRepository.save(pred));
    }

    @Transactional(readOnly = true)
    public List<ShipmentRiskOverviewDto> getActiveShipmentRiskOverview() {
        List<Shipment> activeShipments = shipmentRepository.findAll().stream()
                .filter(s -> s.getDeletedAt() == null && !CLOSED_STATUSES.contains(s.getShipmentStatus()))
                .toList();

        List<ShipmentRiskOverviewDto> rows = new ArrayList<>();
        for (Shipment s : activeShipments) {
            DeliveryPrediction pred = predictionRepository
                    .findFirstByShipment_ShipmentIdOrderByPredictionCreatedAtDesc(s.getShipmentId())
                    .orElse(null);

            BigDecimal score = pred != null && pred.getRiskScore() != null
                    ? pred.getRiskScore()
                    : new BigDecimal("0.1500");
            RiskLevel level = pred != null && pred.getRiskLevel() != null
                    ? pred.getRiskLevel()
                    : RiskLevel.LOW;
            Integer dur = pred != null ? pred.getPredictedDuration() : null;
            Integer delay = pred != null && pred.getPredictedDelayMinutes() != null
                    ? pred.getPredictedDelayMinutes()
                    : 0;
            String factors = pred != null && pred.getRiskFactors() != null
                    ? pred.getRiskFactors()
                    : "Baseline booking prediction";
            String modelVer = pred != null ? pred.getModelVersion() : "pending";

            rows.add(new ShipmentRiskOverviewDto(
                    s.getShipmentId(),
                    s.getTrackingNumber(),
                    s.getPickupAddress().getCity(),
                    s.getDeliveryAddress().getCity(),
                    s.getPriority(),
                    s.getShipmentStatus(),
                    s.getDistanceKm(),
                    s.getWeight(),
                    score,
                    level,
                    dur,
                    delay,
                    factors,
                    modelVer,
                    s.getExpectedDeliveryDate()
            ));
        }

        rows.sort(Comparator.comparing(ShipmentRiskOverviewDto::riskScore).reversed());
        return rows;
    }

    public Map<String, Object> getRiskModelMetrics() {
        String fallbackReason = "unreachable";
        try {
            Map<String, Object> remote = restClient.get()
                    .uri("/api/v1/ai/risk-metrics")
                    .header("X-AI-Service-Key", aiApiKey)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (remote != null) {
                return remote;
            }
        } catch (Exception ex) {
            fallbackReason = ex.getClass().getSimpleName();
            log.warn("Unable to fetch live FastAPI risk metrics ({}): {}", fallbackReason, ex.getMessage());
        }
        return Map.of(
                "champion_model", "fallback-java-risk-heuristic",
                "data_source", "JAVA_FALLBACK_MODE",
                "uses_live_traffic_or_weather_api", false,
                "fallback_reason", fallbackReason,
                "note", "Start Python FastAPI on :8000 to inspect Scikit-learn ROC-AUC & F1 metrics."
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> retrainWithHistoricalDeliveries() {
        List<DeliveryPrediction> completed = predictionRepository.findByActualDurationIsNotNullOrderByPredictionCreatedAtDesc();
        List<Map<String, Object>> samples = new ArrayList<>();
        for (DeliveryPrediction p : completed) {
            Shipment s = p.getShipment();
            ZonedDateTime ts = s.getCreatedAt() != null
                    ? s.getCreatedAt().atZone(ZoneOffset.UTC)
                    : ZonedDateTime.now(ZoneOffset.UTC);
            samples.add(Map.of(
                    "distanceKm", s.getDistanceKm().doubleValue(),
                    "weightKg", s.getWeight().doubleValue(),
                    "numStops", 1,
                    "hourOfDay", ts.getHour(),
                    "dayOfWeek", ts.getDayOfWeek().getValue() - 1,
                    "priority", s.getPriority().name(),
                    "trafficFactor", 1.1,
                    "deadlineMinutes", Math.max(20.0, p.getPredictedDuration() * 1.15),
                    "actualDurationMinutes", p.getActualDuration().doubleValue()
            ));
        }
        try {
            Map<String, Object> res = restClient.post()
                    .uri("/api/v1/ai/retrain")
                    .header("X-AI-Service-Key", aiApiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("samples", samples))
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (res != null) return res;
        } catch (Exception ex) {
            log.warn("Retrain request to FastAPI failed: {}", ex.getMessage());
        }
        return Map.of("status", "FASTAPI_OFFLINE", "historicalSamplesFound", samples.size());
    }

    private double computeHistoricalDelayRate() {
        List<DeliveryPrediction> completed = predictionRepository.findByActualDurationIsNotNullOrderByPredictionCreatedAtDesc();
        if (completed.isEmpty()) return 0.12;
        long delayedCount = completed.stream()
                .filter(p -> p.getActualDuration() != null && p.getPredictedDuration() != null
                        && p.getActualDuration() > p.getPredictedDuration() + 10)
                .count();
        return Math.min(0.85, Math.max(0.05, (double) delayedCount / completed.size()));
    }

    private AiPredictRiskResponse fallbackPredictRisk(AiPredictRiskRequest req) {
        boolean rush = (req.hourOfDay() >= 8 && req.hourOfDay() <= 11)
                || (req.hourOfDay() >= 17 && req.hourOfDay() <= 20);
        double speed = req.priority() == ShipmentPriority.SAME_DAY ? 31.0
                : (req.priority() == ShipmentPriority.EXPRESS ? 28.0 : 24.0);
        int estDuration = Math.max(18, (int) Math.round(
                (req.distanceKm() / speed) * 60.0 * (rush ? 1.28 : 1.04) + 12.0 + Math.min(25.0, req.weightKg() * 0.15)
        ));
        int delay = Math.max(0, estDuration - req.deadlineMinutes());
        double ratio = req.deadlineMinutes() / Math.max(15.0, (double) estDuration);
        double score = ratio < 0.95 ? 0.78 : (ratio < 1.12 ? 0.48 : 0.16);
        if (rush) score = Math.min(0.96, score + 0.10);
        RiskLevel level = (score >= 0.65 || delay >= 15) ? RiskLevel.HIGH
                : ((score >= 0.35 || delay >= 5) ? RiskLevel.MEDIUM : RiskLevel.LOW);

        List<String> factors = new ArrayList<>();
        if (delay > 0) factors.add("Tight delivery deadline (" + req.deadlineMinutes() + "m vs ~" + estDuration + "m needed)");
        if (rush) factors.add("Peak rush-hour dispatch window");
        if (factors.isEmpty()) factors.add("Adequate schedule buffer");

        return new AiPredictRiskResponse(
                Math.round(score * 10000.0) / 10000.0,
                level,
                estDuration,
                delay,
                factors,
                "fallback-risk-v1.0",
                "Deterministic Java fallback (FastAPI offline); no live external traffic/weather APIs."
        );
    }
}
