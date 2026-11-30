// TODO(EER-62): verify Firebase ID token before exposing this route to the admin UI
const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const Settings = require('../models/Settings');
const { formatDate } = require('../utils/serializers');

const router = express.Router();

function extractOrderId(orderRef) {
  const digits = String(orderRef || '').replace(/\D+/g, '');
  return digits ? Number(digits) : 0;
}

router.get('/', async (req, res) => {
  try {
    const [products, orders, customers, settings, latestOrders] = await Promise.all([
      Product.countDocuments(),
      Order.countDocuments(),
      Customer.countDocuments(),
      Settings.getSingleton(),
      Order.find().sort({ createdAt: -1 }).limit(5),
    ]);

    const lowStock = await Product.countDocuments({
      stock: { $lte: settings.threshold },
    });

    const recentOrders = latestOrders.map((order) => ({
      id: extractOrderId(order.orderRef),
      customer: order.customerName,
      date: formatDate(order.createdAt),
      amount: order.totalAmount,
      status: order.status,
    }));

    return res.status(200).json({
      products,
      orders,
      customers,
      lowStock,
      recentOrders,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;

