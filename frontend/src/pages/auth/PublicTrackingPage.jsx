import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Package, Search, Truck } from 'lucide-react';
import { trackingApi } from '../../services/domainServices';
import StatusBadge from '../../components/StatusBadge';
import ShipmentTimeline from '../../components/ShipmentTimeline';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';

export default function PublicTrackingPage() {
  const { trackingNumber: routeCode } = useParams();
  const [code, setCode] = useState(routeCode || '');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookup = async (targetCode) => {
    const trimmed = (targetCode || '').trim();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    try {
      const data = await trackingApi.trackPublic(trimmed);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(extractErrorMessage(err, 'Tracking number not found.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (routeCode) {
      setCode(routeCode);
      lookup(routeCode);
    }
  }, [routeCode]);

  const handleSubmit = (e) => {
    e.preventDefault();
    lookup(code);
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-navy-900 text-white px-6 py-4 shadow">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link to="/login" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600">
              <Truck className="h-5 w-5" />
            </div>
            <span className="text-lg font-extrabold">LogiTrack</span>
          </Link>
          <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Portal Login
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 space-y-6">
        <div className="card-surface p-6 sm:p-8">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Track Your Shipment</h1>
          <p className="mt-1 text-xs text-slate-500">
            Enter your LogiTrack tracking code (for example, <code className="font-mono font-bold">LT100312</code>)
          </p>

          <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter tracking number (e.g., LT100312)"
                className="input-field pl-10 font-mono uppercase"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary px-6">
              {loading ? 'Searching...' : 'Track Shipment'}
            </button>
          </form>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
        </div>

        {result && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="card-surface p-6 space-y-4 md:col-span-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-base font-extrabold text-slate-900">{result.trackingNumber}</span>
                <StatusBadge status={result.shipmentStatus} />
              </div>
              <div className="space-y-3 border-t border-slate-100 pt-3 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-400">Origin City</p>
                    <p className="font-bold text-slate-800">
                      {result.originCity}, {result.originState}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-400">Destination City</p>
                    <p className="font-bold text-slate-800">
                      {result.destinationCity}, {result.destinationState}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Package className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-400">Service Tier & Distance</p>
                    <p className="font-bold text-slate-800">
                      {result.priority} • {result.distanceKm} km
                    </p>
                  </div>
                </div>
                <div>
                  <p className="text-slate-400">Expected Delivery</p>
                  <p className="font-bold text-slate-800">{formatDateTime(result.expectedDeliveryDate)}</p>
                </div>
              </div>
            </div>

            <div className="card-surface p-6 md:col-span-2">
              <h2 className="text-sm font-bold text-slate-900 mb-4">Shipment Status Timeline</h2>
              <ShipmentTimeline timeline={result.timeline} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

