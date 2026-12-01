require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const ordersRouter = require('./routes/orders');
const statsRouter = require('./routes/stats');
const productsRouter = require('./routes/products');
const customersRouter = require('./routes/customers');
const settingsRouter = require('./routes/settings');
const dashboardRouter = require('./routes/dashboard');
const restocksRouter = require('./routes/restocks');
const requireAdmin = require('./middleware/requireAdmin');

const DEFAULT_CORS_ORIGINS = ['http://localhost:5500', 'http://127.0.0.1:5500', 'http://localhost:5501', 'http://127.0.0.1:5501'];

function getAllowedOrigins() {
  const configured = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return configured.length > 0 ? configured : DEFAULT_CORS_ORIGINS;
}

const app = express();
const allowedOrigins = getAllowedOrigins();

app.use(cors({
  origin: allowedOrigins,
  allowedHeaders: ['Content-Type', 'Authorization'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}));
app.use(express.json());

app.use('/api/orders', requireAdmin, ordersRouter);
app.use('/api/stats', requireAdmin, statsRouter);
app.use('/api/products', requireAdmin, productsRouter);
app.use('/api/customers', requireAdmin, customersRouter);
app.use('/api/settings', requireAdmin, settingsRouter);
app.use('/api/dashboard', requireAdmin, dashboardRouter);
app.use('/api/restocks', requireAdmin, restocksRouter);

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

async function start() {
  if (!MONGO_URI) {
    console.error('MONGO_URI is required. Set it in server/.env before starting.');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB');
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  }
}

start();

