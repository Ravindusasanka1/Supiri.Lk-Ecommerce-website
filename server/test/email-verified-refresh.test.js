/**
 * Tests for the account page email-verification refresh (fix/verify-email-refresh).
 * After clicking the Firebase verification link, Firebase marks the account
 * verified server-side, but the already signed-in session keeps its stale
 * cached user + ID token. loadAccount must reload the user and force-refresh
 * the token before fetching the profile, or the page stays "pending".
 * Run from server/: node --test test/email-verified-refresh.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ACCOUNT_PATH = path.join(__dirname, '..', '..', 'js', 'account.js');
const accountSource = fs.readFileSync(ACCOUNT_PATH, 'utf8');

function loadHelper() {
  const start = accountSource.indexOf('async function refreshVerificationState');
  const end = accountSource.indexOf('window.refreshVerificationState');
  assert.ok(start !== -1 && end > start, 'refreshVerificationState helper must exist in js/account.js');
  const slice = accountSource.slice(start, end);
  const sandbox = {};
  vm.runInNewContext(slice + '\nthis.__helper = refreshVerificationState;', sandbox);
  return sandbox.__helper;
}

const refreshVerificationState = loadHelper();

test('reloads the user and force-refreshes the token, returning the new flag', async () => {
  const calls = [];
  const user = {
    emailVerified: false,
    reload: async () => { calls.push('reload'); user.emailVerified = true; },
    getIdToken: async (force) => { calls.push('getIdToken:' + force); return 'fresh-token'; },
  };

  const result = await refreshVerificationState(user);

  assert.strictEqual(result, true);
  assert.deepStrictEqual(calls, ['reload', 'getIdToken:true']);
});

test('force-refreshes the token even when the cached user already looks verified', async () => {
  const calls = [];
  const user = {
    emailVerified: true,
    reload: async () => { calls.push('reload'); },
    getIdToken: async (force) => { calls.push('getIdToken:' + force); return 'fresh-token'; },
  };

  const result = await refreshVerificationState(user);

  assert.strictEqual(result, true);
  assert.deepStrictEqual(calls, ['reload', 'getIdToken:true']);
});

test('a failing reload never throws and still attempts the token refresh', async () => {
  const calls = [];
  const user = {
    emailVerified: false,
    reload: async () => { calls.push('reload'); throw new Error('network down'); },
    getIdToken: async (force) => { calls.push('getIdToken:' + force); return 'token'; },
  };

  const result = await refreshVerificationState(user);

  assert.strictEqual(result, false);
  assert.deepStrictEqual(calls, ['reload', 'getIdToken:true']);
});

test('null user and missing methods are handled without throwing', async () => {
  assert.strictEqual(await refreshVerificationState(null), false);
  assert.strictEqual(await refreshVerificationState(undefined), false);
  assert.strictEqual(await refreshVerificationState({ emailVerified: true }), true);
  assert.strictEqual(await refreshVerificationState({}), false);
});

test('loadAccount refreshes verification before fetching the profile', () => {
  const refreshAt = accountSource.indexOf('await refreshVerificationState(currentUser);');
  const fetchAt = accountSource.indexOf("const profile = await meFetch('');");
  assert.ok(refreshAt !== -1, 'loadAccount must call refreshVerificationState');
  assert.ok(fetchAt !== -1, 'loadAccount must fetch the profile');
  assert.ok(refreshAt < fetchAt, 'refresh must happen before the profile fetch');
});
