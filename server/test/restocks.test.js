/**
 * Tests for admin Restock Alert Notify flow & automatic restock notifications.
 * Run from server/: npm run test:restocks
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const mongoose = require('mongoose');

// 1. Fake ../firebase before anything loads requireAdmin.
const TOKENS = {
  admin: { uid: 'u-admin', email: 'admin@example.com', email_verified: true, admin: true },
  user: { uid: 'u-user', email: 'user@example.com', email_verified: true, admin: false },
};
const firebasePath = require.resolve('../firebase');
require.cache[firebasePath] = {
  id: firebasePath,
  filename: firebasePath,
  loaded: true,
  exports: {
    auth: {
      verifyIdToken: async (t) => {
        if (!TOKENS[t]) throw new Error('bad token');
        return TOKENS[t];
      },
    },
  },
};

// 2. Fake ../services/email before ../utils/notify loads and destructures sendMail.
let sendCalls = [];
let sendMode = 'ok'; // 'ok' | 'fail' | 'slow'
let slowRelease = null;
const emailPath = require.resolve('../services/email');
require.cache[emailPath] = {
  id: emailPath,
  filename: emailPath,
  loaded: true,
  exports: {
    sendMail: async (mail) => {
      if (sendMode === 'fail') throw new Error('SMTP connection refused');
      if (sendMode === 'slow') {
        await new Promise((resolve) => {
          slowRelease = resolve;
        });
      }
      sendCalls.push(mail);
      return { messageId: 'test-' + sendCalls.length };
    },
  },
};

const RestockAlert = require('../models/RestockAlert');
const Product = require('../models/Product');
const requireAdmin = require('../middleware/requireAdmin');
const restocksRouter = require('../routes/restocks');
const productsRouter = require('../routes/products');

let server;
let base;
let alertsStore;
let productsStore;
const originalSmtpHost = process.env.SMTP_HOST;

function wrapAlert(data) {
  return {
    _id: new mongoose.Types.ObjectId(),
    requestedAt: new Date('2026-10-01T10:00:00.000Z'),
    status: 'Active',
    color: 'Standard',
    channel: 'Email',
    ...data,
    save: async function () {
      return this;
    },
  };
}

function wrapProduct(data) {
  return {
    _id: new mongoose.Types.ObjectId(),
    legacyId: 1,
    sku: 'SH-OXF-01',
    name: 'Oxford Casual Shirt',
    category: 'Shirts',
    price: 4990,
    stock: 0,
    sizes: ['M', 'L'],
    outOfStockSizes: ['S'],
    colors: [{ name: 'White', hex: '#ffffff', image: 'assets/products/p1-white.jpg' }],
    active: true,
    ...data,
    save: async function () {
      return this;
    },
  };
}

before(async () => {
  RestockAlert.find = (filter = {}) => {
    const matches = alertsStore.filter((a) => {
      if (filter.status !== undefined && a.status !== filter.status) return false;
      if (filter.channel !== undefined && a.channel !== filter.channel) return false;
      if (filter.product !== undefined && String(a.product) !== String(filter.product)) return false;
      return true;
    });
    return {
      then: (resolve, reject) => Promise.resolve(matches.slice()).then(resolve, reject),
      sort: async () => matches.slice(),
    };
  };

  RestockAlert.findById = async (id) =>
    alertsStore.find((a) => String(a._id) === String(id)) || null;

  RestockAlert.create = async (payload) => {
    const doc = wrapAlert(payload);
    alertsStore.push(doc);
    return doc;
  };

  RestockAlert.deleteMany = async () => {
    const deletedCount = alertsStore.length;
    alertsStore = [];
    return { deletedCount };
  };

  RestockAlert.findByIdAndDelete = async (id) => {
    const idx = alertsStore.findIndex((a) => String(a._id) === String(id));
    if (idx === -1) return null;
    const [removed] = alertsStore.splice(idx, 1);
    return removed;
  };

  Product.findById = async (id) =>
    productsStore.find((p) => String(p._id) === String(id)) || null;

  Product.findOne = async (query = {}) => {
    if (query.legacyId !== undefined) {
      return productsStore.find((p) => String(p.legacyId) === String(query.legacyId)) || null;
    }
    return null;
  };

  const app = express();
  app.use(express.json());
  app.use('/api/restocks', requireAdmin, restocksRouter);
  app.use('/api/products', productsRouter);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  if (originalSmtpHost === undefined) delete process.env.SMTP_HOST;
  else process.env.SMTP_HOST = originalSmtpHost;
  return server && server.close();
});

beforeEach(() => {
  sendCalls = [];
  sendMode = 'ok';
  slowRelease = null;
  process.env.SMTP_HOST = 'smtp.test';

  const prod1 = wrapProduct({ legacyId: 1, name: 'Oxford Casual Shirt', stock: 0 });
  productsStore = [prod1];

  alertsStore = [
    wrapAlert({
      _id: new mongoose.Types.ObjectId('660000000000000000000001'),
      product: prod1._id,
      productId: 1,
      productName: 'Oxford Casual Shirt',
      size: 'S',
      color: 'White',
      channel: 'Email',
      contact: 'alice@example.com',
      status: 'Active',
    }),
    wrapAlert({
      _id: new mongoose.Types.ObjectId('660000000000000000000002'),
      product: prod1._id,
      productId: 1,
      productName: 'Oxford Casual Shirt',
      size: 'M',
      color: 'Black',
      channel: 'SMS',
      contact: '+94 77 123 4567',
      status: 'Active',
    }),
    wrapAlert({
      _id: new mongoose.Types.ObjectId('660000000000000000000003'),
      product: prod1._id,
      productId: 1,
      productName: 'Oxford Casual Shirt',
      size: 'L',
      color: 'White',
      channel: 'Email',
      contact: 'already@example.com',
      status: 'Notified',
      notifiedAt: new Date('2026-09-25T08:00:00.000Z'),
    }),
    wrapAlert({
      _id: new mongoose.Types.ObjectId('660000000000000000000004'),
      product: prod1._id,
      productId: 1,
      productName: 'Oxford Casual Shirt',
      size: 'XL',
      color: 'White',
      channel: 'Email',
      contact: 'cancelled@example.com',
      status: 'Cancelled',
      cancelledAt: new Date('2026-09-26T08:00:00.000Z'),
    }),
  ];
});

async function api(path, { method = 'GET', token = 'admin', body } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

test('1. Notify success marks Active Email alert Notified with notifiedAt and sends 1 email', async () => {
  const id = '660000000000000000000001';
  const res = await api(`/api/restocks/${id}/notify`, { method: 'POST' });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.data.status, 'Notified');
  assert.ok(res.data.notifiedAt);
  assert.strictEqual(sendCalls.length, 1);
  assert.strictEqual(sendCalls[0].to, 'alice@example.com');
  assert.ok(sendCalls[0].subject);
});

test('2. Send failure returns 502, leaves alert Active with no notifiedAt, and 0 sends', async () => {
  sendMode = 'fail';
  const id = '660000000000000000000001';
  const res = await api(`/api/restocks/${id}/notify`, { method: 'POST' });

  assert.strictEqual(res.status, 502);
  assert.match(res.data.error, /still Active/);
  assert.strictEqual(alertsStore[0].status, 'Active');
  assert.strictEqual(alertsStore[0].notifiedAt, undefined);
  assert.strictEqual(sendCalls.length, 0);
});

test('3. SMTP unset returns 503 with explicit error, leaves alert Active, and 0 sends', async () => {
  delete process.env.SMTP_HOST;
  const id = '660000000000000000000001';
  const res = await api(`/api/restocks/${id}/notify`, { method: 'POST' });

  assert.strictEqual(res.status, 503);
  assert.match(res.data.error, /not configured/i);
  assert.strictEqual(alertsStore[0].status, 'Active');
  assert.strictEqual(alertsStore[0].notifiedAt, undefined);
  assert.strictEqual(sendCalls.length, 0);
});

test('4. Non-Email (SMS) alert is rejected with 400 and stays Active', async () => {
  const id = '660000000000000000000002';
  const res = await api(`/api/restocks/${id}/notify`, { method: 'POST' });

  assert.strictEqual(res.status, 400);
  assert.strictEqual(alertsStore[1].status, 'Active');
  assert.strictEqual(sendCalls.length, 0);
});

test('5. Already Notified alert returns 409, sends nothing, and keeps original notifiedAt', async () => {
  const id = '660000000000000000000003';
  const beforeIso = alertsStore[2].notifiedAt.toISOString();
  const res = await api(`/api/restocks/${id}/notify`, { method: 'POST' });

  assert.strictEqual(res.status, 409);
  assert.strictEqual(sendCalls.length, 0);
  assert.strictEqual(alertsStore[2].notifiedAt.toISOString(), beforeIso);
});

test('6. Cancelled alert returns 409 and sends nothing', async () => {
  const id = '660000000000000000000004';
  const res = await api(`/api/restocks/${id}/notify`, { method: 'POST' });

  assert.strictEqual(res.status, 409);
  assert.strictEqual(sendCalls.length, 0);
});

test('7. Cancel via PATCH sets Cancelled and cancelledAt without sending email', async () => {
  const id = '660000000000000000000001';
  const res = await api(`/api/restocks/${id}/status`, {
    method: 'PATCH',
    body: { status: 'Cancelled' },
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.data.status, 'Cancelled');
  assert.ok(res.data.cancelledAt);
  assert.strictEqual(sendCalls.length, 0);
});

test('8. PATCH /:id/status rejects Notified with 422 and sends nothing', async () => {
  const id = '660000000000000000000001';
  const res = await api(`/api/restocks/${id}/status`, {
    method: 'PATCH',
    body: { status: 'Notified' },
  });

  assert.strictEqual(res.status, 422);
  assert.strictEqual(alertsStore[0].status, 'Active');
  assert.strictEqual(sendCalls.length, 0);
});

test('9. Delete one removes only that alert', async () => {
  const id = '660000000000000000000001';
  const res = await api(`/api/restocks/${id}`, { method: 'DELETE' });

  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(res.data, { ok: true });
  assert.strictEqual(alertsStore.length, 3);
  assert.strictEqual(alertsStore.some((a) => String(a._id) === id), false);
});

test('10. GET /?status=Active returns only Active alerts', async () => {
  const res = await api('/api/restocks?status=Active');

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.data.length, 2);
  assert.strictEqual(res.data.every((a) => a.status === 'Active'), true);
});

test('11. Auth: POST /:id/notify returns 401 without token and 403 for non-admin without sending', async () => {
  const id = '660000000000000000000001';
  const anon = await api(`/api/restocks/${id}/notify`, { method: 'POST', token: null });
  const nonAdmin = await api(`/api/restocks/${id}/notify`, { method: 'POST', token: 'user' });

  assert.strictEqual(anon.status, 401);
  assert.strictEqual(nonAdmin.status, 403);
  assert.strictEqual(sendCalls.length, 0);
});

test('12. Automatic notify on 0 -> >0 stock sends once per Active Email alert and skips repeats', async () => {
  const secondEmail = wrapAlert({
    _id: new mongoose.Types.ObjectId('660000000000000000000005'),
    product: productsStore[0]._id,
    productId: 1,
    productName: 'Oxford Casual Shirt',
    size: 'S',
    color: 'Black',
    channel: 'Email',
    contact: 'bob@example.com',
    status: 'Active',
  });
  alertsStore.push(secondEmail);
  const alreadyNotifiedIso = alertsStore[2].notifiedAt.toISOString();

  const res1 = await api('/api/products/1/stock', { method: 'PATCH', body: { stock: 5 } });
  assert.strictEqual(res1.status, 200);
  assert.strictEqual(sendCalls.length, 2);
  assert.strictEqual(alertsStore[0].status, 'Notified');
  assert.ok(alertsStore[0].notifiedAt);
  assert.strictEqual(secondEmail.status, 'Notified');
  assert.ok(secondEmail.notifiedAt);
  assert.strictEqual(alertsStore[1].status, 'Active'); // SMS untouched
  assert.strictEqual(alertsStore[2].notifiedAt.toISOString(), alreadyNotifiedIso); // previously Notified untouched

  // Repeat save with stock > 0 sends nothing
  const res2 = await api('/api/products/1/stock', { method: 'PATCH', body: { stock: 6 } });
  assert.strictEqual(res2.status, 200);
  assert.strictEqual(sendCalls.length, 2);

  // Drop to 0 then back to 5: still no new sends because no Active Email alerts remain
  await api('/api/products/1/stock', { method: 'PATCH', body: { stock: 0 } });
  const res3 = await api('/api/products/1/stock', { method: 'PATCH', body: { stock: 5 } });
  assert.strictEqual(res3.status, 200);
  assert.strictEqual(sendCalls.length, 2);
});

test('13. Automatic notify failure on 0 -> 5 keeps Active Email alerts Active', async () => {
  const secondEmail = wrapAlert({
    _id: new mongoose.Types.ObjectId('660000000000000000000005'),
    product: productsStore[0]._id,
    productId: 1,
    productName: 'Oxford Casual Shirt',
    size: 'S',
    color: 'Black',
    channel: 'Email',
    contact: 'bob@example.com',
    status: 'Active',
  });
  alertsStore.push(secondEmail);
  sendMode = 'fail';

  const res = await api('/api/products/1/stock', { method: 'PATCH', body: { stock: 5 } });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(alertsStore[0].status, 'Active');
  assert.strictEqual(alertsStore[0].notifiedAt, undefined);
  assert.strictEqual(secondEmail.status, 'Active');
  assert.strictEqual(secondEmail.notifiedAt, undefined);
});

test('14. Automatic notify without SMTP on 0 -> 5 sends nothing and keeps alerts Active', async () => {
  delete process.env.SMTP_HOST;
  const res = await api('/api/products/1/stock', { method: 'PATCH', body: { stock: 5 } });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(sendCalls.length, 0);
  assert.strictEqual(alertsStore[0].status, 'Active');
  assert.strictEqual(alertsStore[0].notifiedAt, undefined);
});

test('15. Concurrent notify for the same alert rejects second request with 409', async () => {
  sendMode = 'slow';
  const id = '660000000000000000000001';

  const firstPromise = api(`/api/restocks/${id}/notify`, { method: 'POST' });
  await new Promise((r) => setTimeout(r, 30));
  const secondRes = await api(`/api/restocks/${id}/notify`, { method: 'POST' });
  assert.strictEqual(secondRes.status, 409);

  if (slowRelease) slowRelease();
  const firstRes = await firstPromise;
  assert.strictEqual(firstRes.status, 200);
  assert.strictEqual(firstRes.data.status, 'Notified');
  assert.strictEqual(sendCalls.length, 1);
});
