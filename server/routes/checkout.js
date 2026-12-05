/**
 * Customer payment routes (user story: "As a Customer, I want to securely checkout and pay via Stripe").
 *
 *   POST /api/checkout/session          - flow A: returns the URL of Stripe's hosted payment page
 *   POST /api/payments/create-intent    - flow B: returns a PaymentIntent client secret for an
 *                                         embedded Stripe card form (Stripe Elements)
 *   GET  /api/checkout/status           - the success page asks if the payment went through
 *   POST /api/webhooks/stripe           - Stripe tells us a payment finished (mounted in server.js)
 *
 * These routes are public because guests can check out without an account.
 * They are protected instead by input validation, server-side pricing and rate limits.
 */
const express = require('express');
const rateLimit = require('express-rate-limit');
const Order = require('../models/Order');
const { STRIPE_SESSION_ID, toStripeAmount } = require('../utils/checkout');
const {
  stripe, webhookSecret, frontendUrl, INTENT_FLOW,
  readCheckoutRequest, createPendingOrder, syncOrderWithSession, syncOrderWithPaymentIntent,
  reserveStock, releaseStock, StockShortageError,
} = require('../services/stripe');
const { toPublicError, logServerError } = require('../utils/errors');
const { notifyCodOrderConfirmation } = require('../utils/notify');

const router = express.Router();        // mounted at /api/checkout
const intentRouter = express.Router();  // mounted at /api/payments (public part only)

// Format of a Stripe PaymentIntent id, e.g. pi_3Abc... (checked before any database query).
const STRIPE_INTENT_ID = /^pi_[A-Za-z0-9]{10,200}$/;

// Creates a rate limiter: at most `limit` requests per IP address in `minutes`.
// This slows down bots that try to spam orders or guess ids.
const limiter = (minutes, limit) => rateLimit({
  windowMs: minutes * 60 * 1000,
  limit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'Too many requests. Please try again later.' }),
});

// Middleware: answer 503 if Stripe keys are not set in server/.env, instead of crashing.
function requireStripe(req, res, next) {
  if (!stripe) return res.status(503).json({ error: 'Online payments are not available right now.' });
  return next();
}

/**
 * Validates and prices the request body, or sends the error response itself.
 * @returns {Promise<Object|null>} { priced, customer }, or null if a response was already sent.
 */
async function readRequestOrRespond(req, res, context) {
  try {
    return await readCheckoutRequest(req.body);
  } catch (err) {
    // A plain Error is a message for the customer (empty cart, bad phone number...).
    if (!err.name || err.name === 'Error') {
      res.status(400).json({ error: err.message });
      return null;
    }
    // Anything else (e.g. database down) is logged, and only a safe message is sent.
    logServerError(context, err);
    const { status, message } = toPublicError(err);
    res.status(status).json({ error: message });
    return null;
  }
}

/**
 * If Stripe fails after we saved the order, cancel that order so it is never shipped.
 * The customer was not charged.
 */
function cancelAfterStripeError(order, note) {
  if (!order) return Promise.resolve();
  return Order.updateOne({ _id: order._id }, { status: 'Cancelled', cancelledAt: new Date(), paymentIssue: note }).catch(() => {});
}

