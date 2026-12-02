const express = require('express');
const Settings = require('../models/Settings');
const { toLegacySettings } = require('../utils/serializers');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const settings = await Settings.getSingleton();
    return res.status(200).json(toLegacySettings(settings));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/', validate({ body: schemas.updateSettings }), async (req, res) => {
  try {
    const settings = await Settings.getSingleton();
    const body = req.body;

    if (Object.prototype.hasOwnProperty.call(body, 'storeName')) {
      settings.storeName = body.storeName;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'adminEmail')) {
      settings.adminEmail = body.adminEmail;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'deliveryFee')) {
      settings.deliveryFee = body.deliveryFee;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'threshold')) {
      settings.threshold = body.threshold;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'emailAlerts')) {
      settings.emailAlerts = body.emailAlerts;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'maintenance')) {
      settings.maintenance = body.maintenance;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'guestCheckout')) {
      settings.guestCheckout = body.guestCheckout;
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

