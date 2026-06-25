const Razorpay = require('razorpay');
const crypto = require('crypto');
const logger = require('../utils/logger');

let razorpayInstance = null;

const getRazorpayInstance = () => {
  if (razorpayInstance) return razorpayInstance;

  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    logger.warn('Razorpay keys are not configured. Payment endpoints will fail until configured.');
  }

  razorpayInstance = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });

  return razorpayInstance;
};

/**
 * Creates a Razorpay order. Amount must be passed in the smallest currency
 * unit (paise for INR), so we multiply rupee amounts by 100 here.
 */
const createOrder = async ({ amountInRupees, currency = 'INR', receipt, notes = {} }) => {
  const instance = getRazorpayInstance();
  const order = await instance.orders.create({
    amount: Math.round(amountInRupees * 100),
    currency,
    receipt,
    notes,
    payment_capture: 1,
  });
  return order;
};

/**
 * Verifies the signature returned by Razorpay Checkout after a successful payment.
 * signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)
 */
const verifyPaymentSignature = ({ orderId, paymentId, signature }) => {
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  return expectedSignature === signature;
};

/**
 * Verifies the signature on incoming Razorpay webhook payloads.
 * Uses the dedicated webhook secret (different from the API key secret).
 */
const verifyWebhookSignature = ({ rawBody, signature }) => {
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  return expectedSignature === signature;
};

/**
 * Fetches a payment's details from Razorpay (used for reconciliation/refunds).
 */
const fetchPayment = async (paymentId) => {
  const instance = getRazorpayInstance();
  return instance.payments.fetch(paymentId);
};

/**
 * Issues a refund for a captured payment.
 */
const refundPayment = async (paymentId, amountInRupees = null) => {
  const instance = getRazorpayInstance();
  const payload = {};
  if (amountInRupees !== null) {
    payload.amount = Math.round(amountInRupees * 100);
  }
  return instance.payments.refund(paymentId, payload);
};

module.exports = {
  getRazorpayInstance,
  createOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  fetchPayment,
  refundPayment,
};
