/**
 * Checkout helper functions (Stripe checkout user story).
 *
 * These are "pure" functions: they do not talk to MongoDB or Stripe.
 * Keeping them separate makes them easy to unit test (see test/checkout.test.js).
 */

// Business rules for an order. Delivery is free from Rs. 10,000, same as the storefront cart.
const DELIVERY_FEE = 350;
const FREE_DELIVERY_FROM = 10000;

// Limits that stop someone sending a huge or silly cart to the server.
const MAX_LINES = 20;
const MAX_QTY_PER_LINE = 10;

/**
 * Works out the real price of the customer's cart.
 *
 * SECURITY: the cart comes from the browser (localStorage), so the customer could edit it.
 * We therefore ignore any price sent by the browser and take every price from the database.
 * We also check that the size, colour, quantity and stock are valid.
 *
 * @param {Array} products  Product documents loaded from MongoDB.
 * @param {Array} rawItems  Cart lines from the browser: { id, size, color, qty }.
 * @returns {{items: Array, subtotal: number, deliveryFee: number, totalAmount: number}}
 * @throws {Error} With a message that is safe to show to the customer.
 */
function priceCart(products, rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw new Error('Your cart is empty.');
  if (rawItems.length > MAX_LINES) throw new Error(`A maximum of ${MAX_LINES} different items per order.`);

  const items = rawItems.map((raw) => {
    // Find the product by its numeric id. Products switched off by the admin (active: false) cannot be bought.
    const product = products.find((p) => p.legacyId === Number(raw && raw.id) && p.active !== false);
    if (!product) throw new Error('One of the items in your cart is no longer available.');

    // The size must exist for this product and must not be marked out of stock.
    const size = String(raw.size ?? '');
    if (!product.sizes.includes(size) || (product.outOfStockSizes || []).includes(size)) {
      throw new Error(`${product.name}: size ${size || '?'} is not available.`);
    }

    // The colour must be one of the product's colours.
    const color = String(raw.color ?? '');
    if (!(product.colors || []).some((c) => c.name === color)) {
      throw new Error(`${product.name}: colour ${color || '?'} is not available.`);
    }

    // Quantity must be a whole number between 1 and the limit (blocks 0, negative and 1.5).
    const qty = Number(raw.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_LINE) {
      throw new Error(`${product.name}: quantity must be between 1 and ${MAX_QTY_PER_LINE}.`);
    }

    // The price comes from the database product, never from the browser.
    return { productId: product.legacyId, name: product.name, size, color, qty, price: product.price };
  });

  // Stock is counted per product, so add up all sizes/colours of the same product before comparing.
  for (const product of products) {
    const wanted = items.filter((i) => i.productId === product.legacyId).reduce((s, i) => s + i.qty, 0);
    if (wanted > product.stock) throw new Error(`${product.name}: only ${product.stock} left in stock.`);
  }

  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const deliveryFee = subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  return { items, subtotal, deliveryFee, totalAmount: subtotal + deliveryFee };
}

/**
 * Checks and cleans the delivery details the customer typed in the checkout form.
 *
 * SECURITY: removes control characters and < > so the values cannot inject HTML
 * when they are later shown on the admin Payments page.
 *
 * @param {Object} raw  { name, email, phone, address, city } from the request body.
 * @returns {Object} The cleaned details (email in lower case).
 * @throws {Error} With a message that is safe to show to the customer.
 */
function validateCustomer(raw) {
  // Turn any value into a trimmed string, strip dangerous characters and cut it to a maximum length.
  const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);
  const c = {
    name: clean(raw && raw.name, 80),
    email: clean(raw && raw.email, 120).toLowerCase(),
    phone: clean(raw && raw.phone, 20),
    address: clean(raw && raw.address, 200),
    city: clean(raw && raw.city, 60),
  };
  if (c.name.length < 2) throw new Error('Please enter your full name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) throw new Error('Please enter a valid email address.');
  // Sri Lankan numbers: 9-15 digits, spaces allowed, optional leading + (e.g. 077 123 4567 or +94771234567).
  if (!/^\+?[0-9 ]{9,15}$/.test(c.phone)) throw new Error('Please enter a valid phone number.');
  if (c.address.length < 5) throw new Error('Please enter your delivery address.');
  if (c.city.length < 2) throw new Error('Please enter your city.');
  return c;
}

/**
 * Converts an order total in rupees to the smallest currency unit Stripe uses.
 * Stripe stores LKR amounts in cents, so Rs. 10,330 becomes 1033000.
 *
 * @param {number} rupees  Amount in rupees.
 * @returns {number} Amount in cents (whole number).
 */
function toStripeAmount(rupees) {
  return Math.round(rupees * 100);
}

/**
 * Checks that the amount Stripe actually collected equals the order total we calculated.
 * This is an extra safety check before an order is marked as Paid.
 * Used for both Checkout Sessions (amount_total) and PaymentIntents (amount_received).
 *
 * @param {number} amount    Amount Stripe collected, in cents.
 * @param {string} currency  Currency Stripe collected, e.g. 'lkr'.
 * @param {Object} order     Our Order document (totalAmount in rupees).
 * @returns {boolean} true only if both the amount and the currency match.
 */
function amountMatchesOrder(amount, currency, order) {
  return amount === toStripeAmount(order.totalAmount) && currency === 'lkr';
}

// Format of a Stripe Checkout Session id, e.g. cs_test_a1B2c3...
// Checking the format first stops junk or injection attempts reaching the database query.
const STRIPE_SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;

module.exports = { priceCart, validateCustomer, amountMatchesOrder, toStripeAmount, STRIPE_SESSION_ID, DELIVERY_FEE };
