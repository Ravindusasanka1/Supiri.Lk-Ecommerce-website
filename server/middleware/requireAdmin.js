// Rejects any request without a valid Firebase ID token carrying admin === true (EER-62).
const { auth } = require('../firebase');

function readBearerToken(req) {
  const header = req.headers.authorization || '';
  const parts = header.split(' ');
  if (parts.length !== 2) return null;
  if (parts[0].toLowerCase() !== 'bearer') return null;
  const token = parts[1].trim();
  return token || null;
}

async function requireAdmin(req, res, next) {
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

  if (decoded.admin !== true) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  req.user = { uid: decoded.uid, email: decoded.email };
  return next();
}

module.exports = requireAdmin;

