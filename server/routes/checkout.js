/**
 * Checkout routes (user story: "As a Customer, I want to securely checkout and pay via Stripe").
 *
 *   POST /api/checkout/session  - start a payment, returns the Stripe payment page URL
 *   GET  /api/checkout/status   - the success page asks if the payment went through
 *   POST /api/webhooks/stripe   - Stripe tells us a payment finished (mounted in server.js)
 *
 * These routes are public because guests can check out without an account.
 * They are protected instead by input validation, server-side pricing and rate limits.
 */
const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const { priceCart, validateCustomer, STRIPE_SESSION_ID } = require('../utils/checkout');
const { stripe, webhookSecret, frontendUrl, syncOrderWithSession } = require('../services/stripe');
const { toPublicError, logServerError } = require('../utils/errors');

const router = express.Router();

// Creates a rate limiter: at most `limit` requests per IP address in `minutes`.
// This slows down bots that try to spam orders or guess session ids.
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

// POST /api/checkout/session -> { url } of Stripe's payment page.
// The browser sends only product ids, sizes, colours and quantities; every price comes from the database.
router.post('/session', limiter(10, 10), requireStripe, async (req, res) => {
  let priced;
  let customer;
  try {
    customer = validateCustomer(req.body && req.body.customer);
    const ids = (Array.isArray(req.body && req.body.items) ? req.body.items : []).map((i) => Number(i && i.id));
    const products = await Product.find({ legacyId: { $in: ids.filter(Number.isInteger) } }).lean();
    priced = priceCart(products, req.body && req.body.items);
  } catch (err) {
    if (err.name && err.name !== 'Error') {
      logServerError('POST /api/checkout/session lookup', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
    return res.status(400).json({ error: err.message });
  }

  let order;
  try {
    // Find the customer by email, or create them the first time they order.
    const dbCustomer = await Customer.findOneAndUpdate(
      { email: customer.email },
      { $setOnInsert: { email: customer.email, name: customer.name, phone: customer.phone } },
      { new: true, upsert: true }
    );
    order = await Order.create({
      orderRef: 'SUP-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
      customer: dbCustomer._id,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      shippingAddress: { line1: customer.address, city: customer.city },
      ...priced,
      status: 'Pending',
      paymentMethod: 'Card',
      statusHistory: [{ status: 'Pending' }],
    });

    // Build the lines shown on Stripe's page. Stripe wants LKR in cents, so we multiply by 100.
    const lineItems = priced.items.map((i) => ({
      quantity: i.qty,
      price_data: { currency: 'lkr', unit_amount: i.price * 100, product_data: { name: `${i.name} (${i.size} / ${i.color})` } },
    }));
    if (priced.deliveryFee > 0) {
      lineItems.push({ quantity: 1, price_data: { currency: 'lkr', unit_amount: priced.deliveryFee * 100, product_data: { name: 'Islandwide delivery' } } });
    }
    const meta = { orderId: String(order._id), orderRef: order.orderRef };

    // Ask Stripe to create the hosted payment page. The session expires after 30 minutes.
    // The idempotency key makes sure a retried request can never create two payments for one order.
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: lineItems,
      customer_email: customer.email,
      client_reference_id: order.orderRef,
      metadata: meta,
      payment_intent_data: { metadata: meta },
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      success_url: `${frontendUrl}/checkout-success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/cart.html?checkout=cancelled`,
    }, { idempotencyKey: `checkout-${order._id}` });

    order.stripeSessionId = session.id;
    await order.save();
    return res.status(201).json({ url: session.url });
  } catch (err) {
    logServerError('POST /api/checkout/session', err);
    // Stripe failed, so cancel the order we just created. The customer was not charged.
    if (order) {
      await Order.updateOne({ _id: order._id }, { status: 'Cancelled', cancelledAt: new Date(), paymentIssue: 'Stripe session could not be created' }).catch(() => {});
    }
    return res.status(502).json({ error: 'Payment service is unavailable. You have not been charged. Please try again.' });
  }
});

// GET /api/checkout/status?session_id=cs_... -> { orderRef, status, totalAmount }
// The session id is a long random value only the paying customer receives, and only the minimum is returned.
router.get('/status', limiter(1, 30), requireStripe, async (req, res) => {
  const sessionId = String(req.query.session_id || '');
  if (!STRIPE_SESSION_ID.test(sessionId)) return res.status(400).json({ error: 'Invalid session' });
  try {
    let order = await Order.findOne({ stripeSessionId: sessionId });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status === 'Pending') {
      // The webhook may be late: ask Stripe directly (server to server, so the answer is trusted).
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      order = (await syncOrderWithSession(session, 'status-check')) || order;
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
    if (event.type.startsWith('checkout.session.')) await syncOrderWithSession(event.data.object, event.type);
    return res.status(200).json({ received: true });
  } catch (err) {
    logServerError('POST /api/webhooks/stripe', err);
    return res.status(500).json({ error: 'Webhook processing failed' }); // Stripe retries
  }
}

module.exports = { router, stripeWebhook };
