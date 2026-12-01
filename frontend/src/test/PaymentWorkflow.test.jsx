import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { CustomerCreateShipmentView, CustomerPaymentsView } from '../pages/customer/CustomerViews';
import PaymentsMonitorView from '../pages/admin/PaymentsMonitorView';
import * as domainServices from '../services/domainServices';

describe('Razorpay Checkout, Customer Payment History, COD & Admin Refund Monitoring', () => {
  const originalRazorpay = window.Razorpay;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    window.Razorpay = originalRazorpay;
  });

  it('books Online shipment with Razorpay Checkout and verifies server signature without exposing secrets', async () => {
    vi.spyOn(domainServices.customerApi, 'getAddresses').mockResolvedValue([
      {
        addressId: 10,
        label: 'Pickup Hub',
        addressLine: '12 MG Road',
        city: 'Bengaluru',
        addressType: 'OFFICE',
      },
      {
        addressId: 11,
        label: 'Drop Home',
        addressLine: '88 Koramangala',
        city: 'Bengaluru',
        addressType: 'HOME',
      },
    ]);

    const createShipSpy = vi.spyOn(domainServices.customerApi, 'createShipment').mockResolvedValue({
      shipmentId: 501,
      trackingNumber: 'LT900501',
      shippingCost: 245.5,
      paymentStatus: 'PENDING',
    });

    const createOrderSpy = vi.spyOn(domainServices.paymentApi, 'createRazorpayOrder').mockResolvedValue({
      paymentId: 801,
      shipmentId: 501,
      deliveryOrderId: 501,
      trackingNumber: 'LT900501',
      razorpayOrderId: 'order_TestLiveOrder501',
      razorpayKeyId: 'rzp_test_MockKeyId00001',
      amountInPaise: 24550,
      amount: 245.5,
      currency: 'INR',
      customerName: 'Aarav Nair',
      customerEmail: 'aarav@example.com',
      customerPhone: '+91-9876543210',
    });

    const verifySpy = vi.spyOn(domainServices.paymentApi, 'verifyRazorpayPayment').mockResolvedValue({
      paymentId: 801,
      shipmentId: 501,
      trackingNumber: 'LT900501',
      paymentStatus: 'COMPLETED',
      razorpayOrderId: 'order_TestLiveOrder501',
      razorpayPaymentId: 'pay_TestVerified501',
    });

    let capturedOptions = null;
    window.Razorpay = vi.fn().mockImplementation(function MockRazorpay(opts) {
      capturedOptions = opts;
      return {
        on: vi.fn(),
        open: () => {
          opts.handler({
            razorpay_order_id: 'order_TestLiveOrder501',
            razorpay_payment_id: 'pay_TestVerified501',
            razorpay_signature: 'abcd1234verifiedhmac',
          });
        },
      };
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/customer/create']}>
        <ToastProvider>
          <CustomerCreateShipmentView />
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Online Payment \(Razorpay\)/i)).toBeInTheDocument();
    });

    await user.type(screen.getByPlaceholderText(/Recipient full name/i), 'Rohan Kapoor');
    await user.type(screen.getByPlaceholderText(/\+91-98/i), '+919845098450');
    await user.type(screen.getByPlaceholderText(/Dell Laptop/i), 'Industrial IoT Gateway');

    await user.click(screen.getByRole('button', { name: /Proceed to Razorpay Checkout/i }));

    await waitFor(() => {
      expect(createShipSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentMethod: 'UPI',
          deferOnlinePayment: true,
        })
      );
      expect(createOrderSpy).toHaveBeenCalledWith({
        shipmentId: 501,
        paymentMethod: 'UPI',
      });
      expect(verifySpy).toHaveBeenCalledWith({
        shipmentId: 501,
        razorpayOrderId: 'order_TestLiveOrder501',
        razorpayPaymentId: 'pay_TestVerified501',
        razorpaySignature: 'abcd1234verifiedhmac',
        paymentMethod: 'UPI',
      });
    });

    expect(capturedOptions.key).toBe('rzp_test_MockKeyId00001');
    expect(capturedOptions.order_id).toBe('order_TestLiveOrder501');
    expect(capturedOptions.amount).toBe(24550);
    expect(capturedOptions.prefill.contact).toBe('+919876543210');
    expect(capturedOptions.key_secret).toBeUndefined();
  });

  it('handles Razorpay payment failure and modal cancellation cleanly on CustomerPaymentsView', async () => {
    vi.spyOn(domainServices.paymentApi, 'getMyPayments').mockResolvedValue([
      {
        paymentId: 910,
        shipmentId: 610,
        trackingNumber: 'LT900610',
        amount: 410.0,
        currency: 'INR',
        paymentMethod: 'UPI',
        paymentStatus: 'PENDING',
        refundStatus: 'NONE',
        paymentDate: '2026-11-29T10:00:00Z',
      },
    ]);

    vi.spyOn(domainServices.paymentApi, 'createRazorpayOrder').mockResolvedValue({
      paymentId: 910,
      shipmentId: 610,
      trackingNumber: 'LT900610',
      razorpayOrderId: 'order_CancelOrFail610',
      razorpayKeyId: 'rzp_test_MockKeyId00001',
      amountInPaise: 41000,
      amount: 410.0,
      currency: 'INR',
    });

    const failureSpy = vi.spyOn(domainServices.paymentApi, 'recordRazorpayFailure').mockResolvedValue({
      paymentId: 910,
      paymentStatus: 'FAILED',
    });

    let triggerFail = true;
    window.Razorpay = vi.fn().mockImplementation(function MockRazorpayFailOrCancel(opts) {
      let failedCallback = null;
      return {
        on: (evt, cb) => {
          if (evt === 'payment.failed') failedCallback = cb;
        },
        open: () => {
          if (triggerFail && failedCallback) {
            failedCallback({
              error: {
                code: 'BAD_REQUEST_ERROR',
                description: 'Payment declined by issuing bank',
                metadata: { order_id: 'order_CancelOrFail610' },
              },
            });
          } else if (opts.modal?.ondismiss) {
            opts.modal.ondismiss();
          }
        },
      };
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/customer/payments']}>
        <ToastProvider>
          <CustomerPaymentsView />
        </ToastProvider>
      </MemoryRouter>
    );

    const payBtn = await screen.findByRole('button', { name: /Pay Now via Razorpay/i });
    await user.click(payBtn);

    await waitFor(() => {
      expect(failureSpy).toHaveBeenCalledWith({
        shipmentId: 610,
        razorpayOrderId: 'order_CancelOrFail610',
        errorCode: 'BAD_REQUEST_ERROR',
        errorDescription: 'Payment declined by issuing bank',
      });
    });

    // Second click: simulate user cancelling / dismissing Razorpay modal
    triggerFail = false;
    await user.click(await screen.findByRole('button', { name: /Pay Now via Razorpay/i }));
    expect(await screen.findByText(/Payment cancelled for LT900610/i)).toBeInTheDocument();
  });

  it('displays Customer Payment History and allows switching failed payment to Cash on Delivery', async () => {
    const getMySpy = vi
      .spyOn(domainServices.paymentApi, 'getMyPayments')
      .mockResolvedValueOnce([
        {
          paymentId: 901,
          shipmentId: 601,
          trackingNumber: 'LT900601',
          amount: 320.0,
          currency: 'INR',
          paymentMethod: 'CARD',
          razorpayOrderId: 'order_Failed601',
          paymentStatus: 'FAILED',
          failureReason: 'BAD_REQUEST_ERROR: Card declined',
          refundStatus: 'NONE',
          paymentDate: '2026-11-29T10:00:00Z',
        },
      ])
      .mockResolvedValueOnce([
        {
          paymentId: 901,
          shipmentId: 601,
          trackingNumber: 'LT900601',
          amount: 320.0,
          currency: 'INR',
          paymentMethod: 'COD',
          razorpayOrderId: 'order_Failed601',
          paymentStatus: 'PENDING',
          refundStatus: 'NONE',
          paymentDate: '2026-11-29T10:00:00Z',
        },
      ]);

    const codSpy = vi.spyOn(domainServices.paymentApi, 'selectCod').mockResolvedValue({
      paymentId: 901,
      paymentMethod: 'COD',
      paymentStatus: 'PENDING',
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/customer/payments']}>
        <ToastProvider>
          <CustomerPaymentsView />
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('LT900601')).toBeInTheDocument();
      expect(screen.getByText(/Card declined/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Switch to COD/i }));

    await waitFor(() => {
      expect(codSpy).toHaveBeenCalledWith(601);
      expect(getMySpy).toHaveBeenCalledTimes(2);
    });
  });

  it('allows Admin/Manager to monitor transactions, collect COD, and issue refunds', async () => {
    vi.spyOn(domainServices.paymentApi, 'getSummary').mockResolvedValue({
      totalCollectedRevenue: 1450.0,
      pendingAmount: 380.0,
      totalRefundedAmount: 120.0,
      completedCount: 5,
      pendingCount: 2,
      failedCount: 1,
      refundedCount: 1,
    });

    vi.spyOn(domainServices.paymentApi, 'monitorPayments').mockResolvedValue({
      content: [
        {
          paymentId: 701,
          shipmentId: 401,
          trackingNumber: 'LT700401',
          customerName: 'Meera Krishnan',
          customerEmail: 'meera@example.com',
          amount: 450.0,
          paymentMethod: 'UPI',
          razorpayOrderId: 'order_Mon701',
          razorpayPaymentId: 'pay_Mon701',
          paymentStatus: 'COMPLETED',
          refundStatus: 'NONE',
          paymentDate: '2026-11-29T09:30:00Z',
        },
        {
          paymentId: 702,
          shipmentId: 402,
          trackingNumber: 'LT700402',
          customerName: 'Vikram Singh',
          customerEmail: 'vikram@example.com',
          amount: 380.0,
          paymentMethod: 'COD',
          transactionReference: 'TXN-LT700402-11',
          paymentStatus: 'PENDING',
          refundStatus: 'NONE',
          paymentDate: '2026-11-29T09:45:00Z',
        },
      ],
      page: 0,
      size: 15,
      totalElements: 2,
      totalPages: 1,
      last: true,
    });

    const refundSpy = vi.spyOn(domainServices.paymentApi, 'refundPayment').mockResolvedValue({
      paymentId: 701,
      paymentStatus: 'REFUNDED',
      refundStatus: 'PROCESSED',
      refundId: 'rfnd_701',
      refundAmount: 200.0,
    });

    const collectSpy = vi.spyOn(domainServices.paymentApi, 'collectCod').mockResolvedValue({
      paymentId: 702,
      paymentStatus: 'COMPLETED',
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/admin/payments']}>
        <ToastProvider>
          <PaymentsMonitorView />
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('LT700401')).toBeInTheDocument();
      expect(screen.getByText('LT700402')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Collect COD/i }));
    await waitFor(() => {
      expect(collectSpy).toHaveBeenCalledWith(702);
    });

    await user.click(screen.getByRole('button', { name: /Issue Refund/i }));
    const amountInput = await screen.findByLabelText(/Refund Amount/i);
    await user.clear(amountInput);
    await user.type(amountInput, '200');
    await user.type(screen.getByLabelText(/Refund Reason/i), 'Delayed express parcel');
    await user.click(screen.getByRole('button', { name: /Confirm Refund/i }));

    await waitFor(() => {
      expect(refundSpy).toHaveBeenCalledWith(701, {
        refundAmount: 200,
        reason: 'Delayed express parcel',
      });
    });
  });
});
