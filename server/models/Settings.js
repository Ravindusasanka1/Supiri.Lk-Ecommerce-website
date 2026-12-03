const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      default: 'global',
    },
    storeName: { type: String, required: true, trim: true, default: 'Supiri.Lk' },
    adminEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      default: 'admin@supiri.lk',
    },
    currency: {
      type: String,
      uppercase: true,
      enum: ['LKR', 'USD'],
      default: 'LKR',
    },
    deliveryFee: { type: Number, min: 0, default: 350 },
    threshold: { type: Number, min: 0, default: 10 },
    emailAlerts: { type: Boolean, default: true },
    maintenance: { type: Boolean, default: false },
    guestCheckout: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const Settings = mongoose.model('Settings', settingsSchema);

Settings.getSingleton = async function getSingleton() {
  return Settings.findOneAndUpdate(
    { key: 'global' },
    {},
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

module.exports = Settings;

