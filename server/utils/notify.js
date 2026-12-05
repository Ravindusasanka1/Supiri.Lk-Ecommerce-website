/**
 * EER-118: Order status email notification helper.
 * Delegates transport to server/services/email.js and templates to
 * server/utils/emailTemplates.js.
 */

const { sendMail } = require('../services/email');
const RestockAlert = require('../models/RestockAlert');
const Settings = require('../models/Settings');
const { orderStatusEmail, restockEmail, adminNewOrderEmail } = require('./emailTemplates');

/**
 * Send an order status update email to the order's customer.
 * @param {object} order
 * @param {string} [status]
 * @returns {Promise<{ ok: boolean, status: 'Sent'|'Skipped'|'Failed', error?: string }>}
 */
async function notifyOrderStatus(order, status) {
  const to =
    order && typeof order.customerEmail === 'string'
      ? order.customerEmail.trim()
      : '';
  if (!to) {
    return {
      ok: false,
      status: 'Skipped',
      error: 'Order has no customer email address',
    };
  }

  if (!process.env.SMTP_HOST || !process.env.SMTP_HOST.trim()) {
    return {
      ok: false,
      status: 'Skipped',
      error: 'SMTP is not configured',
    };
  }

  const mail = orderStatusEmail(order, status || order.status);

  try {
    await sendMail({
      to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
    return { ok: true, status: 'Sent' };
  } catch (err) {
    return { ok: false, status: 'Failed', error: err.message };
  }
}

/**
 * Send a restock email without mutating or saving the alert document.
 * @param {object} alert
 * @param {object|null} product
 * @returns {Promise<{ ok: boolean, status: 'Sent'|'Skipped'|'Failed', reason?: string, error?: string }>}
 */
async function sendRestockAlertEmail(alert, product) {
  if (!alert) {
    return { ok: false, status: 'Skipped', reason: 'alert', error: 'Restock alert is required' };
  }
  if (alert.channel !== 'Email') {
    return { ok: false, status: 'Skipped', reason: 'channel', error: 'Channel is not Email' };
  }

  const to = String(alert.contact || '').trim();
  if (!to.includes('@')) {
    return { ok: false, status: 'Skipped', reason: 'contact', error: 'Alert has no email contact' };
  }

  if (!process.env.SMTP_HOST || !process.env.SMTP_HOST.trim()) {
    return { ok: false, status: 'Skipped', reason: 'no-smtp', error: 'SMTP is not configured' };
  }

  const mail = restockEmail(alert, product);

  try {
    await sendMail({
      to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
  } catch (err) {
    const msg = String((err && err.message) || 'Failed to send email');
    if (msg.startsWith('SMTP is not configured') || msg.startsWith('Invalid SMTP_PORT')) {
      return { ok: false, status: 'Skipped', reason: 'no-smtp', error: msg };
    }
    return { ok: false, status: 'Failed', reason: 'send-failed', error: msg };
  }

  return { ok: true, status: 'Sent' };
}

/**
 * Send a restock notification email for a single alert and mark it Notified.
 * @param {object} alert
 * @param {object|null} product
 * @returns {Promise<{ ok: boolean, status: 'Sent'|'Skipped'|'Failed', error?: string }>}
 */
async function notifyRestockAlert(alert, product) {
  if (!alert) {
    return { ok: false, status: 'Skipped', error: 'Restock alert is required' };
  }
  if (alert.channel !== 'Email') {
    return { ok: false, status: 'Skipped', error: 'Channel is not Email' };
  }

  const to = String(alert.contact || '').trim();
  if (!to.includes('@')) {
    return { ok: false, status: 'Skipped', error: 'Alert has no email contact' };
  }

  if (!process.env.SMTP_HOST || !process.env.SMTP_HOST.trim()) {
    return { ok: false, status: 'Skipped', error: 'SMTP is not configured' };
  }

  const mail = restockEmail(alert, product);

  try {
    await sendMail({
      to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
  } catch (err) {
    return { ok: false, status: 'Failed', error: err.message };
  }

  if (alert.status !== 'Notified') {
    alert.status = 'Notified';
    alert.notifiedAt = new Date();
    try {
      await alert.save();
    } catch (saveErr) {
      console.error('Failed to mark restock alert as Notified:', saveErr.message);
    }
  }

  return { ok: true, status: 'Sent' };
}

/**
 * Notify all active email restock subscribers for a newly restocked product.
 * @param {object} product
 * @returns {Promise<{ sent: number, failed: number, skipped: number, total: number }>}
 */
async function notifyRestockSubscribers(product) {
  const empty = { sent: 0, failed: 0, skipped: 0, total: 0 };
  if (!product || Number(product.stock) <= 0) {
    return empty;
  }
  if (!process.env.SMTP_HOST || !process.env.SMTP_HOST.trim()) {
    return empty;
  }

  const alerts = await RestockAlert.find({
    product: product._id,
    status: 'Active',
    channel: 'Email',
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const alert of alerts) {
    const result = await notifyRestockAlert(alert, product);
    if (result.ok) {
      sent += 1;
    } else if (result.status === 'Failed') {
      failed += 1;
    } else {
      skipped += 1;
    }
  }

  return { sent, failed, skipped, total: alerts.length };
}

/**
 * Notify the store admin when a new order is created.
 * Never throws; returns { ok, status, error? }.
 * @param {object} order
 * @returns {Promise<{ ok: boolean, status: 'Sent'|'Skipped'|'Failed', error?: string }>}
 */
async function notifyAdminNewOrder(order) {
  try {
    if (!order) {
      return { ok: false, status: 'Skipped', error: 'Order is required' };
    }
    if (!process.env.SMTP_HOST || !process.env.SMTP_HOST.trim()) {
      return { ok: false, status: 'Skipped', error: 'SMTP is not configured' };
    }
    const settings = await Settings.getSingleton();
    if (settings.emailAlerts === false) {
      return { ok: false, status: 'Skipped', error: 'Admin email alerts are disabled' };
    }
    const to = String(settings.adminEmail || '').trim();
    if (!to.includes('@')) {
      return { ok: false, status: 'Skipped', error: 'Settings has no admin email' };
    }
    const mail = adminNewOrderEmail(order);
    await sendMail({ to, subject: mail.subject, html: mail.html, text: mail.text });
    return { ok: true, status: 'Sent' };
  } catch (err) {
    return { ok: false, status: 'Failed', error: err.message };
  }
}

module.exports = {
  notifyOrderStatus,
  sendRestockAlertEmail,
  notifyRestockAlert,
  notifyRestockSubscribers,
  notifyAdminNewOrder,
};
