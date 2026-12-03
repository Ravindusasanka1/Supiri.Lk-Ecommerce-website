/**
 * Tests for My Account & Saved Addresses API (EER-104 & EER-106).
 * Run from server/: npm run test:account
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const mongoose = require('mongoose');

// Fake ../firebase before anything loads requireAuth.
const TOKENS = {
  unverified: { uid: 'u-unv', name: 'New User', email: 'unverified@example.com', email_verified: false },
  verifiedNew: { uid: 'u-new', name: 'Kamal Perera', email: 'kamal.new@example.com', email_verified: true },
  userA: { uid: 'u-a', name: 'Alice Silva', email: 'alice@example.com', email_verified: true },
  userB: { uid: 'u-b', name: 'Bob Fernando', email: 'bob@example.com', email_verified: true },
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

const Customer = require('../models/Customer');
const requireAuth = require('../middleware/requireAuth');
const meRouter = require('../routes/me');

let server;
let base;
let store;
let createCalls;

function wrapCustomerDoc(data) {
  return {
    ...data,
    save: async function () {
      return this;
    },
  };
}

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/customers/me', requireAuth, meRouter);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server && server.close());

beforeEach(() => {
  createCalls = 0;
  const addrA1 = {
    _id: new mongoose.Types.ObjectId('650000000000000000000001'),
    label: 'Home',
    line1: 'No. 10, Galle Road',
    line2: '',
    city: 'Colombo 03',
    district: 'Colombo',
    postalCode: '00300',
    phone: '+94771234567',
    isDefault: true,
  };
  const addrB1 = {
    _id: new mongoose.Types.ObjectId('650000000000000000000002'),
    label: 'Office',
    line1: 'No. 22, Peradeniya Road',
    line2: '',
    city: 'Kandy',
    district: 'Kandy',
    postalCode: '20000',
    phone: '+94712223344',
    isDefault: true,
  };

  store = [
    wrapCustomerDoc({
      _id: new mongoose.Types.ObjectId('640000000000000000000001'),
      legacyId: 10,
      firebaseUid: 'u-a',
      name: 'Alice Silva',
      email: 'alice@example.com',
      phone: '+94771234567',
      status: 'Active',
      totalSpent: 15000,
      createdAt: new Date('2026-01-15T00:00:00.000Z'),
      addresses: [addrA1],
    }),
    wrapCustomerDoc({
      _id: new mongoose.Types.ObjectId('640000000000000000000002'),
      legacyId: 11,
      firebaseUid: 'u-b',
      name: 'Bob Fernando',
      email: 'bob@example.com',
      phone: '+94712223344',
      status: 'Active',
      totalSpent: 8000,
      createdAt: new Date('2026-02-01T00:00:00.000Z'),
      addresses: [addrB1],
    }),
  ];

  Customer.findOne = async (query) => {
    const clauses = query && Array.isArray(query.$or) ? query.$or : [query];
    return (
      store.find((c) =>
        clauses.some((clause) => {
          if (clause.firebaseUid && c.firebaseUid === clause.firebaseUid) return true;
          if (clause.email && c.email === clause.email) return true;
          return false;
        })
      ) || null
    );
  };

  Customer.create = async (payload) => {
    createCalls += 1;
    const doc = wrapCustomerDoc({
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date('2026-03-01T00:00:00.000Z'),
      phone: '',
      addresses: [],
      ...payload,
    });
    store.push(doc);
    return doc;
  };
});

async function req(path, { method = 'GET', token = null, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + '/api/customers/me' + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

test('no token returns 401', async () => {
  const res = await req('');
  assert.strictEqual(res.status, 401);
});

test('unverified user with no record gets token-derived profile and never creates Customer', async () => {
  const res = await req('', { token: 'unverified' });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(createCalls, 0);
  assert.strictEqual(res.data.email, 'unverified@example.com');
  assert.strictEqual(res.data.emailVerified, false);
  assert.deepStrictEqual(res.data.addresses, []);

  const patchRes = await req('', { method: 'PATCH', token: 'unverified', body: { name: 'Hack' } });
  assert.strictEqual(patchRes.status, 403);
  assert.strictEqual(createCalls, 0);
});

test('verified user with no record is auto-created once', async () => {
  const first = await req('', { token: 'verifiedNew' });
  assert.strictEqual(first.status, 200);
  assert.strictEqual(createCalls, 1);
  assert.strictEqual(first.data.name, 'Kamal Perera');
  assert.strictEqual(first.data.email, 'kamal.new@example.com');
  assert.strictEqual(first.data.emailVerified, true);

  const second = await req('', { token: 'verifiedNew' });
  assert.strictEqual(second.status, 200);
  assert.strictEqual(createCalls, 1);
});

test('GET returns only signed-in user addresses and omits internal customer fields', async () => {
  const res = await req('', { token: 'userA' });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.data.addresses.length, 1);
  assert.strictEqual(res.data.addresses[0].label, 'Home');
  assert.strictEqual(res.data._id, undefined);
  assert.strictEqual(res.data.firebaseUid, undefined);
  assert.strictEqual(res.data.legacyId, undefined);
  assert.strictEqual(res.data.status, undefined);
  assert.strictEqual(res.data.totalSpent, undefined);
});

test('PATCH / updates name and normalises Sri Lankan phone', async () => {
  const res = await req('', {
    method: 'PATCH',
    token: 'userA',
    body: { name: 'Alice Perera', phone: '077 999 8888' },
  });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.data.name, 'Alice Perera');
  assert.strictEqual(res.data.phone, '+94779998888');
});

test('creating addresses sets first as default and second as non-default', async () => {
  const first = await req('/addresses', {
    method: 'POST',
    token: 'verifiedNew',
    body: { label: 'Home', line1: 'No. 5, Temple Road', city: 'Kandy', district: 'Kandy', postalCode: '20000', phone: '077 111 2222' },
  });
  assert.strictEqual(first.status, 201);
  assert.strictEqual(first.data.isDefault, true);
  assert.strictEqual(first.data.phone, '+94771112222');

  const second = await req('/addresses', {
    method: 'POST',
    token: 'verifiedNew',
    body: { label: 'Work', line1: 'No. 88, Union Place', city: 'Colombo 02', district: 'Colombo', postalCode: '00200' },
  });
  assert.strictEqual(second.status, 201);
  assert.strictEqual(second.data.isDefault, false);
});

test('setting default clears previous default and deleting default promotes another address', async () => {
  const second = await req('/addresses', {
    method: 'POST',
    token: 'userA',
    body: { label: 'Office', line1: 'No. 99, Duplication Road', city: 'Colombo 04', district: 'Colombo', postalCode: '00400' },
  });
  assert.strictEqual(second.status, 201);
  assert.strictEqual(second.data.isDefault, false);

  const setDef = await req('/addresses/' + second.data.id + '/default', { method: 'PATCH', token: 'userA' });
  assert.strictEqual(setDef.status, 200);
  assert.strictEqual(setDef.data.isDefault, true);

  let profile = await req('', { token: 'userA' });
  assert.strictEqual(profile.data.addresses.filter((a) => a.isDefault).length, 1);
  assert.strictEqual(profile.data.addresses.find((a) => a.id === second.data.id).isDefault, true);

  const del = await req('/addresses/' + second.data.id, { method: 'DELETE', token: 'userA' });
  assert.strictEqual(del.status, 200);
  assert.deepStrictEqual(del.data, { ok: true });

  profile = await req('', { token: 'userA' });
  assert.strictEqual(profile.data.addresses.length, 1);
  assert.strictEqual(profile.data.addresses[0].isDefault, true);
});

test('PUT and DELETE on another customer address id return 404', async () => {
  const bobAddressId = '650000000000000000000002';
  const putRes = await req('/addresses/' + bobAddressId, {
    method: 'PUT',
    token: 'userA',
    body: { line1: 'Hijacked Road', city: 'Colombo' },
  });
  assert.strictEqual(putRes.status, 404);

  const delRes = await req('/addresses/' + bobAddressId, { method: 'DELETE', token: 'userA' });
  assert.strictEqual(delRes.status, 404);
});

test('invalid phone, postal code, and district return 400 with friendly message', async () => {
  const badPhone = await req('/addresses', {
    method: 'POST',
    token: 'userA',
    body: { line1: 'No. 1, Main St', city: 'Colombo', phone: '12345' },
  });
  assert.strictEqual(badPhone.status, 400);
  assert.match(badPhone.data.error, /Sri Lankan phone/i);

  const badPostal = await req('/addresses', {
    method: 'POST',
    token: 'userA',
    body: { line1: 'No. 1, Main St', city: 'Colombo', postalCode: '123' },
  });
  assert.strictEqual(badPostal.status, 400);
  assert.match(badPostal.data.error, /5 digits/i);

  const badDistrict = await req('/addresses', {
    method: 'POST',
    token: 'userA',
    body: { line1: 'No. 1, Main St', city: 'Colombo', district: 'Narnia' },
  });
  assert.strictEqual(badDistrict.status, 400);
  assert.match(badDistrict.data.error, /district/i);
});
