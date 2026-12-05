const express = require('express');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { escapeRegex, readSearchTerm } = require('../utils/search');
const { toLegacyOrder } = require('../utils/serializers');
const { toPublicError, logServerError } = require('../utils/errors');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');
const { notifyOrderStatus } = require('../utils/notify');

const router = express.Router();
const orderIdOptions = { params: { status: 404, message: 'Order not found' } };

// Cancelled is only allowed from Pending or Paid; Delivered and Cancelled are terminal states.
function isTransitionAllowed(currentStatus, nextStatus) {
  if (currentStatus === 'Delivered' || currentStatus === 'Cancelled') {
    return false;
  }
  if (nextStatus === 'Cancelled') {
    return currentStatus === 'Pending' || currentStatus === 'Paid';
  }
  return true;
}

// Puts back the stock an order is holding when it is cancelled (EER-84).
// Called after the status changes, so the caller decides whether stock is held.
async function releaseStockOnCancel(order) {
  if (!Array.isArray(order.items)) return;
  for (const item of order.items) {
    await Product.updateOne({ legacyId: item.productId }, { $inc: { stock: item.qty } });
  }
}

router.get('/', validate({ query: schemas.searchQuery }), async (req, res) => {
  try {
    const term = readSearchTerm(req);
    if (!term) {
      const orders = await Order.find().sort({ createdAt: -1 });
      return res.status(200).json(orders.map(toLegacyOrder));
    }

    const rx = new RegExp(escapeRegex(term), 'i');
    const orders = await Order.aggregate([
      {
        $addFields: {
          searchDate: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          searchAmount: { $toString: '$totalAmount' },
        },
      },
      {
        $match: {
          $or: [
            { orderRef: rx },
            { customerName: rx },
            { status: rx },
            { searchDate: rx },
            { searchAmount: rx },
          ],
        },
      },
      { $sort: { createdAt: -1 } },
    ]);
    return res.status(200).json(orders.map(toLegacyOrder));
  } catch (err) {
    logServerError('GET /api/orders', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

router.patch(
  '/:id/status',
  validate({ params: schemas.objectIdParam, body: schemas.orderStatus }, orderIdOptions),
  async (req, res) => {
    try {
      const nextStatus = req.body.status;

      const order = await Order.findById(req.params.id);
      if (!order) {
        return res.status(404).json({ error: 'Order not found' });
      }

      if (!isTransitionAllowed(order.status, nextStatus)) {
        return res.status(400).json({
          error: `Cannot change order status from ${order.status} to ${nextStatus}`,
        });
      }

      const prevStatus = order.status;
      order.status = nextStatus;
      // Append-only trail so the customer's order timeline shows every admin change (EER-81).
      // Without this the timeline would stop at the last Stripe/checkout entry.
      order.statusHistory.push({ status: nextStatus });

      // Stock is held by a Paid order (taken on payment) and by a Cash on Delivery order (taken when
      // placed). A Pending order that Stripe would pay has not taken stock, so nothing is given back.
      // Paid Cash on Delivery orders from before stock was reserved never took stock, so they are skipped.
      const stockHeld = prevStatus === 'Paid'
        ? (order.stockReserved || order.paymentMethod !== 'Cash on Delivery')
        : (prevStatus === 'Pending' && order.stockReserved);
      if (nextStatus === 'Cancelled' && stockHeld) {
        try {
          await releaseStockOnCancel(order);
        } catch (stockErr) {
          logServerError('PATCH /api/orders/:id/status stock release', stockErr);
        }
      }

      await order.save();

      try {
        await notifyOrderStatus(order, nextStatus);
      } catch (mailErr) {
        logServerError('PATCH /api/orders/:id/status email', mailErr);
      }

      return res.status(200).json(toLegacyOrder(order));
    } catch (err) {
      if (err.name === 'CastError') {
        return res.status(404).json({ error: 'Order not found' });
      }
      logServerError('PATCH /api/orders/:id/status', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

module.exports = router;

