const express = require('express');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const { toLegacyOrder } = require('../utils/serializers');
const { toPublicError, logServerError } = require('../utils/errors');

const router = express.Router();

// GET /api/customers/me/orders - the signed-in customer's own order history (EER-92).
// The account is found by firebaseUid first, then by the token's email so the route works
// before every customer has a linked firebaseUid (EER-87). The email counts only after
// Firebase has verified it: anyone can sign up with another person's address (EER-97).
router.get('/orders', async (req, res) => {
  try {
    const { uid, email, emailVerified } = req.user;

    const lookups = [{ firebaseUid: uid }];
    if (email && emailVerified) {
      lookups.push({ email: String(email).trim().toLowerCase() });
    }

    const customer = await Customer.findOne({ $or: lookups });
    if (!customer) {
      return res.status(404).json({ error: 'No customer account found for this user' });
    }

    // First authenticated visit: remember the Firebase uid on the customer record, so the
    // account still matches if the customer later changes their email in Firebase (EER-87).
    if (!customer.firebaseUid) {
      customer.firebaseUid = uid;
      try {
        await customer.save();
      } catch (err) {
        // Another record already owns this uid; keep serving order history by email.
        if (err.code !== 11000) {
          logServerError('GET /api/customers/me/orders link uid', err);
        }
      }
    }

    const orders = await Order.find({
      $or: [{ customer: customer._id }, { customerEmail: customer.email }],
    }).sort({ createdAt: -1 });

    return res.status(200).json(orders.map(toLegacyOrder));
  } catch (err) {
    logServerError('GET /api/customers/me/orders', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

module.exports = router;

