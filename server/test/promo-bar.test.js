/**
 * Tests for the storefront promo bar settings: request validation and the serialized shape.
 * Run from server/:  node --test test/promo-bar.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert');
const schemas = require('../validation/schemas');
const { toLegacyPromoBar } = require('../utils/serializers');

const valid = (body) => !schemas.updateSettings.validate(body).error;

test('a full promo bar update is accepted', () => {
  assert.ok(valid({
    promoBar: {
      enabled: true,
      backgroundColor: '#1a1a1a',
      textColor: '#ffffff',
      rotateSeconds: 6,
      slides: [
        { text: 'Black Friday: 50% off', linkText: 'Shop now', linkUrl: 'shop.html' },
        { text: 'Free delivery over Rs 10,000', linkUrl: '/cart.html' },
      ],
    },
  }));
});

test('a link must be https, a site path, or a page of this site', () => {
  assert.ok(valid({ promoBar: { slides: [{ text: 'a', linkUrl: 'https://example.com/sale' }] } }));
  assert.ok(valid({ promoBar: { slides: [{ text: 'a', linkUrl: '/shop.html' }] } }));
  assert.ok(!valid({ promoBar: { slides: [{ text: 'a', linkUrl: 'javascript:alert(1)' }] } }));
  assert.ok(!valid({ promoBar: { slides: [{ text: 'a', linkUrl: 'http-evil.example' }] } }));
});

test('more than 4 slides is rejected', () => {
  const five = [1, 2, 3, 4, 5].map((n) => ({ text: `Offer ${n}` }));
  assert.ok(!valid({ promoBar: { slides: five } }));
  assert.ok(valid({ promoBar: { slides: five.slice(0, 4) } }));
});

test('colours must be #rrggbb', () => {
  assert.ok(!valid({ promoBar: { backgroundColor: 'red' } }));
  assert.ok(!valid({ promoBar: { textColor: '#fff' } }));
  assert.ok(valid({ promoBar: { textColor: '#FFFFFF' } }));
});

test('rotation must be a whole number of seconds from 2 to 30', () => {
  assert.ok(!valid({ promoBar: { rotateSeconds: 1 } }));
  assert.ok(!valid({ promoBar: { rotateSeconds: 31 } }));
  assert.ok(!valid({ promoBar: { rotateSeconds: 4.5 } }));
  assert.ok(valid({ promoBar: { rotateSeconds: 4 } }));
});

test('an empty promo bar object is rejected, so a request must change something', () => {
  assert.ok(!valid({ promoBar: {} }));
});

test('the serializer fills defaults and drops slides with no text', () => {
  const out = toLegacyPromoBar({
    enabled: true,
    slides: [{ text: 'Sale', linkText: '', linkUrl: '/shop.html' }, { text: '', linkUrl: '/x' }],
  });
  assert.deepStrictEqual(out, {
    enabled: true,
    backgroundColor: '#000000',
    textColor: '#ffffff',
    rotateSeconds: 5,
    slides: [{ text: 'Sale', linkText: '', linkUrl: '/shop.html' }],
  });
});

test('the serializer handles a missing promo bar', () => {
  assert.deepStrictEqual(toLegacyPromoBar(undefined), {
    enabled: false,
    backgroundColor: '#000000',
    textColor: '#ffffff',
    rotateSeconds: 5,
    slides: [],
  });
});
