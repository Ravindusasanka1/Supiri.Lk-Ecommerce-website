// Image upload and download routes, with Firebase and the Image model faked (EER-88).
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const express = require('express');

// Fake ../firebase before anything loads requireAdmin.
const firebasePath = require.resolve('../firebase');
require.cache[firebasePath] = {
  id: firebasePath,
  filename: firebasePath,
  loaded: true,
  exports: {
    auth: {
      verifyIdToken: async (t) => {
        if (t !== 'admin') throw new Error('bad token');
        return { uid: 'u1', email: 'admin@example.com', admin: true };
      },
    },
  },
};

const Image = require('../models/Image');
const uploadsRouter = require('../routes/uploads');

const saved = new Map();
Image.create = async (doc) => {
  const _id = '0123456789abcdef01234567';
  saved.set(_id, doc);
  return { _id, ...doc };
};
Image.findById = async (id) => saved.get(id) || null;

let server;
let base;
before(async () => {
  const app = express();
  app.use('/api/uploads', uploadsRouter);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server && server.close());

function send(bytes, type, token = 'admin') {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), 'photo');
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  return fetch(base + '/api/uploads/image', { method: 'POST', headers, body: form });
}

test('an admin upload is stored and can be read back publicly from another origin', async () => {
  const res = await send(Buffer.from('png-bytes'), 'image/png');
  assert.strictEqual(res.status, 201);
  const { url } = await res.json();
  const img = await fetch(url);
  assert.strictEqual(img.status, 200);
  assert.strictEqual(img.headers.get('content-type'), 'image/png');
  assert.strictEqual(img.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.strictEqual(await img.text(), 'png-bytes');
});

test('uploads need an admin, a safe image type and at most 2 MB', async () => {
  assert.strictEqual((await send('x', 'image/png', null)).status, 401);
  assert.strictEqual((await send('<svg/>', 'image/svg+xml')).status, 400);
  assert.strictEqual((await send(Buffer.alloc(2 * 1024 * 1024 + 1), 'image/png')).status, 400);
});

test('unknown or malformed image ids return 404', async () => {
  assert.strictEqual((await fetch(base + '/api/uploads/image/ffffffffffffffffffffffff')).status, 404);
  assert.strictEqual((await fetch(base + '/api/uploads/image/nope')).status, 404);
});
