const mongoose = require('mongoose');

const RESTOCK_CHANNELS = ['Email', 'SMS', 'WhatsApp'];
const RESTOCK_STATUSES = ['Active', 'Notified', 'Cancelled'];

const restockAlertSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    productId: { type: Number },
    productName: { type: String, required: true, trim: true },
    size: { type: String, required: true, trim: true },
    color: { type: String, trim: true, default: 'Standard' },
    channel: {
      type: String,
      enum: RESTOCK_CHANNELS,
      default: 'Email',
    },
    contact: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: function (value) {
          if (this.channel === 'Email') {
            return typeof value === 'string' && value.includes('@');
          }
          if (this.channel === 'SMS' || this.channel === 'WhatsApp') {
            return typeof value === 'string' && /^\+?[\d ]+$/.test(value) && /\d/.test(value);
          }
          return true;
        },
        message: 'Contact must contain "@" for Email or digits/spaces with optional leading "+" for SMS/WhatsApp',
      },
    },
    status: {
      type: String,
      enum: RESTOCK_STATUSES,
      default: 'Active',
      index: true,
    },
    requestedAt: { type: Date, default: Date.now },
    notifiedAt: { type: Date },
    cancelledAt: { type: Date },
    note: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

restockAlertSchema.index({ product: 1, size: 1, status: 1 });

const RestockAlert = mongoose.model('RestockAlert', restockAlertSchema);
RestockAlert.CHANNELS = RESTOCK_CHANNELS;
RestockAlert.STATUSES = RESTOCK_STATUSES;

module.exports = RestockAlert;

