/**
 * Tests for product deletion cleaning up uploaded images (fix/delete-product-images).
 * Deleting a product must also remove its uploaded photos from the images
 * collection, while catalogue files under assets/ (not database documents)
 * are ignored.
 * Run from server/: node --test test/product-delete-images.test.js
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const mongoose = require('mongoose');

// 1. Fake ../firebase before anything loads requireAdmin.
const TOKENS = {
  admin: { uid: 'u-admin', email: 'admin@example.com', email_verified: true, admin: true },
  user: { uid: 'u-user', email: 'user@example.com', email_verified: true, admin: false },
};
const firebasePath = require.resolve('../firebase');
require.cache[firebasePath] = {
  id: firebasePath,
  filename: firebasePath,
  loaded: true,
  exports: {
    auth: {
      verifyIdToken: async (t) => {
        if (!TOKENS[t]) throw new Error('bad token');
        return TOKENS[t];
      },
    },
  },
};

// 2. Fake ../services/email before ../utils/notify loads (products route imports it).
const emailPath = require.resolve('../services/email');
require.cache[emailPath] = {
  id: emailPath,
  filename: emailPath,
  loaded: true,
  exports: { sendMail: async () => ({ messageId: 'test' }) },
};

const Product = require('../models/Product');
const Image = require('../models/Image');
const productsRouter = require('../routes/products');

let server;
let base;
let productsStore;
let imagesStore;
let deleteManyCalls;

function uploadedUrl(id) {
  return `http://localhost:5000/api/uploads/image/${id}`;
}

function seedProduct(overrides = {}) {
  const product = {
    legacyId: 999,
    name: 'Delete Test Shirt',
    sku: 'DELTEST01',
    category: 'Shirts',
    price: 1000,
    stock: 1,
    sizes: ['M'],
    outOfStockSizes: [],
    colors: [],
    image: '',
    active: true,
    ...overrides,
  };
  productsStore.push(product);
  return product;
}

before(async () => {
  Product.findOne = async ({ legacyId }) =>
    productsStore.find((p) => String(p.legacyId) === String(legacyId)) || null;
  Product.findOneAndDelete = async ({ legacyId }) => {
    const idx = productsStore.findIndex((p) => String(p.legacyId) === String(legacyId));
    if (idx === -1) return null;
    return productsStore.splice(idx, 1)[0];
  };
  Image.deleteMany = async (filter) => {
    deleteManyCalls.push(filter);
    const ids = (filter._id && filter._id.$in) || [];
    const beforeCount = imagesStore.length;
    imagesStore = imagesStore.filter((d) => !ids.includes(String(d._id)));
    return { deletedCount: beforeCount - imagesStore.length };
  };

  const app = express();
  app.use(express.json());
  app.use('/api/products', productsRouter);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server && server.close());

beforeEach(() => {
  productsStore = [];
  imagesStore = [];
  deleteManyCalls = [];
});

async function del(id, token) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(`${base}/api/products/${id}`, { method: 'DELETE', headers });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

test('deleting a product removes its uploaded main and colour images', async () => {
  const mainId = new mongoose.Types.ObjectId();
  const colourId = new mongoose.Types.ObjectId();
  imagesStore = [{ _id: mainId }, { _id: colourId }, { _id: new mongoose.Types.ObjectId() }];
  seedProduct({
    image: uploadedUrl(mainId),
    colors: [
      { name: 'White', hex: '#ffffff', image: uploadedUrl(colourId) },
      { name: 'Light Blue', hex: '#9ecae1', image: 'assets/products/user-images/oxford-blue.jpg' },
    ],
  });

  const res = await del(999, 'admin');

  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(res.body, { ok: true });
  assert.strictEqual(productsStore.length, 0);
  assert.strictEqual(deleteManyCalls.length, 1);
  const ids = deleteManyCalls[0]._id.$in.map(String).sort();
  assert.deepStrictEqual(ids, [String(mainId), String(colourId)].sort());
  assert.strictEqual(imagesStore.length, 1, 'unrelated image document stays');
});

test('deleting a product with only catalogue images does not touch the images collection', async () => {
  seedProduct({
    image: 'assets/products/user-images/oxford-white.jpg',
    colors: [{ name: 'White', hex: '#ffffff', image: 'assets/products/user-images/oxford-white.jpg' }],
  });

  const res = await del(999, 'admin');

  assert.strictEqual(res.status, 200);
  assert.strictEqual(productsStore.length, 0);
  assert.strictEqual(deleteManyCalls.length, 0);
});

test('unknown product returns 404 and deletes no images', async () => {
  const res = await del(424242, 'admin');

  assert.strictEqual(res.status, 404);
  assert.strictEqual(deleteManyCalls.length, 0);
});

test('anonymous delete is rejected and deletes nothing', async () => {
  seedProduct({ image: uploadedUrl(new mongoose.Types.ObjectId()) });

  const res = await del(999, null);

  assert.strictEqual(res.status, 401);
  assert.strictEqual(productsStore.length, 1);
  assert.strictEqual(deleteManyCalls.length, 0);
});
