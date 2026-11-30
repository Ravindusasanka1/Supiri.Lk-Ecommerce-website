require('dotenv').config();
const mongoose = require('mongoose');
const Order = require('./models/Order');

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
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();

