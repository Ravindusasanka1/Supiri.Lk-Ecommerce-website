const express = require('express');
const Product = require('../models/Product');
const { toLegacyProduct } = require('../utils/serializers');
const { readSearchTerm, textFilter } = require('../utils/search');
const { toPublicError, logServerError } = require('../utils/errors');
const { notifyRestockSubscribers } = require('../utils/notify');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');

const router = express.Router();
const productIdOptions = { params: { status: 404, message: 'Product not found' } };

function handleProductError(res, err, context = 'products route') {
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors)
      .map((e) => e.message)
      .join(', ');
    return res.status(400).json({ error: message });
  }
  if (err.code === 11000) {
    if (err.keyPattern && err.keyPattern.sku) {
      return res.status(400).json({ error: 'SKU already exists' });
    }
    return res.status(400).json({ error: 'Duplicate key error' });
  }
  logServerError(context, err);
  const { status, message } = toPublicError(err);
  return res.status(status).json({ error: message });
}

router.get('/', validate({ query: schemas.searchQuery }), async (req, res) => {
  try {
    const term = readSearchTerm(req);
    const products = await Product.find(
      textFilter(term, ['name', 'sku', 'category', 'description', 'tag', 'sizes', 'colors.name'])
    ).sort({ legacyId: 1 });
    return res.status(200).json(products.map(toLegacyProduct));
  } catch (err) {
    logServerError('GET /api/products', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

router.post('/', validate({ body: schemas.createProduct }), async (req, res) => {
  try {
    const { name, sku, category, price, stock, sizes, colors } = req.body;

    const existing = await Product.findOne({ sku });
    if (existing) {
      return res.status(400).json({ error: 'SKU already exists' });
    }

    const highest = await Product.findOne().sort({ legacyId: -1 }).select('legacyId').lean();
    const legacyId = ((highest && highest.legacyId) || 0) + 1;

    const product = await Product.create({
      legacyId,
      name,
      sku,
      category,
      price,
      stock,
      sizes: sizes || [],
      colors: colors || [],
    });

    return res.status(201).json(toLegacyProduct(product));
  } catch (err) {
    return handleProductError(res, err, 'POST /api/products');
  }
});

router.put(
  '/:id',
  validate({ params: schemas.productIdParam, body: schemas.updateProduct }, productIdOptions),
  async (req, res) => {
    try {
      const legacyId = req.params.id;

      const product = await Product.findOne({ legacyId });
      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }

      const body = req.body;

      if (Object.prototype.hasOwnProperty.call(body, 'sku')) {
        const duplicate = await Product.findOne({ sku: body.sku, _id: { $ne: product._id } });
        if (duplicate) {
          return res.status(400).json({ error: 'SKU already exists' });
        }
        product.sku = body.sku;
      }

      if (Object.prototype.hasOwnProperty.call(body, 'name')) {
        product.name = body.name;
      }
      if (Object.prototype.hasOwnProperty.call(body, 'category')) {
        product.category = body.category;
      }
      if (Object.prototype.hasOwnProperty.call(body, 'price')) {
        product.price = body.price;
      }
      if (Object.prototype.hasOwnProperty.call(body, 'stock')) {
        product.stock = body.stock;
      }
      if (Object.prototype.hasOwnProperty.call(body, 'sizes')) {
        product.sizes = body.sizes;
      }
      if (Object.prototype.hasOwnProperty.call(body, 'colors')) {
        product.colors = body.colors;
      }

      await product.save();
      return res.status(200).json(toLegacyProduct(product));
    } catch (err) {
      return handleProductError(res, err, 'PUT /api/products/:id');
    }
  }
);

router.delete(
  '/:id',
  validate({ params: schemas.productIdParam }, productIdOptions),
  async (req, res) => {
    try {
      const legacyId = req.params.id;

      const deleted = await Product.findOneAndDelete({ legacyId });
      if (!deleted) {
        return res.status(404).json({ error: 'Product not found' });
      }

      return res.status(200).json({ ok: true });
    } catch (err) {
      logServerError('DELETE /api/products/:id', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

router.patch(
  '/:id/stock',
  validate({ params: schemas.productIdParam, body: schemas.updateStock }, productIdOptions),
  async (req, res) => {
    try {
      const legacyId = req.params.id;

      const product = await Product.findOne({ legacyId });
      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }

      const previousStock = product.stock;
      product.stock = Math.max(0, req.body.stock);
      await product.save();

      // A manual restock (0 -> available) is the signal customers subscribed
      // to. Email failures are logged, never allowed to fail the stock update.
      if (previousStock <= 0 && product.stock > 0) {
        try {
          const result = await notifyRestockSubscribers(product);
          if (result.total > 0) {
            console.log(
              `[mail] restock ${product.name}: ${result.sent} sent, ${result.failed} failed, ${result.skipped} skipped`
            );
          }
        } catch (mailErr) {
          logServerError('PATCH /api/products/:id/stock email', mailErr);
        }
      }

      return res.status(200).json(toLegacyProduct(product));
    } catch (err) {
      return handleProductError(res, err, 'PATCH /api/products/:id/stock');
    }
  }
);

module.exports = router;

