package com.logitrack.entity;

import com.logitrack.entity.enums.RouteStatus;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "route_plans")
public class RoutePlan {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "route_id")
    private Long routeId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "driver_id", nullable = false)
    private User driver;

    @Column(name = "route_name", nullable = false, length = 120)
    private String routeName;

    @Column(name = "total_distance", nullable = false, precision = 8, scale = 2)
    private BigDecimal totalDistance;

    @Column(name = "baseline_distance", precision = 8, scale = 2)
    private BigDecimal baselineDistance;

    @Column(name = "estimated_duration", nullable = false)
    private Integer estimatedDuration;

    @Column(name = "optimization_method", nullable = false, length = 60)
    private String optimizationMethod;

    @Enumerated(EnumType.STRING)
    @Column(name = "route_status", nullable = false, length = 20)
    private RouteStatus routeStatus = RouteStatus.ACTIVE;

    @JdbcTypeCode(SqlTypes.LONGVARCHAR)
    @Column(name = "route_geometry_json")
    private String routeGeometryJson;

    @OneToMany(mappedBy = "routePlan", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("stopSequence ASC")
    private List<RouteStop> stops = new ArrayList<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
        if (this.routeStatus == null) {
            this.routeStatus = RouteStatus.ACTIVE;
        }
    }

    public Long getRouteId() { return routeId; }
    public void setRouteId(Long routeId) { this.routeId = routeId; }

    public User getDriver() { return driver; }
    public void setDriver(User driver) { this.driver = driver; }

    public String getRouteName() { return routeName; }
    public void setRouteName(String routeName) { this.routeName = routeName; }

    public BigDecimal getTotalDistance() { return totalDistance; }
    public void setTotalDistance(BigDecimal totalDistance) { this.totalDistance = totalDistance; }

    public BigDecimal getBaselineDistance() { return baselineDistance; }
    public void setBaselineDistance(BigDecimal baselineDistance) { this.baselineDistance = baselineDistance; }

    public Integer getEstimatedDuration() { return estimatedDuration; }
    public void setEstimatedDuration(Integer estimatedDuration) { this.estimatedDuration = estimatedDuration; }

    public String getOptimizationMethod() { return optimizationMethod; }
    public void setOptimizationMethod(String optimizationMethod) { this.optimizationMethod = optimizationMethod; }

    public RouteStatus getRouteStatus() { return routeStatus; }
    public void setRouteStatus(RouteStatus routeStatus) { this.routeStatus = routeStatus; }

    public String getRouteGeometryJson() { return routeGeometryJson; }
    public void setRouteGeometryJson(String routeGeometryJson) { this.routeGeometryJson = routeGeometryJson; }

    public List<RouteStop> getStops() { return stops; }
    public void setStops(List<RouteStop> stops) { this.stops = stops; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}

