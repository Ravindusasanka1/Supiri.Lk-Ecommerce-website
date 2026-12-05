/**
 * Tests for the email delivery log and the Cash on Delivery order confirmation.
 * Run from server/:  node --test test/cod-email.test.js
 *
 * No real SMTP server, MongoDB or Stripe account is needed: nodemailer's transport and the
 * models are replaced with fakes. The SMTP settings are fake values set only for these tests.
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const nodemailer = require('nodemailer');

process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.FRONTEND_URL = 'http://127.0.0.1:5501';

// Fake transport: records every message, or fails when `transportMode` is 'fail'.
let transportMode = 'ok';
const sentMessages = [];
nodemailer.createTransport = () => ({
  sendMail: async (message) => {
    if (transportMode === 'fail') throw new Error('connect ECONNREFUSED smtp.example.test:587');
    sentMessages.push(message);
    return { messageId: 'test' };
  },
});

const SMTP_ENV = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_USER: 'test-user', SMTP_PASS: 'test-pass', SMTP_FROM: 'Supiri.Lk <orders@example.test>' };

const { setWriter } = require('../services/emailLog');
const { notifyCodOrderConfirmation } = require('../utils/notify');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const Settings = require('../models/Settings');
const { router } = require('../routes/checkout');

const PRODUCTS = [
  { legacyId: 1, name: 'Oxford Casual Shirt', price: 4990, stock: 5, sizes: ['M'], colors: [{ name: 'White' }] },
];
const CUSTOMER = { name: 'Kamal Perera', email: 'Kamal@Example.com', phone: '077 123 4567', address: 'No. 45, Galle Road', city: 'Colombo', district: 'Colombo', postalCode: '00300' };

let logRows;
let store;

function fakeOrder(overrides = {}) {
  return {
    _id: 'order1',
    orderRef: 'SUP-AB12CD34',
    customerName: 'Kamal Perera',
    customerEmail: 'kamal@example.com',
    items: [{ productId: 1, name: 'Oxford Casual Shirt', size: 'M', color: 'White', qty: 1, price: 4990 }],
    subtotal: 4990,
    deliveryFee: 350,
    totalAmount: 5340,
    shippingAddress: { line1: 'No. 45, Galle Road', city: 'Colombo', district: 'Colombo', postalCode: '00300' },
    paymentMethod: 'Cash on Delivery',
    status: 'Pending',
    ...overrides,
  };
}

beforeEach(() => {
  Object.assign(process.env, SMTP_ENV);
  transportMode = 'ok';
  sentMessages.length = 0;
  logRows = [];
  setWriter(async (row) => { logRows.push(row); });
  store = { 1: 5 };
  Product.find = () => ({ lean: async () => PRODUCTS.map((p) => ({ ...p, stock: store[p.legacyId] })) });
  Product.updateOne = async (filter, update) => {
    const min = filter.stock && filter.stock.$gte;
    if (min !== undefined && store[filter.legacyId] < min) return { modifiedCount: 0 };
    store[filter.legacyId] += update.$inc.stock;
    return { modifiedCount: 1 };
  };
  Settings.getSingleton = async () => ({ deliveryFee: 350, adminEmail: 'admin@example.test', emailAlerts: true });
  Customer.findOneAndUpdate = async () => ({ _id: 'customer1' });
  Order.create = async (doc) => ({ ...doc, _id: 'order1' });
});

// ---------- the confirmation email and its log row ----------

test('a COD order sends a confirmation to the customer and logs it as Sent', async () => {
  const result = await notifyCodOrderConfirmation(fakeOrder());

  assert.deepStrictEqual(result, { ok: true, status: 'Sent' });
  assert.strictEqual(sentMessages.length, 1);
  assert.strictEqual(sentMessages[0].to, 'kamal@example.com');
  assert.strictEqual(sentMessages[0].subject, 'Order confirmed - SUP-AB12CD34');
  assert.match(sentMessages[0].text, /Payment: Cash on Delivery/);
  assert.strictEqual(logRows.length, 1);
  assert.strictEqual(logRows[0].type, 'COD order confirmation');
  assert.strictEqual(logRows[0].to, 'kamal@example.com');
  assert.strictEqual(logRows[0].subject, 'Order confirmed - SUP-AB12CD34');
  assert.strictEqual(logRows[0].result, 'Sent');
  assert.strictEqual(logRows[0].error, '');
  assert.ok(logRows[0].createdAt instanceof Date);
});

test('with SMTP not configured, the confirmation is Skipped and logged with the reason', async () => {
  delete process.env.SMTP_HOST;
  const result = await notifyCodOrderConfirmation(fakeOrder());

  assert.strictEqual(result.status, 'Skipped');
  assert.strictEqual(sentMessages.length, 0);
  assert.strictEqual(logRows[0].result, 'Skipped');
  assert.strictEqual(logRows[0].error, 'SMTP is not configured');
  assert.strictEqual(logRows[0].to, 'kamal@example.com');
});

test('a failed SMTP send returns Failed without throwing, and logs the error message', async () => {
  transportMode = 'fail';
  const result = await notifyCodOrderConfirmation(fakeOrder());

  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.status, 'Failed');
  assert.match(result.error, /ECONNREFUSED/);
  assert.strictEqual(logRows[0].result, 'Failed');
  assert.match(logRows[0].error, /ECONNREFUSED/);
});

test('an order without a customer email is Skipped and logged, with no send', async () => {
  const result = await notifyCodOrderConfirmation(fakeOrder({ customerEmail: '  ' }));

  assert.strictEqual(result.status, 'Skipped');
  assert.strictEqual(sentMessages.length, 0);
  assert.strictEqual(logRows[0].error, 'Order has no customer email address');
});

test('a failing log write never stops the email or throws', async () => {
  setWriter(async () => { throw new Error('database is down'); });
  const originalError = console.error;
  console.error = () => {};
  try {
    const result = await notifyCodOrderConfirmation(fakeOrder());
    assert.deepStrictEqual(result, { ok: true, status: 'Sent' });
    assert.strictEqual(sentMessages.length, 1);
  } finally {
    console.error = originalError;
  }
});

// ---------- POST /api/checkout/cod: response unchanged, email sent ----------

let server;
let baseUrl;
before(async () => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/checkout', router);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/checkout`;
});
after(() => server && server.close());

async function waitForLogRows(count) {
  for (let i = 0; i < 50 && logRows.length < count; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

test('POST /api/checkout/cod still returns exactly { orderRef, totalAmount } and emails the customer', async () => {
  const res = await fetch(`${baseUrl}/cod`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.7' },
    body: JSON.stringify({ items: [{ id: 1, size: 'M', color: 'White', qty: 1 }], customer: CUSTOMER }),
  });
  assert.strictEqual(res.status, 201);
  const body = await res.json();
  assert.deepStrictEqual(Object.keys(body).sort(), ['orderRef', 'totalAmount']);
  assert.match(body.orderRef, /^SUP-[0-9A-F]{8}$/);
  assert.strictEqual(body.totalAmount, 5340);

  await waitForLogRows(1);
  const confirmation = logRows.find((row) => row.type === 'COD order confirmation');
  assert.ok(confirmation, 'a confirmation row is logged');
  assert.strictEqual(confirmation.to, 'kamal@example.com');
  assert.strictEqual(confirmation.result, 'Sent');
});

test('a failed confirmation email does not change the COD 201 response', async () => {
  transportMode = 'fail';
  const res = await fetch(`${baseUrl}/cod`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.8' },
    body: JSON.stringify({ items: [{ id: 1, size: 'M', color: 'White', qty: 1 }], customer: CUSTOMER }),
  });
  assert.strictEqual(res.status, 201);
  assert.deepStrictEqual(Object.keys(await res.json()).sort(), ['orderRef', 'totalAmount']);
  await waitForLogRows(1);
  assert.strictEqual(logRows.find((row) => row.type === 'COD order confirmation').result, 'Failed');
});
