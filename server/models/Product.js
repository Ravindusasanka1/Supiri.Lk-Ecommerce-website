const mongoose = require('mongoose');

const PRODUCT_CATEGORIES = ['Shirts', 'T-Shirts', 'Trousers', 'Jeans', 'Accessories'];

const colorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    hex: { type: String, trim: true, match: /^#[0-9a-fA-F]{6}$/ },
    image: { type: String, trim: true },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, unique: true, sparse: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      match: /^[A-Z0-9]+(-[A-Z0-9]+)*$/,
    },
    category: {
      type: String,
      required: true,
      enum: PRODUCT_CATEGORIES,
    },
    description: { type: String, trim: true, maxlength: 1000 },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    sizes: { type: [String], default: [] },
    outOfStockSizes: { type: [String], default: [] },
    colors: { type: [colorSchema], default: [] },
    image: { type: String, trim: true },
    tag: { type: String, trim: true },
    active: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        // products.html calls edit(1)/del(1) without quotes, so `id` must be the numeric legacyId,
        // never Mongo's _id string. Without this transform the default `id` virtual would serialize
        // as "6b0dd004c83a..." and break the inline onclick handlers.
        ret.id = doc.legacyId;
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

productSchema.index({ name: 'text', description: 'text', sku: 'text' });
productSchema.index({ category: 1, price: 1 });

productSchema.virtual('inStock').get(function () {
  return this.stock > 0;
});

const Product = mongoose.model('Product', productSchema);
Product.CATEGORIES = PRODUCT_CATEGORIES;

module.exports = Product;

