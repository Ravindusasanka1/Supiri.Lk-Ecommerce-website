// Gives or removes admin access (EER-97).
// An admin is a Firebase user whose token carries the custom claim admin === true.
// Only the server's service-account key can set claims, so shoppers can never make themselves admin.
//
// Run from server/:
//   node scripts/set-admin.js person@example.com
//   node scripts/set-admin.js person@example.com --remove
require('dotenv').config();

/**
 * auth is passed in so the rules can be tested without Firebase.
 * Anyone can now sign up with any email address, so an unverified account might not belong
 * to the person you mean. Use --allow-unverified only for an account you created yourself.
 */
async function setAdmin(auth, email, { remove = false, allowUnverified = false } = {}) {
  const user = await auth.getUserByEmail(email);
  if (!remove && !user.emailVerified && !allowUnverified) {
    throw new Error(
      `${email} has not verified this email address. Ask them to verify it, or add --allow-unverified ` +
      'if you created this account yourself in the Firebase console.'
    );
  }
  const claims = { ...(user.customClaims || {}) }; // keep any other claims
  if (remove) delete claims.admin;
  else claims.admin = true;
  await auth.setCustomUserClaims(user.uid, claims);
  if (remove) await auth.revokeRefreshTokens(user.uid);
  return user.uid;
}

if (require.main === module) {
  const [email, ...flags] = process.argv.slice(2);
  if (!email || email.startsWith('--')) {
    console.error('Usage: node scripts/set-admin.js <email> [--remove] [--allow-unverified]');
    process.exit(1);
  }
  const remove = flags.includes('--remove');
  setAdmin(require('../firebase').auth, email, { remove, allowUnverified: flags.includes('--allow-unverified') })
    .then(() => console.log(remove
      ? `Admin access removed from ${email}. A session that is already open can last up to 1 hour.`
      : `${email} is now an admin. They must log out and log in again.`))
    .catch((err) => { console.error(err.message); process.exitCode = 1; });
}

module.exports = setAdmin;
