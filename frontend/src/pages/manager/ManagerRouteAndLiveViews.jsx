import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Navigation, Route as RouteIcon, Sparkles } from 'lucide-react';
import { aiApi, managerApi, routeApi } from '../../services/domainServices';
import LiveMap from '../../components/LiveMap';
import StatusBadge from '../../components/StatusBadge';
import { EmptyState, LoadingSpinner } from '../../components/CommonStates';
import { useRealtimeSocket } from '../../hooks/useRealtimeSocket';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';

export function ManagerRoutesView() {
  const toast = useToast();
  const [drivers, setDrivers] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [loading, setLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);

  const [driverId, setDriverId] = useState('');
  const [routeName, setRouteName] = useState('Metro Express Multi-Stop Batch');
  const [selectedShipmentIds, setSelectedShipmentIds] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [drvRes, shipRes, routeRes] = await Promise.all([
        managerApi.getDrivers(),
        managerApi.getShipments({ page: 0, size: 30 }),
        routeApi.listRoutes(),
      ]);
      setDrivers(drvRes);
      const activePool = (shipRes.content || []).filter((s) =>
        ['VERIFIED', 'DRIVER_ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'].includes(s.shipmentStatus)
      );
      setShipments(activePool);
      setRoutes(routeRes);
      if (routeRes.length > 0 && !selectedRoute) {
        setSelectedRoute(routeRes[0]);
      }
      if (drvRes.length > 0 && !driverId) {
        setDriverId(String(drvRes[0].driverId));
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [driverId, selectedRoute, toast]);

  useEffect(() => {
    loadData();
  }, []);

  const toggleShipment = (id) => {
    setSelectedShipmentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleOptimize = async (e) => {
    e.preventDefault();
    if (!driverId || selectedShipmentIds.length === 0) {
      toast.error('Select a driver and at least one shipment stop.');
      return;
    }
    setOptimizing(true);
    try {
      const created = await routeApi.optimizeAndSave({
        driverId: Number(driverId),
        routeName,
        shipmentIds: selectedShipmentIds,
      });
      toast.success(
        `Optimized route saved! Saved ${created.distanceSavedKm} km (${created.improvementPercent}% improvement).`
      );
      setSelectedRoute(created);
      setSelectedShipmentIds([]);
      setRoutes(await routeApi.listRoutes());
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setOptimizing(false);
    }
  };

  const routeMapData = useMemo(() => {
    if (!selectedRoute) return { markers: [], polylines: [] };
    const markers = (selectedRoute.stops || []).map((st) => ({
      id: st.stopId,
      type: st.stopType === 'PICKUP' ? 'PICKUP' : 'DELIVERY',
      lat: st.address?.latitude,
      lng: st.address?.longitude,
      title: `#${st.stopSequence} ${st.stopType} — ${st.trackingNumber}`,
      subtitle: `${st.address?.addressLine}, ${st.address?.city}`,
      meta: `ETA: ${formatDateTime(st.estimatedArrival)}`,
    }));

    let coords = [];
    try {
      coords = JSON.parse(selectedRoute.routeGeometryJson || '[]');
    } catch {
      coords = [];
    }
    return {
      markers,
      polylines: coords.length > 1 ? [{ id: 'opt-route', positions: coords, color: '#2563EB', weight: 5 }] : [],
    };
  }, [selectedRoute]);

  if (loading) return <LoadingSpinner label="Loading route optimization workspace..." />;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Left Column: Route Optimizer Builder */}
      <form onSubmit={handleOptimize} className="card-surface p-5 space-y-4 h-fit text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-blue-600" />
          <h2 className="text-sm font-bold text-slate-900">AI Multi-Stop Route Optimizer</h2>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Route Batch Name</label>
          <input
            type="text"
            required
            value={routeName}
            onChange={(e) => setRouteName(e.target.value)}
            className="input-field text-xs"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Assign Driver</label>
          <select value={driverId} onChange={(e) => setDriverId(e.target.value)} className="input-field text-xs">
            {drivers.map((d) => (
              <option key={d.driverId} value={d.driverId}>
                {d.fullName} ({d.currentVehicle?.registrationNumber || 'No Vehicle'})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">
            Select Shipments to Sequence ({selectedShipmentIds.length} chosen)
          </label>
          <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {shipments.map((s) => (
              <label key={s.shipmentId} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={selectedShipmentIds.includes(s.shipmentId)}
                  onChange={() => toggleShipment(s.shipmentId)}
                />
                <div className="min-w-0 flex-1">
                  <span className="font-mono font-bold text-slate-900">{s.trackingNumber}</span>{' '}
                  <StatusBadge status={s.priority} />
                  <p className="truncate text-slate-500">
                    {s.pickupCity} → {s.deliveryCity} ({s.weight} kg)
                  </p>
                </div>
              </label>
            ))}
          </div>
        </div>

        <button type="submit" disabled={optimizing} className="btn-primary w-full">
          <RouteIcon className="h-4 w-4" />
          {optimizing ? 'Running 2-Opt Route Solver...' : 'Optimize & Publish Route'}
        </button>

        {routes.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            <p className="font-semibold text-slate-700 mb-2">Saved Route Plans</p>
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {routes.map((r) => (
                <button
                  key={r.routeId}
                  type="button"
                  onClick={() => setSelectedRoute(r)}
                  className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                    selectedRoute?.routeId === r.routeId
                      ? 'border-blue-600 bg-blue-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="font-bold text-slate-900">{r.routeName}</p>
                  <p className="text-[11px] text-slate-500">
                    {r.driverName} • {r.totalDistanceKm} km ({r.stops?.length || 0} stops)
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Right 2 Columns: Map & Stop Sequence Comparison */}
      <div className="space-y-5 lg:col-span-2">
        {selectedRoute ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="card-surface p-4">
                <p className="text-slate-500">Optimized Distance</p>
                <p className="mt-1 text-lg font-extrabold text-blue-600">{selectedRoute.totalDistanceKm} km</p>
              </div>
              <div className="card-surface p-4">
                <p className="text-slate-500">Original Baseline</p>
                <p className="mt-1 text-lg font-extrabold text-slate-700">{selectedRoute.baselineDistanceKm} km</p>
              </div>
              <div className="card-surface p-4">
                <p className="text-slate-500">Travel Saved</p>
                <p className="mt-1 text-lg font-extrabold text-emerald-600">
                  {selectedRoute.distanceSavedKm} km ({selectedRoute.improvementPercent}%)
                </p>
              </div>
              <div className="card-surface p-4">
                <p className="text-slate-500">Est. Duration</p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">
                  {selectedRoute.estimatedDurationMinutes} mins
                </p>
              </div>
            </div>

            <div className="card-surface p-4">
              <LiveMap
                markers={routeMapData.markers}
                polylines={routeMapData.polylines}
                heightClass="h-80"
              />
            </div>

            <div className="card-surface p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Ordered Stop Sequence ({selectedRoute.optimizationMethod})
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {(selectedRoute.stops || []).map((st) => (
                  <div key={st.stopId} className="flex items-center justify-between py-2.5 gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-[11px] font-bold text-white">
                        {st.stopSequence}
                      </span>
                      <div>
                        <p className="font-bold text-slate-900">
                          {st.stopType} • <span className="font-mono">{st.trackingNumber}</span>
                        </p>
                        <p className="text-slate-500">
                          {st.address?.addressLine}, {st.address?.city}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={st.stopStatus} />
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <EmptyState title="Select or generate a route plan to view map stops" />
        )}
      </div>
    </div>
  );
}

export function ManagerLiveTrackingView() {
  const toast = useToast();
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [delayResults, setDelayResults] = useState({});

  const refreshLive = useCallback(async () => {
    try {
      setDeliveries(await managerApi.getActiveDeliveries());
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    refreshLive();
  }, [refreshLive]);

  const { connected } = useRealtimeSocket({
    enabled: true,
    destinations: [
      { topic: '/topic/manager/fleet', onMessage: () => refreshLive() },
      {
        topic: '/topic/manager/alerts',
        onMessage: (alert) => {
          toast.warning(`Delay Alert (${alert.trackingNumber}): ${alert.reason}`);
          refreshLive();
        },
      },
    ],
    onPollFallback: refreshLive,
    pollIntervalMs: 10000,
  });

  const runDelayCheck = async (m) => {
    try {
      const res = await aiApi.detectDelay({
        shipmentId: m.shipmentId || 0,
        trackingNumber: m.trackingNumber,
        totalDistanceKm: Number(m.totalDistanceKm || 15.0),
        remainingDistanceKm: Number(m.remainingDistanceKm ?? 6.0),
        elapsedMinutes: Number(m.elapsedMinutes || 15),
        predictedDurationMinutes: Number(m.etaMinutes || 45),
        currentSpeedKmh: m.speedKmh != null ? Number(m.speedKmh) : 24.0,
      });
      setDelayResults((prev) => ({ ...prev, [m.trackingNumber]: res }));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const markers = deliveries.flatMap((m) => [
    {
      id: `pick-${m.trackingNumber}`,
      type: 'PICKUP',
      lat: m.pickupLatitude,
      lng: m.pickupLongitude,
      title: `Pickup: ${m.trackingNumber}`,
      subtitle: m.pickupLabel,
    },
    {
      id: `drv-${m.trackingNumber}`,
      type: 'DRIVER',
      lat: m.driverLatitude,
      lng: m.driverLongitude,
      title: `${m.driverName} (${m.vehicleRegistration})`,
      subtitle: `${m.trackingNumber} • ${m.shipmentStatus}`,
      meta: `ETA ~${m.etaMinutes} mins • ${m.telemetrySource === 'REAL_GPS' ? 'Real GPS' : 'Simulated GPS'}`,
    },
    {
      id: `dst-${m.trackingNumber}`,
      type: 'DELIVERY',
      lat: m.deliveryLatitude,
      lng: m.deliveryLongitude,
      title: `Destination: ${m.trackingNumber}`,
      subtitle: m.deliveryLabel,
    },
  ]);

  const polylines = deliveries.map((m) => ({
    id: `pl-${m.trackingNumber}`,
    positions: [
      [Number(m.pickupLatitude), Number(m.pickupLongitude)],
      [Number(m.driverLatitude), Number(m.driverLongitude)],
      [Number(m.deliveryLatitude), Number(m.deliveryLongitude)],
    ],
    color: m.delayFlagged ? '#EF4444' : '#2563EB',
  }));

  if (loading) return <LoadingSpinner label="Connecting to live fleet telemetry..." />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-600">
          Telemetry Channel:{' '}
          <strong className={connected ? 'text-emerald-600' : 'text-amber-600'}>
            {connected ? 'WebSocket STOMP Live' : 'HTTP Polling Fallback Active'}
          </strong>
        </span>
        <span className="text-slate-500">{deliveries.length} active shipments on road</span>
      </div>

      <LiveMap markers={markers} polylines={polylines} heightClass="h-96" />

      {!deliveries.length ? (
        <EmptyState title="No active road deliveries at this moment" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {deliveries.map((m) => {
            const delayEval = delayResults[m.trackingNumber];
            return (
              <div key={m.trackingNumber} className="card-surface p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-sm font-extrabold text-slate-900">{m.trackingNumber}</span>
                    <StatusBadge status={m.shipmentStatus} />
                    <StatusBadge status={m.riskLevel || 'LOW'} />
                    <StatusBadge status={m.telemetrySource || 'SIMULATED_GPS'} />
                  </div>
                  {m.delayFlagged && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 font-bold text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5" /> Delay Risk
                    </span>
                  )}
                </div>
                <p className="text-slate-700 font-semibold">
                  Driver: {m.driverName} ({m.driverPhone}) • {m.vehicleRegistration}
                </p>
                <p className="text-slate-500">
                  Origin: {m.pickupLabel} → Drop: {m.deliveryLabel}
                </p>
                <div className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  <span>
                    <strong>Remaining:</strong> {m.remainingDistanceKm ?? '—'} km / {m.totalDistanceKm ?? '—'} km
                  </span>
                  <span>
                    <strong>Speed:</strong> {m.speedKmh ?? '—'} km/h
                  </span>
                  <span>
                    <strong>ETA:</strong> ~{m.etaMinutes} mins ({formatDateTime(m.estimatedArrival)})
                  </span>
                </div>
                {delayEval && (
                  <div className="rounded-lg bg-slate-50 p-2.5 text-slate-700 border border-slate-200">
                    <strong>AI Risk ({delayEval.riskLevel}):</strong> {delayEval.reason}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => runDelayCheck(m)}
                  className="btn-secondary w-full py-1.5 text-xs"
                >
                  <Navigation className="h-3.5 w-3.5" /> Evaluate Real-Time Delay Risk
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