// POST /api/checkout/cod -> { orderRef, totalAmount } for Cash on Delivery (EER-78).
// No Stripe required; order stays Pending until manually marked Paid by admin.
// Stock is taken as soon as the order is placed, so the same item cannot be sold twice.
router.post('/cod', limiter(10, 10), async (req, res) => {
  const request = await readRequestOrRespond(req, res, 'POST /api/checkout/cod lookup');
  if (!request) return undefined;
  const { priced, customer } = request;

  let reserved = null;
  try {
    reserved = await reserveStock(priced.items);
    const order = await createPendingOrder(priced, customer, 'Cash on Delivery', { stockReserved: true });
    // Email the customer in the background. It never throws and cannot change the order or this response.
    notifyCodOrderConfirmation(order);
    return res.status(201).json({ orderRef: order.orderRef, totalAmount: order.totalAmount });
  } catch (err) {
    if (err instanceof StockShortageError) return res.status(400).json({ error: err.message });
    // The order was not saved, so give back the stock we took for it.
    if (reserved) await releaseStock(reserved).catch((relErr) => logServerError('POST /api/checkout/cod stock release', relErr));
    logServerError('POST /api/checkout/cod', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

// POST /api/checkout/session -> { url } of Stripe's payment page (flow A).
// The browser sends only product ids, sizes, colours and quantities; every price comes from the database.
router.post('/session', limiter(10, 10), requireStripe, async (req, res) => {
  const request = await readRequestOrRespond(req, res, 'POST /api/checkout/session lookup');
  if (!request) return undefined;
  const { priced, customer } = request;

  let order;
  try {
    order = await createPendingOrder(priced, customer);

    // Build the lines shown on Stripe's page. Stripe wants LKR in cents.
    const lineItems = priced.items.map((i) => ({
      quantity: i.qty,
      price_data: { currency: 'lkr', unit_amount: toStripeAmount(i.price), product_data: { name: `${i.name} (${i.size} / ${i.color})` } },
    }));
    if (priced.deliveryFee > 0) {
      lineItems.push({ quantity: 1, price_data: { currency: 'lkr', unit_amount: toStripeAmount(priced.deliveryFee), product_data: { name: 'Islandwide delivery' } } });
    }
    const meta = { orderId: String(order._id), orderRef: order.orderRef };

    // Ask Stripe to create the hosted payment page. Stripe requires at least 30
    // minutes, so we ask for 31 to leave room for network/processing delay.
    // The idempotency key makes sure a retried request can never create two payments for one order.
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: lineItems,
      customer_email: customer.email,
      client_reference_id: order.orderRef,
      metadata: meta,
      payment_intent_data: { metadata: meta },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${frontendUrl}/checkout-success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/cart.html?checkout=cancelled`,
    }, { idempotencyKey: `checkout-${order._id}` });

    order.stripeSessionId = session.id;
    await order.save();
    return res.status(201).json({ url: session.url });
  } catch (err) {
    logServerError('POST /api/checkout/session', err);
    await cancelAfterStripeError(order, 'Stripe session could not be created');
    return res.status(502).json({ error: 'Payment service is unavailable. You have not been charged. Please try again.' });
  }
});

/**
 * POST /api/payments/create-intent (flow B)
 *
 * Request body (same as /api/checkout/session):
 *   { items: [{ id, size, color, qty }], customer: { name, email, phone, address, address2?, city, district, postalCode } }
 *
 * Response 201:
 *   { clientSecret, orderRef, amount, currency }
 *   - clientSecret: given to Stripe.js in the browser (stripe.confirmPayment) to pay this intent.
 *     It can only pay this one order; it cannot read or refund anything.
 *   - amount: in cents (LKR), already calculated by the server.
 *
 * SECURITY: the amount is calculated on the server from the database. The browser cannot change
 * it, because Stripe charges exactly the amount stored on the PaymentIntent.
 */
intentRouter.post('/create-intent', limiter(10, 10), requireStripe, async (req, res) => {
  const request = await readRequestOrRespond(req, res, 'POST /api/payments/create-intent lookup');
  if (!request) return undefined;
  const { priced, customer } = request;

  let order;
  try {
    order = await createPendingOrder(priced, customer);

    // Create the PaymentIntent for the exact server-side total. Cards only (Visa, Mastercard, Amex...).
    // The metadata lets the webhook find our order again; `flow` marks it as an embedded-form payment.
    // The idempotency key makes sure a retried request cannot create two intents for one order.
    const intent = await stripe.paymentIntents.create({
      amount: toStripeAmount(priced.totalAmount),
      currency: 'lkr',
      payment_method_types: ['card'],
      receipt_email: customer.email,
      description: `Supiri.Lk order ${order.orderRef}`,
      metadata: { orderId: String(order._id), orderRef: order.orderRef, flow: INTENT_FLOW },
    }, { idempotencyKey: `intent-${order._id}` });

    // Save the intent id so the webhook can check the event belongs to this order.
    order.stripePaymentIntentId = intent.id;
    await order.save();

    return res.status(201).json({
      clientSecret: intent.client_secret,
      orderRef: order.orderRef,
      amount: intent.amount,
      currency: intent.currency,
    });
  } catch (err) {
    logServerError('POST /api/payments/create-intent', err);
    await cancelAfterStripeError(order, 'Stripe payment intent could not be created');
    return res.status(502).json({ error: 'Payment service is unavailable. You have not been charged. Please try again.' });
  }
});

// GET /api/checkout/status?session_id=cs_...   (flow A, after Stripe's hosted page)
// GET /api/checkout/status?payment_intent=pi_... (flow B, Stripe adds this to the return URL)
// -> { orderRef, status, totalAmount }. Only the minimum is returned.
router.get('/status', limiter(1, 30), requireStripe, async (req, res) => {
  const sessionId = String(req.query.session_id || '');
  const intentId = String(req.query.payment_intent || '');
  const useSession = STRIPE_SESSION_ID.test(sessionId);
  if (!useSession && !STRIPE_INTENT_ID.test(intentId)) return res.status(400).json({ error: 'Invalid payment reference' });
  try {
    let order = await Order.findOne(useSession ? { stripeSessionId: sessionId } : { stripePaymentIntentId: intentId });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status === 'Pending') {
      // The webhook may be late (or off in test mode): ask Stripe directly.
      // This is server to server with our secret key, so the answer can be trusted.
      if (useSession) {
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        order = (await syncOrderWithSession(session, 'status-check')) || order;
      } else {
        const intent = await stripe.paymentIntents.retrieve(intentId);
        if (intent.status === 'succeeded') {
          order = (await syncOrderWithPaymentIntent(intent, 'payment_intent.succeeded')) || order;
        }
      }
    }
    return res.status(200).json({ orderRef: order.orderRef, status: order.status, totalAmount: order.totalAmount });
  } catch (err) {
    logServerError('GET /api/checkout/status', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

// POST /api/webhooks/stripe. Mounted with express.raw() BEFORE express.json() in server.js,
// because the signature is checked against the exact raw body.
async function stripeWebhook(req, res) {
  // No webhook secret means we cannot check the signature, so we must not trust any message.
  if (!stripe || !webhookSecret) return res.status(503).json({ error: 'Stripe webhook not configured' });
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], webhookSecret);
  } catch (err) {
    // Not signed by Stripe: someone trying to fake a "payment succeeded" message.
    console.warn('Rejected Stripe webhook with invalid signature');
    return res.status(400).json({ error: 'Invalid signature' });
  }
  try {
    // Send each event type to the matching flow. Other event types are acknowledged and ignored.
    if (event.type.startsWith('checkout.session.')) await syncOrderWithSession(event.data.object, event.type);
    else if (event.type.startsWith('payment_intent.')) await syncOrderWithPaymentIntent(event.data.object, event.type);
    return res.status(200).json({ received: true });
  } catch (err) {
    logServerError('POST /api/webhooks/stripe', err);
    return res.status(500).json({ error: 'Webhook processing failed' }); // Stripe retries
  }
}

module.exports = { router, intentRouter, stripeWebhook };
