/**
 * Tests for the Firebase auth rules (EER-97). Run from server/:  npm run test:auth
 * Firebase itself is replaced with a fake, so no service-account key or network is needed.
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');

// Fake ../firebase before anything loads it. Each "token" is just the name of a test user.
const TOKENS = {
  unverified: { uid: 'u1', email: 'victim@example.com', email_verified: false },
  verified: { uid: 'u2', email: 'Kamal@Example.com', email_verified: true },
  admin: { uid: 'u3', email: 'boss@example.com', email_verified: true, admin: true },
};
const firebasePath = require.resolve('../firebase');
require.cache[firebasePath] = {
  id: firebasePath, filename: firebasePath, loaded: true,
  exports: { auth: { verifyIdToken: async (t) => { if (!TOKENS[t]) throw new Error('bad'); return TOKENS[t]; } } },
};

const Customer = require('../models/Customer');
const requireAuth = require('../middleware/requireAuth');
const requireAdmin = require('../middleware/requireAdmin');
const meRouter = require('../routes/me');
const setAdmin = require('../scripts/set-admin');

let server;
let base;
let filter;
before(async () => {
  const app = express();
  app.use('/me', requireAuth, meRouter);
  app.get('/admin', requireAdmin, (req, res) => res.json({ ok: true }));
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server && server.close());
beforeEach(() => {
  filter = null;
  Customer.findOne = async (f) => { filter = f; return null; };
});

const get = (path, token) => fetch(base + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

test('an unverified email can never be used to find someone else\'s orders', async () => {
  await get('/me/orders', 'unverified');
  assert.deepStrictEqual(filter, { $or: [{ firebaseUid: 'u1' }] });
});

test('a verified email also matches the customer record (lower-cased)', async () => {
  await get('/me/orders', 'verified');
  assert.deepStrictEqual(filter, { $or: [{ firebaseUid: 'u2' }, { email: 'kamal@example.com' }] });
});

test('admin routes: no token 401, bad token 401, customer 403, admin 200', async () => {
  const statuses = [];
  for (const token of [null, 'forged', 'verified', 'admin']) statuses.push((await get('/admin', token)).status);
  assert.deepStrictEqual(statuses, [401, 401, 403, 200]);
});

test('set-admin refuses an unverified account, keeps other claims, and can remove admin', async () => {
  let claims;
  let revoked = false;
  const user = { uid: 'u9', emailVerified: false, customClaims: { other: 1 } };
  const auth = {
    getUserByEmail: async () => user,
    setCustomUserClaims: async (uid, c) => { claims = c; },
    revokeRefreshTokens: async () => { revoked = true; },
  };
  await assert.rejects(setAdmin(auth, 'a@b.com'), /not verified/);
  assert.strictEqual(claims, undefined);
  user.emailVerified = true;
  await setAdmin(auth, 'a@b.com');
  assert.deepStrictEqual(claims, { other: 1, admin: true });
  user.customClaims = claims;
  await setAdmin(auth, 'a@b.com', { remove: true });
  assert.deepStrictEqual(claims, { other: 1 });
  assert.strictEqual(revoked, true);
});
