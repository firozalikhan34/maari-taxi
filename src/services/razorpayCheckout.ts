import { BookingRecord } from '../types';
import { publicApi } from './api';

interface CheckoutResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open(): void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayInstance;
}

declare global {
  interface Window { Razorpay?: RazorpayConstructor }
}

let loadingScript: Promise<void> | null = null;

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (!loadingScript) {
    loadingScript = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => window.Razorpay ? resolve() : reject(new Error('Razorpay checkout could not load.'));
      script.onerror = () => reject(new Error('Razorpay checkout could not load.'));
      document.head.appendChild(script);
    }).catch((error) => { loadingScript = null; throw error; });
  }
  return loadingScript;
}

export async function openRazorpayCheckout(booking: BookingRecord): Promise<BookingRecord | null> {
  const status = await publicApi.getPaymentStatus(booking.id, booking.customerPhone);
  if (status.booking.paymentStatus === 'paid') return status.booking;
  await loadCheckout();
  const order = await publicApi.initiatePayment(booking.id, booking.customerPhone);
  if (!window.Razorpay) throw new Error('Razorpay checkout is unavailable.');
  if (!order.orderId || !order.keyId || order.currency !== 'INR' || order.amount < 100) throw new Error('Invalid payment order.');

  return new Promise<BookingRecord | null>((resolve, reject) => {
    let settled = false;
    const checkout = new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'MaariGadi',
      description: `Booking ${booking.id}`,
      prefill: { name: booking.customerName, contact: booking.customerPhone, email: booking.customerEmail },
      theme: { color: '#f59e0b' },
      handler: async (response: CheckoutResponse) => {
        if (settled) return;
        settled = true;
        try {
          if (response.razorpay_order_id !== order.orderId) throw new Error('Payment order mismatch.');
          const verified = await publicApi.verifyPayment(booking.id, booking.customerPhone, response.razorpay_payment_id, response.razorpay_signature);
          resolve(verified.booking);
        } catch (error) { reject(error); }
      },
      modal: { ondismiss: () => { if (!settled) { settled = true; resolve(null); } } },
    });
    checkout.open();
  });
}
