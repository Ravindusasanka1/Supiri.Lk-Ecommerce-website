const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');
const RestockAlert = require('../models/RestockAlert');
const EmailNotification = require('../models/EmailNotification');
const requireAdmin = require('../middleware/requireAdmin');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');
const { sendMail, isMailConfigured } = require('../utils/mailer');
const { orderStatusEmail } = require('../utils/emailTemplates');
const { notifyRestockAlert } = require('../utils/notify');
const { toLegacyNotification, toLegacyRestock, toLegacyOrder } = require('../utils/serializers');
const { toPublicError, logServerError } = require('../utils/errors');

const router = express.Router();

function failureStatus(result) {
  if (result.status === 'Skipped') return 400;
  return 502;
}

// Storefront restock form (public on purpose: shoppers are not signed in).
// Re-subscribing the same email for the same product and size returns the
// existing active alert instead of creating duplicate rows.
router.post(
  '/restock-subscribe',
  validate({ body: schemas.createRestock }),
  async (req, res) => {
    try {
      const body = req.body;
      const product = await Product.findOne({ legacyId: body.productId });
      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }

      const channel = body.channel || 'Email';
      const contact = channel === 'Email' ? String(body.contact).trim().toLowerCase() : String(body.contact).trim();

      const existing = await RestockAlert.findOne({
        product: product._id,
        size: body.size,
        channel,
        contact,
        status: 'Active',
      });
      if (existing) {
        return res.status(200).json(toLegacyRestock(existing));
      }

      const alert = await RestockAlert.create({
        product: product._id,
        productId: product.legacyId,
        productName: body.productName || product.name,
        size: body.size,
        color: body.color || 'Standard',
        channel,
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
      logServerError('POST /api/notifications/restock-subscribe', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// Admin: list restock subscriptions.
router.get(
  '/restock-alerts',
  requireAdmin,
  validate({ query: schemas.restockQuery }),
  async (req, res) => {
    try {
      const filter = {};
      if (req.query.status !== undefined) filter.status = req.query.status;
      const alerts = await RestockAlert.find(filter).sort({ requestedAt: -1 });
      return res.status(200).json(alerts.map(toLegacyRestock));
    } catch (err) {
      logServerError('GET /api/notifications/restock-alerts', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// Admin: delivery log for every outbound email.
router.get(
  '/emails',
  requireAdmin,
  validate({ query: schemas.notificationQuery }),
  async (req, res) => {
    try {
      const filter = {};
      if (req.query.status !== undefined) filter.status = req.query.status;
      if (req.query.type !== undefined) filter.type = req.query.type;

      const emails = await EmailNotification.find(filter)
        .sort({ createdAt: -1 })
        .limit(req.query.limit);
      return res.status(200).json(emails.map(toLegacyNotification));
    } catch (err) {
      logServerError('GET /api/notifications/emails', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// Admin: send (or resend) an order status email without changing the order.
router.post(
  '/order-update',
  requireAdmin,
  validate({ body: schemas.sendOrderUpdate }),
  async (req, res) => {
    try {
      const body = req.body;
      const lookup = body.orderId ? { _id: body.orderId } : { orderRef: body.orderRef };
      const order = await Order.findOne(lookup);
      if (!order) {
        return res.status(404).json({ error: 'Order not found' });
      }

      const status = body.status || order.status;
      const recipient = body.to || order.customerEmail;
      const mail = orderStatusEmail(order, status);
      const result = await sendMail({
        to: recipient,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        type: 'Order Status',
        order,
        productName: order.orderRef,
      });

      return res.status(result.ok ? 200 : failureStatus(result)).json({
        ok: result.ok,
        email: result,
        order: toLegacyOrder(order),
      });
    } catch (err) {
      if (err.name === 'CastError') {
        return res.status(404).json({ error: 'Order not found' });
      }
      logServerError('POST /api/notifications/order-update', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// Admin: notify every active Email subscriber for a product (or one alert).
router.post(
  '/restock-notify',
  requireAdmin,
  validate({ body: schemas.sendRestockNotice }),
  async (req, res) => {
    try {
      const { alertId, productId, size } = req.body;
      let product = null;
      let targets = [];

      if (alertId) {
        const alert = await RestockAlert.findById(alertId);
        if (!alert) {
          return res.status(404).json({ error: 'Restock alert not found' });
        }
        targets = [alert];
        product = await Product.findById(alert.product);
      } else {
        product = await Product.findOne({ legacyId: productId });
        if (!product) {
          return res.status(404).json({ error: 'Product not found' });
        }
        const filter = { product: product._id, status: 'Active' };
        if (size) filter.size = size;
        targets = await RestockAlert.find(filter);
      }

      const emailTargets = targets.filter((alert) => alert.channel === 'Email');
      if (emailTargets.length === 0) {
        return res.status(404).json({ error: 'No active email restock alerts found' });
      }

      const results = [];
      for (const alert of emailTargets) {
        const result = await notifyRestockAlert(alert, product);
        results.push({
          id: String(alert._id),
          to: alert.contact,
          status: result.status,
          provider: result.provider,
          messageId: result.messageId || null,
          error: result.error || null,
        });
      }

      const sent = results.filter((row) => row.status === 'Sent').length;
      const failed = results.filter((row) => row.status === 'Failed').length;
      const skipped = results.filter((row) => row.status === 'Skipped').length;

      return res.status(sent > 0 ? 200 : 502).json({
        ok: sent > 0,
        sent,
        failed,
        skipped,
        alerts: results,
      });
    } catch (err) {
      if (err.name === 'CastError') {
        return res.status(404).json({ error: 'Restock alert not found' });
      }
      logServerError('POST /api/notifications/restock-notify', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// Admin: send a test email to confirm SMTP credentials before relying on them.
router.post(
  '/test',
  requireAdmin,
  validate({ body: schemas.sendTestEmail }),
  async (req, res) => {
    try {
      const result = await sendMail({
        to: req.body.to,
        subject: 'Supiri.Lk email test',
        html: '<p style="font-family:Helvetica,Arial,sans-serif;font-size:14px;">Your Supiri.Lk email service is configured correctly. This is a test message.</p>',
        text: 'Your Supiri.Lk email service is configured correctly. This is a test message.',
        type: 'Test',
        productName: 'SMTP test',
      });
      return res.status(result.ok ? 200 : failureStatus(result)).json({
        ok: result.ok,
        email: result,
      });
    } catch (err) {
      logServerError('POST /api/notifications/test', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// Admin: report whether SMTP delivery is configured (preview mode otherwise).
router.get('/status', requireAdmin, (req, res) => {
  return res.status(200).json({
    configured: isMailConfigured(),
    mode: isMailConfigured() ? 'smtp' : 'json',
  });
});

module.exports = router;
