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

const orderSchema = new mongoose.Schema(
  {
    orderRef: { type: String, unique: true, required: true, trim: true },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, lowercase: true, trim: true },
    items: [orderItemSchema],
    subtotal: { type: Number },
    deliveryFee: { type: Number, default: 350 },
    totalAmount: { type: Number },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'Pending',
    },
  },
  { timestamps: true }
);

const Order = mongoose.model('Order', orderSchema);
Order.STATUSES = ORDER_STATUSES;

module.exports = Order;

