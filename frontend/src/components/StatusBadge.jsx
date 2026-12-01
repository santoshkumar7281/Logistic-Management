import React from 'react';

const STATUS_STYLES = {
  // Shipment & General Positive
  DELIVERED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PAID: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  AVAILABLE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  VERIFIED: 'bg-teal-50 text-teal-700 ring-teal-600/20',
  RESOLVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  ACTIVE: 'bg-blue-50 text-blue-700 ring-blue-600/20',

  // Active Transit / Assigned
  IN_TRANSIT: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  OUT_FOR_DELIVERY: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  PICKED_UP: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  DRIVER_ASSIGNED: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  ACCEPTED: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  IN_USE: 'bg-blue-50 text-blue-700 ring-blue-600/20',

  // Pending / Warning
  CREATED: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  BUSY: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  OPEN: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  RETURN_REQUESTED: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  MAINTENANCE: 'bg-amber-50 text-amber-700 ring-amber-600/20',

  // Failed / Negative / Offline
  DELIVERY_FAILED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  FAILED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  CANCELLED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  REJECTED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  OFFLINE: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  INACTIVE: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  CLOSED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  REFUNDED: 'bg-purple-50 text-purple-700 ring-purple-600/20',
  PROCESSED: 'bg-purple-50 text-purple-700 ring-purple-600/20',
  NONE: 'bg-slate-100 text-slate-500 ring-slate-400/20',
  RETURNED: 'bg-purple-50 text-purple-700 ring-purple-600/20',

  // Risk Levels & Recommendation Statuses
  LOW: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  MEDIUM: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  HIGH: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  SIMULATED_GPS: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  REAL_GPS: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',

  // Priorities
  SAME_DAY: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  EXPRESS: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  STANDARD: 'bg-slate-100 text-slate-700 ring-slate-500/20',
};

export default function StatusBadge({ status, className = '' }) {
  if (!status) return null;
  const key = String(status).toUpperCase();
  const colorClasses = STATUS_STYLES[key] || 'bg-slate-100 text-slate-700 ring-slate-500/20';
  const label = key.replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${colorClasses} ${className}`}
    >
      {label}
    </span>
  );
}

