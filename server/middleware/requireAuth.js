// Verifies a Firebase ID token for any signed-in user (EER-92).
// requireAdmin adds the admin-claim check on top of this.
const { auth } = require('../firebase');

function readBearerToken(req) {
  const header = req.headers.authorization || '';
  const parts = header.split(' ');
  if (parts.length !== 2) return null;
  if (parts[0].toLowerCase() !== 'bearer') return null;
  const token = parts[1].trim();
  return token || null;
}

async function requireAuth(req, res, next) {
  const token = readBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  let decoded;
  try {
    decoded = await auth.verifyIdToken(token);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  req.user = {
    uid: decoded.uid,
    name: decoded.name || null,
    email: decoded.email || null,
    emailVerified: decoded.email_verified === true,
    admin: decoded.admin === true,
  };
  return next();
}

module.exports = requireAuth;

