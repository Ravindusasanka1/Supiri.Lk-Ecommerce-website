// Proves raw database and OpenSSL text never reaches API clients (EER-98).
require('dotenv').config();
const express = require('express');
const Product = require('../models/Product');
const productsRouter = require('../routes/products');
const { toPublicError } = require('../utils/errors');

let passed = 0;
let failed = 0;

function check(name, ok, detail) {
  if (ok) {
    passed += 1;
    console.log('PASS: ' + name);
  } else {
    failed += 1;
    console.log('FAIL: ' + name + (detail ? ' -> ' + detail : ''));
  }
}

function mkError(message, name, code) {
  const err = new Error(message);
  if (name) err.name = name;
  if (code) err.code = code;
  return err;
}

const TLS_TEXT =
  'Could not connect to any servers in your MongoDB Atlas cluster. One common reason is that you are trying to access the database from an IP that is not whitelisted. SSL routines:ssl3_read_bytes:tlsv1 alert internal error:SSL alert number 80';

function looksUnsafe(text) {
  return /ssl|tls|mongo|econnrefused|etimedout|enotfound|eai_again|topology|server selection|stack|at .+:\d+:\d+/i.test(
    String(text || '')
  );
}

(async () => {
  const tls = toPublicError(mkError(TLS_TEXT, 'MongooseServerSelectionError'));
  check('TLS server-selection error maps to 503', tls.status === 503);
  check('TLS message contains no driver text', !looksUnsafe(tls.message), tls.message);

  const refused = toPublicError(mkError('connect ECONNREFUSED 127.0.0.1:27017', 'MongoNetworkError', 'ECONNREFUSED'));
  check('Connection refused maps to 503', refused.status === 503);
  check('Connection-refused message is safe', !looksUnsafe(refused.message), refused.message);

  const closed = toPublicError(mkError('connection 5 to 127.0.0.1:27017 closed'));
  check('Closed-connection error maps to 503', closed.status === 503);

  const generic = toPublicError(mkError('Cannot read properties of undefined (reading "x")'));
  check('Unexpected error maps to 500', generic.status === 500);
  check('Unexpected error hides its raw text', !/Cannot read properties/.test(generic.message), generic.message);

  const app = express();
  app.use(
    '/api/products',
    (req, res, next) => {
      req.user = { uid: 'test', admin: true };
      next();
    },
    productsRouter
  );
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const port = server.address().port;
  const originalFind = Product.find;

  try {
    Product.find = () => {
      throw mkError(TLS_TEXT, 'MongooseServerSelectionError');
    };
    const res = await fetch('http://127.0.0.1:' + port + '/api/products');
    const body = await res.json();
    check('GET /api/products with a TLS failure returns 503', res.status === 503, String(res.status));
    check('The API body contains no driver text', !looksUnsafe(body.error), body.error);
    check('The API body still has a readable error field', typeof body.error === 'string' && body.error.length > 0);

    Product.find = () => {
      throw mkError('boom: internal detail 42');
    };
    const res2 = await fetch('http://127.0.0.1:' + port + '/api/products');
    const body2 = await res2.json();
    check('GET /api/products with an unexpected error returns 500', res2.status === 500, String(res2.status));
    check('The unexpected error text is not exposed', !/internal detail 42/.test(body2.error), body2.error);
  } finally {
    Product.find = originalFind;
    await new Promise((resolve) => server.close(resolve));
  }

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
})();

