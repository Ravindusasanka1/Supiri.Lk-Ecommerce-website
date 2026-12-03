// Rejects any request without a valid Firebase ID token carrying admin === true (EER-62).
const requireAuth = require('./requireAuth');

function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user.admin !== true) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    return next();
  });
}

module.exports = requireAdmin;
