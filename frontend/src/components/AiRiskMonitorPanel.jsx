import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BrainCircuit, RefreshCw, ShieldAlert } from 'lucide-react';
import { aiApi } from '../services/domainServices';
import StatusBadge from './StatusBadge';
import { EmptyState, LoadingSpinner } from './CommonStates';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage } from '../utils/formatters';

export default function AiRiskMonitorPanel() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [evaluatingId, setEvaluatingId] = useState(null);
  const [retraining, setRetraining] = useState(false);

  const loadRiskData = useCallback(async () => {
    try {
      const [overviewRes, metricsRes] = await Promise.all([
        aiApi.getRiskOverview(),
        aiApi.getRiskMetrics(),
      ]);
      setRows(overviewRes || []);
      setMetrics(metricsRes || null);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadRiskData();
  }, [loadRiskData]);

  const handleEvaluateOne = async (shipmentId, trackingNumber) => {
    setEvaluatingId(shipmentId);
    try {
      const updated = await aiApi.evaluateShipmentRisk(shipmentId);
      const pct = Math.round(Number(updated.riskScore || 0) * 100);
      toast.success(
        `Updated AI risk for ${trackingNumber}: ${updated.riskLevel} (${pct}% probability)`
      );
      await loadRiskData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setEvaluatingId(null);
    }
  };

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      await aiApi.retrainFromHistory();
      toast.success('Retrained Python ETA & Delay Risk models with completed DB history.');
      await loadRiskData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setRetraining(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading AI delivery risk predictions..." />;

  const highCount = rows.filter((r) => r.riskLevel === 'HIGH').length;
  const medCount = rows.filter((r) => r.riskLevel === 'MEDIUM').length;
  const lowCount = rows.filter((r) => r.riskLevel === 'LOW').length;

  return (
    <div className="card-surface p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              AI Delivery Delay Risk Predictions (Scikit-Learn Classifier)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Predicts delay probability using distance, deadline buffer, weight, priority &amp; dispatch hour
            (no external live weather/traffic APIs claimed).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-rose-50 px-2.5 py-1 font-bold text-rose-700">
            High Risk: {highCount}
          </span>
          <span className="rounded-full bg-amber-50 px-2.5 py-1 font-bold text-amber-700">
            Medium: {medCount}
          </span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
            Low: {lowCount}
          </span>
          <button
            type="button"
            disabled={retraining}
            onClick={handleRetrain}
            className="btn-secondary py-1.5 px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} />
            {retraining ? 'Retraining...' : 'Retrain on DB History'}
          </button>
        </div>
      </div>

      {metrics && metrics.champion_roc_auc !== undefined && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-700 border border-slate-200">
          <div>
            <strong>Champion Classifier:</strong>{' '}
            <span className="font-mono text-blue-700">{metrics.champion_model}</span> ({metrics.champion_version})
          </div>
          <div className="flex flex-wrap gap-3">
            <span>
              <strong>ROC-AUC:</strong> {metrics.champion_roc_auc}
            </span>
            <span>
              <strong>F1-Score:</strong> {metrics.champion_f1_score}
            </span>
            <span>
              <strong>Accuracy:</strong> {(Number(metrics.champion_accuracy) * 100).toFixed(1)}%
            </span>
            <span className="rounded bg-blue-100 px-2 py-0.5 font-semibold text-blue-800">
              Data: {metrics.data_source}
            </span>
          </div>
        </div>
      )}

      {!rows.length ? (
        <EmptyState
          icon={ShieldAlert}
          title="No active shipments to score"
          description="Active shipments will appear here with ML delay probability and predicted delay minutes."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5">Shipment</th>
                <th className="px-3 py-2.5">Route &amp; Priority</th>
                <th className="px-3 py-2.5">Risk Category</th>
                <th className="px-3 py-2.5">Delay Probability</th>
                <th className="px-3 py-2.5">Predicted Delay</th>
                <th className="px-3 py-2.5">Explainable Risk Factors</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((item) => {
                const pct = Math.round(Number(item.riskScore || 0) * 100);
                return (
                  <tr key={item.shipmentId} className="hover:bg-slate-50/70 align-top">
                    <td className="px-3 py-3">
                      <p className="font-mono font-bold text-slate-900">{item.trackingNumber}</p>
                      <StatusBadge status={item.shipmentStatus} className="mt-1" />
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-800">
                        {item.originCity} → {item.destinationCity}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.distanceKm} km • {item.weightKg} kg • {item.priority}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={item.riskLevel || 'LOW'} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-16 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full ${
                              item.riskLevel === 'HIGH'
                                ? 'bg-rose-600'
                                : item.riskLevel === 'MEDIUM'
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                          />
                        </div>
                        <span className="font-bold text-slate-900">{pct}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-bold">
                      {Number(item.predictedDelayMinutes) > 0 ? (
                        <span className="inline-flex items-center gap-1 text-rose-600">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{`+${item.predictedDelayMinutes} mins`}</span>
                        </span>
                      ) : (
                        <span className="text-emerald-700">On Time (0m)</span>
                      )}
                    </td>
                    <td className="px-3 py-3 max-w-xs text-[11px] text-slate-600">
                      {item.riskFactors || 'Adequate schedule buffer'}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={evaluatingId === item.shipmentId}
                        onClick={() => handleEvaluateOne(item.shipmentId, item.trackingNumber)}
                        className="btn-secondary py-1 px-2.5 text-xs"
                      >
                        {evaluatingId === item.shipmentId ? 'Scoring...' : 'Re-Evaluate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
