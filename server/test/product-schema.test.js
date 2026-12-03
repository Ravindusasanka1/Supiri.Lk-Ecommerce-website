/**
 * Tests for the canonical product schema, Mongoose alignment, public/admin route access,
 * and checkout price consistency (EER-101).
 * Run from server/: npm run test:schema
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');

// Fake ../firebase before anything loads requireAuth/requireAdmin.
const TOKENS = {
  customer: { uid: 'u1', email: 'customer@example.com', email_verified: true },
  admin: { uid: 'u2', email: 'admin@example.com', email_verified: true, admin: true },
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

const {
  CATEGORIES,
  FIELD_DEFS,
  normalizeProduct,
  validateProductInput,
} = require('../../shared/product-schema');
const Product = require('../models/Product');
const productsRouter = require('../routes/products');
const { SEED_PRODUCTS } = require('../seed');
const { priceCart } = require('../utils/checkout');

const CANONICAL_KEYS = Object.keys(FIELD_DEFS).sort();

test('Mongoose Product schema paths stay aligned with shared FIELD_DEFS', () => {
  for (const key of Object.keys(FIELD_DEFS)) {
    const mongoPath = FIELD_DEFS[key].mongoPath || key;
    assert.ok(
      Product.schema.path(mongoPath),
      `Expected Mongoose Product schema to define path "${mongoPath}" for canonical field "${key}"`
    );
  }

  const expectedMongoPaths = new Set(
    Object.keys(FIELD_DEFS).map((k) => FIELD_DEFS[k].mongoPath || k)
  );
  const internalPaths = new Set(['_id', '__v', 'createdAt', 'updatedAt']);

  for (const pathName of Object.keys(Product.schema.paths)) {
    const topLevel = pathName.split('.')[0];
    if (internalPaths.has(topLevel)) continue;
    assert.ok(
      expectedMongoPaths.has(topLevel),
      `Unexpected Mongoose path "${topLevel}" not present in shared FIELD_DEFS`
    );
  }

  assert.deepStrictEqual(Product.CATEGORIES, CATEGORIES);
});

test('normalizeProduct returns exact canonical keys and coerces/trims consistently', () => {
  const dto = normalizeProduct({
    _id: '507f1f77bcf86cd799439011',
    legacyId: 4,
    sku: ' sh-lin-04 ',
    name: '  Linen Shirt  ',
    category: 'Shirts',
    description: '  French flax  ',
    price: '5990',
    stock: '18.9',
    sizes: [' M ', '', 'L'],
    outOfStockSizes: [' S '],
    colors: [{ name: ' White ', hex: '#ffffff', image: ' assets/p.jpg ' }],
    tag: ' NEW ',
    look: [{ productId: '3', size: ' 32 ', color: ' Cream ' }, { productId: 0 }],
    extraSecretField: 'should-be-stripped',
  });

  assert.deepStrictEqual(Object.keys(dto).sort(), CANONICAL_KEYS);
  assert.strictEqual(dto.id, 4);
  assert.strictEqual(dto.sku, 'SH-LIN-04');
  assert.strictEqual(dto.name, 'Linen Shirt');
  assert.strictEqual(dto.description, 'French flax');
  assert.strictEqual(dto.price, 5990);
  assert.strictEqual(dto.stock, 18);
  assert.deepStrictEqual(dto.sizes, ['M', 'L']);
  assert.deepStrictEqual(dto.outOfStockSizes, ['S']);
  assert.deepStrictEqual(dto.colors, [{ name: 'White', hex: '#ffffff', image: 'assets/p.jpg' }]);
  assert.strictEqual(dto.tag, 'NEW');
  assert.strictEqual(dto.active, true);
  assert.deepStrictEqual(dto.look, [{ productId: 3, size: '32', color: 'Cream' }]);
  assert.strictEqual(dto._id, undefined);
  assert.strictEqual(dto.extraSecretField, undefined);
});

test('validateProductInput enforces required fields and canonical rules', () => {
  const ok = validateProductInput({
    name: 'Test Polo',
    sku: 'ts-pol-99',
    category: 'T-Shirts',
    price: 3500,
    stock: 10,
    colors: [{ name: 'Black', hex: '#111111', image: '' }],
    look: [{ productId: 1, size: 'M', color: 'White' }],
  });
  assert.strictEqual(ok.valid, true);
  assert.strictEqual(ok.value.sku, 'TS-POL-99');

  const bad = validateProductInput({
    name: '',
    sku: 'bad sku',
    category: 'Shoes',
    price: -10,
    stock: 1.5,
    colors: [{ name: 'Red', hex: 'not-hex' }],
    look: [{ productId: 0 }],
  });
  assert.strictEqual(bad.valid, false);
  assert.ok(bad.errors.length >= 6);
});

test('SEED_PRODUCTS prices and first valid size+color match priceCart()', () => {
  assert.strictEqual(SEED_PRODUCTS.length, 7);
  for (const p of SEED_PRODUCTS) {
    const res = priceCart(SEED_PRODUCTS, [
      { id: p.legacyId, size: p.sizes[0], color: p.colors[0].name, qty: 1 },
    ]);
    assert.strictEqual(res.items.length, 1);
    assert.strictEqual(res.items[0].price, p.price);
    assert.strictEqual(res.subtotal, p.price);
  }
});

// Route access & DTO tests --------------------------------------------------
let server;
let base;
let mockDocs;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/products', productsRouter);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server && server.close());

beforeEach(() => {
  mockDocs = [
    { ...SEED_PRODUCTS[0], _id: 'mongo-1' },
    { ...SEED_PRODUCTS[1], _id: 'mongo-2', active: false },
  ];

  Product.find = (filter) => {
    const excludeInactive =
      JSON.stringify(filter).includes('"active":{"$ne":false}') ||
      (filter && filter.active && filter.active.$ne === false);
    const rows = excludeInactive ? mockDocs.filter((d) => d.active !== false) : mockDocs.slice();
    return { sort: async () => rows };
  };

  Product.findOne = async (query) => {
    return (
      mockDocs.find((d) => {
        if (query.legacyId !== undefined && d.legacyId !== query.legacyId) return false;
        if (query.active && query.active.$ne === false && d.active === false) return false;
        return true;
      }) || null
    );
  };
});

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.token) headers.Authorization = 'Bearer ' + options.token;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

test('GET /api/products is public, returns only active products with canonical keys', async () => {
  const res = await api('/api/products');
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.data.length, 1);
  assert.strictEqual(res.data[0].id, 1);
  assert.deepStrictEqual(Object.keys(res.data[0]).sort(), CANONICAL_KEYS);
  assert.strictEqual(res.data[0]._id, undefined);
});

test('GET /api/products/:id returns active product publicly and 404 for inactive', async () => {
  const activeRes = await api('/api/products/1');
  assert.strictEqual(activeRes.status, 200);
  assert.strictEqual(activeRes.data.id, 1);

  const inactiveRes = await api('/api/products/2');
  assert.strictEqual(inactiveRes.status, 404);
});

test('GET /api/products?all=1 requires admin and includes inactive products for admins', async () => {
  assert.strictEqual((await api('/api/products?all=1')).status, 401);
  assert.strictEqual((await api('/api/products?all=1', { token: 'customer' })).status, 403);

  const adminRes = await api('/api/products?all=1', { token: 'admin' });
  assert.strictEqual(adminRes.status, 200);
  assert.strictEqual(adminRes.data.length, 2);
});

test('POST/PUT/DELETE/PATCH on /api/products require admin (401 anonymous, 403 customer)', async () => {
  const payload = {
    name: 'New Shirt',
    sku: 'SH-NEW-99',
    category: 'Shirts',
    price: 4500,
    stock: 5,
  };

  assert.strictEqual((await api('/api/products', { method: 'POST', body: payload })).status, 401);
  assert.strictEqual((await api('/api/products', { method: 'POST', token: 'customer', body: payload })).status, 403);
  assert.strictEqual((await api('/api/products/1', { method: 'PUT', body: { price: 5000 } })).status, 401);
  assert.strictEqual((await api('/api/products/1', { method: 'DELETE' })).status, 401);
  assert.strictEqual((await api('/api/products/1/stock', { method: 'PATCH', body: { stock: 9 } })).status, 401);
});
