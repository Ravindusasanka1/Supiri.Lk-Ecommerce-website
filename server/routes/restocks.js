const express = require('express');
const Product = require('../models/Product');
const RestockAlert = require('../models/RestockAlert');
const { toLegacyRestock } = require('../utils/serializers');
const { toPublicError, logServerError } = require('../utils/errors');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');
const { sendRestockAlertEmail, notifyRestockAlert } = require('../utils/notify');

const router = express.Router();
const restockIdOptions = { params: { status: 404, message: 'Restock alert not found' } };
const inFlightNotifyIds = new Set();

function mapSendFailure(result) {
  if (result && result.reason === 'no-smtp') {
    return {
      status: 503,
      message: 'Email is not configured. Add the SMTP settings on the server and try again.',
    };
  }
  if (result && result.reason === 'channel') {
    return { status: 400, message: 'Only Email restock alerts can be notified.' };
  }
  if (result && result.reason === 'contact') {
    return { status: 400, message: 'This restock alert has no valid email contact.' };
  }
  return {
    status: 502,
    message: 'The restock email could not be sent. The alert is still Active; try again shortly.',
  };
}

router.get('/', validate({ query: schemas.restockQuery }), async (req, res) => {
  try {
    const filter = {};
    if (req.query.status !== undefined) {
      filter.status = req.query.status;
    }

    const alerts = await RestockAlert.find(filter).sort({ requestedAt: -1 });
    return res.status(200).json(alerts.map(toLegacyRestock));
  } catch (err) {
    logServerError('GET /api/restocks', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

router.post('/', validate({ body: schemas.createRestock }), async (req, res) => {
  try {
    const body = req.body;

    const product = await Product.findOne({ legacyId: body.productId });
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const alert = await RestockAlert.create({
      product: product._id,
      productId: product.legacyId,
      productName: body.productName || product.name,
      size: body.size,
      color: body.color || 'Standard',
      channel: body.channel || 'Email',
      contact: body.contact,
    });

    return res.status(201).json(toLegacyRestock(alert));
  } catch (err) {
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors)
        .map((e) => e.message)
        .join(', ');
      return res.status(400).json({ error: message });
    }
    logServerError('POST /api/restocks', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

router.patch(
  '/:id/status',
  validate({ params: schemas.objectIdParam, body: schemas.restockStatus }, restockIdOptions),
  async (req, res) => {
    try {
      const nextStatus = req.body.status;

      const alert = await RestockAlert.findById(req.params.id);
      if (!alert) {
        return res.status(404).json({ error: 'Restock alert not found' });
      }

      const previousStatus = alert.status;
      alert.status = nextStatus;
      if (nextStatus === 'Notified') {
        alert.notifiedAt = new Date();
      } else if (nextStatus === 'Cancelled') {
        alert.cancelledAt = new Date();
      }

      await alert.save();

      if (nextStatus === 'Notified' && previousStatus !== 'Notified') {
        try {
          const product = alert.product ? await Product.findById(alert.product) : null;
          await notifyRestockAlert(alert, product);
        } catch (mailErr) {
          logServerError('PATCH /api/restocks/:id/status email', mailErr);
        }
      }
      return res.status(200).json(toLegacyRestock(alert));
    } catch (err) {
      if (err.name === 'CastError') {
        return res.status(404).json({ error: 'Restock alert not found' });
      }
      logServerError('PATCH /api/restocks/:id/status', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// Declare bare DELETE / before DELETE /:id so Clear All matches first.
router.delete('/', async (req, res) => {
  try {
    const result = await RestockAlert.deleteMany({});
    return res.status(200).json({ ok: true, deleted: result.deletedCount });
  } catch (err) {
    logServerError('DELETE /api/restocks', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

router.delete(
  '/:id',
  validate({ params: schemas.objectIdParam }, restockIdOptions),
  async (req, res) => {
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
      logServerError('DELETE /api/restocks/:id', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

module.exports = router;

