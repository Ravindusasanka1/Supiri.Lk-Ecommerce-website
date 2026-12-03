// Run from server/: node --test   (no Stripe account, MongoDB or Firebase needed)
const { test } = require('node:test');
const assert = require('node:assert');

process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.FRONTEND_URL = 'http://127.0.0.1:5501';

const { priceCart, validateCustomer, normaliseSriLankanPhone, amountMatchesOrder, STRIPE_SESSION_ID } = require('../utils/checkout');
const { stripeWebhook } = require('../routes/checkout');
const { stripe } = require('../services/stripe');

const products = [
  { legacyId: 1, name: 'Oxford Casual Shirt', price: 4990, stock: 5, sizes: ['S', 'M', 'L'], outOfStockSizes: ['S'], colors: [{ name: 'White' }] },
  { legacyId: 2, name: 'Old Shirt', price: 100, stock: 9, sizes: ['M'], colors: [{ name: 'White' }], active: false },
];
const line = (o) => ({ id: 1, size: 'M', color: 'White', qty: 1, ...o });

test('prices come from the database, not the browser', () => {
  const r = priceCart(products, [line({ qty: 2, price: 1 })]);
  assert.deepStrictEqual([r.subtotal, r.deliveryFee, r.totalAmount], [9980, 350, 10330]);
  assert.strictEqual(r.items[0].price, 4990);
  assert.strictEqual(priceCart(products, [line({ qty: 3 })]).deliveryFee, 0); // free from Rs. 10,000
});

test('the admin delivery fee from Settings is applied', () => {
  const r = priceCart(products, [line({ qty: 1 })], { deliveryFee: 500 });
  assert.strictEqual(r.deliveryFee, 500);
  assert.strictEqual(r.totalAmount, 5490);
  // The free-delivery threshold still wins over a custom fee.
  assert.strictEqual(priceCart(products, [line({ qty: 3 })], { deliveryFee: 500 }).deliveryFee, 0);
  // Invalid values fall back to the default instead of charging something odd.
  assert.strictEqual(priceCart(products, [line({ qty: 1 })], { deliveryFee: -1 }).deliveryFee, 350);
});

test('rejects tampered or impossible carts', () => {
  const bad = [[], null, [line({ id: 99 })], [line({ id: 2 })], [line({ size: 'S' })], [line({ size: 'XXL' })],
    [line({ color: 'Pink' })], [line({ qty: 0 })], [line({ qty: -5 })], [line({ qty: 1.5 })], [line({ qty: 999 })],
    [line({ qty: 4 }), line({ size: 'L', qty: 2 })]]; // 6 wanted, 5 in stock
  for (const items of bad) assert.throws(() => priceCart(products, items), JSON.stringify(items));
});

test('validates delivery details', () => {
  const ok = { name: 'Kamal Perera', email: 'Kamal@Example.com', phone: '077 123 4567', address: 'No. 45, Galle Road', city: 'Colombo', district: 'Colombo', postalCode: '00300' };
  assert.strictEqual(validateCustomer(ok).email, 'kamal@example.com');
  assert.strictEqual(validateCustomer({ ...ok, name: '<script>Kamal Perera' }).name, 'scriptKamal Perera');
  for (const k of ['name', 'email', 'phone', 'address', 'city', 'district', 'postalCode']) assert.throws(() => validateCustomer({ ...ok, [k]: 'x' }), k);
});

test('blocks fake-looking addresses like the ones typed in testing', () => {
  const ok = { name: 'Kamal Perera', email: 'kamal@example.com', phone: '0771234567', address: 'No. 45, Galle Road', city: 'Colombo', district: 'Colombo', postalCode: '00300' };
  // Real-looking variations are accepted.
  assert.strictEqual(validateCustomer({ ...ok, name: 'K. Perera' }).name, 'K. Perera');
  assert.strictEqual(validateCustomer({ ...ok, city: 'Colombo 03' }).city, 'Colombo 03');
  assert.strictEqual(validateCustomer({ ...ok, district: 'Nuwara Eliya', postalCode: '22200', city: 'Nuwara Eliya' }).district, 'Nuwara Eliya');
  // Junk is rejected.
  const bad = [
    { name: 'hsajdsapiod' },                  // one word, not a full name
    { name: 'Kamal 123' },                    // numbers in a name
    { address: 'aaaaaaa' },                   // one key held down
    { address: '12345' },                     // no street name
    { city: '123' },                          // only numbers, no town name
    { district: 'Narnia' },                   // not a Sri Lankan district
    { postalCode: '1234' },                   // too short
    { postalCode: 'ABCDE' },                  // not digits
    { phone: '4654654525' },                  // not a Sri Lankan number
    { phone: '+1 202 555 0100' },             // foreign number
  ];
  for (const change of bad) assert.throws(() => validateCustomer({ ...ok, ...change }), JSON.stringify(change));
});

test('phone numbers are stored in one standard +94 form', () => {
  for (const typed of ['077 123 4567', '0771234567', '+94 77 123 4567', '94771234567', '077-123-4567']) {
    assert.strictEqual(normaliseSriLankanPhone(typed), '+94771234567', typed);
  }
  assert.strictEqual(normaliseSriLankanPhone('011 234 5678'), '+94112345678'); // Colombo landline
  assert.strictEqual(normaliseSriLankanPhone('0071234567'), null);
});

test('payment must match the order amount and currency', () => {
  assert.ok(amountMatchesOrder(1033000, 'lkr', { totalAmount: 10330 }));
  assert.ok(!amountMatchesOrder(100, 'lkr', { totalAmount: 10330 }));
  assert.ok(!amountMatchesOrder(1033000, 'usd', { totalAmount: 10330 }));
});

test('session ids must look like Stripe ids', () => {
  assert.ok(STRIPE_SESSION_ID.test('cs_test_a1B2c3D4e5F6g7H8'));
  for (const bad of ['', '{"$ne":1}', 'cs_test_<img>', 'pi_test_abcdefghijkl']) assert.ok(!STRIPE_SESSION_ID.test(bad));
});

function fakeRes() {
  return { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
}

test('webhook rejects a forged "payment succeeded" message', async () => {
  const payload = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { payment_status: 'paid' } } });
  const res = fakeRes();
  await stripeWebhook({ body: Buffer.from(payload), headers: { 'stripe-signature': 't=1,v1=fake' } }, res);
  assert.strictEqual(res.code, 400);
});

test('webhook accepts a message correctly signed by Stripe', async () => {
  const payload = JSON.stringify({ id: 'evt_2', object: 'event', type: 'checkout.session.completed', data: { object: { id: 'cs_test_x', metadata: {} } } });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_test_secret' });
  const res = fakeRes();
  await stripeWebhook({ body: Buffer.from(payload), headers: { 'stripe-signature': header } }, res);
  assert.strictEqual(res.code, 200);
});
