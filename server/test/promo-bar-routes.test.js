/**
 * Route tests for the promo bar: PUT /api/settings (admin) and GET /api/settings/public.
 * Run from server/:  node --test test/promo-bar-routes.test.js
 * The Settings model is replaced with an in-memory object, so no MongoDB is needed.
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const Settings = require('../models/Settings');
const settingsRouter = require('../routes/settings');
const publicSettingsRouter = require('../routes/publicSettings');

let doc;
function freshDoc() {
  const d = {
    storeName: 'Supiri.Lk',
    adminEmail: 'admin@supiri.test',
    deliveryFee: 350,
    threshold: 10,
    emailAlerts: true,
    maintenance: false,
    guestCheckout: true,
    promoBar: { enabled: false, backgroundColor: '#000000', textColor: '#ffffff', rotateSeconds: 5, slides: [] },
    set(path, value) {
      const [top, key] = path.split('.');
      d[top][key] = value;
    },
    async save() {},
  };
  return d;
}

let server;
let base;
before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/settings', settingsRouter);
  app.use('/api/settings/public', publicSettingsRouter);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server && server.close());

beforeEach(() => {
  doc = freshDoc();
  Settings.getSingleton = async () => doc;
});

test('PUT /api/settings changes only the promo fields that are sent', async () => {
  const res = await fetch(`${base}/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      promoBar: {
        enabled: true,
        backgroundColor: '#8b0000',
        slides: [{ text: '50% off Black Friday', linkText: 'Shop now', linkUrl: 'shop.html' }],
      },
    }),
  });
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.promoBar.enabled, true);
  assert.strictEqual(body.promoBar.backgroundColor, '#8b0000');
  assert.strictEqual(body.promoBar.textColor, '#ffffff');
  assert.strictEqual(body.promoBar.rotateSeconds, 5);
  assert.strictEqual(body.promoBar.slides[0].text, '50% off Black Friday');
  assert.strictEqual(body.storeName, 'Supiri.Lk');
  assert.strictEqual(doc.adminEmail, 'admin@supiri.test');
});

test('PUT /api/settings rejects a javascript: link and changes nothing', async () => {
  const res = await fetch(`${base}/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ promoBar: { enabled: true, slides: [{ text: 'x', linkUrl: 'javascript:alert(1)' }] } }),
  });
  assert.strictEqual(res.status, 400);
  assert.strictEqual(doc.promoBar.enabled, false);
  assert.deepStrictEqual(doc.promoBar.slides, []);
});

test('GET /api/settings/public returns the promo bar without private settings', async () => {
  doc.promoBar = {
    enabled: true,
    backgroundColor: '#111111',
    textColor: '#ffffff',
    rotateSeconds: 4,
    slides: [{ text: 'Free delivery', linkText: '', linkUrl: '' }, { text: '', linkText: '', linkUrl: '' }],
  };
  const res = await fetch(`${base}/settings/public`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.deepStrictEqual(body.promoBar, {
    enabled: true,
    backgroundColor: '#111111',
    textColor: '#ffffff',
    rotateSeconds: 4,
    slides: [{ text: 'Free delivery', linkText: '', linkUrl: '' }],
  });
  assert.strictEqual(body.adminEmail, undefined);
  assert.strictEqual(body.maintenance, undefined);
});
