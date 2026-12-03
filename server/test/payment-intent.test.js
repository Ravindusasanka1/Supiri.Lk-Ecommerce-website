/**
 * Tests for POST /api/payments/create-intent and PaymentIntent webhook handling.
 * Run from server/:  npm run test:checkout
 *
 * No Stripe account, MongoDB or Firebase is needed: the database models and the Stripe
 * client are replaced with small fakes ("stubs") so we can check what our code does.
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');

// Settings must exist before the Stripe service is loaded.
process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.FRONTEND_URL = 'http://127.0.0.1:5501';

const Product = require('../models/Product');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const Settings = require('../models/Settings');
const { stripe, syncOrderWithPaymentIntent } = require('../services/stripe');
const { intentRouter } = require('../routes/checkout');

// One product in the fake database: Rs. 4,990, 5 in stock.
const PRODUCTS = [{ legacyId: 1, name: 'Oxford Casual Shirt', price: 4990, stock: 5, sizes: ['M', 'L'], colors: [{ name: 'White' }] }];
const CUSTOMER = { name: 'Kamal Perera', email: 'kamal@example.com', phone: '0771234567', address: 'No. 45, Galle Road', city: 'Colombo', district: 'Colombo', postalCode: '00300' };

let server;
let baseUrl;
let calls; // records what our code asked the fakes to do

beforeEach(() => {
  calls = { intent: null, savedOrder: null, paidUpdate: null, flagged: null };
  Product.find = () => ({ lean: async () => PRODUCTS });
  Customer.findOneAndUpdate = async () => ({ _id: 'customer1' });
  Settings.getSingleton = async () => ({ deliveryFee: 350 });
  Order.create = async (doc) => ({
    ...doc,
    _id: 'order1',
    async save() { calls.savedOrder = this; },
  });
  stripe.paymentIntents.create = async (params, options) => {
    calls.intent = { params, options };
    return { id: 'pi_test_1234567890abc', client_secret: 'pi_test_1234567890abc_secret_xyz', amount: params.amount, currency: params.currency };
  };
});

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/payments', intentRouter);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/payments`;
});
after(() => server && server.close());

const post = (body) => fetch(`${baseUrl}/create-intent`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

test('creates a PaymentIntent for the server-side total, ignoring prices sent by the browser', async () => {
  // The browser claims the shirt costs Rs. 1. The server must charge Rs. 4,990 x 2 + Rs. 350 delivery.
  const res = await post({ items: [{ id: 1, size: 'M', color: 'White', qty: 2, price: 1 }], customer: CUSTOMER });
  const body = await res.json();

  assert.strictEqual(res.status, 201);
  assert.strictEqual(body.amount, 1033000);             // Rs. 10,330 in cents
  assert.strictEqual(body.currency, 'lkr');
  assert.ok(body.clientSecret.includes('_secret_'));
  assert.match(body.orderRef, /^SUP-[0-9A-F]{8}$/);

  const { params, options } = calls.intent;
  assert.strictEqual(params.amount, 1033000);
  assert.deepStrictEqual(params.payment_method_types, ['card']);
  assert.strictEqual(params.metadata.flow, 'payment_intent');
  assert.strictEqual(params.metadata.orderId, 'order1');
  assert.strictEqual(options.idempotencyKey, 'intent-order1'); // a retry cannot create a second charge
  assert.strictEqual(calls.savedOrder.stripePaymentIntentId, 'pi_test_1234567890abc');
  assert.strictEqual(calls.savedOrder.status, 'Pending');     // only the webhook may mark it Paid
});

test('rejects bad input with 400 and never calls Stripe', async () => {
  const bad = [
    { items: [], customer: CUSTOMER },                                                   // empty cart
    { items: [{ id: 1, size: 'XXL', color: 'White', qty: 1 }], customer: CUSTOMER },     // size not sold
    { items: [{ id: 1, size: 'M', color: 'White', qty: 6 }], customer: CUSTOMER },       // more than stock
    { items: [{ id: 1, size: 'M', color: 'White', qty: 1 }], customer: { ...CUSTOMER, email: 'nope' } },
  ];
  for (const body of bad) {
    const res = await post(body);
    assert.strictEqual(res.status, 400, JSON.stringify(body));
  }
  assert.strictEqual(calls.intent, null);
});

test('if Stripe fails, the customer gets a safe 502 and the order is cancelled', async () => {
  let cancelled = null;
  Order.updateOne = async (filter, update) => { cancelled = update; };
  stripe.paymentIntents.create = async () => { throw new Error('secret internal Stripe detail'); };

  const res = await post({ items: [{ id: 1, size: 'M', color: 'White', qty: 1 }], customer: CUSTOMER });
  const body = await res.json();
  assert.strictEqual(res.status, 502);
  assert.ok(!body.error.includes('secret internal'));   // internal errors are never shown to customers
  assert.strictEqual(cancelled.status, 'Cancelled');
});

// ---- Webhook handling for PaymentIntents ----

function stubOrderForWebhook(order) {
  Order.findById = async () => order;
  Order.findOneAndUpdate = async (filter, update) => { calls.paidUpdate = { filter, update }; return null; };
  Order.findByIdAndUpdate = async (id, update) => { calls.flagged = update; return null; };
}

test('webhook marks the order Paid only when the amount matches', async () => {
  stubOrderForWebhook({ _id: 'order1', orderRef: 'SUP-1', stripePaymentIntentId: 'pi_1', totalAmount: 10330 });
  await syncOrderWithPaymentIntent(
    { id: 'pi_1', status: 'succeeded', amount_received: 1033000, currency: 'lkr', metadata: { flow: 'payment_intent', orderId: 'order1' } },
    'payment_intent.succeeded'
  );
  assert.strictEqual(calls.paidUpdate.filter.status, 'Pending');  // only a Pending order can become Paid
  assert.strictEqual(calls.paidUpdate.update.status, 'Paid');
});

test('webhook flags (does not pay) an order when Stripe collected a different amount', async () => {
  stubOrderForWebhook({ _id: 'order1', orderRef: 'SUP-1', stripePaymentIntentId: 'pi_1', totalAmount: 10330 });
  await syncOrderWithPaymentIntent(
    { id: 'pi_1', status: 'succeeded', amount_received: 100, currency: 'lkr', metadata: { flow: 'payment_intent', orderId: 'order1' } },
    'payment_intent.succeeded'
  );
  assert.strictEqual(calls.paidUpdate, null);
  assert.match(calls.flagged.paymentIssue, /Amount mismatch/);
});

test('webhook ignores intents that belong to another order or to Stripe Checkout', async () => {
  stubOrderForWebhook({ _id: 'order1', orderRef: 'SUP-1', stripePaymentIntentId: 'pi_1', totalAmount: 10330 });
  const paid = { status: 'succeeded', amount_received: 1033000, currency: 'lkr' };
  // A different intent id than the one saved on the order.
  await syncOrderWithPaymentIntent({ ...paid, id: 'pi_OTHER', metadata: { flow: 'payment_intent', orderId: 'order1' } }, 'payment_intent.succeeded');
  // An intent created by Stripe Checkout (no flow marker): handled by the session events instead.
  await syncOrderWithPaymentIntent({ ...paid, id: 'pi_1', metadata: { orderId: 'order1' } }, 'payment_intent.succeeded');
  assert.strictEqual(calls.paidUpdate, null);
});
