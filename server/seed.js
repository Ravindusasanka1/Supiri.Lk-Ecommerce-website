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
    sku: 'SH-OXF-01',
    name: 'Oxford Casual Shirt',
    category: 'Shirts',
    description: 'A refined short-sleeve silhouette designed for warm-weather dressing. Lightweight, breathable, and easy to style from weekday meetings to relaxed evenings.',
    price: 4990,
    stock: 32,
    sizes: ['M', 'L', 'XL'],
    outOfStockSizes: ['S', 'XXL'],
    colors: [
      { name: 'White', hex: '#ffffff', image: 'assets/products/user-images/oxford-white.webp' },
      { name: 'Light Blue', hex: '#9ecae1', image: 'assets/products/user-images/oxford-blue.webp' },
      { name: 'Black', hex: '#111111', image: 'assets/products/user-images/oxford-black.webp' },
    ],
    tag: 'NEW',
    active: true,
    look: [
      { productId: 3, size: '32', color: 'Cream' },
      { productId: 7, size: 'M', color: 'Dark Brown' },
    ],
  },
  {
    legacyId: 2,
    sku: 'TS-POL-02',
    name: 'Classic Polo',
    category: 'T-Shirts',
    description: 'Constructed from premium combed cotton piqué. Soft touch finish with structured collar for an understated luxury appeal.',
    price: 3490,
    stock: 21,
    sizes: ['S', 'M', 'L'],
    outOfStockSizes: ['XL', 'XXL'],
    colors: [
      { name: 'Black', hex: '#111111', image: 'assets/products/user-images/polo-black.webp' },
      { name: 'White', hex: '#ffffff', image: 'assets/products/user-images/polo-white.webp' },
      { name: 'Navy', hex: '#1b2a49', image: 'assets/products/user-images/polo-blue.webp' },
    ],
    tag: '',
    active: true,
    look: [
      { productId: 6, size: '32', color: 'Stone' },
      { productId: 7, size: 'M', color: 'Dark Brown' },
    ],
  },
  {
    legacyId: 3,
    sku: 'TR-CHI-03',
    name: 'Slim Chino',
    category: 'Trousers',
    description: 'Tailored slim-fit chino crafted with stretch cotton twill for all-day freedom of movement and silhouette longevity.',
    price: 5490,
    stock: 14,
    sizes: ['30', '32', '34'],
    outOfStockSizes: ['28', '36'],
    colors: [
      { name: 'Cream', hex: '#eee6d8', image: 'assets/products/p3-cream.webp' },
      { name: 'Black', hex: '#111111', image: 'assets/products/p3-black.webp' },
    ],
    tag: '',
    active: true,
    look: [
      { productId: 1, size: 'M', color: 'White' },
      { productId: 7, size: 'M', color: 'Dark Brown' },
    ],
  },
  {
    legacyId: 4,
    sku: 'SH-LIN-04',
    name: 'Linen Shirt',
    category: 'Shirts',
    description: '100% French flax linen shirt. Naturally temperature regulating with an airy relaxed cut suited for tropical island heat.',
    price: 5990,
    stock: 18,
    sizes: ['M', 'L', 'XL'],
    outOfStockSizes: ['S'],
    colors: [
      { name: 'White', hex: '#ffffff', image: 'assets/products/user-images/liner-white.webp' },
      { name: 'Sand', hex: '#d6c6a8', image: 'assets/products/user-images/liner-cream.webp' },
    ],
    tag: 'NEW',
    active: true,
    look: [
      { productId: 3, size: '32', color: 'Cream' },
    ],
  },
  {
    legacyId: 5,
    sku: 'TS-BAS-05',
    name: 'Basic Tee',
    category: 'T-Shirts',
    description: 'Heavyweight organic cotton minimal crewneck tee. Double-stitched hems with pre-shrunk fabric integrity.',
    price: 2490,
    stock: 25,
    sizes: ['S', 'M', 'XL'],
    outOfStockSizes: ['L'],
    colors: [
      { name: 'White', hex: '#ffffff', image: 'assets/products/user-images/basic-white.webp' },
      { name: 'Cream', hex: '#efe5d4', image: 'assets/products/user-images/basic-cream.webp' },
    ],
    tag: '',
    active: true,
    look: [
      { productId: 6, size: '32', color: 'Stone' },
    ],
  },
  {
    legacyId: 6,
    sku: 'TR-SMT-06',
    name: 'Smart Trouser',
    category: 'Trousers',
    description: 'Contemporary flat-front dress trouser with hidden elasticated waistband tab and refined crease retention.',
    price: 5990,
    stock: 16,
    sizes: ['30', '32', '36'],
    outOfStockSizes: ['34'],
    colors: [
      { name: 'Stone', hex: '#c9c1b3', image: 'assets/products/user-images/smart-trouser-stone.webp' },
      { name: 'Navy', hex: '#1c2340', image: 'assets/products/user-images/smart-trouser-navy.webp' },
      { name: 'Cream', hex: '#eee8dc', image: 'assets/products/user-images/smart-trouser-cream.webp' },
    ],
    tag: '',
    active: true,
    look: [
      { productId: 2, size: 'M', color: 'Black' },
      { productId: 7, size: 'M', color: 'Dark Brown' },
    ],
  },
  {
    legacyId: 7,
    sku: 'AC-BLT-07',
    name: 'Handcrafted Leather Belt',
    category: 'Accessories',
    description: 'A classic leather belt selected to complete refined everyday looks.',
    price: 2990,
    stock: 20,
    sizes: ['M', 'L'],
    outOfStockSizes: [],
    colors: [
      { name: 'Dark Brown', hex: '#6b3f2a', image: 'assets/products/p7-belt-brown.webp' },
      { name: 'Tan', hex: '#a96532', image: 'assets/products/p7-belt-tan.webp' },
      { name: 'Black', hex: '#111111', image: 'assets/products/p7-belt-black.webp' },
    ],
    tag: '',
    active: true,
    look: [],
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

async function upsertCatalogProducts() {
  for (const product of SEED_PRODUCTS) {
    // Avoid transient unique-index collision if an older seed had swapped SKUs (e.g. legacyId 1 vs 2).
    const conflict = await Product.findOne({
      sku: product.sku,
      legacyId: { $ne: product.legacyId },
    }).select('_id legacyId');
    if (conflict) {
      await Product.updateOne(
        { _id: conflict._id },
        { $set: { sku: `MIGRATE-TEMP-${conflict.legacyId || conflict._id}-${Date.now()}` } }
      );
    }

    await Product.updateOne(
      { legacyId: product.legacyId },
      {
        $set: {
          name: product.name,
          sku: product.sku,
          category: product.category,
          description: product.description || '',
          price: product.price,
          stock: product.stock,
          sizes: product.sizes || [],
          outOfStockSizes: product.outOfStockSizes || [],
          colors: product.colors || [],
          tag: product.tag || '',
          active: product.active !== undefined ? product.active : true,
          look: product.look || [],
        },
        $setOnInsert: {
          legacyId: product.legacyId,
        },
      },
      { upsert: true }
    );
  }
  return SEED_PRODUCTS.length;
}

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

    const productCount = await upsertCatalogProducts();
    console.log(`Upserted ${productCount} products.`);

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

if (require.main === module) {
  seed();
}

module.exports = { SEED_PRODUCTS, upsertCatalogProducts };

