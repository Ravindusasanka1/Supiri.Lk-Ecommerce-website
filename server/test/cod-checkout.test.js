/**
 * Contract tests for POST /api/checkout/cod (Cash on Delivery).
 * Run from server/:  npm run test:cod
 *
 * THE CONTRACT (locked down by the tests below)
 *
 * Request body (JSON):
 *   items      array, 1-20 lines, each { id: number, size: string, color: string, qty: integer 1-10 }
 *   customer   { name, email, phone, address, address2?, city, district, postalCode }
 *   Any other field, including paymentMethod, price or status, is ignored. The server always
 *   creates a Cash on Delivery order and takes every price from the database.
 *
 * Response 201:  { orderRef: "SUP-XXXXXXXX", totalAmount: <rupees, number> }
 *   Exactly these two keys. totalAmount = subtotal + delivery fee (Settings.deliveryFee,
 *   free from Rs. 10,000).
 *
 * Order saved:   status "Pending", paymentMethod "Cash on Delivery", statusHistory [Pending].
 *   Stock is NOT reduced here. It is reduced when the admin marks the order Paid.
 *   Stripe is never called.
 *
 * Error responses (all JSON { error: string }):
 *   400  bad cart or customer input (empty cart, unknown or inactive product, size or colour not
 *        offered, size out of stock, quantity not 1-10, more than stock, bad customer field,
 *        malformed JSON)
 *   429  more than 10 requests per 10 minutes from one IP
 *   503  database unavailable (no order is created)
 *   500  any other server error (no internal detail is sent)
 *
 * No MongoDB, Stripe account or Firebase is needed. The models and Stripe client are replaced
 * with fakes, the same way test/payment-intent.test.js does it.
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');

process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.FRONTEND_URL = 'http://127.0.0.1:5501';

const Product = require('../models/Product');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const Settings = require('../models/Settings');
const { stripe } = require('../services/stripe');
const { router } = require('../routes/checkout');
const { DATABASE_MESSAGE, GENERIC_MESSAGE } = require('../utils/errors');

// Fake product catalogue.
//   1: Oxford Casual Shirt, Rs. 4,990, 5 in stock, sizes S (out of stock), M, L; White and Blue.
//   2: switched off by the admin (active: false).
const PRODUCTS = [
  { legacyId: 1, name: 'Oxford Casual Shirt', price: 4990, stock: 5, sizes: ['S', 'M', 'L'], outOfStockSizes: ['S'], colors: [{ name: 'White' }, { name: 'Blue' }] },
  { legacyId: 2, name: 'Old Shirt', price: 100, stock: 9, sizes: ['M'], colors: [{ name: 'White' }], active: false },
];
const CUSTOMER = { name: 'Kamal Perera', email: 'Kamal@Example.com', phone: '077 123 4567', address: 'No. 45, Galle Road', city: 'Colombo', district: 'Colombo', postalCode: '00300' };
const line = (o) => ({ id: 1, size: 'M', color: 'White', qty: 1, ...o });

let server;
let baseUrl;
let calls;
let ipCounter = 0;

// Each request gets its own client IP (via X-Forwarded-For, with trust proxy = 1), so the
// route's rate limit does not interfere with the other tests. The rate limit has its own test.
function freshIp() {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

const post = (body, { ip = freshIp(), raw } = {}) => fetch(`${baseUrl}/cod`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
  body: raw !== undefined ? raw : JSON.stringify(body),
});

beforeEach(() => {
  calls = { created: null, productUpdates: 0, stripeCalls: 0 };
  Product.find = () => ({ lean: async () => PRODUCTS });
  Settings.getSingleton = async () => ({ deliveryFee: 350 });
  Customer.findOneAndUpdate = async () => ({ _id: 'customer1' });
  Product.updateOne = async () => { calls.productUpdates += 1; return { modifiedCount: 1 }; };
  Order.create = async (doc) => { calls.created = doc; return { ...doc, _id: 'order1' }; };
  // Stripe must never be touched by Cash on Delivery.
  const forbid = async () => { calls.stripeCalls += 1; throw new Error('Stripe must not be called for COD'); };
  stripe.checkout.sessions.create = forbid;
  stripe.paymentIntents.create = forbid;
});

// The error tests log the server-side error on purpose; keep that out of the test output.
const realConsoleError = console.error;
before(async () => {
  console.error = () => {};
  const app = express();
  app.set('trust proxy', 1); // so each test's X-Forwarded-For value is the client IP
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/checkout', router);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/checkout`;
});
after(() => {
  console.error = realConsoleError;
  if (server) server.close();
});

// ---------- 201: success ----------

test('201 returns exactly { orderRef, totalAmount }', async () => {
  const res = await post({ items: [line({ qty: 2 })], customer: CUSTOMER });
  assert.strictEqual(res.status, 201);
  const body = await res.json();
  assert.deepStrictEqual(Object.keys(body).sort(), ['orderRef', 'totalAmount']);
  assert.match(body.orderRef, /^SUP-[0-9A-F]{8}$/);
  assert.strictEqual(body.totalAmount, 10330); // 2 x 4,990 + 350 delivery
  assert.strictEqual(typeof body.totalAmount, 'number');
});

test('the saved order is Pending, Cash on Delivery, with server-side totals', async () => {
  const res = await post({ items: [line({ qty: 2 })], customer: CUSTOMER });
  const body = await res.json();
  const doc = calls.created;
  assert.strictEqual(doc.orderRef, body.orderRef);
  assert.strictEqual(doc.paymentMethod, 'Cash on Delivery');
  assert.strictEqual(doc.status, 'Pending');
  assert.deepStrictEqual(doc.statusHistory, [{ status: 'Pending' }]);
  assert.deepStrictEqual([doc.subtotal, doc.deliveryFee, doc.totalAmount], [9980, 350, 10330]);
  assert.strictEqual(doc.customerEmail, 'kamal@example.com'); // lower-cased
  assert.strictEqual(doc.customerPhone, '+94771234567');      // normalised
  assert.strictEqual(doc.shippingAddress.district, 'Colombo');
  assert.strictEqual(doc.items[0].name, 'Oxford Casual Shirt');
  assert.strictEqual(doc.items[0].price, 4990);
});

test('COD never calls Stripe and never reduces stock at order time', async () => {
  const res = await post({ items: [line({ qty: 1 })], customer: CUSTOMER });
  assert.strictEqual(res.status, 201);
  assert.strictEqual(calls.stripeCalls, 0);
  assert.strictEqual(calls.productUpdates, 0);
});

test('a paymentMethod, status or price sent by the browser is ignored', async () => {
  const cart = [line({ qty: 1, price: 1 })];
  const res = await post({ items: cart, customer: CUSTOMER, paymentMethod: 'Card', status: 'Paid', totalAmount: 1 });
  assert.strictEqual(res.status, 201);
  const body = await res.json();
  assert.strictEqual(body.totalAmount, 5340); // 4,990 + 350, from the database
  assert.strictEqual(calls.created.paymentMethod, 'Cash on Delivery');
  assert.strictEqual(calls.created.status, 'Pending');
});

test('free delivery from Rs. 10,000 subtotal', async () => {
  const res = await post({ items: [line({ qty: 3 })], customer: CUSTOMER });
  assert.strictEqual((await res.json()).totalAmount, 14970);
  assert.strictEqual(calls.created.deliveryFee, 0);
});

test('the delivery fee set in Settings is used', async () => {
  Settings.getSingleton = async () => ({ deliveryFee: 500 });
  const res = await post({ items: [line({ qty: 1 })], customer: CUSTOMER });
  assert.strictEqual((await res.json()).totalAmount, 5490);
});

test('stock is checked per product across all sizes and colours', async () => {
  // 3 of M + 3 of L = 6 of the same product, but only 5 are in stock.
  const res = await post({ items: [line({ qty: 3 }), line({ size: 'L', qty: 3 })], customer: CUSTOMER });
  assert.strictEqual(res.status, 400);
  assert.match((await res.json()).error, /only 5 left in stock/);
  assert.strictEqual(calls.created, null);
});

test('exactly the stock amount is accepted', async () => {
  const res = await post({ items: [line({ qty: 5 })], customer: CUSTOMER });
  assert.strictEqual(res.status, 201);
});

// ---------- 400: bad input ----------

test('400 for every kind of bad cart line, and no order is created', async () => {
  const badCarts = {
    'empty cart': [],
    'not a list': 'M',
    'unknown product': [line({ id: 99 })],
    'inactive product': [line({ id: 2 })],
    'size out of stock': [line({ size: 'S' })],
    'size not offered': [line({ size: 'XXL' })],
    'colour not offered': [line({ color: 'Pink' })],
    'quantity 0': [line({ qty: 0 })],
    'quantity negative': [line({ qty: -5 })],
    'quantity fraction': [line({ qty: 1.5 })],
    'quantity over the line limit': [line({ qty: 11 })],
    'more than 20 lines': Array.from({ length: 21 }, () => line()),
  };
  for (const [label, items] of Object.entries(badCarts)) {
    const res = await post({ items, customer: CUSTOMER });
    assert.strictEqual(res.status, 400, label);
    const body = await res.json();
    assert.strictEqual(typeof body.error, 'string', label);
  }
  assert.strictEqual(calls.created, null);
});

test('400 for bad customer details', async () => {
  const badChanges = {
    'missing name': { name: '' },
    'one-word name': { name: 'hsajdsapiod' },
    'bad email': { email: 'kamal-at-example' },
    'foreign phone': { phone: '+1 202 555 0100' },
    'junk address': { address: 'aaaaaaa' },
    'unknown district': { district: 'Narnia' },
    'short postal code': { postalCode: '1234' },
  };
  for (const [label, change] of Object.entries(badChanges)) {
    const res = await post({ items: [line()], customer: { ...CUSTOMER, ...change } });
    assert.strictEqual(res.status, 400, label);
  }
  assert.strictEqual(calls.created, null);
});

test('400 when the body is not valid JSON', async () => {
  const res = await post(null, { raw: '{"items": [' });
  assert.strictEqual(res.status, 400);
  assert.strictEqual(calls.created, null);
});

test('400 when items or customer are missing', async () => {
  assert.strictEqual((await post({ customer: CUSTOMER })).status, 400);
  assert.strictEqual((await post({ items: [line()] })).status, 400);
});

// ---------- 503 and 500: server problems ----------

test('503 with a safe message when the database is unavailable', async () => {
  Product.find = () => ({ lean: async () => { const e = new Error('connect ECONNREFUSED 10.0.0.1:27017'); e.name = 'MongooseServerSelectionError'; throw e; } });
  const res = await post({ items: [line()], customer: CUSTOMER });
  assert.strictEqual(res.status, 503);
  const body = await res.json();
  assert.strictEqual(body.error, DATABASE_MESSAGE);
  assert.ok(!JSON.stringify(body).includes('ECONNREFUSED'), 'no internal detail is sent');
  assert.strictEqual(calls.created, null);
});

test('500 with a generic message for an unexpected error, and no internal detail', async () => {
  Order.create = async () => { throw new Error('E11000 duplicate key index: secret_index'); };
  const res = await post({ items: [line()], customer: CUSTOMER });
  assert.strictEqual(res.status, 500);
  const body = await res.json();
  assert.strictEqual(body.error, GENERIC_MESSAGE);
  assert.ok(!JSON.stringify(body).includes('secret_index'));
});

// ---------- 429: rate limit (10 requests per 10 minutes per IP) ----------

test('the 11th COD request from one IP within 10 minutes gets 429', async () => {
  const ip = freshIp();
  for (let i = 1; i <= 10; i += 1) {
    const res = await post({ items: [line()], customer: CUSTOMER }, { ip });
    assert.strictEqual(res.status, 201, `request ${i}`);
  }
  const blocked = await post({ items: [line()], customer: CUSTOMER }, { ip });
  assert.strictEqual(blocked.status, 429);
  assert.match((await blocked.json()).error, /Too many requests/);
});
