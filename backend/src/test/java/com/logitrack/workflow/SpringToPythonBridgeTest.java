package com.logitrack.workflow;

import com.logitrack.dto.AnalyticsAndAiDtos.*;
import com.logitrack.entity.enums.ShipmentPriority;
import com.logitrack.service.AiGatewayService;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SpringToPythonBridgeTest {

    @Autowired
    private AiGatewayService aiGatewayService;

    @Test
    @DisplayName("Live Spring Boot -> Python FastAPI S2S round-trip for ML ETA, 2-Opt Route Optimization, and Delay Detection")
    void verifyLiveSpringBootToFastApiCommunication() {
        boolean fastApiUp = false;
        try {
            String health = RestClient.create("http://localhost:18089")
                    .get()
                    .uri("/health")
                    .retrieve()
                    .body(String.class);
            fastApiUp = health != null && health.contains("UP");
        } catch (Exception ignored) {}

        Assumptions.assumeTrue(fastApiUp, "FastAPI server on :18089 not running; skipping live bridge assertion.");

        // 1. Verify Scikit-learn Gradient Boosting model (NOT Java fallback) responds over HTTP
        AiPredictEtaResponse eta = aiGatewayService.predictEta(new AiPredictEtaRequest(
                22.4, 8.5, 2, 9, 2, ShipmentPriority.EXPRESS, null, 1.25
        ));
        assertThat(eta.modelVersion()).doesNotContain("fallback");
        assertThat(eta.predictedDurationMinutes()).isGreaterThanOrEqualTo(15);
        assertThat(eta.confidenceScore()).isGreaterThan(0.85);

        // 2. Verify Python 2-Opt Route Optimizer responds over HTTP
        AiOptimizeRouteResponse route = aiGatewayService.optimizeRoute(new AiOptimizeRouteRequest(
                28.6279, 77.3648, 600.0,
                List.of(
                        new AiWaypointDto(1L, "LT1", 1L, "PICKUP", 28.6285, 77.3652, 15.0, "EXPRESS"),
                        new AiWaypointDto(2L, "LT2", 2L, "PICKUP", 28.4949, 77.0895, 25.0, "STANDARD"),
                        new AiWaypointDto(1L, "LT1", 3L, "DELIVERY", 28.6200, 77.3550, 15.0, "EXPRESS"),
                        new AiWaypointDto(2L, "LT2", 4L, "DELIVERY", 28.4850, 77.0800, 25.0, "STANDARD")
                )
        ));
        assertThat(route.optimizationMethod()).contains("2OPT");
        assertThat(route.optimizedDistanceKm()).isLessThan(route.baselineDistanceKm());

        // 3. Verify Python Delay Detector responds over HTTP
        AiDetectDelayResponse delay = aiGatewayService.detectDelay(new AiDetectDelayRequest(
                12L, "LT100313", 30.0, 21.0, 55, 65, 11.5
        ));
        assertThat(delay.delayed()).isTrue();
        assertThat(delay.projectedDelayMinutes()).isGreaterThanOrEqualTo(15);
    }
}

