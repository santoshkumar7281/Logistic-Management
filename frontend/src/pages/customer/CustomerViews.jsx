import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Banknote,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  Crosshair,
  FileDown,
  MapPin,
  Navigation,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import { authApi, customerApi, paymentApi } from '../../services/domainServices';
import { launchRazorpayCheckout } from '../../utils/razorpayLoader';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import LiveMap from '../../components/LiveMap';
import SmartAddressWorkspace from '../../components/SmartAddressWorkspace';
import ShipmentTimeline from '../../components/ShipmentTimeline';
import { EmptyState, LoadingSpinner, Modal } from '../../components/CommonStates';
import { useRealtimeSocket } from '../../hooks/useRealtimeSocket';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateTime,
  triggerBlobDownload,
} from '../../utils/formatters';

const ACTIVE_TRANSIT_STATUSES = ['DRIVER_ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'];

export function CustomerOverviewView() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [featuredDetail, setFeaturedDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quickCode, setQuickCode] = useState('');

  const refreshFeatured = useCallback(async (shipmentId) => {
    if (!shipmentId) return;
    try {
      const det = await customerApi.getShipmentDetail(shipmentId);
      setFeaturedDetail(det);
    } catch {
      // Optional preview
    }
  }, []);

  useEffect(() => {
    customerApi
      .getDashboard()
      .then(async (dash) => {
        setData(dash);
        const list = dash.recentShipments || [];
        const activeFirst =
          list.find((s) => ACTIVE_TRANSIT_STATUSES.includes(s.shipmentStatus)) || list[0];
        if (activeFirst) {
          await refreshFeatured(activeFirst.shipmentId);
        }
      })
      .finally(() => setLoading(false));
  }, [refreshFeatured]);

  const isFeaturedLiveActive = Boolean(featuredDetail?.assignedDriver?.liveLocationActive);

  useRealtimeSocket({
    enabled: Boolean(featuredDetail?.trackingNumber) && isFeaturedLiveActive,
    destinations:
      featuredDetail?.trackingNumber && isFeaturedLiveActive
        ? [
            {
              topic: `/topic/tracking/${featuredDetail.trackingNumber.toUpperCase()}`,
              onMessage: () => refreshFeatured(featuredDetail.shipmentId),
            },
          ]
        : [],
    onPollFallback:
      featuredDetail?.shipmentId && isFeaturedLiveActive
        ? () => refreshFeatured(featuredDetail.shipmentId)
        : null,
    pollIntervalMs: 10000,
  });

  if (loading) return <LoadingSpinner label="Loading your shipment dashboard..." />;
  if (!data) return null;

  const previewMarkers = featuredDetail
    ? [
        {
          id: 'p',
          type: 'PICKUP',
          lat: featuredDetail.pickupAddress?.latitude,
          lng: featuredDetail.pickupAddress?.longitude,
          title: `Pickup: ${featuredDetail.pickupAddress?.city}`,
          subtitle: featuredDetail.pickupAddress?.addressLine,
        },
        {
          id: 'd',
          type: 'DELIVERY',
          lat: featuredDetail.deliveryAddress?.latitude,
          lng: featuredDetail.deliveryAddress?.longitude,
          title: `Destination: ${featuredDetail.deliveryAddress?.city}`,
          subtitle: featuredDetail.deliveryAddress?.addressLine,
        },
        ...(featuredDetail.assignedDriver?.liveLocationActive
          ? [
              {
                id: 'drv',
                type: 'DRIVER',
                lat: featuredDetail.assignedDriver.liveLatitude,
                lng: featuredDetail.assignedDriver.liveLongitude,
                title: `Driver: ${featuredDetail.assignedDriver.driverName}`,
                subtitle: `${featuredDetail.assignedDriver.vehicleRegistration} • Live Delivery GPS`,
              },
            ]
          : []),
      ]
    : [];

  const previewLines = featuredDetail
    ? [
        {
          id: 'overview-route',
          positions: [
            [Number(featuredDetail.pickupAddress?.latitude), Number(featuredDetail.pickupAddress?.longitude)],
            ...(featuredDetail.assignedDriver?.liveLocationActive
              ? [[Number(featuredDetail.assignedDriver.liveLatitude), Number(featuredDetail.assignedDriver.liveLongitude)]]
              : []),
            [Number(featuredDetail.deliveryAddress?.latitude), Number(featuredDetail.deliveryAddress?.longitude)],
          ],
          color: '#2563EB',
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard title="Total Shipments" value={data.totalShipments} icon={Package} tone="blue" />
        <StatCard title="Active In-Transit" value={data.activeShipments} icon={Navigation} tone="indigo" />
        <StatCard title="Delivered" value={data.deliveredShipments} icon={CheckCircle2} tone="emerald" />
        <StatCard title="Cancelled" value={data.cancelledShipments} icon={XCircle} tone="rose" />
      </div>

      {/* Smart GPS & India PIN Code Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-cyan-500/25 bg-gradient-to-r from-[#07152e] via-[#0c2246] to-[#071730] p-5 text-white shadow-lg flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
            <Crosshair className="h-4 w-4 text-cyan-400" />
            Smart GPS Pickup &amp; 6-Digit India PIN Code Auto-Fill
          </p>
          <p className="text-[11px] text-slate-300">
            Detect your current pickup location automatically, select post offices by PIN code, and confirm destinations on an interactive map.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/customer/addresses"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <MapPin className="h-3.5 w-3.5 text-cyan-300" /> Manage Smart Addresses
          </Link>
          <Link
            to="/customer/create"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-400 px-3.5 py-2 text-xs font-extrabold text-white shadow-[0_0_20px_rgba(56,189,248,0.4)] transition hover:brightness-110"
          >
            <Crosshair className="h-3.5 w-3.5" /> Book with GPS &amp; PIN Auto-Fill
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Column 1: Quick Track + Recent Shipments */}
        <div className="space-y-5">
          <div className="card-surface p-5">
            <h2 className="text-sm font-bold text-slate-900">Track Your Shipment</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (quickCode.trim()) navigate(`/customer/track?code=${encodeURIComponent(quickCode.trim())}`);
              }}
              className="mt-3 flex gap-2"
            >
              <input
                type="text"
                value={quickCode}
                onChange={(e) => setQuickCode(e.target.value)}
                placeholder="e.g., LT100312"
                className="input-field py-2 text-xs font-mono uppercase"
              />
              <button type="submit" className="btn-primary py-2 text-xs shrink-0">
                Track
              </button>
            </form>
          </div>

          <div className="card-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Recent Shipments</h2>
              <Link to="/customer/shipments" className="text-xs font-bold text-blue-600">
                View All
              </Link>
            </div>
            {!data.recentShipments?.length ? (
              <p className="text-xs text-slate-500">No shipments yet. Create your first shipment!</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {data.recentShipments.slice(0, 5).map((s) => (
                  <button
                    key={s.shipmentId}
                    type="button"
                    onClick={() => navigate(`/customer/track?code=${s.trackingNumber}`)}
                    className="flex w-full items-center justify-between py-3 text-left hover:bg-slate-50/70"
                  >
                    <div>
                      <p className="font-mono font-bold text-slate-900">{s.trackingNumber}</p>
                      <p className="text-slate-500">
                        {s.pickupCity} → {s.deliveryCity}
                      </p>
                    </div>
                    <StatusBadge status={s.shipmentStatus} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Column 2 & 3: Featured Live Tracking & Timeline */}
        <div className="card-surface p-5 space-y-4 lg:col-span-2">
          {featuredDetail ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Live Tracking — <span className="font-mono">{featuredDetail.trackingNumber}</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Expected Delivery: {formatDateTime(featuredDetail.expectedDeliveryDate)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {featuredDetail.assignedDriver?.liveLocationActive ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      Driver Live GPS Active
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                      {['DELIVERED', 'CANCELLED'].includes(featuredDetail.shipmentStatus)
                        ? 'Live GPS Sharing Stopped'
                        : 'Awaiting Active Transit'}
                    </span>
                  )}
                  <StatusBadge status={featuredDetail.shipmentStatus} />
                </div>
              </div>

              {featuredDetail.assignedDriver?.liveLocationActive && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50/80 px-3.5 py-2 text-xs text-blue-900">
                  <span>
                    <strong>Driver:</strong> {featuredDetail.assignedDriver.driverName} (
                    {featuredDetail.assignedDriver.vehicleRegistration})
                    {featuredDetail.assignedDriver.remainingDistanceKm != null &&
                      ` • ${featuredDetail.assignedDriver.remainingDistanceKm} km remaining`}
                  </span>
                  {featuredDetail.assignedDriver.liveLocationUpdatedAt && (
                    <span className="text-[11px] text-blue-700">
                      Last Updated: {formatDateTime(featuredDetail.assignedDriver.liveLocationUpdatedAt)}
                    </span>
                  )}
                </div>
              )}

              <LiveMap markers={previewMarkers} polylines={previewLines} heightClass="h-60" />

              <div className="pt-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Latest Status Timeline
                </h3>
                <ShipmentTimeline timeline={(featuredDetail.timeline || []).slice(-4)} />
              </div>
            </>
          ) : (
            <EmptyState
              title="Ready to ship?"
              description="Book a parcel in seconds with GPS pickup detection, PIN auto-fill, and instant AI ETA."
              action={
                <Link to="/customer/create" className="btn-primary text-xs">
                  <Plus className="h-4 w-4" /> Create First Shipment
                </Link>
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function CustomerCreateShipmentView() {
  const navigate = useNavigate();
  const toast = useToast();

  const [addresses, setAddresses] = useState([]);
  const [loadingAddr, setLoadingAddr] = useState(true);
  const [showSmartBuilder, setShowSmartBuilder] = useState(false);
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    pickupAddressId: '',
    deliveryAddressId: '',
    recipientName: '',
    recipientPhone: '',
    packageDescription: '',
    packageCategory: 'ELECTRONICS',
    weight: '3.5',
    length: '35',
    width: '28',
    height: '15',
    priority: 'EXPRESS',
    paymentChannel: 'ONLINE',
    paymentMethod: 'UPI',
  });

  useEffect(() => {
    customerApi
      .getAddresses()
      .then((list) => {
        setAddresses(list);
        if (list.length < 2) {
          setShowSmartBuilder(true);
        }
        if (list.length >= 2) {
          setForm((prev) => ({
            ...prev,
            pickupAddressId: String(list[0].addressId),
            deliveryAddressId: String(list[1].addressId),
            recipientName: list[1].recipientName || prev.recipientName,
            recipientPhone: list[1].recipientPhone || prev.recipientPhone,
          }));
        } else if (list.length === 1) {
          setForm((prev) => ({
            ...prev,
            pickupAddressId: String(list[0].addressId),
            deliveryAddressId: String(list[0].addressId),
          }));
        }
      })
      .finally(() => setLoadingAddr(false));
  }, []);

  const handleCalculateQuote = async () => {
    if (!form.pickupAddressId || !form.deliveryAddressId) {
      toast.warning('Please add and select pickup and delivery addresses first.');
      return;
    }
    setQuoting(true);
    try {
      const q = await customerApi.getQuote({
        pickupAddressId: Number(form.pickupAddressId),
        deliveryAddressId: Number(form.deliveryAddressId),
        weight: Number(form.weight),
        length: Number(form.length),
        width: Number(form.width),
        height: Number(form.height),
        packageCategory: form.packageCategory,
        priority: form.priority,
      });
      setQuote(q);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setQuoting(false);
    }
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!form.pickupAddressId || !form.deliveryAddressId) {
      toast.error('Please configure pickup and delivery addresses first.');
      return;
    }
    const isCod = form.paymentChannel === 'COD';
    const effectiveMethod = isCod ? 'COD' : form.paymentMethod;

    setSubmitting(true);
    try {
      const created = await customerApi.createShipment({
        pickupAddressId: Number(form.pickupAddressId),
        deliveryAddressId: Number(form.deliveryAddressId),
        recipientName: form.recipientName,
        recipientPhone: form.recipientPhone,
        packageDescription: form.packageDescription,
        packageCategory: form.packageCategory,
        weight: Number(form.weight),
        length: Number(form.length),
        width: Number(form.width),
        height: Number(form.height),
        priority: form.priority,
        paymentMethod: effectiveMethod,
        deferOnlinePayment: true,
      });

      if (isCod) {
        toast.success(`COD shipment ${created.trackingNumber} booked!`);
        setSubmitting(false);
        navigate(`/customer/track?code=${created.trackingNumber}`);
        return;
      }

      const orderData = await paymentApi.createRazorpayOrder({
        shipmentId: created.shipmentId,
        paymentMethod: effectiveMethod,
      });

      await launchRazorpayCheckout({
        orderData,
        paymentMethod: effectiveMethod,
        onVerified: () => {
          setSubmitting(false);
          toast.success(`Payment verified! Shipment ${created.trackingNumber} is confirmed.`);
          navigate('/customer/payments');
        },
        onFailed: (payErr) => {
          setSubmitting(false);
          toast.error(extractErrorMessage(payErr));
          navigate('/customer/payments');
        },
        onDismissed: () => {
          setSubmitting(false);
          toast.warning(
            `Shipment ${created.trackingNumber} saved with pending payment. Complete payment anytime from Payments.`
          );
          navigate('/customer/payments');
        },
      });
    } catch (err) {
      setSubmitting(false);
      toast.error(extractErrorMessage(err));
    }
  };

  if (loadingAddr) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Smart GPS Locate Me + India PIN Code Address Workspace */}
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Crosshair className="h-4 w-4 text-emerald-600" />
            GPS Pickup Location &amp; India PIN Code Destination Setup
          </h3>
          <p className="text-xs text-slate-500">
            Detect your current pickup location or enter a 6-digit PIN code to auto-fill post offices and confirm on the map.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSmartBuilder((v) => !v)}
          className="btn-secondary py-2 px-3.5 text-xs"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {showSmartBuilder ? 'Hide Smart GPS / PIN Builder' : 'Use My Current Location / Add Address'}
        </button>
      </div>

      {showSmartBuilder && (
        <SmartAddressWorkspace
          onPickupSaved={(saved) => {
            setAddresses((prev) => [saved, ...prev.filter((a) => a.addressId !== saved.addressId)]);
            setForm((prev) => ({ ...prev, pickupAddressId: String(saved.addressId) }));
          }}
          onDestinationSaved={(saved, recipientMeta) => {
            setAddresses((prev) => [saved, ...prev.filter((a) => a.addressId !== saved.addressId)]);
            setForm((prev) => ({
              ...prev,
              deliveryAddressId: String(saved.addressId),
              recipientName: recipientMeta?.recipientName || saved.recipientName || prev.recipientName,
              recipientPhone: recipientMeta?.recipientPhone || saved.recipientPhone || prev.recipientPhone,
            }));
          }}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <form onSubmit={handleConfirmBooking} className="card-surface p-6 space-y-4 lg:col-span-2 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Book a New Shipment</h2>
          <Link to="/customer/addresses" className="font-semibold text-blue-600">
            + Manage Addresses
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-semibold mb-1">Pickup Address</label>
            <select
              value={form.pickupAddressId}
              onChange={(e) => setForm({ ...form, pickupAddressId: e.target.value })}
              className="input-field text-xs"
            >
              {addresses.map((a) => (
                <option key={a.addressId} value={a.addressId}>
                  {a.label || a.addressType}: {a.addressLine}, {a.city}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Delivery Address</label>
            <select
              value={form.deliveryAddressId}
              onChange={(e) => setForm({ ...form, deliveryAddressId: e.target.value })}
              className="input-field text-xs"
            >
              {addresses.map((a) => (
                <option key={a.addressId} value={a.addressId}>
                  {a.label || a.addressType}: {a.addressLine}, {a.city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Recipient Name</label>
            <input
              type="text"
              required
              value={form.recipientName}
              onChange={(e) => setForm({ ...form, recipientName: e.target.value })}
              placeholder="Recipient full name"
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Recipient Mobile</label>
            <input
              type="tel"
              required
              value={form.recipientPhone}
              onChange={(e) => setForm({ ...form, recipientPhone: e.target.value })}
              placeholder="+91-98..."
              className="input-field text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Package Description</label>
            <input
              type="text"
              required
              value={form.packageDescription}
              onChange={(e) => setForm({ ...form, packageDescription: e.target.value })}
              placeholder="e.g., Dell Laptop & Accessories"
              className="input-field text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Package Category</label>
            <select
              value={form.packageCategory}
              onChange={(e) => setForm({ ...form, packageCategory: e.target.value })}
              className="input-field text-xs"
            >
              <option value="GENERAL">GENERAL</option>
              <option value="DOCUMENTS">DOCUMENTS</option>
              <option value="ELECTRONICS">ELECTRONICS</option>
              <option value="FRAGILE">FRAGILE</option>
              <option value="PERISHABLE">PERISHABLE</option>
              <option value="HEAVY_FREIGHT">HEAVY FREIGHT</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Delivery Priority</label>
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="input-field text-xs"
            >
              <option value="STANDARD">STANDARD (1.0x)</option>
              <option value="EXPRESS">EXPRESS (1.4x)</option>
              <option value="SAME_DAY">SAME DAY (1.85x)</option>
            </select>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:col-span-2">
            <div>
              <label className="block font-semibold mb-1">Weight (kg)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={form.weight}
                onChange={(e) => setForm({ ...form, weight: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Length (cm)</label>
              <input
                type="number"
                min="1"
                required
                value={form.length}
                onChange={(e) => setForm({ ...form, length: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Width (cm)</label>
              <input
                type="number"
                min="1"
                required
                value={form.width}
                onChange={(e) => setForm({ ...form, width: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Height (cm)</label>
              <input
                type="number"
                min="1"
                required
                value={form.height}
                onChange={(e) => setForm({ ...form, height: e.target.value })}
                className="input-field text-xs"
              />
            </div>
          </div>

          <div className="sm:col-span-2 space-y-2.5 pt-1">
            <label className="block font-semibold">Choose Payment Option</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    paymentChannel: 'ONLINE',
                    paymentMethod: form.paymentMethod === 'COD' ? 'UPI' : form.paymentMethod,
                  })
                }
                className={`rounded-xl border p-3.5 text-left transition ${
                  form.paymentChannel === 'ONLINE'
                    ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <CreditCard className="h-4 w-4 text-blue-600" />
                  Online Payment (Razorpay)
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Instant checkout via UPI, Credit/Debit Card, NetBanking, or Wallet.
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    paymentChannel: 'COD',
                    paymentMethod: 'COD',
                  })
                }
                className={`rounded-xl border p-3.5 text-left transition ${
                  form.paymentChannel === 'COD'
                    ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Banknote className="h-4 w-4 text-emerald-600" />
                  Cash on Delivery (COD)
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Pay the LogiTrack driver upon parcel delivery at destination.
                </p>
              </button>
            </div>

            {form.paymentChannel === 'ONLINE' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                <div className="flex items-center gap-2 text-[11px] text-slate-600">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>256-bit HMAC server-verified Razorpay Checkout</span>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="online-method-select" className="font-semibold text-slate-700">
                    Preferred Mode:
                  </label>
                  <select
                    id="online-method-select"
                    value={form.paymentMethod}
                    onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                    className="input-field w-44 py-1.5 text-xs"
                  >
                    <option value="UPI">UPI Instant</option>
                    <option value="CARD">Credit / Debit Card</option>
                    <option value="NET_BANKING">Net Banking</option>
                    <option value="WALLET">Wallet</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button type="button" onClick={handleCalculateQuote} disabled={quoting} className="btn-secondary">
            <Calculator className="h-4 w-4" />
            {quoting ? 'Calculating...' : 'Calculate Charges & AI ETA'}
          </button>
          <button type="submit" disabled={submitting} className="btn-primary flex-1">
            {submitting
              ? 'Processing...'
              : form.paymentChannel === 'ONLINE'
                ? 'Proceed to Razorpay Checkout'
                : 'Book Cash on Delivery Shipment'}
          </button>
        </div>
      </form>

      {/* Live Quote Summary Card */}
      <div className="card-surface p-6 space-y-4 h-fit text-xs">
        <h3 className="text-sm font-bold text-slate-900">Instant Rate & AI ETA Preview</h3>
        {quote ? (
          <div className="space-y-2.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Road Distance</span>
              <span className="font-bold">{quote.distanceKm} km</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Chargeable Weight</span>
              <span className="font-bold">{quote.chargeableWeightKg} kg</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Base + Distance + Weight</span>
              <span>
                {formatCurrency(
                  Number(quote.baseFee) + Number(quote.distanceCharge) + Number(quote.weightCharge)
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Category Surcharge</span>
              <span>{formatCurrency(quote.categorySurcharge)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Priority Multiplier</span>
              <span>{quote.priorityMultiplier}x</span>
            </div>
            <div className="border-t border-slate-200 pt-3 flex justify-between items-baseline">
              <span className="font-bold text-slate-900">Estimated Total</span>
              <span className="text-xl font-extrabold text-blue-600">{formatCurrency(quote.totalCost)}</span>
            </div>
            <div className="rounded-xl bg-blue-50 p-3 text-blue-900 space-y-1">
              <p className="font-bold flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> AI Predicted Transit: ~{quote.estimatedDurationMinutes} mins
              </p>
              <p className="text-[11px]">Arrival: {formatDateTime(quote.estimatedDeliveryDate)}</p>
              <p className="text-[10px] text-blue-600">Model: {quote.modelVersion}</p>
            </div>
          </div>
        ) : (
          <p className="text-slate-500 leading-relaxed">
            Click <strong>Calculate Charges &amp; AI ETA</strong> to preview exact volumetric/actual weight charges and
            Scikit-learn delivery time prediction before booking.
          </p>
        )}
      </div>
      </div>
    </div>
  );
}

function parseRouteGeometry(routeGeometryJson) {
  if (!routeGeometryJson) return null;
  try {
    const parsed = JSON.parse(routeGeometryJson);
    if (Array.isArray(parsed) && parsed.length >= 2) {
      return parsed.map((pt) => (Array.isArray(pt) ? [Number(pt[0]), Number(pt[1])] : [Number(pt.lat), Number(pt.lng)]));
    }
    if (parsed?.coordinates && Array.isArray(parsed.coordinates)) {
      return parsed.coordinates.map((c) => [Number(c[1]), Number(c[0])]);
    }
  } catch {
    // Fallback to straight/waypoint polyline
  }
  return null;
}

export function CustomerTrackingView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [code, setCode] = useState(searchParams.get('code') || '');
  const [detail, setDetail] = useState(null);
  const [liveSnapshot, setLiveSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadTracking = useCallback(
    async (target) => {
      const trimmed = (target || '').trim();
      if (!trimmed) return;
      setLoading(true);
      try {
        const det = await customerApi.trackShipment(trimmed);
        setDetail(det);
        if (det?.shipmentId) {
          try {
            const snap = await customerApi.getLiveTracking(det.shipmentId);
            setLiveSnapshot(snap);
          } catch {
            setLiveSnapshot(null);
          }
        }
      } catch (err) {
        toast.error(extractErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    const paramCode = searchParams.get('code');
    if (paramCode) {
      setCode(paramCode);
      loadTracking(paramCode);
    }
  }, [searchParams, loadTracking]);

  const isLiveSharingActive = Boolean(
    liveSnapshot ? liveSnapshot.liveTrackingActive : detail?.assignedDriver?.liveLocationActive
  );

  useRealtimeSocket({
    enabled: Boolean(detail?.trackingNumber) && isLiveSharingActive,
    destinations:
      detail?.trackingNumber && isLiveSharingActive
        ? [
            {
              topic: `/topic/tracking/${detail.trackingNumber.toUpperCase()}`,
              onMessage: () => loadTracking(detail.trackingNumber),
            },
          ]
        : [],
    onPollFallback:
      detail?.trackingNumber && isLiveSharingActive
        ? () => loadTracking(detail.trackingNumber)
        : null,
    pollIntervalMs: 10000,
  });

  const mapData = useMemo(() => {
    if (!detail) return { markers: [], lines: [] };
    const markers = [
      {
        id: 'origin',
        type: 'PICKUP',
        lat: detail.pickupAddress?.latitude,
        lng: detail.pickupAddress?.longitude,
        title: 'Pickup Origin',
        subtitle: `${detail.pickupAddress?.addressLine}, ${detail.pickupAddress?.city}`,
      },
      {
        id: 'dest',
        type: 'DELIVERY',
        lat: detail.deliveryAddress?.latitude,
        lng: detail.deliveryAddress?.longitude,
        title: 'Delivery Destination',
        subtitle: `${detail.deliveryAddress?.addressLine}, ${detail.deliveryAddress?.city}`,
      },
    ];

    const drvLat = liveSnapshot?.driverLatitude ?? detail.assignedDriver?.liveLatitude;
    const drvLng = liveSnapshot?.driverLongitude ?? detail.assignedDriver?.liveLongitude;
    const showDriverPin = isLiveSharingActive && drvLat != null && drvLng != null;

    const coords = [[Number(detail.pickupAddress?.latitude), Number(detail.pickupAddress?.longitude)]];
    if (showDriverPin) {
      markers.push({
        id: 'driver-live',
        type: 'DRIVER',
        lat: drvLat,
        lng: drvLng,
        title: `Driver: ${detail.assignedDriver?.driverName || liveSnapshot?.driverName}`,
        subtitle: `${detail.assignedDriver?.vehicleRegistration || liveSnapshot?.vehicleRegistration || ''} • Live Delivery GPS`,
      });
      coords.push([Number(drvLat), Number(drvLng)]);
    }
    coords.push([Number(detail.deliveryAddress?.latitude), Number(detail.deliveryAddress?.longitude)]);

    const decodedGeometry = parseRouteGeometry(liveSnapshot?.routeGeometryJson);
    const lines = [
      {
        id: 'trk-line',
        positions: decodedGeometry || coords,
        color: '#2563EB',
      },
    ];
    return { markers, lines };
  }, [detail, liveSnapshot, isLiveSharingActive]);

  const lastUpdatedTs =
    liveSnapshot?.driverLocationUpdatedAt || detail?.assignedDriver?.liveLocationUpdatedAt;
  const remainingKm =
    liveSnapshot?.remainingDistanceKm ?? detail?.assignedDriver?.remainingDistanceKm;
  const stoppedMessage =
    liveSnapshot?.trackingStoppedReason ||
    (['DELIVERED', 'CANCELLED', 'DELIVERY_FAILED'].includes(detail?.shipmentStatus)
      ? 'Live driver location sharing has stopped because this delivery is no longer in active transit.'
      : null);

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) setSearchParams({ code: code.trim() });
        }}
        className="card-surface p-5 flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Enter your tracking number (e.g., LT100312)"
            className="input-field pl-10 font-mono uppercase"
          />
        </div>
        <button type="submit" disabled={loading} className="btn-primary px-6">
          {loading ? 'Locating...' : 'Track Live'}
        </button>
      </form>

      {detail && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 text-xs">
          <div className="space-y-5 lg:col-span-2">
            <div className="card-surface p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-lg font-extrabold text-slate-900">{detail.trackingNumber}</span>
                  <p className="text-slate-500">
                    Expected Delivery: {formatDateTime(detail.expectedDeliveryDate)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isLiveSharingActive ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      Active Live Tracking
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                      Tracking Paused / Ended
                    </span>
                  )}
                  <StatusBadge status={detail.priority} />
                  <StatusBadge status={detail.shipmentStatus} />
                </div>
              </div>

              {isLiveSharingActive ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
                  <div>
                    <strong>Assigned Driver En Route:</strong>{' '}
                    {remainingKm != null ? `${remainingKm} km to destination` : 'Streaming live route'}
                  </div>
                  <div className="text-[11px] font-semibold text-blue-700">
                    Last Updated: {lastUpdatedTs ? formatDateTime(lastUpdatedTs) : 'Just now'}
                  </div>
                </div>
              ) : (
                stoppedMessage && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700">
                    {stoppedMessage}
                  </div>
                )
              )}

              <LiveMap markers={mapData.markers} polylines={mapData.lines} heightClass="h-80" />
            </div>

            {detail.assignedDriver && (
              <div className="card-surface p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-slate-400 uppercase font-bold text-[10px]">Assigned Delivery Partner</p>
                  <p className="text-sm font-bold text-slate-900">
                    {detail.assignedDriver.driverName} ({detail.assignedDriver.driverRating} ★)
                  </p>
                  <p className="text-slate-600">
                    Vehicle: {detail.assignedDriver.vehicleRegistration} ({detail.assignedDriver.vehicleModel})
                  </p>
                </div>
                <span className="font-bold text-blue-600">{detail.assignedDriver.driverPhone}</span>
              </div>
            )}
          </div>

          <div className="card-surface p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Shipment Timeline</h3>
            <ShipmentTimeline timeline={detail.timeline} />
          </div>
        </div>
      )}
    </div>
  );
}

export function CustomerShipmentsView() {
  const navigate = useNavigate();
  const toast = useToast();

  const [status, setStatus] = useState('');
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: 0, size: 30 };
      if (status) params.status = status;
      const res = await customerApi.getShipments(params);
      setShipments(res.content || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, toast]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const handleDownloadReceipt = async (s) => {
    try {
      const blob = await customerApi.downloadReceipt(s.shipmentId);
      triggerBlobDownload(blob, `receipt-${s.trackingNumber.toLowerCase()}.pdf`, 'application/pdf');
      toast.success('Official PDF receipt downloaded.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handlePayNowShipment = async (s) => {
    setPayingId(s.shipmentId);
    try {
      const orderData = await paymentApi.createRazorpayOrder({
        shipmentId: s.shipmentId,
        paymentMethod: 'UPI',
      });
      await launchRazorpayCheckout({
        orderData,
        paymentMethod: 'UPI',
        onVerified: () => {
          setPayingId(null);
          toast.success(`Payment verified for shipment ${s.trackingNumber}!`);
          loadList();
        },
        onFailed: (err) => {
          setPayingId(null);
          toast.error(extractErrorMessage(err));
          loadList();
        },
        onDismissed: () => {
          setPayingId(null);
          toast.warning(`Payment cancelled for ${s.trackingNumber}. You can retry anytime.`);
        },
      });
    } catch (err) {
      setPayingId(null);
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    try {
      await customerApi.cancelOrReturn(cancelTarget.shipmentId, cancelReason.trim());
      toast.success('Request processed successfully.');
      setCancelTarget(null);
      setCancelReason('');
      loadList();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {['', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'].map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => setStatus(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                status === st ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {st ? st.replace('_', ' ') : 'ALL'}
            </button>
          ))}
        </div>
        <Link to="/customer/create" className="btn-primary text-xs py-2">
          <Plus className="h-4 w-4" /> New Shipment
        </Link>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : !shipments.length ? (
        <EmptyState title="No shipments in this view" />
      ) : (
        <div className="space-y-3">
          {shipments.map((s) => (
            <div key={s.shipmentId} className="card-surface p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-slate-900">{s.trackingNumber}</span>
                  <StatusBadge status={s.shipmentStatus} />
                  <StatusBadge status={s.paymentStatus} />
                </div>
                <p className="text-slate-700 font-medium">
                  {s.pickupCity} → {s.deliveryCity} • Recipient: {s.recipientName}
                </p>
                <p className="text-slate-400">
                  Booked {formatDateTime(s.createdAt)} • {formatCurrency(s.shippingCost)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/customer/track?code=${s.trackingNumber}`)}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  Track Live
                </button>
                {['PENDING', 'FAILED'].includes(s.paymentStatus) && s.shipmentStatus !== 'CANCELLED' && (
                  <button
                    type="button"
                    disabled={payingId === s.shipmentId}
                    onClick={() => handlePayNowShipment(s)}
                    className="btn-primary py-1.5 px-3 text-xs"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    {payingId === s.shipmentId ? 'Opening Checkout...' : 'Pay Now'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadReceipt(s)}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" /> Receipt PDF
                </button>
                {['CREATED', 'PENDING', 'VERIFIED', 'DRIVER_ASSIGNED', 'DELIVERED'].includes(s.shipmentStatus) && (
                  <button
                    type="button"
                    onClick={() => setCancelTarget(s)}
                    className="btn-secondary py-1.5 px-3 text-xs text-rose-600"
                  >
                    {s.shipmentStatus === 'DELIVERED' ? 'Request Return' : 'Cancel'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={`${cancelTarget?.shipmentStatus === 'DELIVERED' ? 'Request Return' : 'Cancel Shipment'} — ${cancelTarget?.trackingNumber || ''}`}
      >
        <form onSubmit={handleCancelSubmit} className="space-y-3 text-xs">
          <label className="block font-semibold">Reason</label>
          <textarea
            rows={3}
            required
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Please describe why you need to cancel or return this shipment..."
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCancelTarget(null)} className="btn-secondary">
              Back
            </button>
            <button type="submit" className="btn-danger">
              Submit Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/**
 * Customer address book.
 * - Top section: SmartAddressWorkspace (Use My Current Location, 6-digit PIN auto-fill,
 *   draggable Pickup / Destination pins). GPS is only requested on explicit click.
 * - Edit modal: structured Indian address fields + PIN lookup + draggable map pin.
 *   Customers never type latitude / longitude numbers; coordinates come from the
 *   PIN lookup, the map pin, or server-side forward geocoding.
 */
export function CustomerAddressesView() {
  const toast = useToast();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalAddr, setModalAddr] = useState(null);
  const [modalPostOffices, setModalPostOffices] = useState([]);
  const [modalPinError, setModalPinError] = useState('');
  const [modalPinLoading, setModalPinLoading] = useState(false);
  const [savingModal, setSavingModal] = useState(false);

  const loadAddresses = useCallback(async () => {
    setLoading(true);
    try {
      setAddresses(await customerApi.getAddresses());
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const openModal = (addr) => {
    setModalPostOffices([]);
    setModalPinError('');
    setModalAddr(addr);
  };

  const handleModalPinChange = async (rawVal) => {
    const digits = rawVal.replace(/\D/g, '').slice(0, 6);
    setModalAddr((prev) => ({ ...prev, postalCode: digits }));
    setModalPinError('');
    if (digits.length < 6) {
      setModalPostOffices([]);
      return;
    }
    if (!/^[1-9]\d{5}$/.test(digits)) {
      setModalPostOffices([]);
      setModalPinError('Invalid Indian PIN code. Must be 6 digits starting with 1–9.');
      return;
    }
    setModalPinLoading(true);
    try {
      const res = await customerApi.lookupPincode(digits);
      const offices = res.postOffices || [];
      setModalPostOffices(offices);
      const primary = offices[0];
      setModalAddr((prev) => ({
        ...prev,
        postalCode: res.pincode || digits,
        locality: primary?.locality || primary?.name || prev.locality,
        city: res.city || primary?.city || prev.city,
        district: res.district || primary?.district || prev.district,
        state: res.state || primary?.state || prev.state,
        country: res.country || 'India',
        latitude: res.defaultLatitude ?? primary?.latitude ?? prev.latitude,
        longitude: res.defaultLongitude ?? primary?.longitude ?? prev.longitude,
      }));
    } catch (err) {
      setModalPostOffices([]);
      setModalPinError(extractErrorMessage(err, `No post office found for PIN code ${digits}.`));
    } finally {
      setModalPinLoading(false);
    }
  };

  const handleModalPostOffice = (poName) => {
    const chosen = modalPostOffices.find((o) => o.name === poName);
    if (!chosen) return;
    setModalAddr((prev) => ({
      ...prev,
      locality: chosen.locality || chosen.name,
      district: chosen.district || prev.district,
      city: chosen.city || prev.city,
      state: chosen.state || prev.state,
      latitude: chosen.latitude ?? prev.latitude,
      longitude: chosen.longitude ?? prev.longitude,
    }));
  };

  const handleModalPinMoved = async ({ lat, lng }) => {
    setModalAddr((prev) => ({ ...prev, latitude: lat, longitude: lng }));
    try {
      const rev = await customerApi.reverseGeocode(lat, lng);
      setModalAddr((prev) => ({
        ...prev,
        latitude: lat,
        longitude: lng,
        streetName: prev.streetName || rev.streetName || '',
        locality: rev.locality || prev.locality,
        city: rev.city || prev.city,
        district: rev.district || prev.district,
        state: rev.state || prev.state,
        postalCode: rev.pincode || prev.postalCode,
      }));
    } catch {
      // Keep the moved coordinates even if reverse geocoding is unavailable.
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!/^[1-9]\d{5}$/.test(String(modalAddr.postalCode || ''))) {
      setModalPinError('Please enter a valid 6-digit Indian PIN code.');
      return;
    }
    setSavingModal(true);
    try {
      const toNumberOrNull = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
      const payload = {
        label: modalAddr.label,
        recipientName: modalAddr.recipientName || null,
        recipientPhone: modalAddr.recipientPhone || null,
        houseNumber: modalAddr.houseNumber || null,
        streetName: modalAddr.streetName || null,
        locality: modalAddr.locality || null,
        landmark: modalAddr.landmark || null,
        // Let the backend compose addressLine from structured parts when they exist.
        addressLine:
          modalAddr.houseNumber || modalAddr.streetName || modalAddr.locality ? null : modalAddr.addressLine || null,
        city: modalAddr.city,
        district: modalAddr.district || null,
        state: modalAddr.state,
        postalCode: modalAddr.postalCode,
        country: modalAddr.country || 'India',
        latitude: toNumberOrNull(modalAddr.latitude),
        longitude: toNumberOrNull(modalAddr.longitude),
        addressType: modalAddr.addressType || 'HOME',
        isDefault: Boolean(modalAddr.isDefault),
      };
      if (modalAddr.addressId) {
        await customerApi.updateAddress(modalAddr.addressId, payload);
      } else {
        await customerApi.createAddress(payload);
      }
      toast.success('Address saved.');
      setModalAddr(null);
      loadAddresses();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSavingModal(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  const modalHasPin =
    modalAddr &&
    modalAddr.latitude !== null &&
    modalAddr.latitude !== undefined &&
    modalAddr.latitude !== '' &&
    modalAddr.longitude !== null &&
    modalAddr.longitude !== undefined &&
    modalAddr.longitude !== '';

  return (
    <div className="space-y-4">
      <SmartAddressWorkspace
        onPickupSaved={(saved) =>
          setAddresses((prev) => [saved, ...prev.filter((a) => a.addressId !== saved.addressId)])
        }
        onDestinationSaved={(saved) =>
          setAddresses((prev) => [saved, ...prev.filter((a) => a.addressId !== saved.addressId)])
        }
      />

      <div className="flex justify-between items-center">
        <p className="text-xs text-slate-600">{addresses.length} saved locations</p>
        <button
          type="button"
          onClick={() =>
            openModal({
              label: 'Home',
              houseNumber: '',
              streetName: '',
              locality: '',
              landmark: '',
              addressLine: '',
              city: '',
              district: '',
              state: '',
              postalCode: '',
              country: 'India',
              latitude: null,
              longitude: null,
              addressType: 'HOME',
              isDefault: false,
            })
          }
          className="btn-primary text-xs py-2"
        >
          <Plus className="h-4 w-4" /> Add Address Manually
        </button>
      </div>

      {!addresses.length ? (
        <EmptyState title="Your address book is empty" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {addresses.map((a) => (
            <div key={a.addressId} className="card-surface p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{a.label || a.addressType}</span>
                  <StatusBadge status={a.addressType} />
                </div>
                {a.isDefault && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-bold text-blue-700">Default</span>
                )}
              </div>
              {a.recipientName && (
                <p className="text-slate-800 font-semibold">
                  {a.recipientName}
                  {a.recipientPhone ? ` · ${a.recipientPhone}` : ''}
                </p>
              )}
              <p className="text-slate-700">{a.addressLine}</p>
              <p className="text-slate-500">
                {[a.locality, a.city, a.district && a.district !== a.city ? a.district : null, a.state]
                  .filter(Boolean)
                  .join(', ')}{' '}
                - {a.postalCode}
              </p>
              {a.landmark && <p className="text-slate-500">Landmark: {a.landmark}</p>}
              <p className="flex items-center gap-1 text-[11px] text-emerald-700">
                <MapPin className="h-3 w-3" />
                {a.latitude !== null && a.latitude !== undefined ? 'Location pinned on map' : 'Map pin pending'}
              </p>
              <div className="flex gap-2 pt-2 border-t border-slate-100">
                {!a.isDefault && (
                  <button
                    type="button"
                    onClick={() => customerApi.setDefaultAddress(a.addressId).then(loadAddresses)}
                    className="btn-secondary py-1 px-2.5 text-xs"
                  >
                    Set Default
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openModal({ ...a })}
                  className="btn-secondary py-1 px-2.5 text-xs"
                >
                  Edit
                </button>
                <button
                  type="button"
                  aria-label="Delete address"
                  onClick={() => customerApi.deleteAddress(a.addressId).then(loadAddresses)}
                  className="btn-secondary py-1 px-2.5 text-xs text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(modalAddr)} onClose={() => setModalAddr(null)} title="Saved Address Details">
        {modalAddr && (
          <form onSubmit={handleSave} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Label</label>
                <input
                  type="text"
                  value={modalAddr.label || ''}
                  onChange={(e) => setModalAddr({ ...modalAddr, label: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Type</label>
                <select
                  value={modalAddr.addressType}
                  onChange={(e) => setModalAddr({ ...modalAddr, addressType: e.target.value })}
                  className="input-field text-xs"
                >
                  <option value="HOME">HOME</option>
                  <option value="WORK">WORK</option>
                  <option value="WAREHOUSE">WAREHOUSE</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">House / Flat / Building No.</label>
                <input
                  type="text"
                  value={modalAddr.houseNumber || ''}
                  onChange={(e) => setModalAddr({ ...modalAddr, houseNumber: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Street Name</label>
                <input
                  type="text"
                  value={modalAddr.streetName || ''}
                  onChange={(e) => setModalAddr({ ...modalAddr, streetName: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
            </div>

            {!modalAddr.houseNumber && !modalAddr.streetName && modalAddr.addressLine && (
              <p className="rounded-lg bg-slate-50 p-2 text-slate-600">Current address: {modalAddr.addressLine}</p>
            )}

            <div>
              <label className="block font-semibold mb-1">PIN Code (6 digits)</label>
              <input
                type="text"
                inputMode="numeric"
                required
                aria-label="Edit Address PIN Code"
                value={modalAddr.postalCode || ''}
                onChange={(e) => handleModalPinChange(e.target.value)}
                className="input-field text-xs font-mono"
              />
              {modalPinLoading && <p className="mt-1 text-blue-600">Looking up PIN code…</p>}
              {modalPinError && <p className="mt-1 text-rose-600">{modalPinError}</p>}
            </div>

            {modalPostOffices.length > 1 && (
              <div>
                <label className="block font-semibold mb-1">Post Office / Locality</label>
                <select
                  aria-label="Edit Address Post Office"
                  onChange={(e) => handleModalPostOffice(e.target.value)}
                  defaultValue=""
                  className="input-field text-xs"
                >
                  <option value="" disabled>
                    {modalPostOffices.length} post offices share this PIN — choose yours
                  </option>
                  {modalPostOffices.map((o) => (
                    <option key={o.name} value={o.name}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Area / Locality</label>
                <input
                  type="text"
                  value={modalAddr.locality || ''}
                  onChange={(e) => setModalAddr({ ...modalAddr, locality: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Landmark</label>
                <input
                  type="text"
                  value={modalAddr.landmark || ''}
                  onChange={(e) => setModalAddr({ ...modalAddr, landmark: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold mb-1">City</label>
                <input
                  type="text"
                  required
                  value={modalAddr.city || ''}
                  onChange={(e) => setModalAddr({ ...modalAddr, city: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">District</label>
                <input
                  type="text"
                  value={modalAddr.district || ''}
                  onChange={(e) => setModalAddr({ ...modalAddr, district: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">State</label>
                <input
                  type="text"
                  required
                  value={modalAddr.state || ''}
                  onChange={(e) => setModalAddr({ ...modalAddr, state: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <p className="font-semibold text-slate-700">
                Confirm on map{' '}
                <span className="font-normal text-slate-500">
                  (drag the pin or tap the map — coordinates are captured automatically)
                </span>
              </p>
              <LiveMap
                heightClass="h-56"
                defaultCenter={[20.5937, 78.9629]}
                defaultZoom={5}
                onMapClick={handleModalPinMoved}
                markers={
                  modalHasPin
                    ? [
                        {
                          id: 'edit-address-pin',
                          type: modalAddr.addressType === 'WAREHOUSE' ? 'PICKUP' : 'DELIVERY',
                          lat: modalAddr.latitude,
                          lng: modalAddr.longitude,
                          title: modalAddr.label || 'Address',
                          subtitle: [modalAddr.locality, modalAddr.city].filter(Boolean).join(', '),
                          draggable: true,
                          onDragEnd: handleModalPinMoved,
                        },
                      ]
                    : []
                }
              />
              {!modalHasPin && (
                <p className="text-slate-500">
                  Enter a PIN code or tap the map to place the pin. If left empty, the server geocodes the address.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalAddr(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={savingModal} className="btn-primary">
                {savingModal ? 'Saving…' : 'Save Address'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function CustomerSupportView() {
  const toast = useToast();
  const [shipments, setShipments] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  const [compForm, setCompForm] = useState({ shipmentId: '', complaintType: 'DELAY', description: '' });
  const [revForm, setRevForm] = useState({ shipmentId: '', rating: 5, comments: '' });

  const loadSupportData = useCallback(async () => {
    setLoading(true);
    try {
      const [shipRes, compRes, revRes] = await Promise.all([
        customerApi.getShipments({ page: 0, size: 40 }),
        customerApi.getComplaints(),
        customerApi.getReviews(),
      ]);
      const list = shipRes.content || [];
      setShipments(list);
      setComplaints(compRes);
      setReviews(revRes);
      if (list[0] && !compForm.shipmentId) {
        setCompForm((prev) => ({ ...prev, shipmentId: String(list[0].shipmentId) }));
      }
      const delivered = list.find((s) => s.shipmentStatus === 'DELIVERED');
      if (delivered && !revForm.shipmentId) {
        setRevForm((prev) => ({ ...prev, shipmentId: String(delivered.shipmentId) }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSupportData();
  }, [loadSupportData]);

  const submitComplaint = async (e) => {
    e.preventDefault();
    try {
      await customerApi.createComplaint({
        shipmentId: Number(compForm.shipmentId),
        complaintType: compForm.complaintType,
        description: compForm.description,
      });
      toast.success('Support complaint submitted.');
      setCompForm({ ...compForm, description: '' });
      loadSupportData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    try {
      await customerApi.createReview({
        shipmentId: Number(revForm.shipmentId),
        rating: Number(revForm.rating),
        comments: revForm.comments,
      });
      toast.success('Thank you for rating your delivery!');
      setRevForm({ ...revForm, comments: '' });
      loadSupportData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner />;

  const deliveredShipments = shipments.filter((s) => s.shipmentStatus === 'DELIVERED');

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
      {/* Complaints Column */}
      <div className="space-y-4">
        <form onSubmit={submitComplaint} className="card-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Submit a Shipment Complaint</h3>
          <div>
            <label className="block font-semibold mb-1">Shipment</label>
            <select
              value={compForm.shipmentId}
              onChange={(e) => setCompForm({ ...compForm, shipmentId: e.target.value })}
              className="input-field text-xs"
            >
              {shipments.map((s) => (
                <option key={s.shipmentId} value={s.shipmentId}>
                  {s.trackingNumber} ({s.pickupCity} → {s.deliveryCity})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Issue Type</label>
            <select
              value={compForm.complaintType}
              onChange={(e) => setCompForm({ ...compForm, complaintType: e.target.value })}
              className="input-field text-xs"
            >
              <option value="DELAY">DELAY</option>
              <option value="DAMAGED">DAMAGED PARCEL</option>
              <option value="BILLING">BILLING</option>
              <option value="DRIVER_BEHAVIOR">DRIVER BEHAVIOR</option>
              <option value="CANCELLATION">CANCELLATION</option>
              <option value="OTHER">OTHER</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Description</label>
            <textarea
              rows={3}
              required
              minLength={10}
              value={compForm.description}
              onChange={(e) => setCompForm({ ...compForm, description: e.target.value })}
              placeholder="Describe the issue in detail (min 10 characters)..."
              className="input-field text-xs"
            />
          </div>
          <button type="submit" disabled={!shipments.length} className="btn-primary w-full">
            Submit Complaint Ticket
          </button>
        </form>

        <div className="card-surface p-5 space-y-3">
          <h4 className="font-bold text-slate-900">My Support Tickets ({complaints.length})</h4>
          {complaints.map((c) => (
            <div key={c.complaintId} className="border-t border-slate-100 pt-3 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold">{c.trackingNumber}</span>
                <StatusBadge status={c.complaintStatus} />
              </div>
              <p className="text-slate-700">{c.description}</p>
              {c.resolution && (
                <p className="rounded bg-emerald-50 p-2 text-emerald-800">
                  <strong>Resolution:</strong> {c.resolution}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Reviews Column */}
      <div className="space-y-4">
        <form onSubmit={submitReview} className="card-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Rate Delivery Experience</h3>
          <div>
            <label className="block font-semibold mb-1">Delivered Shipment</label>
            <select
              value={revForm.shipmentId}
              onChange={(e) => setRevForm({ ...revForm, shipmentId: e.target.value })}
              className="input-field text-xs"
            >
              {deliveredShipments.length === 0 && <option value="">No delivered shipments yet</option>}
              {deliveredShipments.map((s) => (
                <option key={s.shipmentId} value={s.shipmentId}>
                  {s.trackingNumber} — {s.deliveryCity}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Star Rating (1–5)</label>
            <select
              value={revForm.rating}
              onChange={(e) => setRevForm({ ...revForm, rating: Number(e.target.value) })}
              className="input-field text-xs"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {'★'.repeat(n)} ({n}/5)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Feedback Comments</label>
            <textarea
              rows={3}
              value={revForm.comments}
              onChange={(e) => setRevForm({ ...revForm, comments: e.target.value })}
              placeholder="How was your delivery experience?"
              className="input-field text-xs"
            />
          </div>
          <button type="submit" disabled={!deliveredShipments.length} className="btn-primary w-full">
            <Star className="h-4 w-4" /> Submit Delivery Rating
          </button>
        </form>

        <div className="card-surface p-5 space-y-3">
          <h4 className="font-bold text-slate-900">Submitted Reviews ({reviews.length})</h4>
          {reviews.map((r) => (
            <div key={r.reviewId} className="border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold">
                  {r.trackingNumber} • Driver {r.driverName}
                </span>
                <span className="font-bold text-amber-600">{r.rating} ★</span>
              </div>
              {r.comments && <p className="mt-1 text-slate-600">{r.comments}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CustomerProfileView() {
  const { user, refreshProfile } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
  });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      await authApi.updateProfile(form);
      await refreshProfile();
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    try {
      await authApi.changePassword(pwForm);
      setPwForm({ currentPassword: '', newPassword: '' });
      toast.success('Password changed successfully.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl text-xs">
      <form onSubmit={saveProfile} className="card-surface p-6 space-y-3.5">
        <h3 className="text-sm font-bold text-slate-900">Account Details</h3>
        <div>
          <label className="block font-semibold mb-1">Email (Login ID)</label>
          <input type="email" disabled value={user?.email || ''} className="input-field bg-slate-50 text-slate-500" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Full Name</label>
          <input
            type="text"
            required
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="input-field"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Phone</label>
          <input
            type="tel"
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="input-field"
          />
        </div>
        <button type="submit" className="btn-primary">
          Save Profile
        </button>
      </form>

      <form onSubmit={savePassword} className="card-surface p-6 space-y-3.5">
        <h3 className="text-sm font-bold text-slate-900">Change Password</h3>
        <div>
          <label className="block font-semibold mb-1">Current Password</label>
          <input
            type="password"
            required
            value={pwForm.currentPassword}
            onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            className="input-field"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">New Password</label>
          <input
            type="password"
            required
            minLength={8}
            value={pwForm.newPassword}
            onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            className="input-field"
          />
        </div>
        <button type="submit" className="btn-secondary">
          Update Password
        </button>
      </form>
    </div>
  );
}

export function CustomerPaymentsView() {
  const navigate = useNavigate();
  const toast = useToast();

  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const list = await paymentApi.getMyPayments();
      setPayments(list || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const totals = useMemo(() => {
    return payments.reduce(
      (acc, p) => {
        const amt = Number(p.amount || 0);
        if (p.paymentStatus === 'COMPLETED') acc.paid += amt;
        else if (p.paymentStatus === 'PENDING' || p.paymentStatus === 'FAILED') acc.pending += amt;
        if (p.paymentStatus === 'REFUNDED') acc.refunded += Number(p.refundAmount || amt);
        return acc;
      },
      { paid: 0, pending: 0, refunded: 0 }
    );
  }, [payments]);

  const handlePayWithRazorpay = async (p) => {
    setBusyId(p.paymentId);
    try {
      const preferredMethod = p.paymentMethod && p.paymentMethod !== 'COD' ? p.paymentMethod : 'UPI';
      const orderData = await paymentApi.createRazorpayOrder({
        shipmentId: p.shipmentId,
        paymentMethod: preferredMethod,
      });

      await launchRazorpayCheckout({
        orderData,
        paymentMethod: preferredMethod,
        onVerified: () => {
          setBusyId(null);
          toast.success(`Online payment verified for ${p.trackingNumber}!`);
          loadPayments();
        },
        onFailed: (err) => {
          setBusyId(null);
          toast.error(extractErrorMessage(err));
          loadPayments();
        },
        onDismissed: () => {
          setBusyId(null);
          toast.warning(`Payment cancelled for ${p.trackingNumber}. You can retry anytime or switch to Cash on Delivery.`);
        },
      });
    } catch (err) {
      setBusyId(null);
      toast.error(extractErrorMessage(err));
    }
  };

  const handleSwitchToCod = async (p) => {
    setBusyId(p.paymentId);
    try {
      await paymentApi.selectCod(p.shipmentId);
      toast.success(`Switched shipment ${p.trackingNumber} to Cash on Delivery.`);
      loadPayments();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleReceiptDownload = async (p) => {
    try {
      const blob = await customerApi.downloadReceipt(p.shipmentId);
      triggerBlobDownload(blob, `receipt-${p.trackingNumber.toLowerCase()}.pdf`, 'application/pdf');
      toast.success('Official PDF receipt downloaded.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading your payment history..." />;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Paid"
          value={formatCurrency(totals.paid)}
          subtitle="Verified online & settled orders"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Pending / COD"
          value={formatCurrency(totals.pending)}
          subtitle="Awaiting online checkout or COD"
          icon={Banknote}
          tone="amber"
        />
        <StatCard
          title="Refunded"
          value={formatCurrency(totals.refunded)}
          subtitle="Credited back to source"
          icon={RotateCcw}
          tone="indigo"
        />
      </div>

      {!payments.length ? (
        <EmptyState
          icon={CreditCard}
          title="No payment transactions yet"
          description="Create a shipment to pay online with Razorpay or choose Cash on Delivery."
          action={
            <Link to="/customer/create" className="btn-primary text-xs">
              <Plus className="h-4 w-4" /> Create Shipment
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {payments.map((p) => (
            <div
              key={p.paymentId}
              className="card-surface p-5 flex flex-wrap items-start justify-between gap-4 text-xs"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/customer/track?code=${p.trackingNumber}`)}
                    className="font-mono text-sm font-extrabold text-blue-600 hover:underline"
                  >
                    {p.trackingNumber}
                  </button>
                  <StatusBadge status={p.paymentStatus} />
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    {p.paymentMethod?.replace('_', ' ')}
                  </span>
                </div>

                <p className="text-sm font-extrabold text-slate-900">{formatCurrency(p.amount)}</p>

                <div className="font-mono text-[11px] text-slate-500 space-y-0.5">
                  {p.razorpayOrderId && <p>Razorpay Order: {p.razorpayOrderId}</p>}
                  {p.razorpayPaymentId && <p>Razorpay Payment: {p.razorpayPaymentId}</p>}
                  {!p.razorpayPaymentId && p.transactionReference && (
                    <p>Reference: {p.transactionReference}</p>
                  )}
                </div>

                {p.failureReason && (
                  <p className="text-[11px] font-medium text-rose-600">
                    Failure Note: {p.failureReason}
                  </p>
                )}

                {p.refundStatus && p.refundStatus !== 'NONE' && (
                  <div className="mt-1 rounded-lg bg-purple-50/70 px-3 py-2 text-[11px] text-purple-900 space-y-0.5">
                    <div className="flex items-center gap-2 font-bold">
                      <span>Refund Status:</span>
                      <StatusBadge status={p.refundStatus} />
                      {p.refundAmount != null && <span>({formatCurrency(p.refundAmount)})</span>}
                    </div>
                    {p.refundId && <p className="font-mono text-[10px]">Refund ID: {p.refundId}</p>}
                    {p.refundReason && <p>Reason: {p.refundReason}</p>}
                  </div>
                )}

                <p className="text-[11px] text-slate-400">
                  Recorded {formatDateTime(p.paymentDate)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {['PENDING', 'FAILED'].includes(p.paymentStatus) && (
                  <button
                    type="button"
                    disabled={busyId === p.paymentId}
                    onClick={() => handlePayWithRazorpay(p)}
                    className="btn-primary py-1.5 px-3 text-xs"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    {busyId === p.paymentId ? 'Opening Checkout...' : 'Pay Now via Razorpay'}
                  </button>
                )}

                {(p.paymentStatus === 'FAILED' ||
                  (p.paymentStatus === 'PENDING' && p.paymentMethod !== 'COD')) && (
                  <button
                    type="button"
                    disabled={busyId === p.paymentId}
                    onClick={() => handleSwitchToCod(p)}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    Switch to COD
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleReceiptDownload(p)}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" /> Receipt PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


