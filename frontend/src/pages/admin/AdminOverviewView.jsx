import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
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
  AlertOctagon,
  Briefcase,
  CheckCircle2,
  Clock,
  FileDown,
  IndianRupee,
  Package,
  Plus,
  Truck,
  UserPlus,
  Users,
} from 'lucide-react';
import { adminApi } from '../../services/domainServices';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import { ErrorState, LoadingSpinner } from '../../components/CommonStates';
import {
  extractErrorMessage,
  formatCurrency,
  formatNumber,
  formatRelativeTime,
  triggerBlobDownload,
} from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

const PIE_COLORS = {
  DELIVERED: '#10B981',
  IN_TRANSIT: '#2563EB',
  PENDING: '#F59E0B',
  FAILED: '#EF4444',
};

export default function AdminOverviewView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const toast = useToast();

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getDashboard();
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleQuickReport = async () => {
    try {
      const blob = await adminApi.exportReport('MONTHLY', 'PDF');
      triggerBlobDownload(blob, 'logitrack-monthly-executive-report.pdf', 'application/pdf');
      toast.success('Executive PDF report downloaded.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading executive analytics..." />;
  if (error) return <ErrorState message={error} onRetry={loadDashboard} />;
  if (!data) return null;

  const delivPct =
    data.totalShipments > 0 ? `${((data.deliveredShipments / data.totalShipments) * 100).toFixed(1)}%` : '0%';

  return (
    <div className="space-y-6">
      {/* Executive Command Strip */}
      <div className="relative overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-r from-[#07152e] via-[#0b1f42] to-[#08152d] p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
              Enterprise Operations Telemetry
            </span>
            <h2 className="mt-2 text-base font-extrabold tracking-tight sm:text-lg">
              Platform-Wide Fleet, Shipment &amp; Revenue Overview
            </h2>
          </div>
          <button
            type="button"
            onClick={handleQuickReport}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-[0_0_20px_rgba(56,189,248,0.35)] transition hover:brightness-110"
          >
            <FileDown className="h-4 w-4" /> Export Executive PDF
          </button>
        </div>
      </div>

      {/* Row 1 KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Shipments"
          value={formatNumber(data.totalShipments)}
          subtitle={`${data.inTransitShipments} active in transit`}
          icon={Package}
          tone="blue"
        />
        <StatCard
          title="Customers"
          value={formatNumber(data.totalCustomers)}
          subtitle="Registered accounts"
          icon={Users}
          tone="indigo"
        />
        <StatCard
          title="Operations Managers"
          value={formatNumber(data.totalManagers)}
          subtitle="Regional hub leads"
          icon={Briefcase}
          tone="slate"
        />
        <StatCard
          title="Fleet Drivers"
          value={formatNumber(data.totalDrivers)}
          badgeText={`${data.activeDrivers} Online`}
          icon={Truck}
          tone="emerald"
        />
      </div>

      {/* Row 2 KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Delivered"
          value={formatNumber(data.deliveredShipments)}
          badgeText={delivPct}
          subtitle="Completion share"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Pending / Queued"
          value={formatNumber(data.pendingShipments)}
          subtitle="Awaiting dispatch/pickup"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Failed Deliveries"
          value={formatNumber(data.failedDeliveries)}
          subtitle="Requires follow-up"
          icon={AlertOctagon}
          tone="rose"
        />
        <StatCard
          title="Total Settled Revenue"
          value={formatCurrency(data.totalRevenue)}
          subtitle="Paid shipments"
          icon={IndianRupee}
          tone="emerald"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card-surface p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Monthly Shipments & Deliveries</h2>
              <p className="text-xs text-slate-500">Rolling 6-month platform shipment volume</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlyAnalytics || []}>
                <defs>
                  <linearGradient id="shipGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="delivGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="shipments"
                  name="Total Shipments"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  fill="url(#shipGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="delivered"
                  name="Delivered"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fill="url(#delivGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-6">
          <h2 className="text-sm font-bold text-slate-900">Shipment Status Distribution</h2>
          <p className="text-xs text-slate-500 mb-3">Live lifecycle breakdown</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.statusDistribution || []}
                  dataKey="count"
                  nameKey="status"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {(data.statusDistribution || []).map((entry) => (
                    <Cell key={entry.status} fill={PIE_COLORS[entry.status] || '#64748B'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-2">
            {(data.statusDistribution || []).map((s) => (
              <div key={s.status} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[s.status] || '#64748B' }}
                  />
                  <span className="font-medium text-slate-700">{s.status.replace('_', ' ')}</span>
                </div>
                <span className="font-bold text-slate-900">
                  {s.count} ({s.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Activities & Quick Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card-surface p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Recent Platform Activities</h2>
            <button
              type="button"
              onClick={() => navigate('/admin/shipments')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View All Shipments →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {(data.recentActivities || []).slice(0, 7).map((act) => (
              <div key={act.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{act.trackingNumber}</span>
                    <StatusBadge status={act.status} />
                  </div>
                  <p className="mt-0.5 truncate text-slate-600">{act.message}</p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">{formatRelativeTime(act.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card-surface p-6">
          <h2 className="text-sm font-bold text-slate-900">Quick Actions</h2>
          <p className="text-xs text-slate-500 mb-4">Common administrative shortcuts</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => navigate('/admin/users?create=manager')}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs font-bold text-slate-800 hover:border-blue-500 hover:bg-blue-50/50"
            >
              <UserPlus className="h-5 w-5 text-blue-600" />
              Add Manager
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/drivers?create=driver')}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs font-bold text-slate-800 hover:border-blue-500 hover:bg-blue-50/50"
            >
              <Truck className="h-5 w-5 text-emerald-600" />
              Add Driver
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/vehicles?create=vehicle')}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs font-bold text-slate-800 hover:border-blue-500 hover:bg-blue-50/50"
            >
              <Plus className="h-5 w-5 text-indigo-600" />
              Add Vehicle
            </button>
            <button
              type="button"
              onClick={handleQuickReport}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs font-bold text-slate-800 hover:border-blue-500 hover:bg-blue-50/50"
            >
              <FileDown className="h-5 w-5 text-amber-600" />
              Generate PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

