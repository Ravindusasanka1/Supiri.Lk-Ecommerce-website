/**
 * Tests that cancelling an order gives the right stock back (PATCH /api/orders/:id/status).
 * Run from server/:  node --test test/cod-cancel-stock.test.js
 *
 * Rule: stock is held by a Paid order, and by a Cash on Delivery order from the moment it is
 * placed. Stock is given back only for orders that are holding it.
 *
 * No MongoDB is needed: the Order model and the Product model are replaced with fakes.
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');

const Order = require('../models/Order');
const Product = require('../models/Product');
const notify = require('../utils/notify');

// Stop the real order emails from being sent during tests. routes/orders.js reads this function
// when it loads, so it must be replaced first.
notify.notifyOrderStatus = async () => {};
const ordersRouter = require('../routes/orders');

const ORDER_ID = '64b000000000000000000001';
const ITEMS = [{ productId: 1, name: 'Oxford Casual Shirt', qty: 2, price: 4990 }];

let server;
let baseUrl;
let stockChanges;
let order;

beforeEach(() => {
  stockChanges = [];
  Product.updateOne = async (filter, update) => { stockChanges.push({ id: filter.legacyId, by: update.$inc.stock }); return { modifiedCount: 1 }; };
});

// Makes a fake order document with the given state.
function makeOrder(fields) {
  order = {
    _id: ORDER_ID,
    items: ITEMS,
    status: 'Pending',
    paymentMethod: 'Cash on Delivery',
    stockReserved: false,
    statusHistory: [],
    async save() { return this; },
    ...fields,
  };
  Order.findById = async () => order;
  return order;
}

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/orders', ordersRouter);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/orders`;
});
after(() => server && server.close());

const cancel = () => fetch(`${baseUrl}/${ORDER_ID}/status`, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ status: 'Cancelled' }),
});

test('cancelling a Pending Cash on Delivery order gives its reserved stock back', async () => {
  makeOrder({ status: 'Pending', paymentMethod: 'Cash on Delivery', stockReserved: true });
  const res = await cancel();
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(stockChanges, [{ id: 1, by: 2 }]);
});

test('cancelling a Pending card order does not change stock (it never took any)', async () => {
  makeOrder({ status: 'Pending', paymentMethod: 'Card', stockReserved: false });
  assert.strictEqual((await cancel()).status, 200);
  assert.deepStrictEqual(stockChanges, []);
});

test('cancelling a Paid card order gives its stock back', async () => {
  makeOrder({ status: 'Paid', paymentMethod: 'Card', stockReserved: false });
  assert.strictEqual((await cancel()).status, 200);
  assert.deepStrictEqual(stockChanges, [{ id: 1, by: 2 }]);
});

test('cancelling a Paid Cash on Delivery order gives its reserved stock back', async () => {
  makeOrder({ status: 'Paid', paymentMethod: 'Cash on Delivery', stockReserved: true });
  assert.strictEqual((await cancel()).status, 200);
  assert.deepStrictEqual(stockChanges, [{ id: 1, by: 2 }]);
});

test('a Cash on Delivery order from before stock was reserved gives nothing back', async () => {
  makeOrder({ status: 'Pending', paymentMethod: 'Cash on Delivery', stockReserved: false });
  assert.strictEqual((await cancel()).status, 200);
  assert.deepStrictEqual(stockChanges, []);
});
