// High-level notification helpers shared by the order and restock routes.
// Keeping the "render template + send + update the record" flow here means the
// route handlers stay small and both the automatic hooks and the admin
// endpoints behave identically.
const RestockAlert = require('../models/RestockAlert');
const { sendMail } = require('./mailer');
const { orderStatusEmail, restockEmail } = require('./emailTemplates');

async function notifyOrderStatus(order, status) {
  if (!order) {
    return { ok: false, status: 'Skipped', provider: 'none', error: 'Order is required' };
  }
  if (!order.customerEmail) {
    return {
      ok: false,
      status: 'Skipped',
      provider: 'none',
      error: 'Order has no customer email address',
    };
  }

  const mail = orderStatusEmail(order, status || order.status);
  return sendMail({
    to: order.customerEmail,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    type: 'Order Status',
    order,
    productName: order.orderRef,
  });
}

async function notifyRestockAlert(alert, product) {
  if (!alert) {
    return { ok: false, status: 'Skipped', provider: 'none', error: 'Restock alert is required' };
  }
  if (alert.channel !== 'Email') {
    return {
      ok: false,
      status: 'Skipped',
      provider: 'none',
      error: `Restock channel ${alert.channel} is not Email`,
    };
  }

  const mail = restockEmail(alert, product);
  const result = await sendMail({
    to: alert.contact,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    type: 'Restock',
    restockAlert: alert,
    productName: alert.productName,
  });

  if (result.ok && alert.status !== 'Notified') {
    try {
      alert.status = 'Notified';
      alert.notifiedAt = new Date();
      await alert.save();
    } catch (err) {
      console.error('[mail] could not mark restock alert notified:', err.message);
    }
  }

  return result;
}

// Email every active subscriber for a product. Used when stock goes from
// zero back to a positive number.
async function notifyRestockSubscribers(product) {
  if (!product) {
    return { sent: 0, failed: 0, skipped: 0, total: 0 };
  }

  const alerts = await RestockAlert.find({
    product: product._id,
    status: 'Active',
    channel: 'Email',
  });

  const results = [];
  for (const alert of alerts) {
    results.push(await notifyRestockAlert(alert, product));
  }

  return {
    sent: results.filter((result) => result.ok).length,
    failed: results.filter((result) => result.status === 'Failed').length,
    skipped: results.filter((result) => result.status === 'Skipped').length,
    total: results.length,
  };
}

module.exports = { notifyOrderStatus, notifyRestockAlert, notifyRestockSubscribers };
