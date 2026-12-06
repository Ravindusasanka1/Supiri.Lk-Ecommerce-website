/**
 * Tests for the storefront zero-stock guard in js/app.js (fix/zero-stock-storefront).
 * A product with aggregate stock 0 must be treated as sold out in every size,
 * whatever its size lists say — matching the server's checkout enforcement.
 * Run from server/: node --test test/zero-stock.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP_PATH = path.join(__dirname, '..', '..', 'js', 'app.js');
const appSource = fs.readFileSync(APP_PATH, 'utf8');

function loadHelpers() {
  const start = appSource.indexOf('function isProductSoldOut');
  const end = appSource.indexOf('window.isProductSoldOut');
  assert.ok(start !== -1 && end > start, 'sold-out helpers must exist in js/app.js');
  const slice = appSource.slice(start, end);
  const sandbox = {};
  vm.runInNewContext(slice + '\nthis.__helpers = { isProductSoldOut, getAvailableSizes };', sandbox);
  return sandbox.__helpers;
}

const { isProductSoldOut, getAvailableSizes } = loadHelpers();

// Spread into a host-realm array: deepStrictEqual also compares prototypes,
// and arrays created inside the vm sandbox have a different Array prototype.
const available = (p) => [...getAvailableSizes(p)];

test('stock 0 (or null product) is sold out', () => {
  assert.strictEqual(isProductSoldOut({ stock: 0 }), true);
  assert.strictEqual(isProductSoldOut({ stock: '0' }), true);
  assert.strictEqual(isProductSoldOut(null), true);
  assert.strictEqual(isProductSoldOut(undefined), true);
});

test('positive stock is not sold out', () => {
  assert.strictEqual(isProductSoldOut({ stock: 5 }), false);
  assert.strictEqual(isProductSoldOut({ stock: 1 }), false);
});

test('missing stock field falls back to the size lists (not sold out)', () => {
  assert.strictEqual(isProductSoldOut({}), false);
  assert.strictEqual(isProductSoldOut({ sizes: ['M'] }), false);
});

test('no sizes are available when sold out, whatever the lists say', () => {
  assert.deepStrictEqual(available({ stock: 0, sizes: ['30', '32', '34', '36'], outOfStockSizes: [] }), []);
  assert.deepStrictEqual(available({ stock: 0, sizes: ['M', 'L'], outOfStockSizes: ['L'] }), []);
  assert.deepStrictEqual(available(null), []);
});

test('available sizes exclude out-of-stock sizes when in stock', () => {
  assert.deepStrictEqual(
    available({ stock: 12, sizes: ['M', 'L', 'XL'], outOfStockSizes: ['XL'] }),
    ['M', 'L']
  );
  assert.deepStrictEqual(available({ stock: 3, sizes: ['M'] }), ['M']);
  assert.deepStrictEqual(available({ stock: 3 }), []);
});

test('addToCart and the size renderer both consult the sold-out guard', () => {
  assert.ok(appSource.includes('if (isProductSoldOut(p))'), 'addToCart must refuse sold-out products');
  assert.ok(appSource.includes('const soldOut = isProductSoldOut(p);'), 'size rendering must use the guard');
});
