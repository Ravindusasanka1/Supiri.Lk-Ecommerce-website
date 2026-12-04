const mongoose = require('mongoose');
const { CATEGORIES, FIELD_DEFS } = require('../../shared/product-schema');

const colorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: FIELD_DEFS.colors.itemFields.name.required,
      trim: true,
      maxlength: FIELD_DEFS.colors.itemFields.name.maxlength,
    },
    hex: {
      type: String,
      trim: true,
      match: FIELD_DEFS.colors.itemFields.hex.pattern,
    },
    image: {
      type: String,
      trim: true,
      maxlength: FIELD_DEFS.colors.itemFields.image.maxlength,
      default: FIELD_DEFS.colors.itemFields.image.default,
    },
  },
  { _id: false }
);

const lookSchema = new mongoose.Schema(
  {
    productId: {
      type: Number,
      required: FIELD_DEFS.look.itemFields.productId.required,
      min: FIELD_DEFS.look.itemFields.productId.min,
    },
    size: {
      type: String,
      trim: true,
      maxlength: FIELD_DEFS.look.itemFields.size.maxlength,
      default: FIELD_DEFS.look.itemFields.size.default,
    },
    color: {
      type: String,
      trim: true,
      maxlength: FIELD_DEFS.look.itemFields.color.maxlength,
      default: FIELD_DEFS.look.itemFields.color.default,
    },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, unique: true, sparse: true },
    name: {
      type: String,
      required: FIELD_DEFS.name.required,
      trim: FIELD_DEFS.name.trim,
      maxlength: FIELD_DEFS.name.maxlength,
    },
    sku: {
      type: String,
      required: FIELD_DEFS.sku.required,
      unique: FIELD_DEFS.sku.unique,
      trim: FIELD_DEFS.sku.trim,
      uppercase: FIELD_DEFS.sku.uppercase,
      match: FIELD_DEFS.sku.pattern,
    },
    category: {
      type: String,
      required: FIELD_DEFS.category.required,
      enum: CATEGORIES,
    },
    description: {
      type: String,
      trim: FIELD_DEFS.description.trim,
      maxlength: FIELD_DEFS.description.maxlength,
      default: FIELD_DEFS.description.default,
    },
    price: {
      type: Number,
      required: FIELD_DEFS.price.required,
      min: FIELD_DEFS.price.min,
    },
    stock: {
      type: Number,
      required: FIELD_DEFS.stock.required,
      min: FIELD_DEFS.stock.min,
      default: FIELD_DEFS.stock.default,
    },
    sizes: { type: [String], default: FIELD_DEFS.sizes.default },
    outOfStockSizes: { type: [String], default: FIELD_DEFS.outOfStockSizes.default },
    colors: { type: [colorSchema], default: FIELD_DEFS.colors.default },
    tag: {
      type: String,
      trim: FIELD_DEFS.tag.trim,
      maxlength: FIELD_DEFS.tag.maxlength,
      default: FIELD_DEFS.tag.default,
    },
    image: {
      type: String,
      trim: FIELD_DEFS.image.trim,
      maxlength: FIELD_DEFS.image.maxlength,
      default: FIELD_DEFS.image.default,
    },
    active: { type: Boolean, default: FIELD_DEFS.active.default },
    look: { type: [lookSchema], default: FIELD_DEFS.look.default },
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
Product.CATEGORIES = CATEGORIES;

module.exports = Product;
