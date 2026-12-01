package com.logitrack.entity;

import com.logitrack.entity.enums.RiskLevel;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;

@Entity
@Table(name = "delivery_predictions")
public class DeliveryPrediction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "prediction_id")
    private Long predictionId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "shipment_id", nullable = false)
    private Shipment shipment;

    @Column(name = "predicted_duration", nullable = false)
    private Integer predictedDuration;

    @Column(name = "predicted_arrival", nullable = false)
    private LocalDateTime predictedArrival;

    @Column(name = "actual_duration")
    private Integer actualDuration;

    @Column(name = "model_version", nullable = false, length = 50)
    private String modelVersion;

    @Column(name = "risk_score", nullable = false, precision = 5, scale = 4)
    private BigDecimal riskScore = new BigDecimal("0.1500");

    @Enumerated(EnumType.STRING)
    @Column(name = "risk_level", nullable = false, length = 16)
    private RiskLevel riskLevel = RiskLevel.LOW;

    @Column(name = "predicted_delay_minutes", nullable = false)
    private Integer predictedDelayMinutes = 0;

    @Column(name = "risk_factors", length = 500)
    private String riskFactors;

    @Column(name = "delay_flagged", nullable = false)
    private Boolean delayFlagged = false;

    @Column(name = "prediction_created_at", nullable = false, updatable = false)
    private Instant predictionCreatedAt;

    @PrePersist
    protected void onCreate() {
        if (this.predictionCreatedAt == null) {
            this.predictionCreatedAt = Instant.now();
        }
        if (this.delayFlagged == null) {
            this.delayFlagged = false;
        }
        if (this.riskScore == null) {
            this.riskScore = new BigDecimal("0.1500");
        }
        if (this.riskLevel == null) {
            this.riskLevel = RiskLevel.LOW;
        }
        if (this.predictedDelayMinutes == null) {
            this.predictedDelayMinutes = 0;
        }
    }

    public Long getPredictionId() { return predictionId; }
    public void setPredictionId(Long predictionId) { this.predictionId = predictionId; }

    public Shipment getShipment() { return shipment; }
    public void setShipment(Shipment shipment) { this.shipment = shipment; }

    public Integer getPredictedDuration() { return predictedDuration; }
    public void setPredictedDuration(Integer predictedDuration) { this.predictedDuration = predictedDuration; }

    public LocalDateTime getPredictedArrival() { return predictedArrival; }
    public void setPredictedArrival(LocalDateTime predictedArrival) { this.predictedArrival = predictedArrival; }

    public Integer getActualDuration() { return actualDuration; }
    public void setActualDuration(Integer actualDuration) { this.actualDuration = actualDuration; }

    public String getModelVersion() { return modelVersion; }
    public void setModelVersion(String modelVersion) { this.modelVersion = modelVersion; }

    public BigDecimal getRiskScore() { return riskScore; }
    public void setRiskScore(BigDecimal riskScore) { this.riskScore = riskScore; }

    public RiskLevel getRiskLevel() { return riskLevel; }
    public void setRiskLevel(RiskLevel riskLevel) { this.riskLevel = riskLevel; }

    public Integer getPredictedDelayMinutes() { return predictedDelayMinutes; }
    public void setPredictedDelayMinutes(Integer predictedDelayMinutes) { this.predictedDelayMinutes = predictedDelayMinutes; }

    public String getRiskFactors() { return riskFactors; }
    public void setRiskFactors(String riskFactors) { this.riskFactors = riskFactors; }

    public Boolean getDelayFlagged() { return delayFlagged; }
    public void setDelayFlagged(Boolean delayFlagged) { this.delayFlagged = delayFlagged; }

    public Instant getPredictionCreatedAt() { return predictionCreatedAt; }
    public void setPredictionCreatedAt(Instant predictionCreatedAt) { this.predictionCreatedAt = predictionCreatedAt; }
}
