const express = require('express');
const Order = require('../models/Order');
const { escapeRegex, readSearchTerm } = require('../utils/search');

const router = express.Router();

const ALLOWED_STATUSES = Order.STATUSES;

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

function toLegacyOrder(order) {
  const date = order.createdAt
    ? new Date(order.createdAt).toISOString().slice(0, 10)
    : '';

  return {
    id: String(order._id),
    orderRef: order.orderRef,
    customer: order.customerName,
    date,
    amount: order.totalAmount,
    status: order.status,
  };
}

router.get('/', async (req, res) => {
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
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/status', async (req, res) => {
  try {
    const nextStatus = req.body && req.body.status;

    if (typeof nextStatus !== 'string' || !ALLOWED_STATUSES.includes(nextStatus)) {
      return res.status(400).json({
        error: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(', ')}`,
      });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (!isTransitionAllowed(order.status, nextStatus)) {
      return res.status(400).json({
        error: `Cannot change order status from ${order.status} to ${nextStatus}`,
      });
    }

    order.status = nextStatus;
    await order.save();

    return res.status(200).json(toLegacyOrder(order));
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(404).json({ error: 'Order not found' });
    }
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;

