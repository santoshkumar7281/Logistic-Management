package com.logitrack.controller;

import com.logitrack.dto.AnalyticsAndAiDtos.*;
import com.logitrack.dto.ShipmentDtos.PredictionDto;
import com.logitrack.service.AiGatewayService;
import com.logitrack.service.DeliveryRiskService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ai")
@Tag(name = "AI Intelligence Gateway", description = "ML ETA & Delay Risk prediction, multi-stop route solver, delay detection, and smart driver recommendations")
public class AiController {

    private final AiGatewayService aiGatewayService;
    private final DeliveryRiskService deliveryRiskService;

    public AiController(AiGatewayService aiGatewayService, DeliveryRiskService deliveryRiskService) {
        this.aiGatewayService = aiGatewayService;
        this.deliveryRiskService = deliveryRiskService;
    }

    @PostMapping("/predict-eta")
    @Operation(summary = "Predict delivery duration and arrival timestamp using historical regression")
    public ResponseEntity<AiPredictEtaResponse> predictEta(@Valid @RequestBody AiPredictEtaRequest request) {
        return ResponseEntity.ok(aiGatewayService.predictEta(request));
    }

    @PostMapping("/predict-risk")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN', 'CUSTOMER')")
    @Operation(summary = "Predict ML probability of delivery delay and LOW/MEDIUM/HIGH risk category")
    public ResponseEntity<AiPredictRiskResponse> predictRisk(@Valid @RequestBody AiPredictRiskRequest request) {
        return ResponseEntity.ok(deliveryRiskService.predictAdHocRisk(request));
    }

    @PostMapping("/shipments/{shipmentId}/evaluate-risk")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Operation(summary = "Re-evaluate and persist AI delivery risk score & predicted delay for a shipment")
    public ResponseEntity<PredictionDto> evaluateShipmentRisk(@PathVariable Long shipmentId) {
        return ResponseEntity.ok(deliveryRiskService.evaluateAndSaveShipmentRisk(shipmentId));
    }

    @GetMapping("/shipments/risk-overview")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Operation(summary = "List active shipments ordered by AI delivery risk probability for Manager Dashboard")
    public ResponseEntity<List<ShipmentRiskOverviewDto>> getShipmentRiskOverview() {
        return ResponseEntity.ok(deliveryRiskService.getActiveShipmentRiskOverview());
    }

    @GetMapping("/risk-metrics")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Operation(summary = "Fetch Scikit-learn risk classifier evaluation metrics (Accuracy, F1, ROC-AUC)")
    public ResponseEntity<Map<String, Object>> getRiskMetrics() {
        return ResponseEntity.ok(deliveryRiskService.getRiskModelMetrics());
    }

    @PostMapping("/retrain-from-history")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Operation(summary = "Retrain Python ETA & Risk ML models using completed MySQL delivery records")
    public ResponseEntity<Map<String, Object>> retrainFromHistory() {
        return ResponseEntity.ok(deliveryRiskService.retrainWithHistoricalDeliveries());
    }

    @PostMapping("/optimize-route")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Operation(summary = "Compute optimized waypoint sequence without persisting a route plan")
    public ResponseEntity<AiOptimizeRouteResponse> optimizeRoute(@Valid @RequestBody AiOptimizeRouteRequest request) {
        return ResponseEntity.ok(aiGatewayService.optimizeRoute(request));
    }

    @PostMapping("/detect-delay")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN', 'DRIVER')")
    @Operation(summary = "Evaluate active transit progress against predicted schedule")
    public ResponseEntity<AiDetectDelayResponse> detectDelay(@Valid @RequestBody AiDetectDelayRequest request) {
        return ResponseEntity.ok(aiGatewayService.detectDelay(request));
    }

    @PostMapping("/recommend-driver")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Operation(summary = "Recommend ranked available drivers for a shipment")
    public ResponseEntity<AiRecommendDriverResponse> recommendDriver(@Valid @RequestBody AiRecommendDriverRequest request) {
        return ResponseEntity.ok(aiGatewayService.recommendDriversForShipment(request.shipmentId()));
    }
}
