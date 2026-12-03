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
 * @param {Object} [options] Optional business-rule overrides: { deliveryFee, freeDeliveryFrom }.
 * @returns {{items: Array, subtotal: number, deliveryFee: number, totalAmount: number}}
 * @throws {Error} With a message that is safe to show to the customer.
 */
function priceCart(products, rawItems, options = {}) {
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
  // The admin can change the fee in Settings; invalid/missing values fall back to the default.
  const configuredFee = Number(options.deliveryFee);
  const deliveryFeeAmount = Number.isFinite(configuredFee) && configuredFee >= 0
    ? configuredFee
    : DELIVERY_FEE;
  const configuredFreeFrom = Number(options.freeDeliveryFrom);
  const freeDeliveryFrom = Number.isFinite(configuredFreeFrom) && configuredFreeFrom >= 0
    ? configuredFreeFrom
    : FREE_DELIVERY_FROM;
  const deliveryFee = subtotal >= freeDeliveryFrom ? 0 : deliveryFeeAmount;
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
// The 25 administrative districts of Sri Lanka. The checkout form offers exactly this list,
// and the server rejects anything else, so every order has a real district for the courier.
// (js/app.js keeps a copy for the dropdown; update both together.)
const SL_DISTRICTS = [
  'Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle', 'Gampaha', 'Hambantota',
  'Jaffna', 'Kalutara', 'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar', 'Matale',
  'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya', 'Polonnaruwa', 'Puttalam', 'Ratnapura',
  'Trincomalee', 'Vavuniya',
];

/**
 * Turns a Sri Lankan phone number into one standard form: +94 followed by 9 digits.
 * Accepts the ways people normally type it: "077 123 4567", "0771234567", "+94 77 123 4567", "94771234567".
 * @param {string} raw  Phone number as typed.
 * @returns {string|null} "+94771234567", or null if it is not a valid Sri Lankan number.
 */
function normaliseSriLankanPhone(raw) {
  const digits = String(raw).replace(/[\s\-()]/g, '');
  const m = digits.match(/^(?:\+94|94|0)([1-9]\d{8})$/);
  return m ? '+94' + m[1] : null;
}

/**
 * Checks and cleans the delivery details from the checkout form.
 * This runs on the server because anyone can skip the browser form and send fake data directly.
 * It cannot prove an address really exists (that would need a paid address-lookup service),
 * but it blocks junk such as "asdasd", made-up districts, wrong postal codes and foreign numbers.
 * @param {Object} raw  { name, email, phone, address, address2, city, district, postalCode }
 * @returns {Object} The cleaned values (phone in +94 form).
 * @throws {Error} With a message that is safe to show the customer.
 */
function validateCustomer(raw) {
  // Turn any value into a trimmed string, strip dangerous characters, squeeze repeated spaces and cut it to a maximum length.
  const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const c = {
    name: clean(raw && raw.name, 80),
    email: clean(raw && raw.email, 120).toLowerCase(),
    phone: clean(raw && raw.phone, 20),
    address: clean(raw && raw.address, 200),
    address2: clean(raw && raw.address2, 200),
    city: clean(raw && raw.city, 60),
    district: clean(raw && raw.district, 40),
    postalCode: clean(raw && raw.postalCode, 10),
  };
  // A "full name" means at least two parts made of letters, e.g. "Kamal Perera" or "K. Perera".
  if (!/^[\p{L}.'-]+(?: [\p{L}.'-]+)+$/u.test(c.name) || !/\p{L}{2}/u.test(c.name)) {
    throw new Error('Please enter your full name (first name and surname).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) throw new Error('Please enter a valid email address.');
  c.phone = normaliseSriLankanPhone(c.phone);
  if (!c.phone) throw new Error('Please enter a valid Sri Lankan phone number, e.g. 077 123 4567.');
  // A street address needs some letters (a road or place name), and must not be one key repeated ("aaaaaa").
  if (c.address.length < 5 || !/\p{L}{3}/u.test(c.address) || /^(.)\1+$/.test(c.address.replace(/\s/g, ''))) {
    throw new Error('Please enter your house number and street, e.g. No. 45, Galle Road.');
  }
  // Starts with letters; numbers may follow, because Colombo areas are written like "Colombo 03".
  if (!/^\p{L}{2}[\p{L}\d .'-]*$/u.test(c.city)) throw new Error('Please enter your city or town, e.g. Kandy or Colombo 03.');
  if (!SL_DISTRICTS.includes(c.district)) throw new Error('Please choose your district from the list.');
  // Sri Lankan postal codes are exactly 5 digits (e.g. Colombo 03 = 00300, Kandy = 20000).
  if (!/^\d{5}$/.test(c.postalCode)) throw new Error('Please enter your 5-digit postal code.');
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

module.exports = { priceCart, validateCustomer, normaliseSriLankanPhone, SL_DISTRICTS, amountMatchesOrder, toStripeAmount, STRIPE_SESSION_ID, DELIVERY_FEE, FREE_DELIVERY_FROM };
