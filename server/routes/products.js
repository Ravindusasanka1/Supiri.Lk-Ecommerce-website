const express = require('express');
const Product = require('../models/Product');
const Image = require('../models/Image');
const { toProductDTO } = require('../utils/serializers');
const { readSearchTerm, textFilter } = require('../utils/search');
const { toPublicError, logServerError } = require('../utils/errors');
const validate = require('../middleware/validate');
const requireAdmin = require('../middleware/requireAdmin');
const schemas = require('../validation/schemas');
const { notifyRestockSubscribers } = require('../utils/notify');

const router = express.Router();
const productIdOptions = { params: { status: 404, message: 'Product not found' } };

const MUTABLE_FIELDS = [
  'name',
  'category',
  'description',
  'price',
  'stock',
  'sizes',
  'outOfStockSizes',
  'colors',
  'tag',
  'image',
  'active',
  'look',
];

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

// Anonymous GET returns only active products; admins may pass ?all=1 to include inactive ones.
function requireAdminIfAll(req, res, next) {
  if (req.query.all === '1' || req.query.all === 'true') {
    return requireAdmin(req, res, next);
  }
  return next();
}

router.get('/', validate({ query: schemas.searchQuery }), requireAdminIfAll, async (req, res) => {
  try {
    const term = readSearchTerm(req);
    const includeInactive = req.query.all === '1' || req.query.all === 'true';
    const searchFilter = textFilter(term, [
      'name',
      'sku',
      'category',
      'description',
      'tag',
      'sizes',
      'colors.name',
    ]);
    const filter = includeInactive
      ? searchFilter
      : Object.keys(searchFilter).length > 0
        ? { $and: [searchFilter, { active: { $ne: false } }] }
        : { active: { $ne: false } };

    const products = await Product.find(filter).sort({ legacyId: 1 });
    return res.status(200).json(products.map(toProductDTO));
  } catch (err) {
    logServerError('GET /api/products', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

router.get(
  '/:id',
  validate({ params: schemas.productIdParam }, productIdOptions),
  requireAdminIfAll,
  async (req, res) => {
    try {
      const includeInactive = req.query.all === '1' || req.query.all === 'true';
      const query = includeInactive
        ? { legacyId: req.params.id }
        : { legacyId: req.params.id, active: { $ne: false } };
      const product = await Product.findOne(query);
      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }
      return res.status(200).json(toProductDTO(product));
    } catch (err) {
      logServerError('GET /api/products/:id', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

router.post('/', requireAdmin, validate({ body: schemas.createProduct }), async (req, res) => {
  try {
    const {
      name,
      sku,
      category,
      description,
      price,
      stock,
      sizes,
      outOfStockSizes,
      colors,
      tag,
      image,
      active,
      look,
    } = req.body;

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
      description: description || '',
      price,
      stock,
      sizes: sizes || [],
      outOfStockSizes: outOfStockSizes || [],
      colors: colors || [],
      tag: tag || '',
      image: image || '',
      active: active !== undefined ? active : true,
      look: look || [],
    });

    return res.status(201).json(toProductDTO(product));
  } catch (err) {
    return handleProductError(res, err, 'POST /api/products');
  }
});

router.put(
  '/:id',
  requireAdmin,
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

      for (const field of MUTABLE_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(body, field)) {
          product[field] = body[field];
        }
      }

      await product.save();
      return res.status(200).json(toProductDTO(product));
    } catch (err) {
      return handleProductError(res, err, 'PUT /api/products/:id');
    }
  }
);

router.delete(
  '/:id',
  requireAdmin,
  validate({ params: schemas.productIdParam }, productIdOptions),
  async (req, res) => {
    try {
      const legacyId = req.params.id;

      const product = await Product.findOne({ legacyId });
      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }

      const deleted = await Product.findOneAndDelete({ legacyId });
      if (!deleted) {
        return res.status(404).json({ error: 'Product not found' });
      }

      // Remove this product's uploaded photos from the images collection so
      // they do not orphan in storage. Catalogue files under assets/ are not
      // database documents, so only /api/uploads/image/<id> URLs are collected.
      try {
        const refs = [product.image, ...(product.colors || []).map((c) => c.image)];
        const ids = new Set();
        for (const ref of refs) {
          const match = typeof ref === 'string' && ref.match(/\/api\/uploads\/image\/([0-9a-fA-F]{24})/);
          if (match) ids.add(match[1]);
        }
        if (ids.size > 0) {
          await Image.deleteMany({ _id: { $in: [...ids] } });
        }
      } catch (cleanupErr) {
        logServerError('DELETE /api/products/:id image cleanup', cleanupErr);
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
  requireAdmin,
  validate({ params: schemas.productIdParam, body: schemas.updateStock }, productIdOptions),
  async (req, res) => {
    try {
      const legacyId = req.params.id;

      const product = await Product.findOne({ legacyId });
      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }

      const previousStock = Number(product.stock) || 0;
      product.stock = Math.max(0, req.body.stock);
      await product.save();

      if (previousStock <= 0 && product.stock > 0) {
        try {
          await notifyRestockSubscribers(product);
        } catch (mailErr) {
          logServerError('PATCH /api/products/:id/stock email', mailErr);
        }
      }

      return res.status(200).json(toProductDTO(product));
    } catch (err) {
      return handleProductError(res, err, 'PATCH /api/products/:id/stock');
    }
  }
);

module.exports = router;
