import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Check, Eye, FileDown, Plus, Search, X } from 'lucide-react';
import { adminApi } from '../../services/domainServices';
import StatusBadge from '../../components/StatusBadge';
import ShipmentTimeline from '../../components/ShipmentTimeline';
import { EmptyState, LoadingSpinner, Modal } from '../../components/CommonStates';
import { useToast } from '../../context/ToastContext';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateTime,
  triggerBlobDownload,
} from '../../utils/formatters';

const ALL_STATUSES = [
  'CREATED',
  'PENDING',
  'VERIFIED',
  'DRIVER_ASSIGNED',
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'DELIVERY_FAILED',
  'CANCELLED',
  'RETURN_REQUESTED',
  'RETURNED',
];

export function AdminShipmentsView() {
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const [status, setStatus] = useState('');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);

  const loadShipments = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, size: 14 };
      if (status) params.status = status;
      if (search.trim()) params.search = search.trim();
      setPageData(await adminApi.getShipments(params));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, status, search, toast]);

  useEffect(() => {
    loadShipments();
  }, [loadShipments]);

  const openDetail = async (id) => {
    try {
      setDetail(await adminApi.getShipmentDetail(id));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCancelDecision = async (shipmentId, approve) => {
    try {
      const updated = await adminApi.decideCancellation(shipmentId, {
        approve,
        remarks: approve ? 'Approved by System Admin' : 'Declined by System Admin',
      });
      toast.success(approve ? 'Shipment cancelled & refunded.' : 'Cancellation request declined.');
      setDetail(updated);
      loadShipments();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-surface p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Search tracking # (LT100312), recipient, contents..."
            className="input-field pl-9 py-2 text-xs"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(0);
          }}
          className="input-field w-48 py-2 text-xs"
        >
          <option value="">All Statuses</option>
          {ALL_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading platform shipments..." />
      ) : !pageData?.content?.length ? (
        <EmptyState title="No shipments match filter" />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Tracking #</th>
                  <th className="px-4 py-3">Customer / Recipient</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Cost</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageData.content.map((s) => (
                  <tr key={s.shipmentId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {s.trackingNumber}
                      {s.cancellationRequested && (
                        <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-sans font-bold text-rose-700">
                          Cancel Req
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800">{s.customerName}</p>
                      <p className="text-slate-500">To: {s.recipientName}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {s.pickupCity} → {s.deliveryCity} ({s.distanceKm} km)
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={s.priority} />
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{formatCurrency(s.shippingCost)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={s.shipmentStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(s.shipmentId)}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Eye className="h-3.5 w-3.5" /> Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs">
            <span>
              Page {pageData.page + 1} of {Math.max(1, pageData.totalPages)}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
                className="btn-secondary py-1 px-3 text-xs"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={pageData.last}
                onClick={() => setPage((p) => p + 1)}
                className="btn-secondary py-1 px-3 text-xs"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={`Shipment ${detail?.trackingNumber || ''}`}
        subtitle={`${detail?.pickupAddress?.city || ''} → ${detail?.deliveryAddress?.city || ''}`}
        maxWidth="max-w-2xl"
      >
        {detail && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <div className="flex items-center gap-2">
                <StatusBadge status={detail.shipmentStatus} />
                <StatusBadge status={detail.priority} />
                <StatusBadge status={detail.paymentStatus} />
              </div>
              <span className="text-sm font-extrabold text-slate-900">{formatCurrency(detail.shippingCost)}</span>
            </div>

            {detail.cancellationRequested && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-rose-900">Customer Cancellation Requested</p>
                  <p className="text-rose-700">Reason: {detail.cancellationReason || 'Requested via portal'}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCancelDecision(detail.shipmentId, true)}
                    className="btn-danger py-1.5 px-3 text-xs"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCancelDecision(detail.shipmentId, false)}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    <X className="h-3.5 w-3.5" /> Decline
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-slate-900">Pickup Origin</p>
                <p className="mt-1 text-slate-600">{detail.pickupAddress?.addressLine}</p>
                <p className="text-slate-500">
                  {detail.pickupAddress?.city}, {detail.pickupAddress?.postalCode}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-slate-900">Delivery Destination</p>
                <p className="mt-1 text-slate-600">
                  {detail.recipientName} ({detail.recipientPhone})
                </p>
                <p className="text-slate-500">
                  {detail.deliveryAddress?.addressLine}, {detail.deliveryAddress?.city}
                </p>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-3">Status Audit History</h4>
              <ShipmentTimeline timeline={detail.timeline} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminReportsView() {
  const toast = useToast();
  const [period, setPeriod] = useState('MONTHLY');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      setReport(await adminApi.getReports(period));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [period, toast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async (format) => {
    try {
      const blob = await adminApi.exportReport(period, format);
      const ext = format.toLowerCase();
      triggerBlobDownload(
        blob,
        `logitrack-${period.toLowerCase()}-report.${ext}`,
        format === 'PDF' ? 'application/pdf' : 'text/csv'
      );
      toast.success(`Downloaded ${format} report.`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Generating analytics report..." />;
  if (!report) return null;

  return (
    <div className="space-y-6">
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {['DAILY', 'WEEKLY', 'MONTHLY', 'ALL'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                period === p ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => handleExport('CSV')} className="btn-secondary text-xs py-2">
            <FileDown className="h-4 w-4" /> Export CSV
          </button>
          <button type="button" onClick={() => handleExport('PDF')} className="btn-primary text-xs py-2">
            <FileDown className="h-4 w-4" /> Export PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500">Shipments in Period</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{report.totalShipmentsInPeriod}</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500">Delivered</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">{report.deliveredInPeriod}</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500">Success Rate</p>
          <p className="mt-1 text-2xl font-extrabold text-blue-600">{report.deliverySuccessRatePercent}%</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500">Period Revenue</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{formatCurrency(report.revenueInPeriod)}</p>
        </div>
      </div>

      <div className="card-surface p-6">
        <h3 className="text-sm font-bold text-slate-900 mb-4">Monthly Revenue Trend (INR)</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={report.series || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="revenue" name="Revenue (INR)" fill="#2563EB" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card-surface overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Driver Performance Leaderboard</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-4 py-3">Completed</th>
                <th className="px-4 py-3">Failed</th>
                <th className="px-4 py-3">Success Rate</th>
                <th className="px-4 py-3">Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(report.driverPerformance || []).map((d) => (
                <tr key={d.driverId}>
                  <td className="px-4 py-3 font-bold text-slate-900">{d.driverName}</td>
                  <td className="px-4 py-3 font-mono">{d.vehicleRegistration}</td>
                  <td className="px-4 py-3 text-emerald-700 font-bold">{d.completedDeliveries}</td>
                  <td className="px-4 py-3 text-rose-600">{d.failedDeliveries}</td>
                  <td className="px-4 py-3 font-semibold">{d.successRatePercent}%</td>
                  <td className="px-4 py-3 font-bold text-amber-600">{d.rating} ★</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminServiceAreasView() {
  const toast = useToast();
  const [areas, setAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalArea, setModalArea] = useState(null);

  const loadAreas = useCallback(async () => {
    setLoading(true);
    try {
      setAreas(await adminApi.getServiceAreas());
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAreas();
  }, [loadAreas]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (modalArea.areaId) {
        await adminApi.updateServiceArea(modalArea.areaId, modalArea);
      } else {
        await adminApi.createServiceArea(modalArea);
      }
      toast.success('Service area saved.');
      setModalArea(null);
      loadAreas();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-xs text-slate-600">{areas.length} configured postal service zones</p>
        <button
          type="button"
          onClick={() => setModalArea({ areaName: '', city: '', state: '', postalCode: '', isActive: true })}
          className="btn-primary text-xs py-2"
        >
          <Plus className="h-4 w-4" /> Add Service Area
        </button>
      </div>

      <div className="card-surface overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
            <tr>
              <th className="px-4 py-3">Zone Name</th>
              <th className="px-4 py-3">City & State</th>
              <th className="px-4 py-3">Postal Code</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {areas.map((a) => (
              <tr key={a.areaId}>
                <td className="px-4 py-3 font-bold text-slate-900">{a.areaName}</td>
                <td className="px-4 py-3 text-slate-600">
                  {a.city}, {a.state}
                </td>
                <td className="px-4 py-3 font-mono font-bold">{a.postalCode}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={a.isActive ? 'ACTIVE' : 'INACTIVE'} />
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => setModalArea({ ...a })}
                    className="btn-secondary py-1 px-2.5 text-xs"
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={Boolean(modalArea)} onClose={() => setModalArea(null)} title="Service Area Configuration">
        {modalArea && (
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Zone / Locality Name</label>
              <input
                type="text"
                required
                value={modalArea.areaName}
                onChange={(e) => setModalArea({ ...modalArea, areaName: e.target.value })}
                className="input-field"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">City</label>
                <input
                  type="text"
                  required
                  value={modalArea.city}
                  onChange={(e) => setModalArea({ ...modalArea, city: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">State</label>
                <input
                  type="text"
                  required
                  value={modalArea.state}
                  onChange={(e) => setModalArea({ ...modalArea, state: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Postal / PIN Code</label>
              <input
                type="text"
                required
                value={modalArea.postalCode}
                onChange={(e) => setModalArea({ ...modalArea, postalCode: e.target.value })}
                className="input-field font-mono"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={Boolean(modalArea.isActive)}
                onChange={(e) => setModalArea({ ...modalArea, isActive: e.target.checked })}
              />
              Serviceable Active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalArea(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save Zone
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function AdminComplaintsView({ apiSource = adminApi }) {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [resolution, setResolution] = useState('');
  const [statusChoice, setStatusChoice] = useState('RESOLVED');

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiSource.getComplaints({ page: 0, size: 30 });
      setItems(res.content || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [apiSource, toast]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  const handleResolve = async (e) => {
    e.preventDefault();
    try {
      await apiSource.resolveComplaint(selected.complaintId, {
        complaintStatus: statusChoice,
        resolution,
      });
      toast.success('Support ticket updated.');
      setSelected(null);
      loadComplaints();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner />;
  if (!items.length) return <EmptyState title="No customer complaints filed" />;

  return (
    <div className="space-y-4">
      {items.map((c) => (
        <div key={c.complaintId} className="card-surface p-5 flex flex-wrap items-start justify-between gap-4 text-xs">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-slate-900">#{c.complaintId}</span>
              <span className="font-mono font-semibold text-blue-600">{c.trackingNumber}</span>
              <StatusBadge status={c.complaintType} />
              <StatusBadge status={c.complaintStatus} />
            </div>
            <p className="text-slate-700 font-medium">{c.description}</p>
            <p className="text-slate-400">
              Customer: {c.customerName} ({c.customerEmail}) • {formatDateTime(c.createdAt)}
            </p>
            {c.resolution && (
              <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">
                <strong>Resolution:</strong> {c.resolution}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setSelected(c);
              setResolution(c.resolution || '');
              setStatusChoice(c.complaintStatus === 'OPEN' ? 'IN_PROGRESS' : 'RESOLVED');
            }}
            className="btn-secondary text-xs py-1.5"
          >
            Respond / Resolve
          </button>
        </div>
      ))}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={`Respond to Ticket #${selected?.complaintId}`}>
        {selected && (
          <form onSubmit={handleResolve} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Ticket Status</label>
              <select
                value={statusChoice}
                onChange={(e) => setStatusChoice(e.target.value)}
                className="input-field"
              >
                <option value="IN_PROGRESS">IN PROGRESS</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Resolution Response</label>
              <textarea
                rows={4}
                required
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                placeholder="Provide clear operational resolution details for the customer..."
                className="input-field"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSelected(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Update Ticket
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function AdminAuditLogsView() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('');

  useEffect(() => {
    setLoading(true);
    adminApi
      .getAuditLogs({ action: actionFilter, page: 0, size: 40 })
      .then((res) => setLogs(res.content || []))
      .finally(() => setLoading(false));
  }, [actionFilter]);

  return (
    <div className="space-y-4">
      <div className="card-surface p-4 flex items-center gap-3">
        <input
          type="text"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="Filter by action (e.g., LOGIN, DRIVER_ASSIGNED, SETTINGS)..."
          className="input-field max-w-md py-2 text-xs"
        />
      </div>
      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.logId}>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{l.userEmail}</td>
                    <td className="px-4 py-2.5 font-mono font-bold text-blue-700">{l.action}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {l.entityType} {l.entityId ? `(${l.entityId})` : ''}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{l.description}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-400">{l.ipAddress || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminSettingsView() {
  const toast = useToast();
  const [settings, setSettings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi
      .getSettings()
      .then(setSettings)
      .catch((err) => toast.error(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [toast]);

  const handleValueChange = (key, value) => {
    setSettings((prev) => prev.map((s) => (s.settingKey === key ? { ...s, settingValue: value } : s)));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await adminApi.updateSettings(
        settings.map((s) => ({ settingKey: s.settingKey, settingValue: s.settingValue }))
      );
      setSettings(updated);
      toast.success('Dynamic shipping rates and platform settings updated.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <form onSubmit={handleSave} className="card-surface p-6 space-y-5 max-w-3xl">
      <div>
        <h2 className="text-base font-bold text-slate-900">Shipping Rate Formula & System Parameters</h2>
        <p className="text-xs text-slate-500">
          Updates take effect immediately across live Customer & Manager shipment quote calculations.
        </p>
      </div>

      <div className="divide-y divide-slate-100">
        {settings.map((s) => (
          <div key={s.settingKey} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-bold text-slate-900">{s.settingKey}</p>
              <p className="text-xs text-slate-500">{s.description || s.category}</p>
            </div>
            <input
              type="text"
              value={s.settingValue}
              onChange={(e) => handleValueChange(s.settingKey, e.target.value)}
              className="input-field sm:w-52 font-mono text-xs"
            />
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-2">
        <button type="submit" disabled={saving} className="btn-primary">
          {saving ? 'Saving Parameters...' : 'Save System Settings'}
        </button>
      </div>
    </form>
  );
}

