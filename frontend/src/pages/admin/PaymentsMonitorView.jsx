import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  RotateCcw,
  Search,
} from 'lucide-react';
import { paymentApi } from '../../services/domainServices';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import { EmptyState, LoadingSpinner, Modal } from '../../components/CommonStates';
import { useToast } from '../../context/ToastContext';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateTime,
} from '../../utils/formatters';

const PAYMENT_STATUSES = ['', 'COMPLETED', 'PENDING', 'FAILED', 'REFUNDED'];
const PAYMENT_METHODS = ['', 'UPI', 'CARD', 'NET_BANKING', 'WALLET', 'COD'];

export default function PaymentsMonitorView() {
  const toast = useToast();

  const [summary, setSummary] = useState(null);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [method, setMethod] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  const [refundTarget, setRefundTarget] = useState(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [processingId, setProcessingId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, size: 15 };
      if (status) params.status = status;
      if (method) params.method = method;
      if (search.trim()) params.search = search.trim();

      const [sumRes, listRes] = await Promise.all([
        paymentApi.getSummary(),
        paymentApi.monitorPayments(params),
      ]);
      setSummary(sumRes);
      setPageData(listRes);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, status, method, search, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCollectCod = async (payment) => {
    setProcessingId(payment.paymentId);
    try {
      await paymentApi.collectCod(payment.paymentId);
      toast.success(`Marked COD payment collected for ${payment.trackingNumber}.`);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setProcessingId(null);
    }
  };

  const openRefundModal = (payment) => {
    setRefundTarget(payment);
    setRefundAmount(String(payment.amount));
    setRefundReason('');
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundTarget) return;
    setProcessingId(refundTarget.paymentId);
    try {
      await paymentApi.refundPayment(refundTarget.paymentId, {
        refundAmount: Number(refundAmount),
        reason: refundReason.trim(),
      });
      toast.success(`Refund processed for shipment ${refundTarget.trackingNumber}.`);
      setRefundTarget(null);
      setRefundAmount('');
      setRefundReason('');
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {summary && (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard
            title="Collected Revenue"
            value={formatCurrency(summary.totalCollectedRevenue)}
            subtitle={`${summary.completedCount} completed payments`}
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatCard
            title="Pending / COD"
            value={formatCurrency(summary.pendingAmount)}
            subtitle={`${summary.pendingCount} awaiting settlement`}
            icon={Banknote}
            tone="amber"
          />
          <StatCard
            title="Total Refunded"
            value={formatCurrency(summary.totalRefundedAmount)}
            subtitle={`${summary.refundedCount} refunded orders`}
            icon={RotateCcw}
            tone="indigo"
          />
          <StatCard
            title="Failed Payments"
            value={summary.failedCount}
            subtitle="Declined or cancelled attempts"
            icon={AlertTriangle}
            tone="rose"
          />
        </div>
      )}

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
            placeholder="Search tracking #, customer, Razorpay Order/Payment ID..."
            className="input-field pl-9 py-2 text-xs"
          />
        </div>
        <select
          aria-label="Filter by payment status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(0);
          }}
          className="input-field w-44 py-2 text-xs"
        >
          {PAYMENT_STATUSES.map((st) => (
            <option key={st || 'ALL_ST'} value={st}>
              {st ? `Status: ${st}` : 'All Statuses'}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by payment method"
          value={method}
          onChange={(e) => {
            setMethod(e.target.value);
            setPage(0);
          }}
          className="input-field w-44 py-2 text-xs"
        >
          {PAYMENT_METHODS.map((m) => (
            <option key={m || 'ALL_M'} value={m}>
              {m ? `Method: ${m.replace('_', ' ')}` : 'All Methods'}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading payment transactions..." />
      ) : !pageData?.content?.length ? (
        <EmptyState
          icon={CreditCard}
          title="No payment transactions match your filters"
          description="Try clearing search keywords or switching the status/method dropdowns."
        />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Shipment / Customer</th>
                  <th className="px-4 py-3">Amount &amp; Mode</th>
                  <th className="px-4 py-3">Razorpay / Ledger Refs</th>
                  <th className="px-4 py-3">Payment Status</th>
                  <th className="px-4 py-3">Refund Tracking</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageData.content.map((p) => (
                  <tr key={p.paymentId} className="hover:bg-slate-50/70 align-top">
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold text-slate-900">{p.trackingNumber}</p>
                      <p className="text-slate-700 font-medium">{p.customerName}</p>
                      {p.customerEmail && (
                        <p className="text-[11px] text-slate-400">{p.customerEmail}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-extrabold text-slate-900">{formatCurrency(p.amount)}</p>
                      <span className="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {p.paymentMethod?.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600 space-y-0.5">
                      {p.razorpayOrderId && (
                        <p>
                          <span className="text-slate-400">Ord:</span> {p.razorpayOrderId}
                        </p>
                      )}
                      {p.razorpayPaymentId && (
                        <p>
                          <span className="text-slate-400">Pay:</span> {p.razorpayPaymentId}
                        </p>
                      )}
                      {!p.razorpayPaymentId && p.transactionReference && (
                        <p>
                          <span className="text-slate-400">Ref:</span> {p.transactionReference}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.paymentStatus} />
                      {p.failureReason && (
                        <p className="mt-1 max-w-[200px] text-[11px] text-rose-600">{p.failureReason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.refundStatus || 'NONE'} />
                      {p.refundAmount != null && (
                        <p className="mt-1 font-semibold text-purple-700">
                          {formatCurrency(p.refundAmount)}
                        </p>
                      )}
                      {p.refundId && (
                        <p className="font-mono text-[10px] text-slate-500">{p.refundId}</p>
                      )}
                      {p.refundReason && (
                        <p className="max-w-[180px] text-[11px] text-slate-500">{p.refundReason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {formatDateTime(p.paymentDate)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {p.paymentStatus === 'PENDING' && p.paymentMethod === 'COD' && (
                        <button
                          type="button"
                          disabled={processingId === p.paymentId}
                          onClick={() => handleCollectCod(p)}
                          className="btn-secondary py-1.5 px-2.5 text-xs text-emerald-700"
                        >
                          Collect COD
                        </button>
                      )}
                      {p.paymentStatus === 'COMPLETED' && p.refundStatus !== 'PROCESSED' && (
                        <button
                          type="button"
                          disabled={processingId === p.paymentId}
                          onClick={() => openRefundModal(p)}
                          className="btn-secondary py-1.5 px-2.5 text-xs text-purple-700"
                        >
                          Issue Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pageData.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs">
              <span className="text-slate-500">
                Page {pageData.page + 1} of {pageData.totalPages} ({pageData.totalElements} transactions)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                  className="btn-secondary py-1 px-3 text-xs"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={pageData.last}
                  onClick={() => setPage((prev) => prev + 1)}
                  className="btn-secondary py-1 px-3 text-xs"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={`Initiate Refund — ${refundTarget?.trackingNumber || ''}`}
      >
        {refundTarget && (
          <form onSubmit={handleRefundSubmit} className="space-y-3.5 text-xs">
            <div className="rounded-lg bg-slate-50 p-3 space-y-1">
              <p>
                <span className="text-slate-500">Customer:</span>{' '}
                <strong className="text-slate-900">{refundTarget.customerName}</strong>
              </p>
              <p>
                <span className="text-slate-500">Paid Amount:</span>{' '}
                <strong className="text-slate-900">{formatCurrency(refundTarget.amount)}</strong> (
                {refundTarget.paymentMethod})
              </p>
              {refundTarget.razorpayPaymentId && (
                <p className="font-mono text-[11px] text-slate-600">
                  Razorpay Payment ID: {refundTarget.razorpayPaymentId}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="refund-amount-input" className="block font-semibold mb-1">
                Refund Amount (INR)
              </label>
              <input
                id="refund-amount-input"
                type="number"
                step="0.01"
                min="0.01"
                max={Number(refundTarget.amount)}
                required
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="input-field text-xs"
              />
            </div>

            <div>
              <label htmlFor="refund-reason-input" className="block font-semibold mb-1">
                Refund Reason
              </label>
              <textarea
                id="refund-reason-input"
                rows={3}
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Describe reason for full or partial refund (e.g., SLA breach, cancelled order)..."
                className="input-field text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processingId === refundTarget.paymentId}
                className="btn-primary text-xs"
              >
                {processingId === refundTarget.paymentId ? 'Processing Refund...' : 'Confirm Refund'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
