// Rules about who is an admin: the first admin, and never losing the last one.
// `auth` is passed in so these rules can be tested without Firebase.
const setAdmin = require('../scripts/set-admin');

/** Every admin who can still sign in. Firebase returns users in pages, so we read all of them. */
async function listAdmins(auth) {
  const admins = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    admins.push(...page.users.filter((u) => u.customClaims?.admin === true && !u.disabled));
    pageToken = page.pageToken;
  } while (pageToken);
  return admins;
}

/**
 * Runs when the server starts. If the shop has no admin, the account named by FIRST_ADMIN_EMAIL
 * (in server/.env) becomes one. There is no web address for this, so a visitor cannot trigger it.
 * The email must be verified, which proves the account belongs to whoever owns that inbox.
 */
async function ensureFirstAdmin(auth, email, log = console.log) {
  if ((await listAdmins(auth)).length) return 'exists';

  const address = String(email || '').trim();
  if (!address) {
    log('No admin yet. Set FIRST_ADMIN_EMAIL in server/.env and restart the server.');
    return 'no-email';
  }
  let user;
  try {
    user = await auth.getUserByEmail(address);
  } catch (err) {
    if (err.code !== 'auth/user-not-found') throw err;
    log(`No admin yet. Register ${address} on the website, verify the email, then restart the server.`);
    return 'not-registered';
  }
  if (!user.emailVerified) {
    log(`No admin yet. Verify the email sent to ${address}, then restart the server.`);
    return 'unverified';
  }
  if (user.disabled) {
    log(`No admin yet. The account ${address} is disabled in Firebase.`);
    return 'disabled';
  }
  await setAdmin(auth, address);
  log(`First admin created: ${address}. Log out and log in again to use the admin panel.`);
  return 'created';
}

/** Removes admin access, but never from the only admin left. */
async function removeAdmin(auth, email) {
  const admins = await listAdmins(auth);
  const target = await auth.getUserByEmail(email);
  if (admins.length === 1 && admins[0].uid === target.uid) {
    throw new Error('You cannot remove the last admin. Add another admin first.');
  }
  await setAdmin(auth, email, { remove: true });
}

module.exports = { listAdmins, ensureFirstAdmin, removeAdmin };
