// Verification for the Nodemailer service (EER-115).
// Runs without MongoDB or SMTP credentials: the transport falls back to
// Nodemailer's json mode, and delivery-log writes are skipped because no
// database connection is open.
//
//   node scripts/verify-mail.js
const assert = require('assert');
const templates = require('../utils/emailTemplates');
const mailer = require('../utils/mailer');

let passed = 0;

async function check(name, fn) {
  await fn();
  passed += 1;
  console.log('  ok  ' + name);
}

const order = {
  _id: '64b000000000000000000001',
  orderRef: 'SUP-1042',
  customerName: 'Kamal <script>alert(1)</script>',
  customerEmail: 'kamal@example.com',
  status: 'Paid',
  items: [
    { name: 'Oxford Casual Shirt', size: 'M', color: 'White', qty: 2, price: 4990 },
    { name: 'Linen Trousers', size: '32', color: 'Sand', qty: 1, price: 6500 },
  ],
  subtotal: 16480,
  deliveryFee: 350,
  totalAmount: 16830,
  shippingAddress: {
    line1: '12 Galle Road',
    line2: 'Apartment 4B',
    city: 'Colombo 03',
    district: 'Colombo',
    postalCode: '00300',
  },
};

const alert = {
  _id: '64b000000000000000000002',
  productId: 1,
  productName: 'Oxford Casual Shirt',
  size: 'M',
  color: 'White',
  contact: 'kamal@example.com',
  channel: 'Email',
  status: 'Active',
};

const product = {
  legacyId: 1,
  name: 'Oxford Casual Shirt',
  price: 4990,
  image: 'assets/products/oxford-shirt.jpg',
};

(async () => {
  console.log('Email templates');

  await check('formats LKR amounts with thousands separators', () => {
    assert.strictEqual(templates.formatMoney(4990), 'Rs. 4,990.00');
    assert.strictEqual(templates.formatMoney(0), 'Rs. 0.00');
    assert.strictEqual(templates.formatMoney(undefined), 'Rs. 0.00');
  });

  await check('order email carries the reference, status, items and total', () => {
    const mail = templates.orderStatusEmail(order, 'Paid');
    assert.ok(mail.subject.includes('SUP-1042'));
    assert.ok(mail.subject.includes('Payment received'));
    assert.ok(mail.html.includes('SUP-1042'));
    assert.ok(mail.html.includes('Oxford Casual Shirt'));
    assert.ok(mail.html.includes('Rs. 16,830.00'));
    assert.ok(mail.text.includes('Status: Paid'));
    assert.ok(mail.text.includes('12 Galle Road'));
  });

  await check('order email escapes customer-supplied HTML', () => {
    const mail = templates.orderStatusEmail(order, 'Paid');
    assert.ok(!mail.html.includes('<script>alert(1)</script>'));
    assert.ok(mail.html.includes('&lt;script&gt;'));
  });

  await check('order email falls back to the stored status for unknown values', () => {
    const mail = templates.orderStatusEmail(order, 'NotAStatus');
    assert.ok(mail.subject.includes('Payment received'));
  });

  await check('restock email links back to the product', () => {
    const mail = templates.restockEmail(alert, product);
    assert.ok(mail.subject.includes('Oxford Casual Shirt'));
    assert.ok(mail.subject.includes('(M)'));
    assert.ok(mail.html.includes('product.html?id=1'));
    assert.ok(mail.html.includes('Rs. 4,990.00'));
    assert.ok(mail.text.includes('Size M'));
  });

  console.log('Mailer');

  await check('reports preview mode when SMTP_HOST is empty', () => {
    delete process.env.SMTP_HOST;
    mailer.resetTransport();
    assert.strictEqual(mailer.isMailConfigured(), false);
  });

  await check('reads SMTP settings and implies secure mode on port 465', () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'mailer@example.com';
    process.env.SMTP_PASS = 'secret';
    const config = mailer.readSmtpConfig();
    assert.strictEqual(config.host, 'smtp.example.com');
    assert.strictEqual(config.port, 465);
    assert.strictEqual(config.secure, true);
    assert.deepStrictEqual(config.auth, { user: 'mailer@example.com', pass: 'secret' });
    assert.strictEqual(mailer.isMailConfigured(), true);
    mailer.resetTransport();
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
  });

  await check('skips an invalid recipient without throwing', async () => {
    const result = await mailer.sendMail({
      to: 'not-an-email',
      subject: 'Test',
      text: 'Test',
      type: 'Test',
    });
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.status, 'Skipped');
  });

  await check('sends through the json transport when SMTP is not configured', async () => {
    mailer.resetTransport();
    const mail = templates.orderStatusEmail(order, 'Shipped');
    const result = await mailer.sendMail({
      to: order.customerEmail,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      type: 'Order Status',
      order,
    });
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.status, 'Sent');
    assert.strictEqual(result.provider, 'json');
  });

  await check('exposes a transport health check', async () => {
    const result = await mailer.verifyTransport();
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.mode, 'json');
  });

  mailer.resetTransport();
  console.log('\n' + passed + ' checks passed.');
})().catch((err) => {
  console.error('\nEmail verification failed:');
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
