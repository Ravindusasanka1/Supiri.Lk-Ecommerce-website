// GET /api/payments - admin-only list of Stripe card payments (mounted behind requireAdmin).
const express = require('express');
const Order = require('../models/Order');
const { toPublicError, logServerError } = require('../utils/errors');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const filter = { stripeSessionId: { $exists: true } };
    if (Order.STATUSES.includes(req.query.status)) filter.status = req.query.status;
    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .select('orderRef customerName customerEmail customerPhone shippingAddress items totalAmount status paidAt createdAt stripePaymentIntentId paymentIssue')
      .lean();
    res.set('Cache-Control', 'no-store');
    return res.status(200).json(orders);
  } catch (err) {
    logServerError('GET /api/payments', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

module.exports = router;
