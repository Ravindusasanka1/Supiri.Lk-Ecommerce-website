/**
 * Tests for the customer order-detail DTO and the legacy order serializer (EER-81).
 * Pure serializer tests: no database, HTTP server or Firebase required.
 * Run from server/: node --test test/order-detail.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert');
const { toCustomerOrderDetail, toLegacyOrder } = require('../utils/serializers');

// Fields the customer detail endpoint must never expose. They are internal, sensitive,
// or belong to the admin screens only.
const WITHHELD_FIELDS = [
  '_id',
  'customer',
  'customerEmail',
  'notes',
  'stripeSessionId',
  'stripePaymentIntentId',
  'paymentIssue',
];

function fullOrder(overrides = {}) {
  return {
    _id: 'order-id',
    customer: 'customer-id',
    orderRef: 'SUP-A44912D5',
    customerName: 'Kamal Perera',
    customerEmail: 'kamal@example.com',
    customerPhone: '077 123 4567',
    shippingAddress: {
      line1: '12 Galle Road',
      line2: 'Apt 4',
      city: 'Colombo',
      district: 'Colombo',
      postalCode: '00300',
    },
    items: [
      { productId: 1, name: 'Linen Shirt', size: 'M', color: 'Sand', qty: 2, price: 4000 },
      { productId: 2, name: 'Cotton Scarf', size: '', color: '', qty: 1, price: 1500 },
    ],
    subtotal: 9500,
    deliveryFee: 350,
    totalAmount: 9850,
    status: 'Paid',
    paymentMethod: 'Card',
    notes: 'Leave at the gate',
    stripeSessionId: 'cs_test_1',
    stripePaymentIntentId: 'pi_test_1',
    paymentIssue: 'card_declined',
    statusHistory: [
      { status: 'Pending', changedAt: new Date('2026-10-01T10:00:00.000Z') },
      { status: 'Paid', changedAt: new Date('2026-10-01T10:05:00.000Z') },
    ],
    createdAt: new Date('2026-10-01T09:59:00.000Z'),
    ...overrides,
  };
}

test('returns exactly the documented detail fields', () => {
  const detail = toCustomerOrderDetail(fullOrder());
  assert.deepStrictEqual(Object.keys(detail).sort(), [
    'customerName',
    'customerPhone',
    'date',
    'deliveryFee',
    'items',
    'orderRef',
    'paymentMethod',
    'placedAt',
    'shippingAddress',
    'status',
    'statusHistory',
    'subtotal',
    'totalAmount',
  ]);
});

test('serializes the reference, dates, items, totals and address', () => {
  const detail = toCustomerOrderDetail(fullOrder());

  assert.strictEqual(detail.orderRef, 'SUP-A44912D5');
  assert.strictEqual(detail.date, '2026-10-01');
  assert.strictEqual(detail.placedAt, '2026-10-01T09:59:00.000Z');
  assert.strictEqual(detail.status, 'Paid');
  assert.strictEqual(detail.paymentMethod, 'Card');
  assert.strictEqual(detail.customerName, 'Kamal Perera');
  assert.strictEqual(detail.customerPhone, '077 123 4567');

  assert.deepStrictEqual(detail.items, [
    { productId: 1, name: 'Linen Shirt', size: 'M', color: 'Sand', qty: 2, price: 4000, lineTotal: 8000 },
    { productId: 2, name: 'Cotton Scarf', size: '', color: 'Standard', qty: 1, price: 1500, lineTotal: 1500 },
  ]);
  assert.strictEqual(detail.subtotal, 9500);
  assert.strictEqual(detail.deliveryFee, 350);
  assert.strictEqual(detail.totalAmount, 9850);

  assert.deepStrictEqual(detail.shippingAddress, {
    line1: '12 Galle Road',
    line2: 'Apt 4',
    city: 'Colombo',
    district: 'Colombo',
    postalCode: '00300',
  });
});

test('withholds every internal field', () => {
  const detail = toCustomerOrderDetail(fullOrder());
  for (const key of WITHHELD_FIELDS) {
    assert.strictEqual(key in detail, false, `${key} must not be exposed to the customer`);
  }
  assert.strictEqual(JSON.stringify(detail).includes('kamal@example.com'), false);
  assert.strictEqual(JSON.stringify(detail).includes('cs_test_1'), false);
});

test('maps status history to ISO timestamps, oldest first', () => {
  const detail = toCustomerOrderDetail(fullOrder());
  assert.deepStrictEqual(detail.statusHistory, [
    { status: 'Pending', changedAt: '2026-10-01T10:00:00.000Z' },
    { status: 'Paid', changedAt: '2026-10-01T10:05:00.000Z' },
  ]);
});

test('falls back to the current status when history is empty', () => {
  const detail = toCustomerOrderDetail(fullOrder({ status: 'Shipped', statusHistory: [] }));
  assert.deepStrictEqual(detail.statusHistory, [
    { status: 'Shipped', changedAt: '2026-10-01T09:59:00.000Z' },
  ]);
});

test('repairs a history entry that has no timestamp', () => {
  const detail = toCustomerOrderDetail(fullOrder({ statusHistory: [{ status: 'Pending' }] }));
  assert.deepStrictEqual(detail.statusHistory, [
    { status: 'Pending', changedAt: '2026-10-01T09:59:00.000Z' },
  ]);
});

test('handles a bare order without throwing and uses safe defaults', () => {
  const detail = toCustomerOrderDetail({
    orderRef: 'SUP-1024',
    createdAt: new Date('2026-10-02T00:00:00.000Z'),
    status: 'Pending',
    totalAmount: 8480,
  });

  assert.deepStrictEqual(detail.items, []);
  assert.deepStrictEqual(detail.shippingAddress, {
    line1: '',
    line2: '',
    city: '',
    district: '',
    postalCode: '',
  });
  assert.strictEqual(detail.paymentMethod, 'Cash on Delivery');
  assert.strictEqual(detail.subtotal, 0);
  assert.strictEqual(detail.deliveryFee, 0);
  assert.strictEqual(detail.totalAmount, 8480);
  assert.deepStrictEqual(detail.statusHistory, [
    { status: 'Pending', changedAt: '2026-10-02T00:00:00.000Z' },
  ]);
});

test('coerces numeric strings and computes line totals', () => {
  const detail = toCustomerOrderDetail(fullOrder({
    subtotal: '100',
    deliveryFee: '350',
    totalAmount: '450',
    items: [{ productId: '3', name: 'Belt', size: 'L', color: 'Brown', qty: '2', price: '50' }],
  }));

  assert.strictEqual(detail.subtotal, 100);
  assert.strictEqual(detail.deliveryFee, 350);
  assert.strictEqual(detail.totalAmount, 450);
  assert.deepStrictEqual(detail.items, [
    { productId: 3, name: 'Belt', size: 'L', color: 'Brown', qty: 2, price: 50, lineTotal: 100 },
  ]);
});

const LIST_ITEMS = [
  { productId: 1, name: 'Linen Shirt', size: 'M', color: 'Sand', qty: 2, price: 4000, lineTotal: 8000 },
  { productId: 2, name: 'Cotton Scarf', size: '', color: 'Standard', qty: 1, price: 1500, lineTotal: 1500 },
];

test('serializes the legacy admin order shape with paymentMethod and items', () => {
  assert.deepStrictEqual(toLegacyOrder(fullOrder()), {
    id: 'order-id',
    orderRef: 'SUP-A44912D5',
    customer: 'Kamal Perera',
    date: '2026-10-01',
    amount: 9850,
    status: 'Paid',
    paymentMethod: 'Card',
    items: LIST_ITEMS,
  });
});

test('the order list items match the customer detail items exactly', () => {
  const order = fullOrder();
  assert.deepStrictEqual(toLegacyOrder(order).items, toCustomerOrderDetail(order).items);
  assert.deepStrictEqual(toLegacyOrder(order).items, LIST_ITEMS);
});

test('the order list defaults items to [] when the order has no items', () => {
  const list = toLegacyOrder({ _id: 'o1', orderRef: 'SUP-1', createdAt: new Date('2026-10-02T00:00:00.000Z'), totalAmount: 100 });
  assert.deepStrictEqual(list.items, []);
  assert.deepStrictEqual(toLegacyOrder({ _id: 'o1', items: null, createdAt: new Date('2026-10-02T00:00:00.000Z') }).items, []);
});

test('the order list keeps every other field name', () => {
  assert.deepStrictEqual(Object.keys(toLegacyOrder(fullOrder())).sort(), [
    'amount',
    'customer',
    'date',
    'id',
    'items',
    'orderRef',
    'paymentMethod',
    'status',
  ]);
});

test('the order list leaves out internal fields, as the detail does', () => {
  const list = toLegacyOrder(fullOrder());
  // "customer" is the customer's name in the list (an existing field), not the internal id.
  for (const key of WITHHELD_FIELDS.filter((k) => k !== 'customer')) {
    assert.strictEqual(key in list, false, `${key} must not be in the order list`);
  }
  assert.strictEqual(JSON.stringify(list).includes('kamal@example.com'), false);
});

test('toLegacyOrder falls back to Cash on Delivery when paymentMethod is missing or empty', () => {
  assert.deepStrictEqual(toLegacyOrder(fullOrder({ paymentMethod: undefined })), {
    id: 'order-id',
    orderRef: 'SUP-A44912D5',
    customer: 'Kamal Perera',
    date: '2026-10-01',
    amount: 9850,
    status: 'Paid',
    paymentMethod: 'Cash on Delivery',
    items: LIST_ITEMS,
  });
  assert.strictEqual(
    toLegacyOrder(fullOrder({ paymentMethod: '' })).paymentMethod,
    'Cash on Delivery'
  );
});
