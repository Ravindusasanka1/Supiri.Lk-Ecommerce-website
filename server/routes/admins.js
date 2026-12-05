// Admin user management (EER-86). Protected: only admins can manage admins.
const express = require('express');
const router = express.Router();
const firebase = require('../firebase');
const setAdmin = require('../scripts/set-admin');
const { listAdmins, removeAdmin } = require('../services/admins');

// Get all admins (EER-86: protected route).
router.get('/', async (req, res) => {
  try {
    const admins = (await listAdmins(firebase.auth))
      .map(u => ({ email: u.email, uid: u.uid, emailVerified: u.emailVerified }));
    res.json({ admins });
  } catch (err) {
    res.status(500).json({ error: 'Could not fetch admins' });
  }
});

// Add a new admin (EER-86: protected route).
router.post('/', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email required' });
  try {
    await setAdmin(firebase.auth, email);
    res.json({ ok: true, message: `${email} is now an admin` });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Remove admin (EER-86: protected route).
router.delete('/:email', async (req, res) => {
  const email = decodeURIComponent(req.params.email);
  try {
    await removeAdmin(firebase.auth, email);
    res.json({ ok: true, message: `Admin access removed from ${email}` });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
