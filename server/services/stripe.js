/**
 * Stripe service: creates the Stripe client and updates orders when a payment finishes.
 *
 * How the payment flow works:
 *   1. routes/checkout.js creates a Pending order and a Stripe Checkout Session.
 *   2. The customer types the card on Stripe's own page (checkout.stripe.com).
 *      Stripe checks the card brand (Visa/Mastercard) and the expiry date there.
 *   3. Stripe tells us the result through the webhook, and syncOrderWithSession() below
 *      marks the order Paid or Cancelled.
 *
 * SECURITY: this server never sees or stores card numbers, expiry dates or CVCs.
 * It only stores Stripe reference ids (session id, payment intent id).
 */
const Stripe = require('stripe');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const { sessionMatchesOrder } = require('../utils/checkout');

// Secret settings are read from server/.env (never hard-coded or committed to Git).
const key = process.env.STRIPE_SECRET_KEY || '';
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
const frontendUrl = (process.env.FRONTEND_URL || '').replace(/\/+$/, '');

// Payments stay off (routes answer 503) until every Stripe setting is valid, so teammates
// without Stripe keys can still run the rest of the API.
const isLive = /^(sk|rk)_live_/.test(key);
const problems = [];
if (!/^(sk|rk)_(test|live)_/.test(key)) problems.push('STRIPE_SECRET_KEY');
if (!/^https?:\/\//.test(frontendUrl)) problems.push('FRONTEND_URL');
if (isLive && !frontendUrl.startsWith('https://')) problems.push('FRONTEND_URL must be https:// with live keys');
// Real (live) money always needs the signed webhook, so a payment is confirmed even if the
// customer closes the tab. In test mode it is optional, so the team can test locally without
// the Stripe CLI: the success page then confirms the payment by asking Stripe directly.
if (isLive && !/^whsec_/.test(webhookSecret)) problems.push('STRIPE_WEBHOOK_SECRET (required with live keys)');

const stripe = problems.length ? null : new Stripe(key);
if (!stripe) console.warn('Stripe payments disabled. Set in server/.env: ' + problems.join(', '));
else if (!webhookSecret) console.warn('Stripe test mode without STRIPE_WEBHOOK_SECRET: webhook is off, payments are confirmed by the success page.');

// Stripe events that mean "the customer has paid". 'status-check' is our own name for when
// the success page asks Stripe directly (used if the webhook arrives late).
const PAID_EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'status-check'];
// Stripe events that mean "this payment will not happen" (customer left, or the bank declined later).
const FAILED_EVENTS = ['checkout.session.expired', 'checkout.session.async_payment_failed'];

/**
 * Updates our order to match what Stripe says about its Checkout Session.
 *
 * It is safe to call this more than once for the same session (Stripe can send the same
 * webhook twice), because an order only moves out of Pending one time.
 *
 * @param {Object} session  Stripe Checkout Session (from the webhook or from Stripe's API).
 * @param {string} source   The webhook event type, or 'status-check'.
 * @returns {Promise<Object|null>} The updated order, or null if nothing changed.
 */
async function syncOrderWithSession(session, source) {
  // We saved our order id in the session's metadata when we created it (routes/checkout.js).
  const orderId = session && session.metadata && session.metadata.orderId;
  if (!orderId) return null;
  const order = await Order.findById(orderId).catch(() => null);
  // The session must be the exact one we created for this order, otherwise ignore it.
  if (!order || order.stripeSessionId !== session.id) return null;

  if (session.payment_status === 'paid' && PAID_EVENTS.includes(source)) {
    // Extra safety: never mark an order Paid if Stripe collected a different amount or currency.
    if (!sessionMatchesOrder(session, order)) {
      console.error(`AMOUNT MISMATCH on ${order.orderRef}: expected ${order.totalAmount * 100} lkr, got ${session.amount_total} ${session.currency}`);
      return Order.findByIdAndUpdate(order._id, { paymentIssue: 'Amount mismatch - check the Stripe dashboard' }, { new: true });
    }
    // Only the first caller moves Pending -> Paid; duplicate webhooks do nothing.
    const paid = await Order.findOneAndUpdate(
      { _id: order._id, status: 'Pending' },
      {
        status: 'Paid',
        paidAt: new Date(),
        stripePaymentIntentId: String(session.payment_intent || ''),
        $push: { statusHistory: { status: 'Paid', changedAt: new Date() } },
      },
      { new: true }
    );
    if (paid) await afterPaid(paid);
    return paid;
  }

  // The checkout expired or the payment failed: cancel the order so it is not shipped.
  if (FAILED_EVENTS.includes(source)) {
    return Order.findOneAndUpdate(
      { _id: order._id, status: 'Pending' },
      { status: 'Cancelled', cancelledAt: new Date(), paymentIssue: source.split('.').pop(), $push: { statusHistory: { status: 'Cancelled', changedAt: new Date() } } },
      { new: true }
    );
  }
  return null;
}

/**
 * Runs once, right after an order becomes Paid:
 *   - reduces product stock by the quantities bought
 *   - updates the customer's order count and total spent (shown on the admin Customers page)
 *
 * @param {Object} order  The order that was just marked Paid.
 */
async function afterPaid(order) {
  const short = [];
  for (const item of order.items) {
    // The `stock >= qty` condition stops stock going below zero if two people buy the last item at once.
    // If that happens the update matches nothing, so we flag the order for the admin to review.
    const res = await Product.updateOne({ legacyId: item.productId, stock: { $gte: item.qty } }, { $inc: { stock: -item.qty } });
    if (res.modifiedCount === 0) short.push(item.name);
  }
  if (short.length) {
    await Order.updateOne({ _id: order._id }, { paymentIssue: 'Paid but stock ran out: ' + short.join(', ') });
  }
  await Customer.updateOne(
    { _id: order.customer },
    { $inc: { orderCount: 1, totalSpent: order.totalAmount }, lastOrderAt: new Date() }
  );
}

module.exports = { stripe, webhookSecret, frontendUrl, syncOrderWithSession };
