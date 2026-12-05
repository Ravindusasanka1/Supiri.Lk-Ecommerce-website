/**
 * GET /api/payments - list of Stripe card payments and Cash on Delivery orders for the admin Payments page.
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
    const noStripeSession = {
      $or: [{ stripeSessionId: { $exists: false } }, { stripeSessionId: null }, { stripeSessionId: '' }],
    };
    const noStripeIntent = {
      $or: [{ stripePaymentIntentId: { $exists: false } }, { stripePaymentIntentId: null }, { stripePaymentIntentId: '' }],
    };
    // Include orders with a non-empty Stripe ref plus COD orders that have no Stripe refs.
    const filter = {
      $or: [
        { stripeSessionId: { $exists: true, $nin: [null, ''] } },
        { stripePaymentIntentId: { $exists: true, $nin: [null, ''] } },
        {
          $and: [
            { paymentMethod: 'Cash on Delivery' },
            noStripeSession,
            noStripeIntent,
          ],
        },
      ],
    };
    if (Order.STATUSES.includes(req.query.status)) filter.status = req.query.status;
    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .select('orderRef customerName customerEmail customerPhone shippingAddress items totalAmount paymentMethod status paidAt createdAt stripePaymentIntentId paymentIssue')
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
