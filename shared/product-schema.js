/**
 * Canonical Product Schema — single source of truth shared between:
 *   - Node backend (Mongoose model, serializers, Joi validation, tests)
 *   - Browser admin UI (products.html) and storefront (js/catalog.js, js/app.js)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ProductSchema = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CATEGORIES = ['Shirts', 'T-Shirts', 'Trousers', 'Jeans', 'Accessories'];
  var SKU_PATTERN = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;
  var HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

  /**
   * Canonical field definitions.
   * `mongoPath` is only set when the Mongoose document path differs from the API/DTO key (`id` <-> `legacyId`).
   */
  var FIELD_DEFS = {
    id: {
      type: 'number',
      mongoPath: 'legacyId',
      integer: true,
      min: 1,
    },
    sku: {
      type: 'string',
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
      pattern: SKU_PATTERN,
    },
    name: {
      type: 'string',
      required: true,
      trim: true,
      maxlength: 120,
    },
    category: {
      type: 'string',
      required: true,
      enum: CATEGORIES,
    },
    description: {
      type: 'string',
      required: false,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    price: {
      type: 'number',
      required: true,
      min: 0,
    },
    stock: {
      type: 'number',
      required: true,
      integer: true,
      min: 0,
      default: 0,
    },
    sizes: {
      type: 'string[]',
      default: function () { return []; },
    },
    outOfStockSizes: {
      type: 'string[]',
      default: function () { return []; },
    },
    colors: {
      type: 'color[]',
      default: function () { return []; },
      itemFields: {
        name: { type: 'string', required: true, trim: true, maxlength: 40 },
        hex: { type: 'string', trim: true, pattern: HEX_PATTERN },
        image: { type: 'string', trim: true, maxlength: 500, default: '' },
      },
    },
    tag: {
      type: 'string',
      required: false,
      trim: true,
      maxlength: 40,
      default: '',
    },
    // Main product photo (uploaded through /api/uploads/image). Colour images still override it.
    image: {
      type: 'string',
      required: false,
      trim: true,
      maxlength: 500,
      default: '',
    },
    active: {
      type: 'boolean',
      default: true,
    },
    look: {
      type: 'look[]',
      default: function () { return []; },
      itemFields: {
        productId: { type: 'number', required: true, integer: true, min: 1 },
        size: { type: 'string', trim: true, maxlength: 20, default: '' },
        color: { type: 'string', trim: true, maxlength: 40, default: '' },
      },
    },
  };

  function toCleanStringArray(value) {
    if (!Array.isArray(value)) return [];
    var out = [];
    for (var i = 0; i < value.length; i++) {
      var s = String(value[i] == null ? '' : value[i]).trim();
      if (s) out.push(s);
    }
    return out;
  }

  function normalizeColors(value) {
    if (!Array.isArray(value)) return [];
    var out = [];
    for (var i = 0; i < value.length; i++) {
      var c = value[i];
      if (!c || typeof c !== 'object') continue;
      var name = String(c.name == null ? '' : c.name).trim();
      if (!name) continue;
      var hex = String(c.hex == null ? '' : c.hex).trim();
      var image = String(c.image == null ? '' : c.image).trim();
      out.push({ name: name, hex: hex, image: image });
    }
    return out;
  }

  function normalizeLook(value) {
    if (!Array.isArray(value)) return [];
    var out = [];
    for (var i = 0; i < value.length; i++) {
      var item = value[i];
      if (!item || typeof item !== 'object') continue;
      var rawPid = item.productId !== undefined ? item.productId : item.id;
      var productId = Number(rawPid);
      if (!Number.isInteger(productId) || productId < 1) continue;
      var size = String(item.size == null ? '' : item.size).trim();
      var color = String(item.color == null ? '' : item.color).trim();
      out.push({ productId: productId, size: size, color: color });
    }
    return out;
  }

  /**
   * Returns a canonical product object with exact keys:
   * id, sku, name, category, description, price, stock, sizes, outOfStockSizes, colors, tag, active, look.
   */
  function normalizeProduct(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    // Prefer the numeric legacyId: a Mongoose document's `id` virtual is the Mongo _id string,
    // which would turn into 0. Client objects only have `id`, so fall back to it.
    var rawId =
      src.legacyId !== undefined && src.legacyId !== null && src.legacyId !== ''
        ? src.legacyId
        : src.id;
    var idNum = Number(rawId);
    var priceNum = Number(src.price);
    var stockNum = Number(src.stock);

    return {
      id: Number.isFinite(idNum) && idNum > 0 ? Math.trunc(idNum) : 0,
      sku: String(src.sku == null ? '' : src.sku).trim().toUpperCase(),
      name: String(src.name == null ? '' : src.name).trim().slice(0, 120),
      category: String(src.category == null ? '' : src.category).trim(),
      description: String(src.description == null ? '' : src.description).trim().slice(0, 1000),
      price: Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0,
      stock: Number.isFinite(stockNum) && stockNum >= 0 ? Math.trunc(stockNum) : 0,
      sizes: toCleanStringArray(src.sizes),
      outOfStockSizes: toCleanStringArray(src.outOfStockSizes),
      colors: normalizeColors(src.colors),
      tag: String(src.tag == null ? '' : src.tag).trim().slice(0, 40),
      image: String(src.image == null ? '' : src.image).trim().slice(0, 500),
      active: src.active === undefined || src.active === null ? true : Boolean(src.active),
      look: normalizeLook(src.look),
    };
  }

  /**
   * Validates raw product input against the canonical schema rules.
   * Returns { valid: boolean, errors: string[], value: object }.
   */
  function validateProductInput(raw, options) {
    var opts = options || {};
    var partial = Boolean(opts.partial);
    var src = raw && typeof raw === 'object' ? raw : {};
    var errors = [];

    var has = function (k) {
      return Object.prototype.hasOwnProperty.call(src, k);
    };

    if (!partial || has('name')) {
      var name = String(src.name == null ? '' : src.name).trim();
      if (!name) errors.push('Product name is required.');
      else if (name.length > 120) errors.push('Product name must be 120 characters or fewer.');
    }

    if (!partial || has('sku')) {
      var sku = String(src.sku == null ? '' : src.sku).trim().toUpperCase();
      if (!sku) errors.push('SKU is required.');
      else if (!SKU_PATTERN.test(sku)) errors.push('SKU must contain only uppercase letters, digits and single dashes.');
    }

    if (!partial || has('category')) {
      var category = String(src.category == null ? '' : src.category).trim();
      if (CATEGORIES.indexOf(category) === -1) {
        errors.push('Category must be one of: ' + CATEGORIES.join(', ') + '.');
      }
    }

    if (has('description') && src.description != null) {
      if (String(src.description).trim().length > 1000) {
        errors.push('Description must be 1000 characters or fewer.');
      }
    }

    if (!partial || has('price')) {
      var price = Number(src.price);
      if (src.price === '' || src.price === null || src.price === undefined || !Number.isFinite(price) || price < 0) {
        errors.push('Price must be a number >= 0.');
      }
    }

    if (!partial || has('stock')) {
      var stock = Number(src.stock);
      if (src.stock === '' || src.stock === null || src.stock === undefined || !Number.isInteger(stock) || stock < 0) {
        errors.push('Stock must be an integer >= 0.');
      }
    }

    if (has('colors') && Array.isArray(src.colors)) {
      for (var i = 0; i < src.colors.length; i++) {
        var c = src.colors[i] || {};
        if (!String(c.name == null ? '' : c.name).trim()) {
          errors.push('Each colour must have a name.');
        }
        var hex = String(c.hex == null ? '' : c.hex).trim();
        if (hex && !HEX_PATTERN.test(hex)) {
          errors.push('Colour hex "' + hex + '" must look like #1a2b3c.');
        }
      }
    }

    if (has('look') && Array.isArray(src.look)) {
      for (var j = 0; j < src.look.length; j++) {
        var l = src.look[j] || {};
        var pid = Number(l.productId !== undefined ? l.productId : l.id);
        if (!Number.isInteger(pid) || pid < 1) {
          errors.push('Each look item must reference a valid numeric productId.');
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors,
      value: normalizeProduct(src),
    };
  }

  return {
    CATEGORIES: CATEGORIES,
    FIELD_DEFS: FIELD_DEFS,
    normalizeProduct: normalizeProduct,
    validateProductInput: validateProductInput,
  };
});
