/**
 * EER-118: Order status email notification helper.
 * Delegates transport to server/services/email.js and templates to
 * server/utils/emailTemplates.js.
 */

const { sendMail } = require('../services/email');
const { orderStatusEmail } = require('./emailTemplates');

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

module.exports = { notifyOrderStatus };
