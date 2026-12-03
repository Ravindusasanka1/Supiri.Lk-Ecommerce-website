// Stripe client and payment confirmation (EER Stripe checkout).
// Card details are typed only on Stripe's hosted page; this server stores Stripe reference IDs, never card data.
const Stripe = require('stripe');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const { sessionMatchesOrder } = require('../utils/checkout');

const key = process.env.STRIPE_SECRET_KEY || '';
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
const frontendUrl = (process.env.FRONTEND_URL || '').replace(/\/+$/, '');

// Payments stay off (routes answer 503) until every Stripe setting is valid, so teammates
// without Stripe keys can still run the rest of the API.
const problems = [];
if (!/^(sk|rk)_(test|live)_/.test(key)) problems.push('STRIPE_SECRET_KEY');
if (!/^whsec_/.test(webhookSecret)) problems.push('STRIPE_WEBHOOK_SECRET');
if (!/^https?:\/\//.test(frontendUrl)) problems.push('FRONTEND_URL');
if (/^(sk|rk)_live_/.test(key) && !frontendUrl.startsWith('https://')) problems.push('FRONTEND_URL must be https:// with live keys');

const stripe = problems.length ? null : new Stripe(key);
if (!stripe) console.warn('Stripe payments disabled. Set in server/.env: ' + problems.join(', '));

const PAID_EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'status-check'];
const FAILED_EVENTS = ['checkout.session.expired', 'checkout.session.async_payment_failed'];

// Applies a Stripe Checkout Session to its order. `source` is the webhook event type or 'status-check'.
// Returns the updated order, or null if nothing changed. Safe to call repeatedly for the same session.
async function syncOrderWithSession(session, source) {
  const orderId = session && session.metadata && session.metadata.orderId;
  if (!orderId) return null;
  const order = await Order.findById(orderId).catch(() => null);
  if (!order || order.stripeSessionId !== session.id) return null;

  if (session.payment_status === 'paid' && PAID_EVENTS.includes(source)) {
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

  if (FAILED_EVENTS.includes(source)) {
    return Order.findOneAndUpdate(
      { _id: order._id, status: 'Pending' },
      { status: 'Cancelled', cancelledAt: new Date(), paymentIssue: source.split('.').pop(), $push: { statusHistory: { status: 'Cancelled', changedAt: new Date() } } },
      { new: true }
    );
  }
  return null;
}

// Reduces stock and updates customer totals once an order is paid.
async function afterPaid(order) {
  const short = [];
  for (const item of order.items) {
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
