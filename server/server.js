require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const ordersRouter = require('./routes/orders');
const statsRouter = require('./routes/stats');
const productsRouter = require('./routes/products');
const customersRouter = require('./routes/customers');
const settingsRouter = require('./routes/settings');
const dashboardRouter = require('./routes/dashboard');
const restocksRouter = require('./routes/restocks');
const notificationsRouter = require('./routes/notifications');
const meRouter = require('./routes/me');
const requireAuth = require('./middleware/requireAuth');
const requireAdmin = require('./middleware/requireAdmin');
const { toPublicError, logServerError } = require('./utils/errors');
const { isMailConfigured } = require('./utils/mailer');

function getAllowedOrigins() {
  const configured = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (configured.length === 0) {
    throw new Error(
      'CORS_ORIGIN must list at least one allowed origin, e.g. http://127.0.0.1:5501'
    );
  }
  return configured;
}

const app = express();
const allowedOrigins = getAllowedOrigins();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);          // curl, server-to-server
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('CORS origin not allowed: ' + origin));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false,
  maxAge: 600,
  optionsSuccessStatus: 204,
}));
app.use(express.json({ limit: '100kb' }));
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS',
  handler: (req, res) => res.status(429).json({ error: 'Too many requests. Please slow down.' }),
}));

app.use('/api/orders', requireAdmin, ordersRouter);
app.use('/api/stats', requireAdmin, statsRouter);
app.use('/api/products', requireAdmin, productsRouter);
// Customer self-service: any signed-in user, scoped to their own data (EER-92).
app.use('/api/customers/me', requireAuth, meRouter);
app.use('/api/customers', requireAdmin, customersRouter);
app.use('/api/settings', requireAdmin, settingsRouter);
app.use('/api/dashboard', requireAdmin, dashboardRouter);
app.use('/api/restocks', requireAdmin, restocksRouter);
// Restock subscriptions are public (the storefront form has no login); the
// admin-only endpoints inside the router add requireAdmin themselves.
app.use('/api/notifications', notificationsRouter);

app.use((err, req, res, next) => {
  if (err && typeof err.message === 'string' && err.message.startsWith('CORS origin not allowed')) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  logServerError('unhandled route error', err);
  const { status, message } = toPublicError(err);
  return res.status(status).json({ error: message });
});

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
    console.log(
      isMailConfigured()
        ? 'Email delivery: SMTP configured'
        : 'Email delivery: preview mode (set SMTP_HOST to send real mail)'
    );
    // Only add app.set('trust proxy', 1) when running behind a reverse proxy;
    // enabling it otherwise lets clients spoof X-Forwarded-For and bypass rate limiting.
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  }
}

start();

