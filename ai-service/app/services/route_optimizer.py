import json
import math
import os
from typing import List, Optional, Set, Tuple

import httpx

from app.schemas.ai_schemas import (
    OptimizeRouteRequest,
    OptimizeRouteResponse,
    OptimizedStopOutput,
    WaypointInput,
)

EARTH_RADIUS_KM = 6371.0
URBAN_ROAD_FACTOR = 1.28
PRIORITY_URGENCY = {"SAME_DAY": 0.72, "EXPRESS": 0.86, "STANDARD": 1.00}


def haversine_road_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    if abs(lat1 - lat2) < 1e-7 and abs(lon1 - lon2) < 1e-7:
        return 0.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2.0) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lon / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return EARTH_RADIUS_KM * c * URBAN_ROAD_FACTOR


class RouteOptimizationService:
    """
    Optimizes multi-stop pickup & delivery sequences using:
      1. OSRM Table/Route road distances (with deterministic Haversine fallback)
      2. Precedence- & Vehicle-Capacity-Constrained Priority Nearest Neighbor
      3. 2-Opt Local Search refinement preserving pickup-before-delivery & capacity
    """

    def __init__(self) -> None:
        self.osrm_base_url = os.getenv("OSRM_BASE_URL", "https://router.project-osrm.org").rstrip("/")
        self.enable_live_osrm = os.getenv("ENABLE_LIVE_OSRM", "true").lower() == "true"

    def optimize(self, req: OptimizeRouteRequest) -> OptimizeRouteResponse:
        points: List[Tuple[float, float]] = [(req.startLatitude, req.startLongitude)] + [
            (wp.latitude, wp.longitude) for wp in req.waypoints
        ]
        n_wp = len(req.waypoints)

        dist_matrix, used_osrm = self._build_distance_matrix(points)

        # Baseline order [1, 2, ..., n_wp]
        baseline_order = list(range(1, n_wp + 1))
        baseline_km = self._tour_distance(baseline_order, dist_matrix)

        # Initial Shipments already onboard (DELIVERY present without matching PICKUP in waypoints)
        shipments_with_pickup = {
            wp.shipmentId for wp in req.waypoints if wp.stopType == "PICKUP"
        }
        initial_picked_up = {
            wp.shipmentId
            for wp in req.waypoints
            if wp.stopType == "DELIVERY" and wp.shipmentId not in shipments_with_pickup
        }
        initial_load = sum(
            wp.weightKg
            for wp in req.waypoints
            if wp.stopType == "DELIVERY" and wp.shipmentId in initial_picked_up
        )

        # Step 1: Priority & Capacity-Constrained Nearest Neighbor
        nn_order = self._priority_nearest_neighbor(
            req.waypoints,
            dist_matrix,
            req.vehicleCapacityKg,
            initial_picked_up,
            initial_load,
        )

        # Step 2: 2-Opt Local Search Refinement
        refined_order = self._two_opt_refinement(
            nn_order,
            req.waypoints,
            dist_matrix,
            req.vehicleCapacityKg,
            initial_picked_up,
            initial_load,
        )

        opt_km = self._tour_distance(refined_order, dist_matrix)
        if opt_km > baseline_km and self._is_feasible(
            baseline_order, req.waypoints, req.vehicleCapacityKg, initial_picked_up, initial_load
        ):
            refined_order = baseline_order
            opt_km = baseline_km

        opt_km = round(opt_km, 2)
        baseline_km = round(max(baseline_km, opt_km), 2)
        saved_km = round(max(0.0, baseline_km - opt_km), 2)
        improvement_pct = round((saved_km / baseline_km) * 100.0, 1) if baseline_km > 0 else 0.0

        ordered_stops: List[OptimizedStopOutput] = []
        ordered_coords: List[List[float]] = [[req.startLatitude, req.startLongitude]]
        prev_idx = 0
        cum_eta_mins = 0

        for seq_num, node_idx in enumerate(refined_order, start=1):
            wp = req.waypoints[node_idx - 1]
            leg_km = dist_matrix[prev_idx][node_idx]
            leg_mins = int(round((leg_km / 27.0) * 60.0)) + 5
            cum_eta_mins += max(3, leg_mins)

            ordered_stops.append(
                OptimizedStopOutput(
                    sequence=seq_num,
                    shipmentId=wp.shipmentId,
                    trackingNumber=wp.trackingNumber,
                    addressId=wp.addressId,
                    stopType=wp.stopType,
                    latitude=wp.latitude,
                    longitude=wp.longitude,
                    cumulativeEtaMinutes=cum_eta_mins,
                )
            )
            ordered_coords.append([wp.latitude, wp.longitude])
            prev_idx = node_idx

        geometry_coords = self._fetch_osrm_polyline(ordered_coords) if used_osrm else ordered_coords
        method_name = "OSRM_PRIORITY_NN_2OPT" if used_osrm else "HAVERSINE_PRIORITY_NN_2OPT"

        return OptimizeRouteResponse(
            orderedStops=ordered_stops,
            optimizedDistanceKm=opt_km,
            baselineDistanceKm=baseline_km,
            distanceSavedKm=saved_km,
            improvementPercent=improvement_pct,
            estimatedDurationMinutes=max(12, cum_eta_mins),
            optimizationMethod=method_name,
            routeGeometryJson=json.dumps(geometry_coords),
        )

    def _priority_nearest_neighbor(
        self,
        waypoints: List[WaypointInput],
        dist_matrix: List[List[float]],
        capacity_kg: float,
        initial_picked_up: Set[int],
        initial_load: float,
    ) -> List[int]:
        unvisited = set(range(1, len(waypoints) + 1))
        picked_up = set(initial_picked_up)
        current_load = initial_load
        cur_node = 0
        tour: List[int] = []

        while unvisited:
            best_node: Optional[int] = None
            best_cost = float("inf")

            for cand in unvisited:
                wp = waypoints[cand - 1]
                if wp.stopType == "DELIVERY" and wp.shipmentId not in picked_up:
                    continue
                if wp.stopType == "PICKUP" and (current_load + wp.weightKg > capacity_kg * 1.001):
                    continue

                raw_dist = dist_matrix[cur_node][cand]
                urgency = PRIORITY_URGENCY.get(wp.priority, 1.0)
                score = raw_dist * urgency
                if score < best_cost:
                    best_cost = score
                    best_node = cand

            if best_node is None:
                # Relax capacity if single oversized parcel exceeds nominal limit
                for cand in unvisited:
                    wp = waypoints[cand - 1]
                    if wp.stopType == "DELIVERY" and wp.shipmentId not in picked_up:
                        continue
                    best_node = cand
                    break
            if best_node is None:
                best_node = next(iter(unvisited))

            unvisited.remove(best_node)
            tour.append(best_node)
            chosen_wp = waypoints[best_node - 1]
            if chosen_wp.stopType == "PICKUP":
                picked_up.add(chosen_wp.shipmentId)
                current_load += chosen_wp.weightKg
            else:
                current_load = max(0.0, current_load - chosen_wp.weightKg)
            cur_node = best_node

        return tour

    def _two_opt_refinement(
        self,
        tour: List[int],
        waypoints: List[WaypointInput],
        dist_matrix: List[List[float]],
        capacity_kg: float,
        initial_picked_up: Set[int],
        initial_load: float,
    ) -> List[int]:
        n = len(tour)
        if n < 3:
            return tour

        best = list(tour)
        best_dist = self._tour_distance(best, dist_matrix)
        improved = True
        iterations = 0

        while improved and iterations < 60:
            improved = False
            iterations += 1
            for i in range(n - 1):
                for k in range(i + 1, n):
                    candidate = best[:i] + list(reversed(best[i : k + 1])) + best[k + 1 :]
                    if not self._is_feasible(
                        candidate, waypoints, capacity_kg, initial_picked_up, initial_load
                    ):
                        continue
                    cand_dist = self._tour_distance(candidate, dist_matrix)
                    if cand_dist + 1e-6 < best_dist:
                        best = candidate
                        best_dist = cand_dist
                        improved = True
        return best

    def _is_feasible(
        self,
        tour: List[int],
        waypoints: List[WaypointInput],
        capacity_kg: float,
        initial_picked_up: Set[int],
        initial_load: float,
    ) -> bool:
        picked = set(initial_picked_up)
        load = initial_load
        for idx in tour:
            wp = waypoints[idx - 1]
            if wp.stopType == "DELIVERY":
                if wp.shipmentId not in picked:
                    return False
                load = max(0.0, load - wp.weightKg)
            else:
                if load + wp.weightKg > capacity_kg * 1.001 and capacity_kg >= wp.weightKg:
                    return False
                picked.add(wp.shipmentId)
                load += wp.weightKg
        return True

    def _tour_distance(self, tour: List[int], dist_matrix: List[List[float]]) -> float:
        total = 0.0
        prev = 0
        for node in tour:
            total += dist_matrix[prev][node]
            prev = node
        return total

    def _build_distance_matrix(
        self, points: List[Tuple[float, float]]
    ) -> Tuple[List[List[float]], bool]:
        n = len(points)
        if self.enable_live_osrm and 2 <= n <= 25:
            try:
                coord_str = ";".join(f"{lng:.6f},{lat:.6f}" for lat, lng in points)
                url = f"{self.osrm_base_url}/table/v1/driving/{coord_str}?annotations=distance"
                with httpx.Client(timeout=1.8) as client:
                    resp = client.get(url)
                    if resp.status_code == 200:
                        data = resp.json()
                        if data.get("code") == "Ok" and "distances" in data:
                            mat = [
                                [
                                    (val / 1000.0) if val is not None else 9999.0
                                    for val in row
                                ]
                                for row in data["distances"]
                            ]
                            return mat, True
            except Exception:
                pass

        mat = [
            [
                haversine_road_km(points[i][0], points[i][1], points[j][0], points[j][1])
                for j in range(n)
            ]
            for i in range(n)
        ]
        return mat, False

    def _fetch_osrm_polyline(self, ordered_coords: List[List[float]]) -> List[List[float]]:
        if len(ordered_coords) < 2:
            return ordered_coords
        try:
            coord_str = ";".join(f"{c[1]:.6f},{c[0]:.6f}" for c in ordered_coords)
            url = f"{self.osrm_base_url}/route/v1/driving/{coord_str}?overview=full&geometries=geojson"
            with httpx.Client(timeout=1.8) as client:
                resp = client.get(url)
                if resp.status_code == 200:
                    data = resp.json()
                    routes = data.get("routes", [])
                    if routes:
                        lon_lat_pairs = routes[0]["geometry"]["coordinates"]
                        return [[round(pt[1], 6), round(pt[0], 6)] for pt in lon_lat_pairs]
        except Exception:
            pass
        return ordered_coords

