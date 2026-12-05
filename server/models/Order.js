const mongoose = require('mongoose');

const ORDER_STATUSES = ['Pending', 'Paid', 'Shipped', 'Delivered', 'Cancelled'];

const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: Number },
    name: { type: String },
    size: { type: String },
    color: { type: String, default: 'Standard' },
    qty: { type: Number, min: 1 },
    price: { type: Number, min: 0 },
  },
  { _id: false }
);

const shippingAddressSchema = new mongoose.Schema(
  {
    line1: { type: String, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, trim: true },
    district: { type: String, trim: true },
    postalCode: { type: String, trim: true },
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderRef: { type: String, unique: true, required: true, trim: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, lowercase: true, trim: true },
    customerPhone: { type: String, trim: true },
    shippingAddress: shippingAddressSchema,
    items: [orderItemSchema],
    subtotal: { type: Number },
    deliveryFee: { type: Number, default: 350 },
    totalAmount: { type: Number },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'Pending',
    },
    paymentMethod: {
      type: String,
      enum: ['Cash on Delivery', 'Card', 'Bank Transfer'],
      default: 'Cash on Delivery',
    },
    // True when the order took its stock at creation (Cash on Delivery), so cancelling it gives the stock back.
    stockReserved: { type: Boolean, default: false },
    paidAt: { type: Date },
    shippedAt: { type: Date },
    deliveredAt: { type: Date },
    cancelledAt: { type: Date },
    notes: { type: String, trim: true, maxlength: 500 },
    statusHistory: { type: [statusHistorySchema], default: [] },
    // Stripe reference IDs only. Card number, expiry and CVC are never stored.
    stripeSessionId: { type: String, trim: true },
    stripePaymentIntentId: { type: String, trim: true },
    paymentIssue: { type: String, trim: true, maxlength: 200 },
  },
  { timestamps: true }
);

orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ stripeSessionId: 1 }, { unique: true, sparse: true });
// Lets the status check and the webhook find an order by its PaymentIntent id quickly.
orderSchema.index({ stripePaymentIntentId: 1 }, { sparse: true });

orderSchema.pre('save', function markNew(next) {
  this.$locals.wasNew = this.isNew;
  next();
});

orderSchema.post('save', function notifyAdminOfNewOrder(doc) {
  if (!doc.$locals.wasNew) return;
  const { notifyAdminNewOrder } = require('../utils/notify');
  Promise.resolve(notifyAdminNewOrder(doc))
    .then((result) => {
      if (!result.ok && result.status === 'Failed') {
        console.error('Admin new-order email failed:', result.error);
      }
    })
    .catch((err) => console.error('Admin new-order email failed:', err.message));
});

const Order = mongoose.model('Order', orderSchema);
Order.STATUSES = ORDER_STATUSES;

module.exports = Order;

