import { paymentApi } from '../services/domainServices';

const RAZORPAY_SDK_URL = 'https://checkout.razorpay.com/v1/checkout.js';

export function loadRazorpaySdk() {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.Razorpay === 'function') {
      resolve(true);
      return;
    }
    const existing = document.querySelector(`script[src="${RAZORPAY_SDK_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = RAZORPAY_SDK_URL;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Opens Razorpay Checkout modal using ONLY the publishable Key ID and server-created
 * order_id returned by Spring Boot. Verifies the resulting HMAC signature on the server.
 */
export async function launchRazorpayCheckout({
  orderData,
  paymentMethod = 'UPI',
  onVerified,
  onFailed,
  onDismissed,
}) {
  if (!orderData?.razorpayOrderId || !orderData?.razorpayKeyId) {
    throw new Error('Server did not return a valid Razorpay Order ID or Key ID.');
  }

  const sdkLoaded = await loadRazorpaySdk();
  if (!sdkLoaded || typeof window.Razorpay !== 'function') {
    throw new Error('Unable to load Razorpay Checkout SDK. Check your internet connection or select Cash on Delivery.');
  }

  let handledOutcome = false;
  const sanitizedPhone = String(orderData.customerPhone || '').replace(/[^\d+]/g, '');

  const options = {
    key: orderData.razorpayKeyId,
    amount: orderData.amountInPaise,
    currency: orderData.currency || 'INR',
    name: 'LogiTrack Logistics',
    description: `Shipment ${orderData.trackingNumber}`,
    order_id: orderData.razorpayOrderId,
    prefill: {
      name: orderData.customerName || '',
      email: orderData.customerEmail || '',
      contact: sanitizedPhone,
    },
    notes: {
      shipmentId: String(orderData.shipmentId),
      trackingNumber: orderData.trackingNumber,
    },
    theme: {
      color: '#2563eb',
    },
    handler: async (response) => {
      handledOutcome = true;
      try {
        const verified = await paymentApi.verifyRazorpayPayment({
          shipmentId: orderData.shipmentId,
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
          paymentMethod,
        });
        if (onVerified) onVerified(verified);
      } catch (verifyErr) {
        if (onFailed) onFailed(verifyErr);
      }
    },
    modal: {
      ondismiss: () => {
        if (!handledOutcome && onDismissed) {
          onDismissed();
        }
      },
    },
  };

  const rzpInstance = new window.Razorpay(options);
  if (typeof rzpInstance.on === 'function') {
    rzpInstance.on('payment.failed', async (failureEvent) => {
      handledOutcome = true;
      const errInfo = failureEvent?.error || {};
      try {
        await paymentApi.recordRazorpayFailure({
          shipmentId: orderData.shipmentId,
          razorpayOrderId: errInfo?.metadata?.order_id || orderData.razorpayOrderId,
          errorCode: errInfo.code || 'PAYMENT_FAILED',
          errorDescription: errInfo.description || 'Payment declined at bank/gateway',
        });
      } catch {
        // Ignore secondary logging error
      }
      if (onFailed) {
        onFailed(new Error(errInfo.description || 'Payment failed. You can retry or switch to COD.'));
      }
    });
  }

  rzpInstance.open();
  return rzpInstance;
}
