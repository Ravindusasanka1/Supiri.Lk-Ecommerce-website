const mongoose = require('mongoose');

const NOTIFICATION_TYPES = ['Order Status', 'Restock', 'Test'];
const NOTIFICATION_STATUSES = ['Sent', 'Failed', 'Skipped'];
const NOTIFICATION_PROVIDERS = ['smtp', 'json'];

// One row per outbound email attempt (EER-115). The admin dashboard reads these
// rows through GET /api/notifications/emails, and failed attempts keep the
// provider error so a bad SMTP password can be diagnosed without server logs.
const emailNotificationSchema = new mongoose.Schema(
  {
    to: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: 'Test',
      index: true,
    },
    status: {
      type: String,
      enum: NOTIFICATION_STATUSES,
      default: 'Sent',
      index: true,
    },
    provider: {
      type: String,
      enum: NOTIFICATION_PROVIDERS,
      default: 'json',
    },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    restockAlert: { type: mongoose.Schema.Types.ObjectId, ref: 'RestockAlert' },
    productName: { type: String, trim: true, maxlength: 120 },
    messageId: { type: String, trim: true, maxlength: 200 },
    error: { type: String, trim: true, maxlength: 500 },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

emailNotificationSchema.index({ createdAt: -1 });
emailNotificationSchema.index({ type: 1, status: 1, createdAt: -1 });

const EmailNotification = mongoose.model('EmailNotification', emailNotificationSchema);
EmailNotification.TYPES = NOTIFICATION_TYPES;
EmailNotification.STATUSES = NOTIFICATION_STATUSES;
EmailNotification.PROVIDERS = NOTIFICATION_PROVIDERS;

module.exports = EmailNotification;
