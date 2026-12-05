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
const publicSettingsRouter = require('./routes/publicSettings');
const dashboardRouter = require('./routes/dashboard');
const restocksRouter = require('./routes/restocks');
const restockSubscribeRouter = require('./routes/restock-subscribe');
const meRouter = require('./routes/me');
const paymentsRouter = require('./routes/payments');
const adminsRouter = require('./routes/admins');
const uploadsRouter = require('./routes/uploads');
const { router: checkoutRouter, intentRouter, stripeWebhook } = require('./routes/checkout');
const requireAuth = require('./middleware/requireAuth');
const requireAdmin = require('./middleware/requireAdmin');
const { toPublicError, logServerError } = require('./utils/errors');
const { ensureFirstAdmin } = require('./services/admins');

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

// The storefront catalogue is public to read. Creating, editing and deleting products
// still goes through requireAdmin, so only GET/HEAD are let through here.
function allowPublicRead(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  return requireAdmin(req, res, next);
}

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
  credentials: true,
  maxAge: 600,
  optionsSuccessStatus: 204,
}));
// Stripe webhook needs the raw body for signature checks, so it is mounted before express.json().
app.post('/api/webhooks/stripe', express.raw({ type: 'application/json', limit: '1mb' }), stripeWebhook);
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
// Public GET for the storefront catalogue; POST/PUT/PATCH/DELETE and ?all=1 requireAdmin.
// allowPublicRead guards the mount and the router guards each route, so writes stay admin-only.
app.use('/api/products', allowPublicRead, productsRouter);
// Customer self-service: any signed-in user, scoped to their own data (EER-92).
app.use('/api/customers/me', requireAuth, meRouter);
app.use('/api/customers', requireAdmin, customersRouter);
// Public: the cart needs the current delivery fee to show the same total as checkout.
app.use('/api/settings/public', publicSettingsRouter);
app.use('/api/settings', requireAdmin, settingsRouter);
app.use('/api/dashboard', requireAdmin, dashboardRouter);
// Public: a guest can subscribe to a restock alert. It can only create, never read.
app.use('/api/restocks/subscribe', restockSubscribeRouter);
app.use('/api/restocks', requireAdmin, restocksRouter);
// Protected: admin management.
app.use('/api/admins', requireAdmin, adminsRouter);
// Image uploads (EER-88): POST is admin only, GET is public. Both are guarded inside the router.
app.use('/api/uploads', uploadsRouter);
// Public: customers create a PaymentIntent (POST /api/payments/create-intent).
// It must be mounted BEFORE the admin payments router, or requireAdmin would block customers.
app.use('/api/payments', intentRouter);
// Admin only: list of payments (GET /api/payments).
app.use('/api/payments', requireAdmin, paymentsRouter);
// Public: guests can check out. Prices are set by the server, card details stay on Stripe.
app.use('/api/checkout', checkoutRouter);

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
    // Creates the first admin when there is none. A Firebase problem here must not stop the shop.
    await ensureFirstAdmin(require('./firebase').auth, process.env.FIRST_ADMIN_EMAIL)
      .catch((err) => logServerError('first admin check failed', err));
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

