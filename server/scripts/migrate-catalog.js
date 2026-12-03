/**
 * Idempotent catalog migration script (EER-101).
 * Upserts the 7 canonical storefront products by legacyId without deleting orders,
 * customers, or settings.
 *
 * Usage: cd server && npm run migrate:catalog
 */
require('dotenv').config();
const mongoose = require('mongoose');
const { upsertCatalogProducts } = require('../seed');

async function migrateCatalog() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('MONGO_URI is required. Set it in server/.env before running migrate:catalog.');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');
    const count = await upsertCatalogProducts();
    console.log(`Migrated ${count} canonical products (orders/customers/settings untouched).`);
  } catch (err) {
    console.error('Catalog migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  migrateCatalog();
}

module.exports = migrateCatalog;
