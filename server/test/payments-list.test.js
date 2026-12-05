/**
 * Tests for GET /api/payments (Stripe payments + Cash on Delivery orders).
 * Run from server/: npm run test:payments
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');

// Fake ../firebase before anything loads requireAdmin.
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

const Order = require('../models/Order');
const requireAdmin = require('../middleware/requireAdmin');
const paymentsRouter = require('../routes/payments');

// Minimal MongoDB query matcher supporting $or, $and, $exists, $in, $nin, and null/equality.
function matchesCondition(docValue, hasProp, cond) {
  if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
    if ('$exists' in cond) {
      if (Boolean(cond.$exists) !== hasProp) return false;
    }
    if ('$in' in cond) {
      if (!cond.$in.some((v) => (v === null ? !hasProp || docValue === null : docValue === v))) {
        return false;
      }
    }
    if ('$nin' in cond) {
      if (cond.$nin.some((v) => (v === null ? !hasProp || docValue === null : docValue === v))) {
        return false;
      }
    }
    return true;
  }
  if (cond === null) return !hasProp || docValue === null;
  return hasProp && docValue === cond;
}

function matchesFilter(doc, filter) {
  if (!filter || typeof filter !== 'object') return true;
  for (const [key, val] of Object.entries(filter)) {
    if (key === '$or') {
      if (!val.some((branch) => matchesFilter(doc, branch))) return false;
    } else if (key === '$and') {
      if (!val.every((branch) => matchesFilter(doc, branch))) return false;
    } else {
      const hasProp = Object.prototype.hasOwnProperty.call(doc, key) && doc[key] !== undefined;
      if (!matchesCondition(doc[key], hasProp, val)) return false;
    }
  }
  return true;
}

function applyProjection(doc, selectStr) {
  if (!selectStr) return { ...doc };
  const fields = String(selectStr).trim().split(/\s+/).filter(Boolean);
  const out = { _id: doc._id };
  for (const f of fields) {
    if (Object.prototype.hasOwnProperty.call(doc, f) && doc[f] !== undefined) {
      out[f] = doc[f];
    }
  }
  return out;
}

let server;
let base;
let ordersStore;
let lastQuery;

before(async () => {
  Order.find = (filter) => {
    const state = { filter, sortArg: null, limitArg: null, selectArg: null };
    lastQuery = state;
    const chain = {
      sort(arg) {
        state.sortArg = arg;
        return chain;
      },
      limit(n) {
        state.limitArg = n;
        return chain;
      },
      select(str) {
        state.selectArg = str;
        return chain;
      },
      async lean() {
        let rows = ordersStore.filter((d) => matchesFilter(d, state.filter));
        if (state.sortArg && state.sortArg.createdAt === -1) {
          rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        }
        if (typeof state.limitArg === 'number') {
          rows = rows.slice(0, state.limitArg);
        }
        return rows.map((d) => applyProjection(d, state.selectArg));
      },
    };
    return chain;
  };

  const app = express();
  app.use('/api/payments', requireAdmin, paymentsRouter);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server && server.close());

beforeEach(() => {
  lastQuery = null;
  ordersStore = [
    {
      _id: 'o1',
      orderRef: 'SUP-CARD-SESSION',
      customerName: 'Hosted Card',
      customerEmail: 'hosted@example.com',
      customerPhone: '+94771111111',
      shippingAddress: { line1: '1 Galle Rd', city: 'Colombo' },
      items: [{ name: 'Shirt', size: 'M', color: 'White', qty: 1 }],
      totalAmount: 4990,
      paymentMethod: 'Card',
      status: 'Paid',
      paidAt: new Date('2026-10-08T10:00:00.000Z'),
      createdAt: new Date('2026-10-08T09:55:00.000Z'),
      stripeSessionId: 'cs_test_only',
    },
    {
      _id: 'o2',
      orderRef: 'SUP-CARD-INTENT',
      customerName: 'Intent Card',
      customerEmail: 'intent@example.com',
      customerPhone: '+94772222222',
      shippingAddress: { line1: '2 Kandy Rd', city: 'Kandy' },
      items: [{ name: 'Polo', size: 'L', color: 'Black', qty: 1 }],
      totalAmount: 3490,
      paymentMethod: 'Card',
      status: 'Paid',
      paidAt: new Date('2026-10-07T10:00:00.000Z'),
      createdAt: new Date('2026-10-07T09:55:00.000Z'),
      stripePaymentIntentId: 'pi_test_only',
    },
    {
      _id: 'o3',
      orderRef: 'SUP-COD-ABSENT',
      customerName: 'COD Absent',
      customerEmail: 'cod1@example.com',
      customerPhone: '+94773333333',
      shippingAddress: { line1: '3 Main St', city: 'Galle' },
      items: [{ name: 'Chino', size: '32', color: 'Cream', qty: 1 }],
      totalAmount: 5840,
      paymentMethod: 'Cash on Delivery',
      status: 'Pending',
      createdAt: new Date('2026-10-06T09:55:00.000Z'),
    },
    {
      _id: 'o4',
      orderRef: 'SUP-COD-NULL-EMPTY',
      customerName: 'COD Null Empty',
      customerEmail: 'cod2@example.com',
      customerPhone: '+94774444444',
      shippingAddress: { line1: '4 Sea St', city: 'Negombo' },
      items: [{ name: 'Tee', size: 'M', color: 'White', qty: 1 }],
      totalAmount: 2840,
      paymentMethod: 'Cash on Delivery',
      status: 'Paid',
      createdAt: new Date('2026-10-05T09:55:00.000Z'),
      stripeSessionId: null,
      stripePaymentIntentId: '',
    },
    {
      _id: 'o5',
      orderRef: 'SUP-CARD-NOREF',
      customerName: 'Card No Ref',
      totalAmount: 5000,
      paymentMethod: 'Card',
      status: 'Pending',
      createdAt: new Date('2026-10-04T09:55:00.000Z'),
    },
    {
      _id: 'o6',
      orderRef: 'SUP-BANK-NOREF',
      customerName: 'Bank No Ref',
      totalAmount: 5000,
      paymentMethod: 'Bank Transfer',
      status: 'Pending',
      createdAt: new Date('2026-10-03T09:55:00.000Z'),
    },
    {
      _id: 'o7',
      orderRef: 'SUP-MISSING-METHOD',
      customerName: 'Legacy Seed',
      totalAmount: 5000,
      status: 'Pending',
      createdAt: new Date('2026-10-02T09:55:00.000Z'),
    },
    {
      _id: 'o8',
      orderRef: 'SUP-COD-WITH-REF',
      customerName: 'COD With Stripe',
      totalAmount: 4990,
      paymentMethod: 'Cash on Delivery',
      status: 'Pending',
      createdAt: new Date('2026-10-01T09:55:00.000Z'),
      stripePaymentIntentId: 'pi_test_cod_ref',
    },
  ];
});

async function getPayments(query = '', token = 'admin') {
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  const res = await fetch(base + '/api/payments' + query, { headers });
  const data = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, data };
}

test('includes Stripe-ref orders and COD-no-Stripe-ref orders while excluding non-COD no-ref orders', async () => {
  const res = await getPayments();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.headers.get('cache-control'), 'no-store');

  const refs = res.data.map((o) => o.orderRef);
  assert.deepStrictEqual(refs, [
    'SUP-CARD-SESSION',
    'SUP-CARD-INTENT',
    'SUP-COD-ABSENT',
    'SUP-COD-NULL-EMPTY',
    'SUP-COD-WITH-REF',
  ]);

  const intentRow = res.data.find((o) => o.orderRef === 'SUP-CARD-INTENT');
  assert.strictEqual(intentRow.paymentMethod, 'Card');
  assert.ok(intentRow.paidAt);

  const sessionRow = res.data.find((o) => o.orderRef === 'SUP-CARD-SESSION');
  assert.strictEqual(sessionRow.stripeSessionId, undefined);
});

test('records sort { createdAt: -1 }, limit 200, and paymentMethod in select projection', async () => {
  await getPayments();
  assert.deepStrictEqual(lastQuery.sortArg, { createdAt: -1 });
  assert.strictEqual(lastQuery.limitArg, 200);
  assert.ok(lastQuery.selectArg.split(/\s+/).includes('paymentMethod'));
  assert.strictEqual(lastQuery.selectArg.split(/\s+/).includes('stripeSessionId'), false);
});

test('status filter applies across Stripe and COD rows and ignores bogus status', async () => {
  const paidRes = await getPayments('?status=Paid');
  assert.strictEqual(paidRes.status, 200);
  assert.deepStrictEqual(
    paidRes.data.map((o) => o.orderRef),
    ['SUP-CARD-SESSION', 'SUP-CARD-INTENT', 'SUP-COD-NULL-EMPTY']
  );

  const pendingRes = await getPayments('?status=Pending');
  assert.strictEqual(pendingRes.status, 200);
  assert.deepStrictEqual(
    pendingRes.data.map((o) => o.orderRef),
    ['SUP-COD-ABSENT', 'SUP-COD-WITH-REF']
  );

  const bogusRes = await getPayments('?status=Bogus');
  assert.strictEqual(bogusRes.status, 200);
  assert.strictEqual(bogusRes.data.length, 5);
});

test('enforces admin auth: 401 without token, 403 non-admin, 200 admin', async () => {
  const anon = await getPayments('', null);
  assert.strictEqual(anon.status, 401);
  assert.strictEqual(Array.isArray(anon.data), false);

  const customer = await getPayments('', 'user');
  assert.strictEqual(customer.status, 403);
  assert.strictEqual(Array.isArray(customer.data), false);

  const admin = await getPayments('', 'admin');
  assert.strictEqual(admin.status, 200);
  assert.strictEqual(Array.isArray(admin.data), true);
});
