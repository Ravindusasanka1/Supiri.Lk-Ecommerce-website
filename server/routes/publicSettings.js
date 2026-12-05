// Public storefront settings: only the values the browser needs to show prices correctly.
// The full Settings document (admin email, maintenance mode, etc.) stays behind requireAdmin.
const express = require('express');
const Settings = require('../models/Settings');
const { FREE_DELIVERY_FROM } = require('../utils/checkout');
const { toPublicError, logServerError } = require('../utils/errors');
const { toLegacyPromoBar } = require('../utils/serializers');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const settings = await Settings.getSingleton();
    return res.status(200).json({
      deliveryFee: settings.deliveryFee,
      freeDeliveryFrom: FREE_DELIVERY_FROM,
      promoBar: toLegacyPromoBar(settings.promoBar),
    });
  } catch (err) {
    logServerError('GET /api/settings/public', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

module.exports = router;
