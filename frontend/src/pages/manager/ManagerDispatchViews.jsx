import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle, Eye, Plus, RefreshCw, Search, Sparkles, UserCheck } from 'lucide-react';
import { aiApi, managerApi } from '../../services/domainServices';
import StatusBadge from '../../components/StatusBadge';
import ShipmentTimeline from '../../components/ShipmentTimeline';
import AiRecommendationsCenter from '../../components/AiRecommendationsCenter';
import { EmptyState, LoadingSpinner, Modal } from '../../components/CommonStates';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, formatCurrency } from '../../utils/formatters';

export function ManagerShipmentsView() {
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [createForm, setCreateForm] = useState({
    customerId: '',
    pickupAddressId: '',
    deliveryAddressId: '',
    recipientName: '',
    recipientPhone: '',
    packageDescription: '',
    packageCategory: 'GENERAL',
    weight: '4.5',
    length: '35',
    width: '25',
    height: '18',
    priority: 'EXPRESS',
    paymentMethod: 'UPI',
  });

  const loadShipments = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, size: 14 };
      if (status) params.status = status;
      if (search.trim()) params.search = search.trim();
      setPageData(await managerApi.getShipments(params));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, status, search, toast]);

  useEffect(() => {
    loadShipments();
  }, [loadShipments]);

  const openCreateModal = async () => {
    try {
      const [custList, addrList] = await Promise.all([
        managerApi.getCustomers(),
        managerApi.getAddresses(),
      ]);
      setCustomers(custList);
      setAddresses(addrList);
      setCreateForm((prev) => ({
        ...prev,
        customerId: custList[0]?.userId || '',
        pickupAddressId: addrList[0]?.addressId || '',
        deliveryAddressId: addrList[1]?.addressId || addrList[0]?.addressId || '',
      }));
      setShowCreate(true);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCreateShipment = async (e) => {
    e.preventDefault();
    try {
      await managerApi.createShipment({
        ...createForm,
        customerId: Number(createForm.customerId),
        pickupAddressId: Number(createForm.pickupAddressId),
        deliveryAddressId: Number(createForm.deliveryAddressId),
        weight: Number(createForm.weight),
        length: Number(createForm.length),
        width: Number(createForm.width),
        height: Number(createForm.height),
      });
      toast.success('Shipment created and calculated.');
      setShowCreate(false);
      loadShipments();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleTransition = async (shipmentId, newStatus, remarks) => {
    try {
      const updated = await managerApi.updateShipmentStatus(shipmentId, { newStatus, remarks });
      toast.success(`Shipment updated to ${newStatus}.`);
      setDetail(updated);
      loadShipments();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openDetail = async (id) => {
    try {
      setDetail(await managerApi.getShipmentDetail(id));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search tracking #, recipient..."
              className="input-field pl-9 py-2 text-xs"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
            className="input-field w-44 py-2 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="DRIVER_ASSIGNED">DRIVER ASSIGNED</option>
            <option value="IN_TRANSIT">IN TRANSIT</option>
            <option value="OUT_FOR_DELIVERY">OUT FOR DELIVERY</option>
            <option value="DELIVERED">DELIVERED</option>
            <option value="DELIVERY_FAILED">DELIVERY FAILED</option>
            <option value="RETURN_REQUESTED">RETURN REQUESTED</option>
          </select>
        </div>
        <button type="button" onClick={openCreateModal} className="btn-primary text-xs py-2">
          <Plus className="h-4 w-4" /> Create Shipment
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading shipments..." />
      ) : !pageData?.content?.length ? (
        <EmptyState title="No shipments found" />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Tracking #</th>
                  <th className="px-4 py-3">Origin → Destination</th>
                  <th className="px-4 py-3">Weight / Priority</th>
                  <th className="px-4 py-3">Charges</th>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageData.content.map((s) => (
                  <tr key={s.shipmentId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{s.trackingNumber}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {s.pickupCity} → {s.deliveryCity}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-800">{s.weight} kg</span>{' '}
                      <StatusBadge status={s.priority} className="ml-1" />
                    </td>
                    <td className="px-4 py-3 font-bold">{formatCurrency(s.shippingCost)}</td>
                    <td className="px-4 py-3 text-slate-600">{s.assignedDriverName || 'Unassigned'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={s.shipmentStatus} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {s.shipmentStatus === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleTransition(s.shipmentId, 'VERIFIED', 'Verified by Operations Manager')
                          }
                          className="btn-primary py-1 px-2.5 text-xs"
                        >
                          <CheckCircle className="h-3.5 w-3.5" /> Verify
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openDetail(s.shipmentId)}
                        className="btn-secondary py-1 px-2.5 text-xs"
                      >
                        <Eye className="h-3.5 w-3.5" /> Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail & Status Actions Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={`Manage Shipment ${detail?.trackingNumber || ''}`}
        maxWidth="max-w-2xl"
      >
        {detail && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <div className="flex gap-2">
                <StatusBadge status={detail.shipmentStatus} />
                <StatusBadge status={detail.priority} />
                <StatusBadge status={detail.paymentStatus} />
              </div>
              <span className="text-sm font-extrabold">{formatCurrency(detail.shippingCost)}</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {detail.shipmentStatus === 'PENDING' && (
                <button
                  type="button"
                  onClick={() => handleTransition(detail.shipmentId, 'VERIFIED', 'Verified package & service zone')}
                  className="btn-primary text-xs py-1.5"
                >
                  Verify Request
                </button>
              )}
              {['CREATED', 'PENDING', 'VERIFIED', 'DRIVER_ASSIGNED'].includes(detail.shipmentStatus) && (
                <button
                  type="button"
                  onClick={() => handleTransition(detail.shipmentId, 'CANCELLED', 'Cancelled by Operations Manager')}
                  className="btn-danger text-xs py-1.5"
                >
                  Cancel Shipment
                </button>
              )}
              {detail.shipmentStatus === 'DELIVERY_FAILED' && (
                <button
                  type="button"
                  onClick={() =>
                    handleTransition(detail.shipmentId, 'OUT_FOR_DELIVERY', 'Authorized second delivery attempt')
                  }
                  className="btn-primary text-xs py-1.5"
                >
                  Re-Attempt Delivery
                </button>
              )}
              {detail.shipmentStatus === 'RETURN_REQUESTED' && (
                <button
                  type="button"
                  onClick={() => handleTransition(detail.shipmentId, 'RETURNED', 'Package returned to origin hub')}
                  className="btn-primary text-xs py-1.5"
                >
                  Confirm Returned to Origin
                </button>
              )}
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-2">Timeline</h4>
              <ShipmentTimeline timeline={detail.timeline} />
            </div>
          </div>
        )}
      </Modal>

      {/* Create Shipment Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Operational Shipment" maxWidth="max-w-xl">
        <form onSubmit={handleCreateShipment} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Customer Account</label>
            <select
              value={createForm.customerId}
              onChange={(e) => setCreateForm({ ...createForm, customerId: e.target.value })}
              className="input-field text-xs"
            >
              {customers.map((c) => (
                <option key={c.userId} value={c.userId}>
                  {c.fullName} ({c.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Pickup Address</label>
            <select
              value={createForm.pickupAddressId}
              onChange={(e) => setCreateForm({ ...createForm, pickupAddressId: e.target.value })}
              className="input-field text-xs"
            >
              {addresses.map((a) => (
                <option key={a.addressId} value={a.addressId}>
                  {a.city} - {a.addressLine}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Delivery Address</label>
            <select
              value={createForm.deliveryAddressId}
              onChange={(e) => setCreateForm({ ...createForm, deliveryAddressId: e.target.value })}
              className="input-field text-xs"
            >
              {addresses.map((a) => (
                <option key={a.addressId} value={a.addressId}>
                  {a.city} - {a.addressLine}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Recipient Name</label>
            <input
              type="text"
              required
              value={createForm.recipientName}
              onChange={(e) => setCreateForm({ ...createForm, recipientName: e.target.value })}
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Recipient Phone</label>
            <input
              type="tel"
              required
              value={createForm.recipientPhone}
              onChange={(e) => setCreateForm({ ...createForm, recipientPhone: e.target.value })}
              className="input-field text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Package Description</label>
            <input
              type="text"
              required
              value={createForm.packageDescription}
              onChange={(e) => setCreateForm({ ...createForm, packageDescription: e.target.value })}
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              required
              value={createForm.weight}
              onChange={(e) => setCreateForm({ ...createForm, weight: e.target.value })}
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Priority</label>
            <select
              value={createForm.priority}
              onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
              className="input-field text-xs"
            >
              <option value="STANDARD">STANDARD</option>
              <option value="EXPRESS">EXPRESS</option>
              <option value="SAME_DAY">SAME DAY</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Create & Price Shipment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function ManagerAssignmentView() {
  const toast = useToast();
  const [shipments, setShipments] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedShipment, setSelectedShipment] = useState(null);
  const [aiRecs, setAiRecs] = useState([]);
  const [loadingAi, setLoadingAi] = useState(false);
  const [manualDriverId, setManualDriverId] = useState('');

  const loadDispatchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const [shipRes, drvRes] = await Promise.all([
        managerApi.getShipments({ page: 0, size: 40 }),
        managerApi.getDrivers(),
      ]);
      const dispatchable = (shipRes.content || []).filter((s) =>
        ['PENDING', 'VERIFIED', 'DRIVER_ASSIGNED'].includes(s.shipmentStatus)
      );
      setShipments(dispatchable);
      setDrivers(drvRes);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDispatchQueue();
  }, [loadDispatchQueue]);

  const handleRecommendAi = async (shipment) => {
    setSelectedShipment(shipment);
    setLoadingAi(true);
    setAiRecs([]);
    try {
      const res = await aiApi.recommendDriver(shipment.shipmentId);
      setAiRecs(res.recommendations || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoadingAi(false);
    }
  };

  const handleAssign = async (shipment, driverId) => {
    try {
      if (shipment.shipmentStatus === 'DRIVER_ASSIGNED') {
        const detail = await managerApi.getShipmentDetail(shipment.shipmentId);
        const assignmentId = detail.assignedDriver?.assignmentId;
        if (assignmentId) {
          await managerApi.reassignDriver(assignmentId, {
            shipmentId: shipment.shipmentId,
            driverId: Number(driverId),
          });
          toast.success(`Reassigned ${shipment.trackingNumber} successfully.`);
        }
      } else {
        await managerApi.assignDriver({
          shipmentId: shipment.shipmentId,
          driverId: Number(driverId),
        });
        toast.success(`Assigned driver to ${shipment.trackingNumber}.`);
      }
      setSelectedShipment(null);
      loadDispatchQueue();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading dispatch queue & driver workload..." />;

  return (
    <div className="space-y-6">
      <AiRecommendationsCenter onActionCompleted={loadDispatchQueue} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Left 2 Columns: Dispatchable Shipments */}
      <div className="space-y-4 lg:col-span-2">
        <h2 className="text-sm font-bold text-slate-900">
          Shipments Ready for Assignment / Reassignment ({shipments.length})
        </h2>
        {!shipments.length ? (
          <EmptyState title="All verified shipments are dispatched" />
        ) : (
          shipments.map((s) => (
            <div key={s.shipmentId} className="card-surface p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-slate-900">{s.trackingNumber}</span>
                  <StatusBadge status={s.shipmentStatus} />
                  <StatusBadge status={s.priority} />
                </div>
                <p className="text-slate-700 font-medium">
                  {s.pickupCity} → {s.deliveryCity} • {s.weight} kg ({s.distanceKm} km)
                </p>
                {s.assignedDriverName && (
                  <p className="text-blue-700 font-semibold">Current Driver: {s.assignedDriverName}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleRecommendAi(s)}
                className="btn-primary text-xs py-2"
              >
                <Sparkles className="h-4 w-4" />{' '}
                {s.shipmentStatus === 'DRIVER_ASSIGNED' ? 'Reassign Driver' : 'AI Recommend & Assign'}
              </button>
            </div>
          ))
        )}
      </div>

      {/* Right Column: Live Fleet Workload */}
      <div className="card-surface p-5 space-y-3 h-fit">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Fleet Driver Workload</h3>
          <button type="button" onClick={loadDispatchQueue} className="text-slate-400 hover:text-slate-700">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {drivers.map((d) => (
            <div key={d.driverId} className="py-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-slate-900">{d.fullName}</p>
                <p className="text-slate-500">
                  {d.currentVehicle ? `${d.currentVehicle.registrationNumber} (${d.currentVehicle.capacity}kg)` : 'No Vehicle'}
                </p>
              </div>
              <div className="text-right">
                <StatusBadge status={d.availability} />
                <p className="mt-1 text-[11px] text-slate-500">{d.activeAssignmentsCount} active</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* AI Driver Recommendation & Assignment Modal */}
      <Modal
        open={Boolean(selectedShipment)}
        onClose={() => setSelectedShipment(null)}
        title={`Dispatch Driver for ${selectedShipment?.trackingNumber || ''}`}
        subtitle={`${selectedShipment?.pickupCity || ''} → ${selectedShipment?.deliveryCity || ''} (${selectedShipment?.weight || 0} kg)`}
        maxWidth="max-w-xl"
      >
        {selectedShipment && (
          <div className="space-y-4 text-xs">
            <div>
              <h4 className="font-bold text-slate-900 flex items-center gap-1.5 mb-2">
                <Sparkles className="h-4 w-4 text-blue-600" /> AI Suitability Ranking
              </h4>
              {loadingAi ? (
                <LoadingSpinner label="Scoring proximity, capacity & workload..." />
              ) : aiRecs.length === 0 ? (
                <p className="rounded-xl bg-amber-50 p-3 text-amber-800">
                  No online drivers matched all capacity constraints—use manual selection below.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {aiRecs.map((rec, i) => (
                    <div
                      key={rec.driverId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 hover:border-blue-500"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">
                            #{i + 1} {rec.driverName}
                          </span>
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 font-bold text-blue-700">
                            Score {rec.suitabilityScore}/100
                          </span>
                          {rec.estimatedDeliveryMinutes != null && (
                            <span
                              className={`rounded-md px-2 py-0.5 font-semibold ${
                                rec.meetsDeadline === false
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              Est. ~{rec.estimatedDeliveryMinutes}m
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-slate-500">{rec.recommendationReason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAssign(selectedShipment, rec.driverId)}
                        className="btn-primary py-1.5 px-3 text-xs shrink-0"
                      >
                        <UserCheck className="h-3.5 w-3.5" /> Assign
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="font-semibold text-slate-700 mb-2">Or Select Verified Driver Manually</p>
              <div className="flex gap-2">
                <select
                  value={manualDriverId}
                  onChange={(e) => setManualDriverId(e.target.value)}
                  className="input-field text-xs flex-1"
                >
                  <option value="">Choose driver...</option>
                  {drivers
                    .filter((d) => d.verificationStatus === 'VERIFIED' && d.currentVehicle)
                    .map((d) => (
                      <option key={d.driverId} value={d.driverId}>
                        {d.fullName} — {d.currentVehicle.registrationNumber} ({d.currentVehicle.capacity} kg)
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!manualDriverId}
                  onClick={() => handleAssign(selectedShipment, manualDriverId)}
                  className="btn-secondary text-xs"
                >
                  Assign Selected
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
      </div>
    </div>
  );
}

