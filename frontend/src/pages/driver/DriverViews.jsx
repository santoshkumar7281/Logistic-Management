import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  History,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Star,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import { authApi, driverApi } from '../../services/domainServices';
import StatusBadge from '../../components/StatusBadge';
import LiveMap from '../../components/LiveMap';
import { EmptyState, LoadingSpinner, Modal } from '../../components/CommonStates';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';

export function DriverHomeView({ dashboard, onAvailabilityChange }) {
  const navigate = useNavigate();
  if (!dashboard) return <LoadingSpinner label="Loading today's driver summary..." />;

  return (
    <div className="space-y-4">
      {/* Duty & Availability Card */}
      <div className="card-surface p-4 flex items-center justify-between gap-3 border-l-4 border-l-blue-600 shadow-sm">
        <div>
          <p className="text-xs text-slate-500">Current Dispatch Status</p>
          <div className="mt-1 flex items-center gap-2">
            <StatusBadge status={dashboard.availability} />
            <span className="text-xs font-bold text-amber-600">{dashboard.rating} ★</span>
          </div>
        </div>
        {dashboard.isOnline && (
          <div className="flex gap-1.5">
            {['AVAILABLE', 'BUSY'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onAvailabilityChange(true, mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  dashboard.availability === mode
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2x2 Mobile KPI Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="card-surface p-4 bg-gradient-to-br from-blue-50/70 to-white border-blue-200 transition hover:-translate-y-0.5 hover:shadow-md">
          <p className="text-xs font-semibold text-slate-600">Today&apos;s Tasks</p>
          <p className="mt-1 text-2xl font-extrabold text-blue-700">{dashboard.todaysAssigned}</p>
        </div>
        <div className="card-surface p-4 bg-gradient-to-br from-amber-50/70 to-white border-amber-200 transition hover:-translate-y-0.5 hover:shadow-md">
          <p className="text-xs font-semibold text-slate-600">Pending Pickups</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">{dashboard.pendingPickups}</p>
        </div>
        <div className="card-surface p-4 bg-gradient-to-br from-emerald-50/70 to-white border-emerald-200 transition hover:-translate-y-0.5 hover:shadow-md">
          <p className="text-xs font-semibold text-slate-600">Completed</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{dashboard.completedDeliveries}</p>
        </div>
        <div className="card-surface p-4 bg-gradient-to-br from-rose-50/70 to-white border-rose-200 transition hover:-translate-y-0.5 hover:shadow-md">
          <p className="text-xs font-semibold text-slate-600">Failed</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700">{dashboard.failedDeliveries}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => navigate('/driver/tasks')}
        className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-3 text-sm font-extrabold text-white shadow-md transition hover:brightness-110"
      >
        View Today&apos;s Delivery Tasks ({dashboard.activeTasks?.length || 0}) →
      </button>

      {/* 2x2 Action Tiles */}
      <div className="grid grid-cols-2 gap-3 text-xs font-bold">
        <button
          type="button"
          onClick={() => navigate('/driver/tasks')}
          className="card-surface p-4 flex flex-col items-center gap-2 hover:border-blue-500"
        >
          <ClipboardList className="h-6 w-6 text-blue-600" />
          My Assignments
        </button>
        <button
          type="button"
          onClick={() => navigate('/driver/map')}
          className="card-surface p-4 flex flex-col items-center gap-2 hover:border-blue-500"
        >
          <MapPin className="h-6 w-6 text-emerald-600" />
          Live Route Map
        </button>
        <button
          type="button"
          onClick={() => navigate('/driver/history')}
          className="card-surface p-4 flex flex-col items-center gap-2 hover:border-blue-500"
        >
          <History className="h-6 w-6 text-indigo-600" />
          Delivery History
        </button>
        <button
          type="button"
          onClick={() => navigate('/driver/profile')}
          className="card-surface p-4 flex flex-col items-center gap-2 hover:border-blue-500"
        >
          <User className="h-6 w-6 text-slate-700" />
          My Profile
        </button>
      </div>
    </div>
  );
}

export function DriverTasksView({ tasks = [], onRefresh }) {
  const toast = useToast();
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [podTarget, setPodTarget] = useState(null);
  const [podMode, setPodMode] = useState('DELIVER'); // DELIVER | FAIL
  const [otp, setOtp] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [notes, setNotes] = useState('');
  const [failureReason, setFailureReason] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAccept = async (assignmentId) => {
    try {
      await driverApi.acceptAssignment(assignmentId);
      toast.success('Assignment accepted! Proceed to pickup location.');
      onRefresh();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) return;
    setSubmitting(true);
    try {
      await driverApi.rejectAssignment(rejectTarget.assignmentId, rejectReason.trim());
      toast.info('Assignment rejected and returned to Manager queue.');
      setRejectTarget(null);
      setRejectReason('');
      onRefresh();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusStep = async (shipmentId, nextStatus, label) => {
    try {
      await driverApi.updateShipmentStatus(shipmentId, nextStatus, label);
      toast.success(
        nextStatus === 'OUT_FOR_DELIVERY'
          ? 'Marked Out for Delivery! Customer 6-digit OTP has been sent.'
          : `Status updated to ${nextStatus.replace(/_/g, ' ')}.`
      );
      onRefresh();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openPodModal = (task, mode) => {
    setPodTarget(task);
    setPodMode(mode);
    setRecipientName(task.recipientName || '');
    setOtp('');
    setNotes('');
    setFailureReason('');
    setPhotoFile(null);
  };

  const handleSubmitProof = async (e) => {
    e.preventDefault();
    if (!podTarget) return;
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('shipmentId', String(podTarget.shipmentId));
      formData.append('failed', podMode === 'FAIL' ? 'true' : 'false');
      if (podMode === 'DELIVER') {
        formData.append('otp', otp.trim());
        formData.append('recipientName', recipientName.trim());
      } else {
        formData.append('failureReason', failureReason.trim());
      }
      if (notes.trim()) formData.append('deliveryNotes', notes.trim());
      if (photoFile) formData.append('proofImage', photoFile);

      await driverApi.submitMultipartProof(formData);
      toast.success(
        podMode === 'DELIVER'
          ? `Shipment ${podTarget.trackingNumber} verified & marked DELIVERED!`
          : `Failed delivery attempt recorded for ${podTarget.trackingNumber}.`
      );
      setPodTarget(null);
      onRefresh();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!tasks.length) {
    return (
      <EmptyState
        icon={Truck}
        title="No active delivery assignments"
        description="Stay Online so Operations Managers can dispatch nearby shipments to you."
      />
    );
  }

  return (
    <div className="space-y-4">
      {tasks.map((t) => (
        <div key={t.assignmentId} className="card-surface p-4 space-y-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-base font-extrabold text-slate-900">{t.trackingNumber}</span>
            <div className="flex gap-1.5">
              <StatusBadge status={t.priority} />
              <StatusBadge status={t.shipmentStatus} />
            </div>
          </div>

          {/* Vertical Pickup -> Drop Connector */}
          <div className="relative ml-2 space-y-3 border-l-2 border-dashed border-slate-300 pl-4">
            <div>
              <span className="absolute -left-[7px] h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
              <p className="text-[11px] font-bold uppercase text-emerald-700">Pickup</p>
              <p className="font-semibold text-slate-800">{t.pickupAddress?.addressLine}</p>
              <p className="text-slate-500">
                {t.pickupAddress?.city} - {t.pickupAddress?.postalCode}
              </p>
            </div>
            <div>
              <span className="absolute -left-[7px] h-3 w-3 rounded-full bg-rose-500 ring-2 ring-white" />
              <p className="text-[11px] font-bold uppercase text-rose-700">Delivery</p>
              <p className="font-semibold text-slate-800">
                {t.recipientName} • {t.deliveryAddress?.addressLine}
              </p>
              <p className="text-slate-500">
                {t.deliveryAddress?.city} - {t.deliveryAddress?.postalCode} ({t.distanceKm} km • {t.weight} kg)
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
            <span className="text-slate-600">Recipient Contact</span>
            <a href={`tel:${t.recipientPhone}`} className="inline-flex items-center gap-1 font-bold text-blue-600">
              <Phone className="h-3.5 w-3.5" /> {t.recipientPhone}
            </a>
          </div>

          {/* Sequential Action Buttons */}
          {t.assignmentStatus === 'PENDING' && (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleAccept(t.assignmentId)}
                className="btn-primary py-2.5 text-xs"
              >
                <CheckCircle2 className="h-4 w-4" /> Accept Task
              </button>
              <button
                type="button"
                onClick={() => setRejectTarget(t)}
                className="btn-danger py-2.5 text-xs"
              >
                <XCircle className="h-4 w-4" /> Reject
              </button>
            </div>
          )}

          {t.assignmentStatus !== 'PENDING' && t.shipmentStatus === 'DRIVER_ASSIGNED' && (
            <button
              type="button"
              onClick={() => handleStatusStep(t.shipmentId, 'PICKED_UP', 'Parcel picked up from origin')}
              className="btn-primary w-full py-2.5 text-xs"
            >
              Confirm Parcel Pickup
            </button>
          )}

          {t.shipmentStatus === 'PICKED_UP' && (
            <button
              type="button"
              onClick={() => handleStatusStep(t.shipmentId, 'IN_TRANSIT', 'Driver departed pickup origin')}
              className="btn-primary w-full py-2.5 text-xs"
            >
              Start Transit Delivery
            </button>
          )}

          {t.shipmentStatus === 'IN_TRANSIT' && (
            <button
              type="button"
              onClick={() =>
                handleStatusStep(t.shipmentId, 'OUT_FOR_DELIVERY', 'Arrived in destination zone; OTP issued')
              }
              className="btn-primary w-full py-2.5 text-xs"
            >
              Mark Out for Delivery (Send OTP)
            </button>
          )}

          {t.shipmentStatus === 'OUT_FOR_DELIVERY' && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => openPodModal(t, 'DELIVER')}
                className="btn-primary py-2.5 text-xs"
              >
                <KeyRound className="h-4 w-4" /> Verify OTP & Deliver
              </button>
              <button
                type="button"
                onClick={() => openPodModal(t, 'FAIL')}
                className="btn-secondary py-2.5 text-xs text-rose-700 border-rose-200"
              >
                Report Failed Attempt
              </button>
            </div>
          )}
        </div>
      ))}

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Assignment ${rejectTarget?.trackingNumber || ''}`}
      >
        <form onSubmit={handleReject} className="space-y-3 text-xs">
          <label className="block font-semibold text-slate-700">Reason for Rejection</label>
          <textarea
            rows={3}
            required
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g., Vehicle tyre puncture / shift ending..."
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-danger">
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>

      {/* Proof of Delivery / Failure Modal */}
      <Modal
        open={Boolean(podTarget)}
        onClose={() => setPodTarget(null)}
        title={
          podMode === 'DELIVER'
            ? `Proof of Delivery — ${podTarget?.trackingNumber}`
            : `Record Delivery Failure — ${podTarget?.trackingNumber}`
        }
      >
        <form onSubmit={handleSubmitProof} className="space-y-3.5 text-xs">
          {podMode === 'DELIVER' ? (
            <>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Customer 6-Digit Delivery OTP</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Enter 6-digit OTP from customer"
                  className="input-field font-mono tracking-widest text-center text-base"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Recipient Full Name</label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="input-field"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Failure Reason</label>
              <select
                required
                value={failureReason}
                onChange={(e) => setFailureReason(e.target.value)}
                className="input-field"
              >
                <option value="">Select reason...</option>
                <option value="RECIPIENT_UNAVAILABLE">Recipient Unavailable / No Response</option>
                <option value="PREMISES_CLOSED">Office / Premises Closed</option>
                <option value="INCORRECT_ADDRESS">Incorrect or Incomplete Address</option>
                <option value="CUSTOMER_REFUSED_DELIVERY">Customer Refused Parcel</option>
              </select>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              <Camera className="inline h-3.5 w-3.5 mr-1" /> Proof Photo (JPG / PNG / WEBP, max 5MB)
            </label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:font-semibold file:text-blue-700"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Delivery Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional handover or location notes..."
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPodTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={podMode === 'DELIVER' ? 'btn-primary' : 'btn-danger'}>
              {submitting
                ? 'Submitting...'
                : podMode === 'DELIVER'
                ? 'Verify OTP & Mark Delivered'
                : 'Log Failed Attempt'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function DriverRouteMapView({ dashboard, gpsState }) {
  const toast = useToast();
  const tasks = dashboard?.activeTasks || [];
  const activeRoute = dashboard?.activeRoute;

  const markers = [];
  if (gpsState.coords) {
    markers.push({
      id: 'me',
      type: 'DRIVER',
      lat: gpsState.coords.latitude,
      lng: gpsState.coords.longitude,
      title: 'My Current Position',
      subtitle: 'Live GPS Active',
    });
  }
  tasks.forEach((t) => {
    markers.push({
      id: `p-${t.assignmentId}`,
      type: 'PICKUP',
      lat: t.pickupAddress?.latitude,
      lng: t.pickupAddress?.longitude,
      title: `Pickup: ${t.trackingNumber}`,
      subtitle: t.pickupAddress?.addressLine,
    });
    markers.push({
      id: `d-${t.assignmentId}`,
      type: 'DELIVERY',
      lat: t.deliveryAddress?.latitude,
      lng: t.deliveryAddress?.longitude,
      title: `Drop: ${t.trackingNumber}`,
      subtitle: `${t.recipientName} — ${t.deliveryAddress?.addressLine}`,
    });
  });

  const polylines = [];
  if (activeRoute?.routeGeometryJson) {
    try {
      const coords = JSON.parse(activeRoute.routeGeometryJson);
      if (coords.length > 1) {
        polylines.push({ id: 'drv-route', positions: coords, color: '#2563EB', weight: 5 });
      }
    } catch {
      // Ignore malformed JSON
    }
  } else if (tasks[0]) {
    polylines.push({
      id: 'direct-leg',
      positions: [
        [Number(tasks[0].pickupAddress?.latitude), Number(tasks[0].pickupAddress?.longitude)],
        [Number(tasks[0].deliveryAddress?.latitude), Number(tasks[0].deliveryAddress?.longitude)],
      ],
      color: '#2563EB',
    });
  }

  const handleSimulateStep = async (speedProfile) => {
    if (!dashboard?.isOnline) {
      toast.warning('Switch On Duty • Online in the header before sharing GPS.');
      return;
    }
    const refTask = tasks[0];
    try {
      const res = await gpsState.simulateStep(refTask?.shipmentId || null, speedProfile);
      toast.success(
        speedProfile === 'CONGESTED'
          ? `Simulated slow traffic step (8.5 km/h) sent [SIMULATED_GPS] — Alerts triggered: ${res.delayAlertsTriggered || 0}`
          : 'Simulated route step (31.5 km/h) broadcast to Manager & Customer maps [SIMULATED_GPS].'
      );
    } catch {
      // Handled by hook
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="card-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <p className="font-bold text-slate-900">
                {activeRoute ? activeRoute.routeName : 'Active Delivery Navigation'}
              </p>
              {gpsState.telemetrySource && <StatusBadge status={gpsState.telemetrySource} />}
            </div>
            <p className="mt-0.5 text-slate-500">
              {gpsState.gpsError || 'Uses Real Browser GPS when permitted, or Simulated Route Steps for demo testing.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleSimulateStep('NORMAL')}
            className="btn-primary py-2 px-3 text-xs"
          >
            <Navigation className="h-3.5 w-3.5" /> Simulate Route Step (Normal)
          </button>
          <button
            type="button"
            onClick={() => handleSimulateStep('CONGESTED')}
            className="btn-secondary py-2 px-3 text-xs text-amber-800 border-amber-300"
          >
            Simulate Slow Traffic (8.5 km/h)
          </button>
        </div>
      </div>

      <LiveMap markers={markers} polylines={polylines} heightClass="h-80" />

      {activeRoute?.stops?.length > 0 && (
        <div className="card-surface p-4 space-y-2.5">
          <h3 className="font-bold text-slate-900">Turn-by-Turn Optimized Stops</h3>
          {activeRoute.stops.map((st) => (
            <div key={st.stopId} className="flex items-center justify-between border-t border-slate-100 pt-2.5">
              <div>
                <p className="font-bold text-slate-800">
                  Stop #{st.stopSequence}: {st.stopType} ({st.trackingNumber})
                </p>
                <p className="text-slate-500">
                  {st.address?.addressLine}, {st.address?.city}
                </p>
              </div>
              <StatusBadge status={st.stopStatus} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DriverHistoryView() {
  const [history, setHistory] = React.useState(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    driverApi
      .getHistory()
      .then(setHistory)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!history) return null;

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-3 gap-3">
        <div className="card-surface p-3 text-center">
          <p className="text-slate-500">Completed</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-600">{history.totalCompleted}</p>
        </div>
        <div className="card-surface p-3 text-center">
          <p className="text-slate-500">Success Rate</p>
          <p className="mt-1 text-xl font-extrabold text-blue-600">{history.successRatePercent}%</p>
        </div>
        <div className="card-surface p-3 text-center">
          <p className="text-slate-500">Rating</p>
          <p className="mt-1 text-xl font-extrabold text-amber-600">{history.averageRating} ★</p>
        </div>
      </div>

      {history.reviews?.length > 0 && (
        <div className="card-surface p-4 space-y-2.5">
          <h3 className="font-bold text-slate-900">Customer Delivery Ratings</h3>
          {history.reviews.map((r) => (
            <div key={r.reviewId} className="border-t border-slate-100 pt-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold">{r.trackingNumber}</span>
                <span className="flex items-center gap-1 font-bold text-amber-600">
                  <Star className="h-3.5 w-3.5 fill-amber-400" /> {r.rating}/5
                </span>
              </div>
              {r.comments && <p className="mt-1 text-slate-600">&ldquo;{r.comments}&rdquo;</p>}
            </div>
          ))}
        </div>
      )}

      <div className="card-surface p-4 space-y-2.5">
        <h3 className="font-bold text-slate-900">Assignment Log</h3>
        {(history.pastAssignments || []).map((a) => (
          <div key={a.assignmentId} className="flex items-center justify-between border-t border-slate-100 pt-2.5">
            <div>
              <p className="font-mono font-bold text-slate-900">{a.trackingNumber}</p>
              <p className="text-slate-500">
                {a.pickupAddress?.city} → {a.deliveryAddress?.city} • {formatDateTime(a.assignedAt)}
              </p>
            </div>
            <StatusBadge status={a.shipmentStatus} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DriverProfileView() {
  const { refreshProfile } = useAuth();
  const toast = useToast();
  const [profile, setProfile] = React.useState(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    driverApi.getProfile().then(setProfile);
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authApi.updateProfile({
        fullName: profile.fullName,
        phone: profile.phone,
        emergencyContact: profile.emergencyContact,
      });
      await refreshProfile();
      toast.success('Driver profile saved.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!profile) return <LoadingSpinner />;

  return (
    <form onSubmit={handleSave} className="space-y-4 text-xs">
      <div className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{profile.fullName}</h3>
            <p className="text-slate-500">{profile.email}</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" /> {profile.verificationStatus}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
          <div>
            <p className="text-slate-400">Driving License</p>
            <p className="font-mono font-bold text-slate-800">{profile.licenseNumber}</p>
          </div>
          <div>
            <p className="text-slate-400">License Valid Until</p>
            <p className="font-bold text-slate-800">{profile.licenseExpiry}</p>
          </div>
          <div className="col-span-2">
            <p className="text-slate-400">Assigned Fleet Vehicle</p>
            <p className="font-bold text-slate-800">
              {profile.currentVehicle
                ? `${profile.currentVehicle.registrationNumber} — ${profile.currentVehicle.model} (${profile.currentVehicle.capacity} kg)`
                : 'No vehicle currently assigned'}
            </p>
          </div>
        </div>

        <div>
          <label className="block font-semibold mb-1">Full Name</label>
          <input
            type="text"
            required
            value={profile.fullName}
            onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
            className="input-field text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Mobile Phone</label>
          <input
            type="tel"
            required
            value={profile.phone}
            onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            className="input-field text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Emergency Contact</label>
          <input
            type="tel"
            required
            value={profile.emergencyContact}
            onChange={(e) => setProfile({ ...profile, emergencyContact: e.target.value })}
            className="input-field text-xs"
          />
        </div>

        <button type="submit" disabled={saving} className="btn-primary w-full">
          {saving ? 'Saving...' : 'Update Driver Profile'}
        </button>
      </div>
    </form>
  );
}

