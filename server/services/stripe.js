/**
 * Stripe service: creates the Stripe client, creates orders for payments, and updates
 * orders when Stripe tells us a payment has finished.
 *
 * The server supports two ways of paying (both use the same order and webhook logic):
 *
 *   A. Stripe Checkout (hosted page) - POST /api/checkout/session
 *      The customer is sent to checkout.stripe.com and types the card there.
 *
 *   B. PaymentIntent (embedded form) - POST /api/payments/create-intent
 *      The server returns a client secret. The website shows Stripe's card form
 *      (Stripe Elements) inside our page and confirms the payment with that secret.
 *
 * In both cases Stripe tells us the result through the webhook, and the sync functions
 * below mark the order Paid or Cancelled.
 *
 * SECURITY: this server never sees or stores card numbers, expiry dates or CVCs.
 * Stripe detects the card brand (Visa/Mastercard) and checks the expiry date itself.
 * We only store Stripe reference ids (session id, payment intent id).
 */
const crypto = require('crypto');
const Stripe = require('stripe');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Settings = require('../models/Settings');
const { priceCart, validateCustomer, amountMatchesOrder } = require('../utils/checkout');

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

// Marks orders created for the embedded PaymentIntent flow (B), so the webhook can tell them
// apart from the PaymentIntents that Stripe Checkout (A) creates in the background.
const INTENT_FLOW = 'payment_intent';

/**
 * Reads and checks the customer's checkout request (used by both payment flows).
 *
 * @param {Object} body  Request body: { items: [{ id, size, color, qty }], customer: {...} }.
 * @returns {Promise<{priced: Object, customer: Object}>} Server-side prices and cleaned details.
 * @throws {Error} A plain Error (name 'Error') means bad customer input -> answer 400.
 *                 Any other error (e.g. a MongoDB error) is a server problem.
 */
async function readCheckoutRequest(body) {
  const customer = validateCustomer(body && body.customer);
  // Load only the products in the cart. Their prices are the ones we charge.
  const ids = (Array.isArray(body && body.items) ? body.items : []).map((i) => Number(i && i.id));
  const products = await Product.find({ legacyId: { $in: ids.filter(Number.isInteger) } }).lean();
  // The delivery fee is a business rule the admin can change on the Settings page.
  const settings = await Settings.getSingleton();
  const priced = priceCart(products, body && body.items, { deliveryFee: settings.deliveryFee });
  return { priced, customer };
}

/**
 * Saves a new Pending order before the customer pays.
 * The order stays Pending until Stripe confirms the payment through the webhook.
 *
 * @param {Object} priced    Output of priceCart (items, subtotal, deliveryFee, totalAmount).
 * @param {Object} customer  Output of validateCustomer.
 * @param {string} [paymentMethod] Payment method ('Card', 'Cash on Delivery', 'Bank Transfer'). Defaults to 'Card'.
 * @param {Object} [extra] Extra order fields, e.g. { stockReserved: true } for Cash on Delivery.
 * @returns {Promise<Object>} The new Order document.
 */
async function createPendingOrder(priced, customer, paymentMethod = 'Card', extra = {}) {
  // Find the customer by email, or create them the first time they order.
  const dbCustomer = await Customer.findOneAndUpdate(
    { email: customer.email },
    { $setOnInsert: { email: customer.email, name: customer.name, phone: customer.phone } },
    { new: true, upsert: true }
  );
  return Order.create({
    // Random reference (e.g. SUP-9F3A1C2B) so order numbers cannot be guessed.
    orderRef: 'SUP-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
    customer: dbCustomer._id,
    customerName: customer.name,
    customerEmail: customer.email,
    customerPhone: customer.phone,
    shippingAddress: {
      line1: customer.address,
      line2: customer.address2 || undefined,
      city: customer.city,
      district: customer.district,
      postalCode: customer.postalCode,
    },
    ...priced,
    ...extra,
    status: 'Pending',
    paymentMethod,
    statusHistory: [{ status: 'Pending' }],
  });
}

/**
 * Moves an order from Pending to Paid, exactly once.
 *
 * Stripe can send the same event more than once, so the update only matches while the
 * order is still Pending. The second call finds nothing and does nothing.
 *
 * @param {Object} order            The order to mark as Paid.
 * @param {string} paymentIntentId  Stripe PaymentIntent id (pi_...), kept as the payment reference.
 * @returns {Promise<Object|null>} The updated order, or null if it was not Pending any more.
 */
async function markOrderPaid(order, paymentIntentId) {
  const paid = await Order.findOneAndUpdate(
    { _id: order._id, status: 'Pending' },
    {
      status: 'Paid',
      paidAt: new Date(),
      stripePaymentIntentId: String(paymentIntentId || ''),
      $push: { statusHistory: { status: 'Paid', changedAt: new Date() } },
    },
    { new: true }
  );
  if (paid) await afterPaid(paid);
  return paid;
}

/**
 * Moves a Pending order to Cancelled (the payment will not happen).
 *
 * @param {Object} order   The order to cancel.
 * @param {string} reason  Short note shown to the admin, e.g. 'expired'.
 */
function cancelPendingOrder(order, reason) {
  return Order.findOneAndUpdate(
    { _id: order._id, status: 'Pending' },
    { status: 'Cancelled', cancelledAt: new Date(), paymentIssue: reason, $push: { statusHistory: { status: 'Cancelled', changedAt: new Date() } } },
    { new: true }
  );
}

