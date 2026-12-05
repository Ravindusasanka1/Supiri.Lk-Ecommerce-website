const express = require('express');
const rateLimit = require('express-rate-limit');
const Product = require('../models/Product');
const RestockAlert = require('../models/RestockAlert');
const { toPublicError, logServerError } = require('../utils/errors');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');

const router = express.Router();

// Escape a value before using it inside a RegExp (email addresses and phone numbers
// both contain characters such as "." and "+").
function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const subscribeLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) =>
    res.status(429).json({ error: 'Too many requests. Please slow down.' }),
});

// Public endpoint: creates a restock subscription only; never returns alerts, _id, or contact.
router.post('/', subscribeLimiter, validate({ body: schemas.createRestock }), async (req, res) => {
  try {
    const body = req.body;

    const product = await Product.findOne({ legacyId: body.productId });
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Only sizes the product actually offers can be subscribed to (sold-out sizes included).
    const offeredSizes = [...(product.sizes || []), ...(product.outOfStockSizes || [])];
    if (offeredSizes.length > 0 && !offeredSizes.includes(body.size)) {
      return res.status(400).json({ error: 'This size is not available for the selected product.' });
    }

    const color = body.color || 'Standard';
    const channel = body.channel || 'Email';
    const contact = String(body.contact).trim().toLowerCase();

    const existing = await RestockAlert.findOne({
      productId: product.legacyId,
      size: body.size,
      color,
      channel,
      // Alerts created elsewhere keep the original case, so compare case-insensitively.
      contact: { $regex: `^${escapeRegExp(contact)}$`, $options: 'i' },
      status: 'Active',
    }).lean();

    if (existing) {
      return res.status(200).json({ ok: true, status: 'Active', duplicate: true });
    }

    await RestockAlert.create({
      product: product._id,
      productId: product.legacyId,
      productName: product.name,
      size: body.size,
      color,
      channel,
      contact,
    });

    return res.status(201).json({ ok: true, status: 'Active', duplicate: false });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors)
        .map((e) => e.message)
        .join(', ');
      return res.status(400).json({ error: message });
    }
    logServerError('POST /api/restocks/subscribe', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

module.exports = router;
