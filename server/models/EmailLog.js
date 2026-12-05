/**
 * Delivery log: one row for every email the server tries to send (or decides not to send).
 * Lets the admin see what went out, what was skipped because SMTP is off, and why a send failed.
 */
const mongoose = require('mongoose');

const EMAIL_TYPES = ['COD order confirmation', 'Order status', 'Restock alert', 'Admin new order'];
const EMAIL_RESULTS = ['Sent', 'Skipped', 'Failed'];

const emailLogSchema = new mongoose.Schema(
  {
    to: { type: String, trim: true, default: '' },
    subject: { type: String, trim: true, default: '' },
    type: { type: String, enum: EMAIL_TYPES, required: true },
    result: { type: String, enum: EMAIL_RESULTS, required: true },
    error: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

emailLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('EmailLog', emailLogSchema);
module.exports.EMAIL_TYPES = EMAIL_TYPES;
module.exports.EMAIL_RESULTS = EMAIL_RESULTS;
