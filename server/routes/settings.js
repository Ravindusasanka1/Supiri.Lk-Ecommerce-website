// TODO(EER-62): verify Firebase ID token before exposing this route to the admin UI
const express = require('express');
const Settings = require('../models/Settings');
const { toLegacySettings } = require('../utils/serializers');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const settings = await Settings.getSingleton();
    return res.status(200).json(toLegacySettings(settings));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/', async (req, res) => {
  try {
    const settings = await Settings.getSingleton();
    const body = req.body || {};

    if (Object.prototype.hasOwnProperty.call(body, 'storeName')) {
      settings.storeName = body.storeName;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'adminEmail')) {
      settings.adminEmail = body.adminEmail;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'deliveryFee')) {
      const fee = Number(body.deliveryFee);
      if (body.deliveryFee === '' || body.deliveryFee === null || Number.isNaN(fee)) {
        return res.status(400).json({ error: 'deliveryFee must be a number' });
      }
      settings.deliveryFee = fee;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'threshold')) {
      const threshold = Number(body.threshold);
      if (body.threshold === '' || body.threshold === null || Number.isNaN(threshold)) {
        return res.status(400).json({ error: 'threshold must be a number' });
      }
      settings.threshold = threshold;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'emailAlerts')) {
      settings.emailAlerts = Boolean(body.emailAlerts);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'maintenance')) {
      settings.maintenance = Boolean(body.maintenance);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'guestCheckout')) {
      settings.guestCheckout = Boolean(body.guestCheckout);
    }

    await settings.save();
    return res.status(200).json(toLegacySettings(settings));
  } catch (err) {
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors)
        .map((e) => e.message)
        .join(', ');
      return res.status(400).json({ error: message });
    }
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;

