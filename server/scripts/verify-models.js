const mongoose = require('mongoose');
const models = require('../models');

const { Product, Order, Customer, Settings, RestockAlert, AdminUser } = models;

let passed = 0;
let failed = 0;

function check(name, condition) {
  if (condition) {
    passed += 1;
    console.log(`PASS: ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL: ${name}`);
  }
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// 1) All six models registered on mongoose.models
const expectedModels = ['Product', 'Order', 'Customer', 'Settings', 'RestockAlert', 'AdminUser'];
for (const modelName of expectedModels) {
  check(`mongoose.models registers ${modelName}`, Boolean(mongoose.models[modelName]));
}

// 2) Product
const expectedCategories = ['Shirts', 'T-Shirts', 'Trousers', 'Jeans', 'Accessories'];
check('Product.CATEGORIES is exported and matches expected list', deepEqual(Product.CATEGORIES, expectedCategories));
check('Product.name is required', Boolean(Product.schema.path('name').options.required));
check('Product.sku is required', Boolean(Product.schema.path('sku').options.required));
check('Product.sku is unique', Boolean(Product.schema.path('sku').options.unique));
check('Product.category enum equals Product.CATEGORIES', deepEqual(Product.schema.path('category').enumValues, expectedCategories));
check('Product.stock default is 0', Product.schema.path('stock').options.default === 0);
check('Product.colors subdocument disables _id', Product.schema.path('colors').schema.options._id === false);

const invalidProductErr = new Product({ name: 'X', sku: 'TS-X-01', category: 'Hats', price: -1 }).validateSync();
check(
  'Product rejects invalid category and negative price',
  Boolean(invalidProductErr && invalidProductErr.errors.category && invalidProductErr.errors.price)
);

const inStockProduct = new Product({ name: 'Classic Polo', sku: 'TS-POL-02', category: 'T-Shirts', price: 4990, stock: 5 });
const outOfStockProduct = new Product({ name: 'Classic Polo', sku: 'TS-POL-03', category: 'T-Shirts', price: 4990, stock: 0 });
check('Product virtual inStock reflects stock > 0 and serializes to JSON', inStockProduct.toJSON().inStock === true && outOfStockProduct.toJSON().inStock === false);

// 3) Customer
check('Customer.email is unique', Boolean(Customer.schema.path('email').options.unique));
check('Customer.email is lowercase', Boolean(Customer.schema.path('email').options.lowercase));
check('Customer.orderCount default is 0', Customer.schema.path('orderCount').options.default === 0);
check('Customer.status enum equals Customer.STATUSES', deepEqual(Customer.schema.path('status').enumValues, ['Active', 'Blocked']) && deepEqual(Customer.STATUSES, ['Active', 'Blocked']));
check('Customer.firebaseUid is sparse', Boolean(Customer.schema.path('firebaseUid').options.sparse));

// 4) Settings
check('Settings.key is unique', Boolean(Settings.schema.path('key').options.unique));
check('Settings.deliveryFee default is 350', Settings.schema.path('deliveryFee').options.default === 350);
check('Settings.threshold default is 10', Settings.schema.path('threshold').options.default === 10);
check('Settings.getSingleton is a function', typeof Settings.getSingleton === 'function');

// 5) RestockAlert
check('RestockAlert.channel enum has 3 values', RestockAlert.schema.path('channel').enumValues.length === 3 && deepEqual(RestockAlert.CHANNELS, ['Email', 'SMS', 'WhatsApp']));
check('RestockAlert.status default is Active', RestockAlert.schema.path('status').options.default === 'Active');
check('RestockAlert.product ref is Product', RestockAlert.schema.path('product').options.ref === 'Product');

const sampleProductId = new mongoose.Types.ObjectId();
const badEmailAlert = new RestockAlert({ product: sampleProductId, productName: 'Polo', size: 'M', channel: 'Email', contact: 'not-an-email' }).validateSync();
const badSmsAlert = new RestockAlert({ product: sampleProductId, productName: 'Polo', size: 'M', channel: 'SMS', contact: 'abc-123' }).validateSync();
const goodWaAlert = new RestockAlert({ product: sampleProductId, productName: 'Polo', size: 'M', channel: 'WhatsApp', contact: '+94 77 123 4567' }).validateSync();
check(
  'RestockAlert contact custom validator validates Email and SMS/WhatsApp',
  Boolean(badEmailAlert && badEmailAlert.errors.contact) &&
    Boolean(badSmsAlert && badSmsAlert.errors.contact) &&
    goodWaAlert === undefined
);

// 6) AdminUser
check('AdminUser.role enum has 3 values', AdminUser.schema.path('role').enumValues.length === 3 && deepEqual(AdminUser.ROLES, ['admin', 'manager', 'viewer']));
check('AdminUser.active default is true', AdminUser.schema.path('active').options.default === true);
check('AdminUser has no password path', AdminUser.schema.path('password') === undefined);

const sampleAdmin = new AdminUser({ name: 'A', email: 'a@b.com' });
check('new AdminUser defaults to role admin and active true', sampleAdmin.role === 'admin' && sampleAdmin.active === true);

// 7) Order
const expectedOrderStatuses = ['Pending', 'Paid', 'Shipped', 'Delivered', 'Cancelled'];
check('Order.STATUSES deep-equals expected 5 statuses', deepEqual(Order.STATUSES, expectedOrderStatuses));
check('Order.customer ref is Customer', Order.schema.path('customer').options.ref === 'Customer');
const sampleOrder = new Order({ orderRef: 'SUP-9999', customerName: 'Test Customer' });
check('Order.statusHistory default is []', Array.isArray(sampleOrder.statusHistory) && sampleOrder.statusHistory.length === 0);

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}

