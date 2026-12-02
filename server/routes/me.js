const express = require('express');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const { toLegacyOrder } = require('../utils/serializers');

const router = express.Router();

// GET /api/customers/me/orders - the signed-in customer's own order history (EER-92).
// The account is found by firebaseUid first, then by the token's verified email so the
// route works before every customer has a linked firebaseUid (EER-87).
router.get('/orders', async (req, res) => {
  try {
    const { uid, email } = req.user;

    const lookups = [{ firebaseUid: uid }];
    if (email) {
      lookups.push({ email: String(email).trim().toLowerCase() });
    }

    const customer = await Customer.findOne({ $or: lookups });
    if (!customer) {
      return res.status(404).json({ error: 'No customer account found for this user' });
    }

    const orders = await Order.find({
      $or: [{ customer: customer._id }, { customerEmail: customer.email }],
    }).sort({ createdAt: -1 });

    return res.status(200).json(orders.map(toLegacyOrder));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;

