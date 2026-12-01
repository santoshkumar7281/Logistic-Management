package com.logitrack.entity;

import com.logitrack.entity.enums.RecommendationActionType;
import com.logitrack.entity.enums.RecommendationStatus;
import com.logitrack.entity.enums.RiskLevel;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "dispatch_recommendations")
public class DispatchRecommendation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "recommendation_id")
    private Long recommendationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "shipment_id", nullable = false)
    private Shipment shipment;

    @Enumerated(EnumType.STRING)
    @Column(name = "action_type", nullable = false, length = 30)
    private RecommendationActionType actionType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recommended_driver_id")
    private User recommendedDriver;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recommended_vehicle_id")
    private Vehicle recommendedVehicle;

    @Column(name = "suitability_score", precision = 5, scale = 2)
    private BigDecimal suitabilityScore;

    @Column(name = "estimated_eta_minutes")
    private Integer estimatedEtaMinutes;

    @Enumerated(EnumType.STRING)
    @Column(name = "risk_level", nullable = false, length = 16)
    private RiskLevel riskLevel = RiskLevel.LOW;

    @Column(name = "risk_score", nullable = false, precision = 5, scale = 4)
    private BigDecimal riskScore = new BigDecimal("0.1500");

    @Column(name = "reason", nullable = false, length = 500)
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(name = "recommendation_status", nullable = false, length = 20)
    private RecommendationStatus recommendationStatus = RecommendationStatus.PENDING;

    @Column(name = "manager_remarks", length = 300)
    private String managerRemarks;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "decided_by")
    private User decidedBy;

    @Column(name = "decided_at")
    private Instant decidedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
        if (this.recommendationStatus == null) {
            this.recommendationStatus = RecommendationStatus.PENDING;
        }
        if (this.riskLevel == null) {
            this.riskLevel = RiskLevel.LOW;
        }
        if (this.riskScore == null) {
            this.riskScore = new BigDecimal("0.1500");
        }
    }

    public Long getRecommendationId() { return recommendationId; }
    public void setRecommendationId(Long recommendationId) { this.recommendationId = recommendationId; }

    public Shipment getShipment() { return shipment; }
    public void setShipment(Shipment shipment) { this.shipment = shipment; }

    public RecommendationActionType getActionType() { return actionType; }
    public void setActionType(RecommendationActionType actionType) { this.actionType = actionType; }

    public User getRecommendedDriver() { return recommendedDriver; }
    public void setRecommendedDriver(User recommendedDriver) { this.recommendedDriver = recommendedDriver; }

    public Vehicle getRecommendedVehicle() { return recommendedVehicle; }
    public void setRecommendedVehicle(Vehicle recommendedVehicle) { this.recommendedVehicle = recommendedVehicle; }

    public BigDecimal getSuitabilityScore() { return suitabilityScore; }
    public void setSuitabilityScore(BigDecimal suitabilityScore) { this.suitabilityScore = suitabilityScore; }

    public Integer getEstimatedEtaMinutes() { return estimatedEtaMinutes; }
    public void setEstimatedEtaMinutes(Integer estimatedEtaMinutes) { this.estimatedEtaMinutes = estimatedEtaMinutes; }

    public RiskLevel getRiskLevel() { return riskLevel; }
    public void setRiskLevel(RiskLevel riskLevel) { this.riskLevel = riskLevel; }

    public BigDecimal getRiskScore() { return riskScore; }
    public void setRiskScore(BigDecimal riskScore) { this.riskScore = riskScore; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }

    public RecommendationStatus getRecommendationStatus() { return recommendationStatus; }
    public void setRecommendationStatus(RecommendationStatus recommendationStatus) { this.recommendationStatus = recommendationStatus; }

    public String getManagerRemarks() { return managerRemarks; }
    public void setManagerRemarks(String managerRemarks) { this.managerRemarks = managerRemarks; }

    public User getDecidedBy() { return decidedBy; }
    public void setDecidedBy(User decidedBy) { this.decidedBy = decidedBy; }

    public Instant getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Instant decidedAt) { this.decidedAt = decidedAt; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
