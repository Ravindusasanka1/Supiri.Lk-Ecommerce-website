/**
 * EER-117: Nodemailer SMTP email service.
 * Transporter is created lazily inside sendMail so requiring this module
 * never throws or opens a connection when SMTP is unconfigured.
 */

const nodemailer = require('nodemailer');

let transporter = null;

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const portRaw = process.env.SMTP_PORT?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.SMTP_FROM?.trim();

  if (!host || !portRaw || !user || !pass || !from) {
    throw new Error(
      'SMTP is not configured: set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM'
    );
  }

  const port = Number(portRaw);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error('Invalid SMTP_PORT: must be a positive integer');
  }

  return { host, port, user, pass, from };
}

function getTransporter() {
  const { host, port, user, pass } = getSmtpConfig();

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
  }

  return transporter;
}

/**
 * Send an email using configured SMTP settings.
 * @param {{ to: string, subject: string, text?: string, html?: string }} options
 */
async function sendMail({ to, subject, text, html }) {
  const { from } = getSmtpConfig();
  const mailTransporter = getTransporter();

  return mailTransporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });
}

module.exports = { sendMail };
