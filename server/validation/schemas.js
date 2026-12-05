// Request schemas for every API route (EER-74).
const Joi = require('joi');
const Product = require('../models/Product');
const Order = require('../models/Order');
const RestockAlert = require('../models/RestockAlert');
const { SL_DISTRICTS, normaliseSriLankanPhone } = require('../utils/checkout');

// Numeric legacy product id / Mongo ObjectId, validated as path params.
const productIdParam = Joi.object({ id: Joi.number().integer().min(1).required() });
const objectIdParam = Joi.object({
  id: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required(),
});
const addressIdParam = Joi.object({
  addressId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required(),
});
const orderRefParam = Joi.object({
  orderRef: Joi.string().trim().pattern(/^SUP-[A-Za-z0-9]{4,20}$/).required(),
});

const searchQuery = Joi.object({
  q: Joi.string().trim().max(100).allow(''),
  all: Joi.string().valid('1', '0', 'true', 'false'),
});

// Products -----------------------------------------------------------------
const colorSchema = Joi.object({
  name: Joi.string().trim().min(1).max(40).required(),
  hex: Joi.string().trim().pattern(/^#[0-9a-fA-F]{6}$/).allow('')
    .messages({ 'string.pattern.base': '{{#label}} must look like #1a2b3c' }),
  image: Joi.string().trim().max(500).allow(''),
});

const lookItemSchema = Joi.object({
  productId: Joi.number().integer().min(1).required(),
  size: Joi.string().trim().max(20).allow(''),
  color: Joi.string().trim().max(40).allow(''),
});

const productFields = {
  name: Joi.string().trim().min(1).max(120),
  sku: Joi.string().trim().uppercase().max(40)
    .pattern(/^[A-Z0-9]+(-[A-Z0-9]+)*$/)
    .messages({ 'string.pattern.base': '{{#label}} must look like TS-POL-02 (letters, digits and single dashes)' }),
  category: Joi.string().valid(...Product.CATEGORIES),
  description: Joi.string().trim().max(1000).allow(''),
  price: Joi.number().min(0).max(10000000),
  stock: Joi.number().integer().min(0).max(1000000),
  sizes: Joi.array().items(Joi.string().trim().min(1).max(20)).max(20),
  outOfStockSizes: Joi.array().items(Joi.string().trim().min(1).max(20)).max(20),
  colors: Joi.array().items(colorSchema).max(20),
  tag: Joi.string().trim().max(40).allow(''),
  image: Joi.string().trim().max(500).allow(''),
  active: Joi.boolean(),
  look: Joi.array().items(lookItemSchema).max(20),
};

const createProduct = Joi.object({
  ...productFields,
  name: productFields.name.required(),
  sku: productFields.sku.required(),
  category: productFields.category.required(),
  price: productFields.price.required(),
  stock: productFields.stock.default(0),
  description: productFields.description.default(''),
  sizes: productFields.sizes.default([]),
  outOfStockSizes: productFields.outOfStockSizes.default([]),
  colors: productFields.colors.default([]),
  tag: productFields.tag.default(''),
  image: productFields.image.default(''),
  active: productFields.active.default(true),
  look: productFields.look.default([]),
});

// No defaults here on purpose - a PUT must never silently reset a field.
const updateProduct = Joi.object(productFields).min(1).label('request body');

const updateStock = Joi.object({ stock: Joi.number().required() });

// Settings -----------------------------------------------------------------
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
// A link must be https, a site-relative path, or a page of this site. This blocks javascript: links.
const PROMO_LINK = /^(https?:\/\/|\/|[A-Za-z0-9_-]+\.html([?#]|$))/i;

const promoBar = Joi.object({
  enabled: Joi.boolean(),
  backgroundColor: Joi.string().pattern(HEX_COLOR),
  textColor: Joi.string().pattern(HEX_COLOR),
  rotateSeconds: Joi.number().integer().min(2).max(30),
  slides: Joi.array().items(Joi.object({
    text: Joi.string().trim().max(160).allow(''),
    linkText: Joi.string().trim().max(40).allow(''),
    linkUrl: Joi.string().trim().max(300).pattern(PROMO_LINK).allow(''),
  })).max(4),
}).min(1).label('promo bar');

const updateSettings = Joi.object({
  storeName: Joi.string().trim().min(1).max(120),
  adminEmail: Joi.string().trim().email().max(160),
  deliveryFee: Joi.number().min(0).max(100000),
  threshold: Joi.number().min(0).max(1000000),
  emailAlerts: Joi.boolean(),
  maintenance: Joi.boolean(),
  guestCheckout: Joi.boolean(),
  promoBar,
}).min(1).label('request body');

// Orders / restocks --------------------------------------------------------
const orderStatus = Joi.object({
  status: Joi.string().valid(...Order.STATUSES).required(),
});

const restockQuery = Joi.object({
  status: Joi.string().valid(...RestockAlert.STATUSES),
});

const createRestock = Joi.object({
  productId: Joi.number().integer().min(1).required(),
  size: Joi.string().trim().min(1).max(20).required(),
  contact: Joi.string().trim().min(1).max(120).required(),
  color: Joi.string().trim().max(40).default('Standard'),
  channel: Joi.string().valid(...RestockAlert.CHANNELS).default('Email'),
  productName: Joi.string().trim().max(120),
});

const restockStatus = Joi.object({
  status: Joi.string().valid(...RestockAlert.STATUSES).required(),
});

// Customer self-service (EER-104 / EER-106) ---------------------------------
function cleanSafeText(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeTextField(max, { required = false, min = 0 } = {}) {
  let schema = Joi.string().allow('').custom((val, helpers) => {
    const cleaned = cleanSafeText(val);
    if (required && !cleaned) return helpers.error('string.empty');
    if (min > 0 && cleaned && cleaned.length < min) return helpers.error('string.min', { limit: min });
    if (cleaned.length > max) return helpers.error('string.max', { limit: max });
    return cleaned;
  });
  if (required) schema = schema.required();
  return schema;
}

const optionalSlPhone = Joi.string().allow('').custom((val, helpers) => {
  const cleaned = cleanSafeText(val);
  if (!cleaned) return '';
  const normalised = normaliseSriLankanPhone(cleaned);
  if (!normalised) {
    return helpers.message('Please enter a valid Sri Lankan phone number, e.g. 077 123 4567.');
  }
  return normalised;
});

const updateMe = Joi.object({
  name: safeTextField(120, { required: false, min: 1 }).messages({
    'string.empty': 'Name must not be empty',
  }),
  phone: optionalSlPhone,
}).min(1).label('request body');

const addressFields = {
  label: safeTextField(40),
  line1: safeTextField(200),
  line2: safeTextField(200),
  city: safeTextField(60),
  district: Joi.string().trim().allow('').custom((val, helpers) => {
    const cleaned = cleanSafeText(val);
    if (!cleaned) return '';
    if (!SL_DISTRICTS.includes(cleaned)) {
      return helpers.message('Please choose a valid Sri Lankan district.');
    }
    return cleaned;
  }),
  postalCode: Joi.string().trim().allow('').custom((val, helpers) => {
    const cleaned = cleanSafeText(val);
    if (!cleaned) return '';
    if (!/^\d{5}$/.test(cleaned)) {
      return helpers.message('Postal code must be 5 digits.');
    }
    return cleaned;
  }),
  phone: optionalSlPhone,
  isDefault: Joi.boolean(),
};

const createAddress = Joi.object({
  ...addressFields,
  label: addressFields.label.default(''),
  line1: safeTextField(200, { required: true }),
  line2: addressFields.line2.default(''),
  city: safeTextField(60, { required: true }),
  district: addressFields.district.default(''),
  postalCode: addressFields.postalCode.default(''),
  phone: addressFields.phone.default(''),
  isDefault: addressFields.isDefault.default(false),
});

const updateAddress = Joi.object({
  ...addressFields,
  line1: safeTextField(200, { min: 1 }),
  city: safeTextField(60, { min: 1 }),
}).min(1).label('request body');

module.exports = {
  productIdParam,
  objectIdParam,
  addressIdParam,
  orderRefParam,
  searchQuery,
  createProduct,
  updateProduct,
  updateStock,
  updateSettings,
  orderStatus,
  restockQuery,
  createRestock,
  restockStatus,
  updateMe,
  createAddress,
  updateAddress,
};

