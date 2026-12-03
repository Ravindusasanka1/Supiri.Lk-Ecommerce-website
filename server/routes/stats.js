const express = require('express');
const Order = require('../models/Order');
const { toPublicError, logServerError } = require('../utils/errors');

const router = express.Router();

const DEFAULT_DAYS = 14;
const MIN_DAYS = 1;
const MAX_DAYS = 90;
const TIME_ZONE = 'Asia/Colombo';
// Only money we actually collected counts as revenue. Pending orders are abandoned
// checkouts that Stripe never confirmed, so they must not inflate the dashboard.
const REVENUE_STATUSES = ['Paid', 'Shipped', 'Delivered'];
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const colomboDatePartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function parseDaysParam(raw) {
  if (raw === undefined) {
    return DEFAULT_DAYS;
  }
  if (Array.isArray(raw)) {
    return null;
  }
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < MIN_DAYS || value > MAX_DAYS) {
    return null;
  }
  return value;
}

function getColomboDateInfo(dateInput) {
  const parts = colomboDatePartsFormatter.formatToParts(new Date(dateInput));
  const year = parts.find((p) => p.type === 'year').value;
  const month = parts.find((p) => p.type === 'month').value;
  const day = parts.find((p) => p.type === 'day').value;

  return {
    date: `${year}-${month}-${day}`,
    label: `${day} ${MONTH_NAMES[Number(month) - 1]}`,
  };
}

router.get('/', async (req, res) => {
  const days = parseDaysParam(req.query.days);
  if (days === null) {
    return res.status(400).json({
      error: `Invalid days parameter. Must be an integer between ${MIN_DAYS} and ${MAX_DAYS}.`,
    });
  }

  try {
    const orders = await Order.find().select('totalAmount status createdAt').lean();

    const byStatus = {};
    for (const status of Order.STATUSES) {
      byStatus[status] = 0;
    }

    let revenue = 0;
    let orderCount = 0;
    let cancelledAmount = 0;
    const dailyMap = new Map();

    for (const order of orders) {
      const amount = Number(order.totalAmount) || 0;
      if (Object.prototype.hasOwnProperty.call(byStatus, order.status)) {
        byStatus[order.status] += 1;
      }

      if (order.status === 'Cancelled') {
        cancelledAmount += amount;
        continue;
      }

      if (!REVENUE_STATUSES.includes(order.status)) {
        continue;
      }

      revenue += amount;
      orderCount += 1;

      if (order.createdAt) {
        const { date, label } = getColomboDateInfo(order.createdAt);
        const existing = dailyMap.get(date);
        if (existing) {
          existing.revenue += amount;
          existing.orders += 1;
        } else {
          dailyMap.set(date, { date, label, revenue: amount, orders: 1 });
        }
      }
    }

    const avgOrderValue = orderCount > 0 ? Math.round(revenue / orderCount) : 0;

    // Select the last `days` distinct order dates that exist in the data instead of a
    // rolling calendar window from today, so seeded/historical orders (Sep/Oct 2026)
    // still appear on the chart when viewed on a later date.
    const daily = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-days);

    return res.status(200).json({
      revenue,
      orderCount,
      avgOrderValue,
      cancelledAmount,
      byStatus,
      daily,
    });
  } catch (err) {
    logServerError('GET /api/stats', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

module.exports = router;

