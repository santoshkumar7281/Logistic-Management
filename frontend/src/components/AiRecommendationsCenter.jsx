import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Sparkles, Wand2, XCircle } from 'lucide-react';
import { managerApi } from '../services/domainServices';
import StatusBadge from './StatusBadge';
import { EmptyState, LoadingSpinner } from './CommonStates';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage } from '../utils/formatters';

export default function AiRecommendationsCenter({ onActionCompleted }) {
  const toast = useToast();
  const [filter, setFilter] = useState('PENDING');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadRecommendations = useCallback(async () => {
    try {
      const list = await managerApi.getRecommendations(filter || undefined);
      setItems(list || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter, toast]);

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const generated = await managerApi.generateRecommendations();
      toast.success(`AI Dispatch Scanner complete (${generated.length} pending recommendation(s)).`);
      setFilter('PENDING');
      await loadRecommendations();
      if (onActionCompleted) onActionCompleted();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleDecision = async (rec, approve) => {
    setBusyId(rec.recommendationId);
    try {
      if (approve) {
        await managerApi.approveRecommendation(
          rec.recommendationId,
          `Manager approved ${rec.actionType}`
        );
        toast.success(`Approved ${rec.actionType.replace(/_/g, ' ')} for ${rec.trackingNumber}.`);
      } else {
        await managerApi.rejectRecommendation(
          rec.recommendationId,
          `Manager dismissed ${rec.actionType}`
        );
        toast.info(`Rejected recommendation for ${rec.trackingNumber} (no changes applied).`);
      }
      await loadRecommendations();
      if (onActionCompleted) onActionCompleted();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="card-surface p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">
              AI-Generated Alerts &amp; Corrective Dispatch Recommendations
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Human-in-the-loop governance: AI recommends optimal drivers, alternative vehicles, or 2-Opt routes,
            but never modifies assignments without Manager approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {['PENDING', ''].map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => setFilter(st)}
              className={`rounded-lg px-2.5 py-1.5 font-bold ${
                filter === st
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'PENDING' ? 'Pending Approval' : 'All History'}
            </button>
          ))}
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="btn-primary py-1.5 px-3 text-xs"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {generating ? 'Scanning Fleet...' : 'Scan & Recommend'}
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading AI dispatch recommendations..." />
      ) : !items.length ? (
        <EmptyState
          icon={Sparkles}
          title={
            filter === 'PENDING'
              ? 'No pending AI recommendations right now'
              : 'No recommendations recorded yet'
          }
          description="Click 'Scan & Recommend' to generate optimal driver/vehicle matches and high-risk corrective actions."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {items.map((rec) => {
            const riskPct = Math.round(Number(rec.riskScore || 0) * 100);
            return (
              <div
                key={rec.recommendationId}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-sm font-extrabold text-slate-900">
                      {rec.trackingNumber}
                    </span>
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-bold text-indigo-700">
                      {rec.actionType?.replace(/_/g, ' ')}
                    </span>
                    <StatusBadge status={rec.riskLevel || 'LOW'} />
                  </div>
                  <StatusBadge status={rec.recommendationStatus} />
                </div>

                <p className="font-semibold text-slate-800">
                  {rec.originCity} → {rec.destinationCity} • Risk: {riskPct}%
                  {rec.suitabilityScore != null && ` • Score: ${rec.suitabilityScore}/100`}
                  {rec.estimatedEtaMinutes != null && ` • Est. ETA: ~${rec.estimatedEtaMinutes}m`}
                </p>

                {(rec.recommendedDriverName || rec.recommendedVehicleRegistration) && (
                  <p className="text-[11px] font-medium text-blue-700">
                    Suggested Resource:{' '}
                    {rec.recommendedDriverName ? `Driver ${rec.recommendedDriverName}` : ''}
                    {rec.recommendedVehicleRegistration
                      ? ` (${rec.recommendedVehicleType} • ${rec.recommendedVehicleRegistration})`
                      : ''}
                  </p>
                )}

                <p className="rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-700 border border-slate-100">
                  <strong>Reason:</strong> {rec.reason}
                </p>

                {rec.recommendationStatus === 'PENDING' ? (
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyId === rec.recommendationId}
                      onClick={() => handleDecision(rec, false)}
                      className="btn-secondary py-1.5 px-3 text-xs text-rose-700"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rec.recommendationId}
                      onClick={() => handleDecision(rec, true)}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Execute
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Decision by {rec.decidedByName || 'Manager'}: {rec.managerRemarks}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
