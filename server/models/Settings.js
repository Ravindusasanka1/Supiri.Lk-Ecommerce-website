const mongoose = require('mongoose');

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

// Storefront promo bar (Black Friday offer etc.). Off until the admin switches it on.
const promoSlideSchema = new mongoose.Schema(
  {
    text: { type: String, trim: true, maxlength: 160, default: '' },
    linkText: { type: String, trim: true, maxlength: 40, default: '' },
    linkUrl: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: false }
);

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
    promoBar: {
      enabled: { type: Boolean, default: false },
      backgroundColor: { type: String, default: '#000000', match: HEX_COLOR },
      textColor: { type: String, default: '#ffffff', match: HEX_COLOR },
      rotateSeconds: { type: Number, min: 2, max: 30, default: 5 },
      slides: {
        type: [promoSlideSchema],
        default: [],
        validate: { validator: (v) => v.length <= 4, message: 'A promo bar can have at most 4 slides' },
      },
    },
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

