// Request schemas for every API route (EER-74).
const Joi = require('joi');
const Product = require('../models/Product');
const Order = require('../models/Order');
const RestockAlert = require('../models/RestockAlert');
const EmailNotification = require('../models/EmailNotification');

// Numeric legacy product id / Mongo ObjectId, validated as path params.
const productIdParam = Joi.object({ id: Joi.number().integer().min(1).required() });
const objectIdParam = Joi.object({
  id: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required(),
});

const searchQuery = Joi.object({
  q: Joi.string().trim().max(100).allow(''),
});

// Products -----------------------------------------------------------------
const colorSchema = Joi.object({
  name: Joi.string().trim().min(1).max(40).required(),
  hex: Joi.string().trim().pattern(/^#[0-9a-fA-F]{6}$/).allow('')
    .messages({ 'string.pattern.base': '{{#label}} must look like #1a2b3c' }),
  image: Joi.string().trim().max(500).allow(''),
});

const productFields = {
  name: Joi.string().trim().min(1).max(120),
  sku: Joi.string().trim().uppercase().max(40)
    .pattern(/^[A-Z0-9]+(-[A-Z0-9]+)*$/)
    .messages({ 'string.pattern.base': '{{#label}} must look like TS-POL-02 (letters, digits and single dashes)' }),
  category: Joi.string().valid(...Product.CATEGORIES),
  price: Joi.number().min(0).max(10000000),
  stock: Joi.number().integer().min(0).max(1000000),
  sizes: Joi.array().items(Joi.string().trim().min(1).max(20)).max(20),
  colors: Joi.array().items(colorSchema).max(20),
};

const createProduct = Joi.object({
  ...productFields,
  name: productFields.name.required(),
  sku: productFields.sku.required(),
  category: productFields.category.required(),
  price: productFields.price.required(),
  stock: productFields.stock.default(0),
});

// No defaults here on purpose - a PUT must never silently reset a field.
const updateProduct = Joi.object(productFields).min(1).label('request body');

const updateStock = Joi.object({ stock: Joi.number().required() });

// Settings -----------------------------------------------------------------
const updateSettings = Joi.object({
  storeName: Joi.string().trim().min(1).max(120),
  adminEmail: Joi.string().trim().email().max(160),
  deliveryFee: Joi.number().min(0).max(100000),
  threshold: Joi.number().min(0).max(1000000),
  emailAlerts: Joi.boolean(),
  maintenance: Joi.boolean(),
  guestCheckout: Joi.boolean(),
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

// Email notifications ------------------------------------------------------
const notificationQuery = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(50),
  status: Joi.string().valid(...EmailNotification.STATUSES),
  type: Joi.string().valid(...EmailNotification.TYPES),
});

const sendOrderUpdate = Joi.object({
  orderId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/),
  orderRef: Joi.string().trim().min(1).max(40),
  status: Joi.string().valid(...Order.STATUSES),
  to: Joi.string().trim().email().max(160),
})
  .or('orderId', 'orderRef')
  .label('request body');

const sendRestockNotice = Joi.object({
  alertId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/),
  productId: Joi.number().integer().min(1),
  size: Joi.string().trim().min(1).max(20),
})
  .or('alertId', 'productId')
  .label('request body');

const sendTestEmail = Joi.object({
  to: Joi.string().trim().email().max(160).required(),
});

module.exports = {
  productIdParam,
  objectIdParam,
  searchQuery,
  createProduct,
  updateProduct,
  updateStock,
  updateSettings,
  orderStatus,
  restockQuery,
  createRestock,
  restockStatus,
  notificationQuery,
  sendOrderUpdate,
  sendRestockNotice,
  sendTestEmail,
};

