import React from 'react';
import { CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { formatDateTime } from '../utils/formatters';

export default function ShipmentTimeline({ timeline = [] }) {
  if (!timeline || timeline.length === 0) {
    return <p className="text-xs text-slate-500">No status history recorded yet.</p>;
  }

  return (
    <ol className="relative ml-3 space-y-5 border-l-2 border-slate-200">
      {timeline.map((item, idx) => {
        const isLatest = idx === timeline.length - 1;
        const isNegative = ['CANCELLED', 'DELIVERY_FAILED'].includes(item.newStatus);

        return (
          <li key={item.historyId || idx} className="ml-5">
            <span
              className={`absolute -left-[11px] flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-white ${
                isNegative
                  ? 'bg-rose-600 text-white'
                  : isLatest
                  ? 'bg-blue-600 text-white'
                  : 'bg-emerald-500 text-white'
              }`}
            >
              {isNegative ? (
                <AlertTriangle className="h-3 w-3" />
              ) : isLatest ? (
                <Clock className="h-3 w-3" />
              ) : (
                <CheckCircle2 className="h-3 w-3" />
              )}
            </span>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={item.newStatus} />
              <time className="text-[11px] font-medium text-slate-500">{formatDateTime(item.createdAt)}</time>
            </div>
            {item.remarks && <p className="mt-1 text-xs text-slate-700">{item.remarks}</p>}
            {item.updatedByName && (
              <p className="mt-0.5 text-[11px] text-slate-400">
                Updated by {item.updatedByName} {item.updatedByRole ? `(${item.updatedByRole})` : ''}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

