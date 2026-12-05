/**
 * EER-118: Order and restock email notification helpers.
 * Delegates transport to server/services/email.js, templates to server/utils/emailTemplates.js,
 * and writes one delivery-log row per attempt through server/services/emailLog.js.
 */

const { sendMail } = require('../services/email');
const { recordEmail } = require('../services/emailLog');
const RestockAlert = require('../models/RestockAlert');
const Settings = require('../models/Settings');
const {
  orderStatusEmail,
  restockEmail,
  adminNewOrderEmail,
  codOrderConfirmationEmail,
} = require('./emailTemplates');

const SMTP_OFF = 'SMTP is not configured';

function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_HOST.trim());
}

/**
 * Sends one email and logs the attempt.
 * @param {{ type: string, to: string, subject: string, html: string, text: string, isSkip?: (msg: string) => boolean }} mail
 * @returns {Promise<{ ok: boolean, status: 'Sent'|'Skipped'|'Failed', error?: string }>}
 */
async function deliver({ type, to, subject, html, text, isSkip = () => false }) {
  try {
    await sendMail({ to, subject, html, text });
  } catch (err) {
    const error = String((err && err.message) || 'Failed to send email');
    const result = isSkip(error) ? 'Skipped' : 'Failed';
    await recordEmail({ type, to, subject, result, error });
    return { ok: false, status: result, error };
  }
  await recordEmail({ type, to, subject, result: 'Sent' });
  return { ok: true, status: 'Sent' };
}

/** Records a skip (no send attempted) and returns the result. */
async function skip(type, to, subject, error) {
  await recordEmail({ type, to, subject, result: 'Skipped', error });
  return { ok: false, status: 'Skipped', error };
}

/**
 * Send an order status update email to the order's customer.
 * @param {object} order
 * @param {string} [status]
 * @returns {Promise<{ ok: boolean, status: 'Sent'|'Skipped'|'Failed', error?: string }>}
 */
async function notifyOrderStatus(order, status) {
  const type = 'Order status';
  const to =
    order && typeof order.customerEmail === 'string'
      ? order.customerEmail.trim()
      : '';
  if (!to) {
    return skip(type, '', '', 'Order has no customer email address');
  }
  if (!smtpConfigured()) {
    return skip(type, to, '', SMTP_OFF);
  }

  const mail = orderStatusEmail(order, status || order.status);
  return deliver({ type, to, subject: mail.subject, html: mail.html, text: mail.text });
}

/**
 * Sends the customer a confirmation when a Cash on Delivery order is placed.
 * Never throws, so a failed email cannot break checkout.
 * @param {object} order
 * @returns {Promise<{ ok: boolean, status: 'Sent'|'Skipped'|'Failed', error?: string }>}
 */
async function notifyCodOrderConfirmation(order) {
  const type = 'COD order confirmation';
  try {
    const to = order && typeof order.customerEmail === 'string' ? order.customerEmail.trim() : '';
    if (!to) {
      return skip(type, '', '', 'Order has no customer email address');
    }
    if (!smtpConfigured()) {
      return skip(type, to, '', SMTP_OFF);
    }
    const mail = codOrderConfirmationEmail(order);
    return await deliver({ type, to, subject: mail.subject, html: mail.html, text: mail.text });
  } catch (err) {
    await recordEmail({ type, to: '', subject: '', result: 'Failed', error: err.message });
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
  const type = 'Restock alert';
  if (!alert) {
    return { ok: false, status: 'Skipped', reason: 'alert', error: 'Restock alert is required' };
  }
  if (alert.channel !== 'Email') {
    return { ok: false, status: 'Skipped', reason: 'channel', error: 'Channel is not Email' };
  }

  const to = String(alert.contact || '').trim();
  if (!to.includes('@')) {
    await recordEmail({ type, to, subject: '', result: 'Skipped', error: 'Alert has no email contact' });
    return { ok: false, status: 'Skipped', reason: 'contact', error: 'Alert has no email contact' };
  }

  if (!smtpConfigured()) {
    await recordEmail({ type, to, subject: '', result: 'Skipped', error: SMTP_OFF });
    return { ok: false, status: 'Skipped', reason: 'no-smtp', error: SMTP_OFF };
  }

  const mail = restockEmail(alert, product);
  const result = await deliver({
    type,
    to,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    isSkip: (msg) => msg.startsWith('SMTP is not configured') || msg.startsWith('Invalid SMTP_PORT'),
  });
  if (result.status === 'Skipped') {
    return { ok: false, status: 'Skipped', reason: 'no-smtp', error: result.error };
  }
  if (result.status === 'Failed') {
    return { ok: false, status: 'Failed', reason: 'send-failed', error: result.error };
  }
  return { ok: true, status: 'Sent' };
}

/**
 * Send a restock notification email for a single alert and mark it Notified
 * only after delivery succeeds and persists.
 * @param {object} alert
 * @param {object|null} product
 * @returns {Promise<{ ok: boolean, status: 'Sent'|'Skipped'|'Failed', reason?: string, error?: string }>}
 */
async function notifyRestockAlert(alert, product) {
  const sendResult = await sendRestockAlertEmail(alert, product);
  if (!sendResult.ok) {
    return sendResult;
  }

  if (alert.status !== 'Notified') {
    alert.status = 'Notified';
    alert.notifiedAt = new Date();
    try {
      await alert.save();
    } catch (saveErr) {
      console.error('Failed to mark restock alert as Notified:', saveErr.message);
      return {
        ok: false,
        status: 'Failed',
        error: 'The alert was sent but could not be marked Notified',
      };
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
  if (!smtpConfigured()) {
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
  const type = 'Admin new order';
  try {
    if (!order) {
      return { ok: false, status: 'Skipped', error: 'Order is required' };
    }
    if (!smtpConfigured()) {
      return skip(type, '', '', SMTP_OFF);
    }
    const settings = await Settings.getSingleton();
    if (settings.emailAlerts === false) {
      return skip(type, '', '', 'Admin email alerts are disabled');
    }
    const to = String(settings.adminEmail || '').trim();
    if (!to.includes('@')) {
      return skip(type, '', '', 'Settings has no admin email');
    }
    const mail = adminNewOrderEmail(order);
    return await deliver({ type, to, subject: mail.subject, html: mail.html, text: mail.text });
  } catch (err) {
    await recordEmail({ type, to: '', subject: '', result: 'Failed', error: err.message });
    return { ok: false, status: 'Failed', error: err.message };
  }
}

module.exports = {
  notifyOrderStatus,
  notifyCodOrderConfirmation,
  sendRestockAlertEmail,
  notifyRestockAlert,
  notifyRestockSubscribers,
  notifyAdminNewOrder,
};
