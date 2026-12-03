/**
 * GET /api/payments - list of Stripe card payments for the admin Payments page.
 *
 * SECURITY: mounted behind requireAdmin in server.js, so only a signed-in Firebase
 * admin can see customer payment details. Optional ?status=Paid filters the list.
 */
const express = require('express');
const Order = require('../models/Order');
const { toPublicError, logServerError } = require('../utils/errors');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    // Only orders paid through Stripe: hosted checkout orders have a session id,
    // embedded-form (PaymentIntent) orders have an intent id from the start.
    const filter = { $or: [{ stripeSessionId: { $exists: true } }, { stripePaymentIntentId: { $exists: true } }] };
    if (Order.STATUSES.includes(req.query.status)) filter.status = req.query.status;
    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .select('orderRef customerName customerEmail customerPhone shippingAddress items totalAmount status paidAt createdAt stripePaymentIntentId paymentIssue')
      .lean();
    // Tell the browser not to cache payment data on disk.
    res.set('Cache-Control', 'no-store');
    return res.status(200).json(orders);
  } catch (err) {
    logServerError('GET /api/payments', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

module.exports = router;
