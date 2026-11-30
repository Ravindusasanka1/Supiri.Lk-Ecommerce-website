// TODO(EER-62): verify Firebase ID token before exposing this route to the admin UI
const express = require('express');
const Product = require('../models/Product');
const RestockAlert = require('../models/RestockAlert');
const { toLegacyRestock } = require('../utils/serializers');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.status !== undefined) {
      const status = String(req.query.status);
      if (!RestockAlert.STATUSES.includes(status)) {
        return res.status(400).json({
          error: `Invalid status. Allowed values: ${RestockAlert.STATUSES.join(', ')}`,
        });
      }
      filter.status = status;
    }

    const alerts = await RestockAlert.find(filter).sort({ requestedAt: -1 });
    return res.status(200).json(alerts.map(toLegacyRestock));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const body = req.body || {};
    const rawProductId = body.productId;
    const productId = Number(rawProductId);

    if (
      rawProductId === undefined ||
      rawProductId === null ||
      rawProductId === '' ||
      !Number.isFinite(productId)
    ) {
      return res.status(400).json({ error: 'productId must be a number' });
    }

    const product = await Product.findOne({ legacyId: productId });
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const size = typeof body.size === 'string' ? body.size.trim() : '';
    if (!size) {
      return res.status(400).json({ error: 'size is required' });
    }

    const contact = typeof body.contact === 'string' ? body.contact.trim() : '';
    if (!contact) {
      return res.status(400).json({ error: 'contact is required' });
    }

    const alert = await RestockAlert.create({
      product: product._id,
      productId: product.legacyId,
      productName:
        (typeof body.productName === 'string' && body.productName.trim()) || product.name,
      size,
      color: (typeof body.color === 'string' && body.color.trim()) || 'Standard',
      channel: body.channel || 'Email',
      contact,
    });

    return res.status(201).json(toLegacyRestock(alert));
  } catch (err) {
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors)
        .map((e) => e.message)
        .join(', ');
      return res.status(400).json({ error: message });
    }
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/status', async (req, res) => {
  try {
    const nextStatus = req.body && req.body.status;
    if (typeof nextStatus !== 'string' || !RestockAlert.STATUSES.includes(nextStatus)) {
      return res.status(400).json({
        error: `Invalid status. Allowed values: ${RestockAlert.STATUSES.join(', ')}`,
      });
    }

    const alert = await RestockAlert.findById(req.params.id);
    if (!alert) {
      return res.status(404).json({ error: 'Restock alert not found' });
    }

    alert.status = nextStatus;
    if (nextStatus === 'Notified') {
      alert.notifiedAt = new Date();
    } else if (nextStatus === 'Cancelled') {
      alert.cancelledAt = new Date();
    }

    await alert.save();
    return res.status(200).json(toLegacyRestock(alert));
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(404).json({ error: 'Restock alert not found' });
    }
    return res.status(500).json({ error: err.message });
  }
});

// Declare bare DELETE / before DELETE /:id so Clear All matches first.
router.delete('/', async (req, res) => {
  try {
    const result = await RestockAlert.deleteMany({});
    return res.status(200).json({ ok: true, deleted: result.deletedCount });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const deleted = await RestockAlert.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Restock alert not found' });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(404).json({ error: 'Restock alert not found' });
    }
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;

