import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Car, Edit2, Eye, Plus, Star, Truck } from 'lucide-react';
import { adminApi } from '../../services/domainServices';
import StatusBadge from '../../components/StatusBadge';
import { EmptyState, LoadingSpinner, Modal } from '../../components/CommonStates';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../utils/formatters';

export function AdminDriversView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(searchParams.get('create') === 'driver');
  const [editDriver, setEditDriver] = useState(null);
  const [historyModal, setHistoryModal] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    licenseNumber: '',
    licenseExpiry: '2031-12-31',
    emergencyContact: '',
    vehicleId: '',
    verificationStatus: 'VERIFIED',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [drvRes, vehRes] = await Promise.all([adminApi.getDrivers(), adminApi.getVehicles()]);
      setDrivers(drvRes);
      setVehicles(vehRes);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateDriver = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adminApi.createDriver({
        ...form,
        vehicleId: form.vehicleId ? Number(form.vehicleId) : null,
      });
      toast.success('Driver onboarded successfully.');
      setShowAdd(false);
      setSearchParams({});
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateDriver = async (e) => {
    e.preventDefault();
    if (!editDriver) return;
    setSubmitting(true);
    try {
      await adminApi.updateDriver(editDriver.driverId, {
        fullName: editDriver.fullName,
        phone: editDriver.phone,
        licenseNumber: editDriver.licenseNumber,
        licenseExpiry: editDriver.licenseExpiry,
        emergencyContact: editDriver.emergencyContact,
        vehicleId: editDriver.vehicleId ? Number(editDriver.vehicleId) : null,
        verificationStatus: editDriver.verificationStatus,
        availability: editDriver.availability,
        isActive: editDriver.isActive,
      });
      toast.success('Driver profile updated.');
      setEditDriver(null);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenHistory = async (drv) => {
    try {
      const hist = await adminApi.getDriverHistory(drv.driverId);
      setHistoryModal({ driver: drv, history: hist });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading driver fleet..." />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-600">{drivers.length} registered fleet drivers</p>
        <button type="button" onClick={() => setShowAdd(true)} className="btn-primary text-xs py-2">
          <Plus className="h-4 w-4" /> Onboard Driver
        </button>
      </div>

      {!drivers.length ? (
        <EmptyState icon={Truck} title="No drivers registered" />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">License & Expiry</th>
                  <th className="px-4 py-3">Assigned Vehicle</th>
                  <th className="px-4 py-3">Availability</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Performance</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drivers.map((d) => (
                  <tr key={d.driverId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{d.fullName}</p>
                      <p className="text-slate-500">{d.phone}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      <p className="font-semibold text-slate-800">{d.licenseNumber}</p>
                      <p className="text-slate-400">Exp: {d.licenseExpiry}</p>
                    </td>
                    <td className="px-4 py-3">
                      {d.currentVehicle ? (
                        <div>
                          <p className="font-bold text-slate-800">{d.currentVehicle.registrationNumber}</p>
                          <p className="text-slate-500">
                            {d.currentVehicle.vehicleType} • {d.currentVehicle.capacity} kg
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={d.availability} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={d.verificationStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 font-bold text-amber-600">
                        <Star className="h-3.5 w-3.5 fill-amber-400" /> {d.rating}
                      </div>
                      <p className="text-slate-500">
                        {d.totalDeliveries} done • {d.activeAssignmentsCount} active
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenHistory(d)}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Eye className="h-3.5 w-3.5" /> History
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditDriver({
                            ...d,
                            vehicleId: d.currentVehicle?.vehicleId || '',
                          })
                        }
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Driver Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Onboard New Driver" maxWidth="max-w-xl">
        <form onSubmit={handleCreateDriver} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Phone</label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Driving License Number</label>
            <input
              type="text"
              required
              value={form.licenseNumber}
              onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">License Expiry</label>
            <input
              type="date"
              required
              value={form.licenseExpiry}
              onChange={(e) => setForm({ ...form, licenseExpiry: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Emergency Contact</label>
            <input
              type="tel"
              required
              value={form.emergencyContact}
              onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Assign Fleet Vehicle</label>
            <select
              value={form.vehicleId}
              onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
              className="input-field"
            >
              <option value="">— Unassigned —</option>
              {vehicles.map((v) => (
                <option key={v.vehicleId} value={v.vehicleId}>
                  {v.registrationNumber} ({v.vehicleType} • {v.capacity} kg)
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Onboarding...' : 'Create Driver'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Driver Modal */}
      <Modal
        open={Boolean(editDriver)}
        onClose={() => setEditDriver(null)}
        title="Edit Driver & Vehicle Assignment"
        maxWidth="max-w-xl"
      >
        {editDriver && (
          <form onSubmit={handleUpdateDriver} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name</label>
              <input
                type="text"
                required
                value={editDriver.fullName}
                onChange={(e) => setEditDriver({ ...editDriver, fullName: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone</label>
              <input
                type="tel"
                required
                value={editDriver.phone}
                onChange={(e) => setEditDriver({ ...editDriver, phone: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">License Number</label>
              <input
                type="text"
                required
                value={editDriver.licenseNumber}
                onChange={(e) => setEditDriver({ ...editDriver, licenseNumber: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">License Expiry</label>
              <input
                type="date"
                required
                value={editDriver.licenseExpiry}
                onChange={(e) => setEditDriver({ ...editDriver, licenseExpiry: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Verification Status</label>
              <select
                value={editDriver.verificationStatus}
                onChange={(e) => setEditDriver({ ...editDriver, verificationStatus: e.target.value })}
                className="input-field"
              >
                <option value="VERIFIED">VERIFIED</option>
                <option value="PENDING">PENDING</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Assigned Vehicle</label>
              <select
                value={editDriver.vehicleId}
                onChange={(e) => setEditDriver({ ...editDriver, vehicleId: e.target.value })}
                className="input-field"
              >
                <option value="">— Unassigned —</option>
                {vehicles.map((v) => (
                  <option key={v.vehicleId} value={v.vehicleId}>
                    {v.registrationNumber} ({v.vehicleType} • {v.capacity} kg)
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditDriver(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-primary">
                Save Driver
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Driver History Modal */}
      <Modal
        open={Boolean(historyModal)}
        onClose={() => setHistoryModal(null)}
        title={`Driver Performance: ${historyModal?.driver?.fullName || ''}`}
        maxWidth="max-w-2xl"
      >
        {historyModal && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-emerald-50 p-3 text-center">
                <p className="text-slate-500">Completed</p>
                <p className="text-lg font-extrabold text-emerald-700">{historyModal.history.totalCompleted}</p>
              </div>
              <div className="rounded-xl bg-rose-50 p-3 text-center">
                <p className="text-slate-500">Failed</p>
                <p className="text-lg font-extrabold text-rose-700">{historyModal.history.totalFailed}</p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3 text-center">
                <p className="text-slate-500">Success Rate</p>
                <p className="text-lg font-extrabold text-blue-700">{historyModal.history.successRatePercent}%</p>
              </div>
            </div>
            <div>
              <h4 className="font-bold text-slate-900 mb-2">Assignment History</h4>
              <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto border rounded-xl">
                {(historyModal.history.pastAssignments || []).map((a) => (
                  <div key={a.assignmentId} className="flex items-center justify-between px-3 py-2.5">
                    <div>
                      <span className="font-mono font-bold text-slate-900">{a.trackingNumber}</span>
                      <p className="text-slate-500">
                        {a.pickupAddress?.city} → {a.deliveryAddress?.city}
                      </p>
                    </div>
                    <StatusBadge status={a.shipmentStatus} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminVehiclesView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalVehicle, setModalVehicle] = useState(
    searchParams.get('create') === 'vehicle'
      ? { registrationNumber: '', vehicleType: 'VAN', capacity: '850', model: '', vehicleStatus: 'AVAILABLE' }
      : null
  );

  const loadVehicles = useCallback(async () => {
    setLoading(true);
    try {
      setVehicles(await adminApi.getVehicles());
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadVehicles();
  }, [loadVehicles]);

  const handleSaveVehicle = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        registrationNumber: modalVehicle.registrationNumber,
        vehicleType: modalVehicle.vehicleType,
        capacity: Number(modalVehicle.capacity),
        model: modalVehicle.model,
        vehicleStatus: modalVehicle.vehicleStatus,
      };
      if (modalVehicle.vehicleId) {
        await adminApi.updateVehicle(modalVehicle.vehicleId, payload);
        toast.success('Vehicle updated.');
      } else {
        await adminApi.createVehicle(payload);
        toast.success('Vehicle added to fleet.');
      }
      setModalVehicle(null);
      setSearchParams({});
      loadVehicles();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading fleet vehicles..." />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-600">{vehicles.length} vehicles in fleet registry</p>
        <button
          type="button"
          onClick={() =>
            setModalVehicle({
              registrationNumber: '',
              vehicleType: 'VAN',
              capacity: '900',
              model: '',
              vehicleStatus: 'AVAILABLE',
            })
          }
          className="btn-primary text-xs py-2"
        >
          <Plus className="h-4 w-4" /> Add Vehicle
        </button>
      </div>

      {!vehicles.length ? (
        <EmptyState icon={Car} title="No fleet vehicles" />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vehicles.map((v) => (
            <div key={v.vehicleId} className="card-surface p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-mono text-sm font-extrabold text-slate-900">{v.registrationNumber}</span>
                  <p className="text-xs text-slate-500">{v.model}</p>
                </div>
                <StatusBadge status={v.vehicleStatus} />
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="font-semibold text-slate-700">{v.vehicleType.replace('_', ' ')}</span>
                <span className="font-bold text-slate-900">Max Payload: {v.capacity} kg</span>
              </div>
              <button
                type="button"
                onClick={() => setModalVehicle({ ...v })}
                className="btn-secondary w-full py-1.5 text-xs"
              >
                <Edit2 className="h-3.5 w-3.5" /> Edit Vehicle
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(modalVehicle)}
        onClose={() => setModalVehicle(null)}
        title={modalVehicle?.vehicleId ? 'Edit Fleet Vehicle' : 'Register New Vehicle'}
      >
        {modalVehicle && (
          <form onSubmit={handleSaveVehicle} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Registration Number</label>
              <input
                type="text"
                required
                value={modalVehicle.registrationNumber}
                onChange={(e) => setModalVehicle({ ...modalVehicle, registrationNumber: e.target.value })}
                placeholder="UP16AB4821"
                className="input-field uppercase font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Vehicle Model</label>
              <input
                type="text"
                required
                value={modalVehicle.model}
                onChange={(e) => setModalVehicle({ ...modalVehicle, model: e.target.value })}
                placeholder="Tata Ace Gold"
                className="input-field"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Vehicle Type</label>
                <select
                  value={modalVehicle.vehicleType}
                  onChange={(e) => setModalVehicle({ ...modalVehicle, vehicleType: e.target.value })}
                  className="input-field"
                >
                  <option value="BIKE">BIKE</option>
                  <option value="VAN">VAN</option>
                  <option value="MINI_TRUCK">MINI TRUCK</option>
                  <option value="HEAVY_TRUCK">HEAVY TRUCK</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Capacity (kg)</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.5"
                  value={modalVehicle.capacity}
                  onChange={(e) => setModalVehicle({ ...modalVehicle, capacity: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Operational Status</label>
              <select
                value={modalVehicle.vehicleStatus}
                onChange={(e) => setModalVehicle({ ...modalVehicle, vehicleStatus: e.target.value })}
                className="input-field"
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="IN_USE">IN USE</option>
                <option value="MAINTENANCE">MAINTENANCE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalVehicle(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save Vehicle
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

