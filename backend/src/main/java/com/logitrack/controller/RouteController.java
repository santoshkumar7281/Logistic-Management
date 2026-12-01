package com.logitrack.controller;

import com.logitrack.dto.FleetAndOpsDtos.RouteOptimizeRequest;
import com.logitrack.dto.FleetAndOpsDtos.RoutePlanDto;
import com.logitrack.security.UserPrincipal;
import com.logitrack.service.RouteService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/routes")
@Tag(name = "Route Optimization & Plans", description = "Multi-stop route generation, savings comparison, and polyline retrieval")
public class RouteController {

    private final RouteService routeService;

    public RouteController(RouteService routeService) {
        this.routeService = routeService;
    }

    @PostMapping("/optimize")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Operation(summary = "Generate and persist an optimized multi-stop route plan")
    public ResponseEntity<RoutePlanDto> optimizeRoute(
            @Valid @RequestBody RouteOptimizeRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest servletRequest
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                routeService.optimizeAndSaveRoute(request, principal.getUserId(), servletRequest.getRemoteAddr()));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN', 'DRIVER')")
    public ResponseEntity<List<RoutePlanDto>> listRoutes(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(routeService.listRoutes(principal.getUserId(), principal.getRole()));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN', 'DRIVER')")
    public ResponseEntity<RoutePlanDto> getRoute(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(routeService.getRouteById(id, principal.getUserId(), principal.getRole()));
    }
}

