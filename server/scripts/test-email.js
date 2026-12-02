/**
 * EER-117: Ethereal test script for Nodemailer.
 * Uses nodemailer.createTestAccount() with no real credentials or .env values.
 */

const nodemailer = require('nodemailer');

async function main() {
  const testAccount = await nodemailer.createTestAccount();

  const transporter = nodemailer.createTransport({
    host: testAccount.smtp.host,
    port: testAccount.smtp.port,
    secure: testAccount.smtp.secure,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });

  const info = await transporter.sendMail({
    from: testAccount.user,
    to: testAccount.user,
    subject: 'EER-117 test',
    text: 'EER-117 Nodemailer Ethereal test email.',
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  console.log('Preview URL:', previewUrl);
}

main().catch((err) => {
  console.error('Failed to send Ethereal test email:', err.message);
  process.exit(1);
});