/**
 * Records that Stripe collected a different amount than we priced, instead of marking it Paid.
 * The admin sees this on the Payments page and checks it in the Stripe dashboard.
 */
function flagAmountMismatch(order, amount, currency) {
  console.error(`AMOUNT MISMATCH on ${order.orderRef}: expected ${Math.round(order.totalAmount * 100)} lkr, got ${amount} ${currency}`);
  return Order.findByIdAndUpdate(order._id, { paymentIssue: 'Amount mismatch - check the Stripe dashboard' }, { new: true });
}

// Checkout Session events that mean "the customer has paid". 'status-check' is our own name for
// when the success page asks Stripe directly (used if the webhook arrives late).
const SESSION_PAID = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'status-check'];
// Checkout Session events that mean "this payment will not happen".
const SESSION_FAILED = ['checkout.session.expired', 'checkout.session.async_payment_failed'];

/**
 * Flow A: updates our order to match what Stripe says about its Checkout Session.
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

  if (session.payment_status === 'paid' && SESSION_PAID.includes(source)) {
    // Extra safety: never mark an order Paid if Stripe collected a different amount or currency.
    if (!amountMatchesOrder(session.amount_total, session.currency, order)) {
      return flagAmountMismatch(order, session.amount_total, session.currency);
    }
    return markOrderPaid(order, session.payment_intent);
  }
  if (SESSION_FAILED.includes(source)) return cancelPendingOrder(order, source.split('.').pop());
  return null;
}

/**
 * Flow B: updates our order to match what Stripe says about a PaymentIntent.
 *
 * Note: a failed card attempt does NOT cancel the order, because the customer can try
 * again with another card on the same PaymentIntent. Only a cancelled intent cancels it.
 *
 * @param {Object} intent  Stripe PaymentIntent (from the webhook).
 * @param {string} type    The webhook event type, e.g. 'payment_intent.succeeded'.
 * @returns {Promise<Object|null>} The updated order, or null if nothing changed.
 */
async function syncOrderWithPaymentIntent(intent, type) {
  const meta = (intent && intent.metadata) || {};
  // Ignore PaymentIntents that Stripe Checkout created; flow A handles those through its session events.
  if (meta.flow !== INTENT_FLOW || !meta.orderId) return null;
  const order = await Order.findById(meta.orderId).catch(() => null);
  // The intent must be the exact one we created for this order.
  if (!order || order.stripePaymentIntentId !== intent.id) return null;

  if (type === 'payment_intent.succeeded' && intent.status === 'succeeded') {
    if (!amountMatchesOrder(intent.amount_received, intent.currency, order)) {
      return flagAmountMismatch(order, intent.amount_received, intent.currency);
    }
    return markOrderPaid(order, intent.id);
  }
  if (type === 'payment_intent.payment_failed') {
    // Keep it Pending (the customer may retry) but tell the admin the last attempt failed.
    return Order.findOneAndUpdate({ _id: order._id, status: 'Pending' }, { paymentIssue: 'Last card attempt failed' }, { new: true });
  }
  if (type === 'payment_intent.canceled') return cancelPendingOrder(order, 'canceled');
  return null;
}

/**
 * Runs once, right after an order becomes Paid (EER-79):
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

/** Thrown when a product no longer has enough stock. Routes answer it with 400, not 500. */
class StockShortageError extends Error {}

/**
 * Takes the stock for a Cash on Delivery order right away, so two customers cannot both
 * buy the last item. Each product is reduced only if enough stock is still left, in one
 * atomic update. If any product fails, the stock already taken is put back.
 *
 * @param {Array} items  priced.items from priceCart: { productId, name, qty, ... }.
 * @returns {Promise<Array<{productId: number, qty: number}>>} What was reserved (needed to undo it).
 * @throws {StockShortageError} If a product has too little stock now.
 */
async function reserveStock(items) {
  // Add up quantities per product, because one product can appear in several sizes or colours.
  const wanted = new Map();
  for (const i of items) {
    const entry = wanted.get(i.productId) || { qty: 0, name: i.name };
    entry.qty += i.qty;
    wanted.set(i.productId, entry);
  }
  const taken = [];
  try {
    for (const [productId, { qty, name }] of wanted) {
      const res = await Product.updateOne({ legacyId: productId, stock: { $gte: qty } }, { $inc: { stock: -qty } });
      if (res.modifiedCount === 0) {
        // splice() empties `taken`, so the catch below cannot put the same stock back twice.
        await releaseStock(taken.splice(0));
        throw new StockShortageError(`${name}: not enough stock left. Please update your cart.`);
      }
      taken.push({ productId, qty });
    }
    return taken;
  } catch (err) {
    await releaseStock(taken.splice(0)).catch((relErr) => console.error('Stock release failed after an error', relErr));
    throw err;
  }
}

/**
 * Puts reserved stock back (used when a reservation is undone).
 * @param {Array<{productId: number, qty: number}>} reserved  Output of reserveStock.
 */
async function releaseStock(reserved) {
  for (const { productId, qty } of reserved) {
    await Product.updateOne({ legacyId: productId }, { $inc: { stock: qty } });
  }
}

module.exports = {
  stripe,
  webhookSecret,
  frontendUrl,
  INTENT_FLOW,
  readCheckoutRequest,
  createPendingOrder,
  syncOrderWithSession,
  syncOrderWithPaymentIntent,
  reserveStock,
  releaseStock,
  StockShortageError,
};
