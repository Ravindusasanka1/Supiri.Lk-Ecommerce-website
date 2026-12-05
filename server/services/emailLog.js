/**
 * Writes one delivery-log row per email attempt (see models/EmailLog.js).
 *
 * recordEmail never throws: a failure to write the log is printed to the console and must not
 * stop an order from being placed or an email from being sent.
 */
const mongoose = require('mongoose');
const EmailLog = require('../models/EmailLog');

// Default writer: saves to MongoDB when connected. When the database is down, the row is printed
// to the console instead, so the attempt is still visible in the server logs.
let writer = async (entry) => {
  if (mongoose.connection.readyState !== 1) {
    console.warn('[email-log, database not connected]', JSON.stringify(entry));
    return;
  }
  await EmailLog.create(entry);
};

/**
 * Replaces how log rows are written. Tests use this to capture rows without a database.
 * @param {Function} fn  async (entry) => void
 */
function setWriter(fn) {
  writer = fn;
}

/**
 * @param {{ type: string, to?: string, subject?: string, result: 'Sent'|'Skipped'|'Failed', error?: string }} entry
 */
async function recordEmail({ type, to = '', subject = '', result, error = '' }) {
  try {
    await writer({ type, to, subject, result, error: String(error || ''), createdAt: new Date() });
  } catch (err) {
    console.error('[email-log] could not save delivery log row:', err.message);
  }
}

module.exports = { recordEmail, setWriter };
