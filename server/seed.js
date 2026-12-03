require('dotenv').config();
const mongoose = require('mongoose');
const Order = require('./models/Order');
const Product = require('./models/Product');
const Customer = require('./models/Customer');
const Settings = require('./models/Settings');

const SEED_ORDERS = [
  {
    orderRef: 'SUP-1024',
    customerName: 'Kamal Perera',
    customerEmail: 'kamal@example.com',
    items: [],
    subtotal: 8130,
    deliveryFee: 350,
    totalAmount: 8480,
    status: 'Pending',
    createdAt: new Date('2026-10-02T00:00:00.000Z'),
  },
  {
    orderRef: 'SUP-1023',
    customerName: 'Ruwan Silva',
    customerEmail: 'ruwan@example.com',
    items: [],
    subtotal: 4640,
    deliveryFee: 350,
    totalAmount: 4990,
    status: 'Paid',
    createdAt: new Date('2026-10-01T00:00:00.000Z'),
  },
  {
    orderRef: 'SUP-1022',
    customerName: 'Nimal Fernando',
    customerEmail: 'nimal@example.com',
    items: [],
    subtotal: 6640,
    deliveryFee: 350,
    totalAmount: 6990,
    status: 'Shipped',
    createdAt: new Date('2026-09-30T00:00:00.000Z'),
  },
  {
    orderRef: 'SUP-1021',
    customerName: 'Hasini Perera',
    customerEmail: 'hasini@example.com',
    items: [],
    subtotal: 9130,
    deliveryFee: 350,
    totalAmount: 9480,
    status: 'Delivered',
    createdAt: new Date('2026-09-29T00:00:00.000Z'),
  },
];

const SEED_PRODUCTS = [
  {
    legacyId: 1,
    name: 'Classic Polo',
    sku: 'TS-POL-02',
    category: 'T-Shirts',
    price: 4990,
    stock: 21,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [
      { name: 'Black', hex: '#000000' },
      { name: 'White', hex: '#ffffff' },
      { name: 'Navy', hex: '#1b2a49' },
    ],
  },
  {
    legacyId: 2,
    name: 'Oxford Casual Shirt',
    sku: 'SH-OXF-01',
    category: 'Shirts',
    price: 6480,
    stock: 32,
    sizes: ['M', 'L', 'XL'],
    colors: [
      { name: 'White', hex: '#ffffff' },
      { name: 'Light Blue', hex: '#9ecae1' },
    ],
  },
  {
    legacyId: 3,
    name: 'Slim Chino',
    sku: 'TR-CHI-03',
    category: 'Trousers',
    price: 6990,
    stock: 8,
    sizes: ['30', '32', '34', '36'],
    colors: [
      { name: 'Beige', hex: '#d8c3a5' },
      { name: 'Black', hex: '#111111' },
    ],
  },
];

const SEED_CUSTOMERS = [
  {
    legacyId: 1,
    name: 'Kamal Perera',
    email: 'kamal@example.com',
    phone: '077 123 4567',
    orderCount: 8,
    totalSpent: 48900,
  },
  {
    legacyId: 2,
    name: 'Ruwan Silva',
    email: 'ruwan@example.com',
    phone: '071 222 3344',
    orderCount: 5,
    totalSpent: 27450,
  },
  {
    legacyId: 3,
    name: 'Nimal Fernando',
    email: 'nimal@example.com',
    phone: '075 345 6789',
    orderCount: 4,
    totalSpent: 21960,
  },
  {
    legacyId: 4,
    name: 'Hasini Perera',
    email: 'hasini@example.com',
    phone: '076 555 6677',
    orderCount: 3,
    totalSpent: 18920,
  },
];

const SEED_SETTINGS = {
  storeName: 'Supiri.Lk',
  adminEmail: 'admin@supiri.lk',
  deliveryFee: 350,
  threshold: 10,
  emailAlerts: true,
  maintenance: false,
  guestCheckout: true,
};

async function seed() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('MONGO_URI is required. Set it in server/.env before running seed.');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    for (const order of SEED_ORDERS) {
      await Order.updateOne(
        { orderRef: order.orderRef },
        {
          $set: {
            customerName: order.customerName,
            customerEmail: order.customerEmail,
            items: order.items,
            subtotal: order.subtotal,
            deliveryFee: order.deliveryFee,
            totalAmount: order.totalAmount,
            status: order.status,
            updatedAt: order.createdAt,
          },
          $setOnInsert: {
            orderRef: order.orderRef,
            createdAt: order.createdAt,
          },
        },
        { upsert: true, timestamps: false }
      );
    }

    console.log(`Upserted ${SEED_ORDERS.length} orders.`);

    for (const product of SEED_PRODUCTS) {
      await Product.updateOne(
        { legacyId: product.legacyId },
        {
          $set: {
            name: product.name,
            sku: product.sku,
            category: product.category,
            price: product.price,
            stock: product.stock,
            sizes: product.sizes,
            colors: product.colors,
          },
          $setOnInsert: {
            legacyId: product.legacyId,
          },
        },
        { upsert: true }
      );
    }
    console.log(`Upserted ${SEED_PRODUCTS.length} products.`);

    for (const customer of SEED_CUSTOMERS) {
      await Customer.updateOne(
        { legacyId: customer.legacyId },
        {
          $set: {
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            orderCount: customer.orderCount,
            totalSpent: customer.totalSpent,
          },
          $setOnInsert: {
            legacyId: customer.legacyId,
          },
        },
        { upsert: true }
      );
    }
    console.log(`Upserted ${SEED_CUSTOMERS.length} customers.`);

    await Settings.updateOne(
      { key: 'global' },
      {
        $set: SEED_SETTINGS,
        $setOnInsert: { key: 'global' },
      },
      { upsert: true }
    );
    console.log('Upserted 1 settings singleton.');
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();

