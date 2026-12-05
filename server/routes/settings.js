const express = require('express');
const Settings = require('../models/Settings');
const { toLegacySettings } = require('../utils/serializers');
const { toPublicError, logServerError } = require('../utils/errors');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const settings = await Settings.getSingleton();
    return res.status(200).json(toLegacySettings(settings));
  } catch (err) {
    logServerError('GET /api/settings', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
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
    // Only the fields sent are changed; slides are replaced as a whole list.
    if (body.promoBar) {
      for (const key of ['enabled', 'backgroundColor', 'textColor', 'rotateSeconds', 'slides']) {
        if (body.promoBar[key] !== undefined) settings.set(`promoBar.${key}`, body.promoBar[key]);
      }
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
    logServerError('PUT /api/settings', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

module.exports = router;

