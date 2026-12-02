// Nodemailer transport and delivery log (EER-115).
//
// Behaviour:
//   * SMTP_HOST set  -> real SMTP delivery (pooled connection, 10s timeouts).
//   * SMTP_HOST unset -> Nodemailer's jsonTransport, which renders the message
//     and logs it instead of sending. This keeps local development and the
//     verification script working without mailbox credentials.
//
// sendMail never throws: routes call it after their own work is saved, so a
// mailbox outage must not roll back an order status change. Every attempt is
// written to EmailNotification when MongoDB is connected.
const nodemailer = require('nodemailer');
const mongoose = require('mongoose');
const EmailNotification = require('../models/EmailNotification');

const DEFAULT_FROM = 'Supiri.Lk <no-reply@supiri.lk>';

let cached = null;

function readSmtpConfig() {
  const host = String(process.env.SMTP_HOST || '').trim();
  if (!host) return null;

  const port = Number(process.env.SMTP_PORT) || 587;
  const secure =
    String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';

  const config = { host, port, secure };
  if (user) config.auth = { user, pass };
  return config;
}

function isMailConfigured() {
  return readSmtpConfig() !== null;
}

function transportKey() {
  const smtp = readSmtpConfig();
  if (!smtp) return 'json';
  return ['smtp', smtp.host, smtp.port, smtp.secure, smtp.auth ? smtp.auth.user : ''].join('|');
}

function getTransport() {
  const key = transportKey();
  if (cached && cached.key === key) return cached;

  const smtp = readSmtpConfig();
  const transport = smtp
    ? nodemailer.createTransport({
        ...smtp,
        pool: true,
        maxConnections: 3,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 20000,
      })
    : nodemailer.createTransport({ jsonTransport: true });

  if (!smtp) {
    console.warn('[mail] SMTP_HOST is not set - emails are previewed in the server log, not delivered.');
  }

  cached = { key, mode: smtp ? 'smtp' : 'json', transport };
  return cached;
}

// Tests switch environment variables between cases; drop the pooled transport.
function resetTransport() {
  if (cached && cached.mode === 'smtp' && typeof cached.transport.close === 'function') {
    cached.transport.close();
  }
  cached = null;
}

function mailFrom() {
  return String(process.env.MAIL_FROM || DEFAULT_FROM).trim() || DEFAULT_FROM;
}

async function recordDelivery(entry) {
  if (mongoose.connection.readyState !== 1) return null;
  try {
    return await EmailNotification.create(entry);
  } catch (err) {
    console.error('[mail] could not record notification:', err.message);
    return null;
  }
}

/**
 * Send one email.
 * @param {object} message
 * @param {string} message.to
 * @param {string} message.subject
 * @param {string} [message.html]
 * @param {string} [message.text]
 * @param {'Order Status'|'Restock'|'Test'} [message.type]
 * @param {object|string} [message.order] Order document or ObjectId
 * @param {object|string} [message.restockAlert] RestockAlert document or ObjectId
 * @param {string} [message.productName]
 * @returns {Promise<{ok:boolean,status:'Sent'|'Failed'|'Skipped',provider:string,messageId?:string,error?:string}>}
 */
async function sendMail(message = {}) {
  const recipient = String(message.to || '').trim();
  const subject = String(message.subject || '(no subject)').trim();
  const type = EmailNotification.TYPES.includes(message.type) ? message.type : 'Test';

  if (!recipient || !recipient.includes('@')) {
    return {
      ok: false,
      status: 'Skipped',
      provider: getTransport().mode,
      error: 'A valid recipient email address is required',
    };
  }

  const { transport, mode } = getTransport();
  const payload = {
    from: mailFrom(),
    to: recipient,
    subject,
    html: message.html || undefined,
    text: message.text || undefined,
  };
  if (process.env.MAIL_REPLY_TO) payload.replyTo = process.env.MAIL_REPLY_TO;

  const baseRecord = {
    to: recipient,
    subject: subject.slice(0, 200),
    type,
    provider: mode,
    order: message.order && message.order._id ? message.order._id : message.order || undefined,
    restockAlert:
      message.restockAlert && message.restockAlert._id
        ? message.restockAlert._id
        : message.restockAlert || undefined,
    productName: message.productName ? String(message.productName).slice(0, 120) : undefined,
  };

  try {
    const info = await transport.sendMail(payload);
    const messageId = info && info.messageId ? String(info.messageId) : undefined;

    if (mode === 'json') {
      console.log('[mail] preview:', subject, '->', recipient);
    }

    await recordDelivery({ ...baseRecord, status: 'Sent', messageId, sentAt: new Date() });
    return { ok: true, status: 'Sent', provider: mode, messageId };
  } catch (err) {
    const error = String((err && err.message) || err).slice(0, 500);
    console.error('[mail] delivery failed:', subject, '->', recipient, '-', error);
    await recordDelivery({ ...baseRecord, status: 'Failed', error, sentAt: new Date() });
    return { ok: false, status: 'Failed', provider: mode, error };
  }
}

async function verifyTransport() {
  const { transport, mode } = getTransport();
  if (mode === 'json') return { ok: true, mode };
  await transport.verify();
  return { ok: true, mode };
}

module.exports = {
  isMailConfigured,
  sendMail,
  verifyTransport,
  resetTransport,
  readSmtpConfig,
  mailFrom,
};
