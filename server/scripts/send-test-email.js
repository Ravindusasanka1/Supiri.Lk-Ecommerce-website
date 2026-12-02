// Send one real test email using the SMTP settings in server/.env.
// This does not need MongoDB, Firebase or an admin token, so it is the quickest
// way to prove the mailbox credentials work before starting the full server.
//
//   npm run test:email -- you@example.com
//
// With SMTP_HOST empty the message is rendered and logged instead of sent.
require('dotenv').config();
const { sendMail, isMailConfigured, mailFrom } = require('../utils/mailer');

const to = process.argv[2] || process.env.TEST_EMAIL_TO || '';
if (!to || !to.includes('@')) {
  console.error('Usage: npm run test:email -- you@example.com');
  process.exit(1);
}

(async () => {
  console.log(isMailConfigured() ? 'Mode: SMTP' : 'Mode: preview (SMTP_HOST is empty)');
  console.log('From:', mailFrom());
  console.log('To:  ', to);

  const result = await sendMail({
    to,
    subject: 'Supiri.Lk email service test',
    html: '<p style="font-family:Helvetica,Arial,sans-serif;font-size:14px;">Your Supiri.Lk email service is configured correctly. This is a test message.</p>',
    text: 'Your Supiri.Lk email service is configured correctly. This is a test message.',
    type: 'Test',
    productName: 'SMTP test',
  });

  console.log('Result:', result);
  process.exit(result.ok ? 0 : 1);
})();
