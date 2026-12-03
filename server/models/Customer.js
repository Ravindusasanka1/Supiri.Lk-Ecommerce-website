const mongoose = require('mongoose');

const CUSTOMER_STATUSES = ['Active', 'Blocked'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const addressSchema = new mongoose.Schema({
  label: { type: String, trim: true },
  line1: { type: String, required: true, trim: true },
  line2: { type: String, trim: true },
  city: { type: String, required: true, trim: true },
  district: { type: String, trim: true },
  postalCode: { type: String, trim: true },
  phone: { type: String, trim: true },
  isDefault: { type: Boolean, default: false },
});

const customerSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, unique: true, sparse: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: EMAIL_REGEX,
    },
    phone: { type: String, trim: true },
    firebaseUid: { type: String, unique: true, sparse: true },
    orderCount: { type: Number, default: 0, min: 0 },
    totalSpent: { type: Number, default: 0, min: 0 },
    addresses: { type: [addressSchema], default: [] },
    status: {
      type: String,
      enum: CUSTOMER_STATUSES,
      default: 'Active',
    },
    marketingOptIn: { type: Boolean, default: false },
    lastOrderAt: { type: Date },
  },
  { timestamps: true }
);

customerSchema.index({ name: 1 });

const Customer = mongoose.model('Customer', customerSchema);
Customer.STATUSES = CUSTOMER_STATUSES;

module.exports = Customer;

