const test = require('node:test');
const assert = require('node:assert');
const { webpIfAvailable } = require('../utils/images');
const { toProductDTO } = require('../utils/serializers');

test('webpIfAvailable rewrites local raster product paths when .webp exists', () => {
  assert.strictEqual(
    webpIfAvailable('assets/products/user-images/oxford-white.jpg'),
    'assets/products/user-images/oxford-white.webp'
  );
  assert.strictEqual(
    webpIfAvailable('/assets/products/cutout/p1-white.png'),
    '/assets/products/cutout/p1-white.webp'
  );
  assert.strictEqual(
    webpIfAvailable('assets/products/p3-cream.webp'),
    'assets/products/p3-cream.webp'
  );
});

test('webpIfAvailable preserves remote URLs and missing files', () => {
  const remote = 'https://firebasestorage.googleapis.com/v0/b/demo/o/shirt.jpg?alt=media';
  assert.strictEqual(webpIfAvailable(remote), remote);
  assert.strictEqual(webpIfAvailable('assets/products/does-not-exist.jpg'), 'assets/products/does-not-exist.jpg');
  assert.strictEqual(webpIfAvailable(''), '');
  assert.strictEqual(webpIfAvailable(null), null);
});

test('toProductDTO rewrites stored legacy .jpg color images to .webp', () => {
  const dto = toProductDTO({
    legacyId: 1,
    sku: 'SH-OXF-01',
    name: 'Oxford Casual Shirt',
    category: 'Shirts',
    price: 4990,
    stock: 10,
    colors: [
      { name: 'White', hex: '#ffffff', image: 'assets/products/user-images/oxford-white.jpg' },
      { name: 'Custom', hex: '#111111', image: 'https://example.com/custom.png' },
    ],
  });
  assert.strictEqual(dto.colors[0].image, 'assets/products/user-images/oxford-white.webp');
  assert.strictEqual(dto.colors[1].image, 'https://example.com/custom.png');
});

test('toProductDTO rewrites the main product image to .webp when available', () => {
  const dto = toProductDTO({
    legacyId: 2,
    sku: 'TS-POL-02',
    name: 'Classic Polo',
    category: 'T-Shirts',
    image: 'assets/products/p2-black.jpg',
    colors: [{ name: 'Black', hex: '#111111', image: '' }],
  });
  assert.strictEqual(dto.image, 'assets/products/p2-black.webp');
});

test('toProductDTO preserves a remote main product image unchanged', () => {
  const remote = 'https://firebasestorage.googleapis.com/v0/b/demo/o/polo.jpg?alt=media';
  const dto = toProductDTO({
    legacyId: 2,
    sku: 'TS-POL-02',
    name: 'Classic Polo',
    category: 'T-Shirts',
    image: remote,
    colors: [{ name: 'Black', hex: '#111111', image: '' }],
  });
  assert.strictEqual(dto.image, remote);
});
