const express = require('express');
const Product = require('../models/Product');
const { toLegacyProduct } = require('../utils/serializers');
const { readSearchTerm, textFilter } = require('../utils/search');

const router = express.Router();

function handleProductError(res, err) {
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
  return res.status(500).json({ error: err.message });
}

router.get('/', async (req, res) => {
  try {
    const term = readSearchTerm(req);
    const products = await Product.find(
      textFilter(term, ['name', 'sku', 'category', 'description', 'tag', 'sizes', 'colors.name'])
    ).sort({ legacyId: 1 });
    return res.status(200).json(products.map(toLegacyProduct));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';

    if (!name || !sku) {
      return res.status(400).json({ error: 'Product name and SKU are required' });
    }

    const existing = await Product.findOne({ sku });
    if (existing) {
      return res.status(400).json({ error: 'SKU already exists' });
    }

    const highest = await Product.findOne().sort({ legacyId: -1 }).select('legacyId').lean();
    const legacyId = (highest && Number.isFinite(highest.legacyId) ? highest.legacyId : 0) + 1;

    const product = await Product.create({
      legacyId,
      name,
      sku,
      category: body.category,
      price: Number(body.price || 0),
      stock: Number(body.stock || 0),
      sizes: Array.isArray(body.sizes) ? body.sizes : [],
      colors: Array.isArray(body.colors) ? body.colors : [],
    });

    return res.status(201).json(toLegacyProduct(product));
  } catch (err) {
    return handleProductError(res, err);
  }
});

router.put('/:id', async (req, res) => {
  try {
    const legacyId = Number(req.params.id);
    if (!Number.isFinite(legacyId)) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const product = await Product.findOne({ legacyId });
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const body = req.body || {};

    if (Object.prototype.hasOwnProperty.call(body, 'sku')) {
      const nextSku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
      const duplicate = await Product.findOne({ sku: nextSku, _id: { $ne: product._id } });
      if (duplicate) {
        return res.status(400).json({ error: 'SKU already exists' });
      }
      product.sku = nextSku;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'name')) {
      product.name = body.name;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'category')) {
      product.category = body.category;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'price')) {
      product.price = Number(body.price);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'stock')) {
      product.stock = Number(body.stock);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'sizes')) {
      product.sizes = Array.isArray(body.sizes) ? body.sizes : [];
    }
    if (Object.prototype.hasOwnProperty.call(body, 'colors')) {
      product.colors = Array.isArray(body.colors) ? body.colors : [];
    }

    await product.save();
    return res.status(200).json(toLegacyProduct(product));
  } catch (err) {
    return handleProductError(res, err);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const legacyId = Number(req.params.id);
    if (!Number.isFinite(legacyId)) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const deleted = await Product.findOneAndDelete({ legacyId });
    if (!deleted) {
      return res.status(404).json({ error: 'Product not found' });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/stock', async (req, res) => {
  try {
    const body = req.body || {};
    const rawStock = body.stock;
    const parsedStock = Number(rawStock);

    if (
      rawStock === undefined ||
      rawStock === null ||
      rawStock === '' ||
      !Number.isFinite(parsedStock)
    ) {
      return res.status(400).json({ error: 'stock must be a number' });
    }

    const legacyId = Number(req.params.id);
    if (!Number.isFinite(legacyId)) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const product = await Product.findOne({ legacyId });
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    product.stock = Math.max(0, parsedStock);
    await product.save();

    return res.status(200).json(toLegacyProduct(product));
  } catch (err) {
    return handleProductError(res, err);
  }
});

module.exports = router;

