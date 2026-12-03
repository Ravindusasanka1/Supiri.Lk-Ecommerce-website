// Pure checkout helpers (no DB, no Stripe) so they can be unit tested.
const DELIVERY_FEE = 350;
const FREE_DELIVERY_FROM = 10000;
const MAX_LINES = 20;
const MAX_QTY_PER_LINE = 10;

// Prices the untrusted browser cart against Product documents from the database.
// Throws an Error whose message is safe to show the customer.
function priceCart(products, rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw new Error('Your cart is empty.');
  if (rawItems.length > MAX_LINES) throw new Error(`A maximum of ${MAX_LINES} different items per order.`);

  const items = rawItems.map((raw) => {
    const product = products.find((p) => p.legacyId === Number(raw && raw.id) && p.active !== false);
    if (!product) throw new Error('One of the items in your cart is no longer available.');
    const size = String(raw.size ?? '');
    const color = String(raw.color ?? '');
    if (!product.sizes.includes(size) || (product.outOfStockSizes || []).includes(size)) {
      throw new Error(`${product.name}: size ${size || '?'} is not available.`);
    }
    if (!(product.colors || []).some((c) => c.name === color)) {
      throw new Error(`${product.name}: colour ${color || '?'} is not available.`);
    }
    const qty = Number(raw.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_LINE) {
      throw new Error(`${product.name}: quantity must be between 1 and ${MAX_QTY_PER_LINE}.`);
    }
    return { productId: product.legacyId, name: product.name, size, color, qty, price: product.price };
  });

  // Same product in several sizes/colours shares one stock count.
  for (const product of products) {
    const wanted = items.filter((i) => i.productId === product.legacyId).reduce((s, i) => s + i.qty, 0);
    if (wanted > product.stock) throw new Error(`${product.name}: only ${product.stock} left in stock.`);
  }

  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const deliveryFee = subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  return { items, subtotal, deliveryFee, totalAmount: subtotal + deliveryFee };
}

function validateCustomer(raw) {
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
  if (!/^\+?[0-9 ]{9,15}$/.test(c.phone)) throw new Error('Please enter a valid phone number.');
  if (c.address.length < 5) throw new Error('Please enter your delivery address.');
  if (c.city.length < 2) throw new Error('Please enter your city.');
  return c;
}

// The amount Stripe collected must equal what the server priced (LKR is charged in cents).
function sessionMatchesOrder(session, order) {
  return session.amount_total === Math.round(order.totalAmount * 100) && session.currency === 'lkr';
}

const STRIPE_SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;

module.exports = { priceCart, validateCustomer, sessionMatchesOrder, STRIPE_SESSION_ID, DELIVERY_FEE };
