import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Gauge,
  Navigation,
  Package,
} from 'lucide-react';
import { managerApi } from '../../services/domainServices';
import StatCard from '../../components/StatCard';
import LiveMap from '../../components/LiveMap';
import AiRiskMonitorPanel from '../../components/AiRiskMonitorPanel';
import AiRecommendationsCenter from '../../components/AiRecommendationsCenter';
import { ErrorState, LoadingSpinner } from '../../components/CommonStates';
import { useRealtimeSocket } from '../../hooks/useRealtimeSocket';
import { extractErrorMessage, formatNumber } from '../../utils/formatters';

const RISK_COLORS = {
  LOW: '#10B981',
  MEDIUM: '#F59E0B',
  HIGH: '#EF4444',
};

const STATUS_COLORS = {
  PENDING: '#F59E0B',
  IN_TRANSIT: '#2563EB',
  DELIVERED: '#10B981',
  DELAYED_OR_FAILED: '#EF4444',
};

export default function ManagerOverviewView() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await managerApi.getDashboard();
      setData(res);
      setError('');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useRealtimeSocket({
    enabled: true,
    destinations: [
      { topic: '/topic/manager/fleet', onMessage: () => loadDashboard() },
      { topic: '/topic/manager/alerts', onMessage: () => loadDashboard() },
    ],
    onPollFallback: loadDashboard,
    pollIntervalMs: 15000,
  });

  const mapMarkers = useMemo(() => {
    if (!data?.liveFleetMarkers) return [];
    const list = [];
    data.liveFleetMarkers.forEach((m) => {
      list.push({
        id: `pick-${m.trackingNumber}`,
        type: 'PICKUP',
        lat: m.pickupLatitude,
        lng: m.pickupLongitude,
        title: `Origin: ${m.trackingNumber}`,
        subtitle: m.pickupLabel,
      });
      list.push({
        id: `drv-${m.trackingNumber}`,
        type: 'DRIVER',
        lat: m.driverLatitude,
        lng: m.driverLongitude,
        title: `Driver: ${m.driverName} (${m.vehicleRegistration})`,
        subtitle: `Shipment: ${m.trackingNumber} (${m.shipmentStatus})`,
        meta: `ETA: ~${m.etaMinutes}m • ${
          m.telemetrySource === 'REAL_GPS' ? 'Real GPS' : 'Simulated GPS'
        }`,
      });
      list.push({
        id: `drop-${m.trackingNumber}`,
        type: 'DELIVERY',
        lat: m.deliveryLatitude,
        lng: m.deliveryLongitude,
        title: `Drop: ${m.trackingNumber}`,
        subtitle: m.deliveryLabel,
      });
    });
    return list;
  }, [data]);

  const mapLines = useMemo(() => {
    if (!data?.liveFleetMarkers) return [];
    return data.liveFleetMarkers.map((m) => ({
      id: `line-${m.trackingNumber}`,
      positions: [
        [Number(m.pickupLatitude), Number(m.pickupLongitude)],
        [Number(m.driverLatitude), Number(m.driverLongitude)],
        [Number(m.deliveryLatitude), Number(m.deliveryLongitude)],
      ],
      color: m.delayFlagged ? '#EF4444' : '#2563EB',
    }));
  }, [data]);

  if (loading) return <LoadingSpinner label="Loading logistics operations command center..." />;
  if (error) return <ErrorState message={error} onRetry={loadDashboard} />;
  if (!data) return null;

  const activeDeliveries = Number(data.assignedShipments || 0) + Number(data.inTransitShipments || 0);
  const availSlices = [
    { name: 'Available', value: data.availableDrivers, color: '#10B981' },
    { name: 'Busy', value: data.busyDrivers, color: '#F59E0B' },
    { name: 'Offline', value: data.offlineDrivers, color: '#94A3B8' },
  ];
  const totalDrivers = data.availableDrivers + data.busyDrivers + data.offlineDrivers;

  const riskChartData = (data.riskDistribution || []).map((r) => ({
    name: r.status,
    count: r.count,
    percentage: r.percentage,
    color: RISK_COLORS[r.status] || '#64748B',
  }));

  const statusChartData = (data.statusDistribution || []).map((s) => ({
    name: s.status.replace(/_/g, ' '),
    count: s.count,
    percentage: s.percentage,
    color: STATUS_COLORS[s.status] || '#2563EB',
  }));

  return (
    <div className="space-y-6">
      {/* Manager Live Fleet Command Strip */}
      <div className="relative overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-r from-[#06142c] via-[#0c2347] to-[#07152e] p-4 sm:p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                Real-Time Dispatch &amp; Predictive AI Risk Operations
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              {activeDeliveries} active deliveries monitored • {data.pendingRecommendationsCount ?? 0} AI dispatch recommendations awaiting review
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/manager/live-tracking')}
            className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25"
          >
            Open Live Fleet Radar →
          </button>
        </div>
      </div>

      {/* 6 Logistics Operations KPI Row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          title="Total Shipments"
          value={formatNumber(data.totalShipments)}
          subtitle={`${data.pendingShipments} pending review`}
          icon={Package}
          tone="blue"
        />
        <StatCard
          title="Active Deliveries"
          value={formatNumber(activeDeliveries)}
          subtitle={`${data.inTransitShipments} currently on road`}
          icon={Navigation}
          tone="indigo"
        />
        <StatCard
          title="Completed"
          value={formatNumber(data.deliveredShipments)}
          subtitle="OTP-verified deliveries"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Delayed / High Risk"
          value={formatNumber(data.delayedShipments ?? data.failedDeliveries)}
          subtitle={`${data.failedDeliveries} failed attempts`}
          icon={AlertTriangle}
          tone="rose"
        />
        <StatCard
          title="Available Vehicles"
          value={`${data.availableVehicles ?? 0} / ${data.totalVehicles ?? 0}`}
          subtitle="Ready for dispatch"
          icon={Car}
          tone="emerald"
        />
        <StatCard
          title="Fleet Utilization"
          value={`${data.fleetUtilizationPercent ?? 0}%`}
          subtitle="Active vehicles in use"
          icon={Gauge}
          tone="amber"
        />
      </div>

      {/* Main Operations Grid: Live 3-Pin Map + Analytics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card-surface p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Real-Time Shipment &amp; Fleet Tracking Map
                </h2>
                <p className="text-xs text-slate-500">
                  Showing Pickup (green), Live Driver (blue), Destination (red) &amp; ETA across{' '}
                  {data.liveFleetMarkers?.length || 0} active dispatches
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/manager/live-tracking')}
                className="text-xs font-bold text-blue-600 hover:text-blue-700"
              >
                Full Screen Monitor →
              </button>
            </div>
            <LiveMap markers={mapMarkers} polylines={mapLines} heightClass="h-80" />
          </div>

          {/* Delivery Risk Statistics & Shipment Status Charts */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="card-surface p-5">
              <h2 className="text-sm font-bold text-slate-900 mb-1">
                AI Delivery Risk Breakdown
              </h2>
              <p className="text-xs text-slate-500 mb-3">
                Active shipments by ML risk category (Low / Medium / High)
              </p>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={riskChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Shipments" radius={[6, 6, 0, 0]}>
                      {riskChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-5">
              <h2 className="text-sm font-bold text-slate-900 mb-1">
                Shipment Status Distribution
              </h2>
              <p className="text-xs text-slate-500 mb-3">
                Overall parcel pipeline distribution
              </p>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusChartData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" width={92} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Shipments" radius={[0, 6, 6, 0]}>
                      {statusChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="card-surface p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-1">7-Day Delivery Performance</h2>
            <p className="text-xs text-slate-500 mb-4">Daily completed vs failed deliveries</p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.weeklyPerformance || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="delivered" name="Delivered" fill="#10B981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="failed" name="Failed" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right Column: Driver Availability Donut + Operations Queue */}
        <div className="space-y-6">
          <div className="card-surface p-5">
            <h2 className="text-sm font-bold text-slate-900">Driver Availability</h2>
            <p className="text-xs text-slate-500 mb-2">{totalDrivers} fleet drivers</p>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={availSlices}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {availSlices.map((s) => (
                      <Cell key={s.name} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 text-xs">
              {availSlices.map((s) => (
                <div key={s.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.name}
                  </span>
                  <span className="font-bold text-slate-900">{s.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Today&apos;s Operations Queue</h2>
            <div className="divide-y divide-slate-100 text-xs">
              <button
                type="button"
                onClick={() => navigate('/manager/shipments?status=PENDING')}
                className="flex w-full items-center justify-between py-2.5 hover:text-blue-600"
              >
                <span>New Shipment Requests (Pending)</span>
                <span className="font-extrabold text-blue-600">{data.pendingShipments}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/manager/assignments')}
                className="flex w-full items-center justify-between py-2.5 hover:text-blue-600"
              >
                <span>Verified Ready for Dispatch</span>
                <span className="font-extrabold text-indigo-600">{data.verifiedUnassignedShipments}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/manager/assignments')}
                className="flex w-full items-center justify-between py-2.5 hover:text-blue-600"
              >
                <span>Pending AI Approvals</span>
                <span className="font-extrabold text-purple-600">
                  {data.pendingRecommendationsCount ?? 0}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/manager/live-tracking')}
                className="flex w-full items-center justify-between py-2.5 hover:text-blue-600"
              >
                <span>Active Transit Deliveries</span>
                <span className="font-extrabold text-emerald-600">{data.inTransitShipments}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/manager/complaints')}
                className="flex w-full items-center justify-between py-2.5 hover:text-blue-600"
              >
                <span>Open Customer Support Tickets</span>
                <span className="font-extrabold text-amber-600">{data.openComplaints}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Feature 3 & 4: AI-Generated Alerts & Corrective Recommendations (Approve / Reject) */}
      <AiRecommendationsCenter onActionCompleted={loadDashboard} />

      {/* Feature 1 & 4: AI Delivery Risk Score & Predicted Delay Monitor */}
      <AiRiskMonitorPanel />
    </div>
  );
}
