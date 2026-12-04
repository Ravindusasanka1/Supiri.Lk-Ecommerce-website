// First-admin and last-admin rules, with Firebase faked.
const { test } = require('node:test');
const assert = require('node:assert');
const { listAdmins, ensureFirstAdmin, removeAdmin } = require('../services/admins');

// A tiny stand-in for Firebase Auth. It returns one user per page, to exercise paging.
function fakeAuth(users) {
  return {
    users,
    listUsers: async (_max, token) => {
      const i = Number(token || 0);
      return { users: users.slice(i, i + 1), pageToken: i + 1 < users.length ? String(i + 1) : undefined };
    },
    getUserByEmail: async (email) => {
      const user = users.find((u) => u.email === email);
      if (!user) throw Object.assign(new Error('missing'), { code: 'auth/user-not-found' });
      return user;
    },
    setCustomUserClaims: async (uid, claims) => { users.find((u) => u.uid === uid).customClaims = claims; },
    revokeRefreshTokens: async () => {},
  };
}
const person = (uid, extra = {}) => ({ uid, email: `${uid}@example.test`, emailVerified: true, ...extra });
const admin = (uid, extra = {}) => person(uid, { customClaims: { admin: true }, ...extra });
const quiet = () => {};

test('creates the first admin from a verified account only', async () => {
  const auth = fakeAuth([person('customer'), person('owner')]);
  assert.strictEqual(await ensureFirstAdmin(auth, ' owner@example.test ', quiet), 'created');
  assert.deepStrictEqual((await listAdmins(auth)).map((u) => u.uid), ['owner']);
});

test('does nothing once any admin exists, even on a later page', async () => {
  const auth = fakeAuth([person('customer'), person('owner'), admin('boss')]);
  assert.strictEqual(await ensureFirstAdmin(auth, 'owner@example.test', quiet), 'exists');
  assert.strictEqual(auth.users[1].customClaims, undefined);
});

test('creates nobody for a missing, unknown, unverified or disabled account', async () => {
  const auth = fakeAuth([person('new', { emailVerified: false }), person('off', { disabled: true })]);
  assert.strictEqual(await ensureFirstAdmin(auth, '', quiet), 'no-email');
  assert.strictEqual(await ensureFirstAdmin(auth, 'ghost@example.test', quiet), 'not-registered');
  assert.strictEqual(await ensureFirstAdmin(auth, 'new@example.test', quiet), 'unverified');
  assert.strictEqual(await ensureFirstAdmin(auth, 'off@example.test', quiet), 'disabled');
  assert.strictEqual((await listAdmins(auth)).length, 0);
});

test('the last admin cannot be removed, but one of two can', async () => {
  const auth = fakeAuth([admin('a'), admin('b'), admin('gone', { disabled: true })]);
  await removeAdmin(auth, 'a@example.test');
  await assert.rejects(removeAdmin(auth, 'b@example.test'), /last admin/);
  await removeAdmin(auth, 'gone@example.test'); // a disabled account is not the last working admin
  assert.deepStrictEqual((await listAdmins(auth)).map((u) => u.uid), ['b']);
});
