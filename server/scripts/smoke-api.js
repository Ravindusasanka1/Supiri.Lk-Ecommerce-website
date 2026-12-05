require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const { auth } = require('../firebase');

const API_URL = (process.env.API_URL || 'http://localhost:5000').replace(/\/+$/, '');

let ID_TOKEN = null;
let passed = 0;
let failed = 0;

async function exchangeUidForIdToken(uid) {
  const customToken = await auth.createCustomToken(uid);
  const key = process.env.FIREBASE_API_KEY;
  if (!key) throw new Error('FIREBASE_API_KEY is required to run the authenticated smoke test');
  const res = await fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=' + key,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    }
  );
  const data = await res.json();
  if (!data.idToken) throw new Error('Token exchange failed: ' + JSON.stringify(data));
  return data.idToken;
}

async function signInForTests() {
  const email = process.env.ADMIN_TEST_EMAIL || 's23010233@ousl.lk';
  const user = await auth.getUserByEmail(email);
  return exchangeUidForIdToken(user.uid);
}

function check(name, condition) {
  if (condition) {
    passed += 1;
    console.log(`PASS: ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL: ${name}`);
  }
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const token = options.token === undefined ? ID_TOKEN : options.token;
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(API_URL + path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function run() {
  let createdProductId = null;
  let createdRestockId = null;

  try {
    ID_TOKEN = await signInForTests();

    // Auth middleware checks
    const savedToken = ID_TOKEN;
    ID_TOKEN = null;
    const noToken = await request('/api/dashboard', { token: null });
    ID_TOKEN = savedToken;
    check(
      'GET /api/dashboard with no token returns 401',
      noToken.status === 401 && noToken.data && noToken.data.error === 'Authentication required'
    );

    const badToken = await request('/api/dashboard', {
      token: null,
      headers: { Authorization: 'Bearer not-a-real-token' },
    });
    check(
      'GET /api/dashboard with invalid token returns 401',
      badToken.status === 401 && badToken.data && badToken.data.error === 'Invalid or expired token'
    );

    let tempUser = null;
    try {
      tempUser = await auth.createUser({
        email: `smoke-nonadmin-${Date.now()}@example.com`,
        password: 'TempPassword!123',
      });
      const nonAdminToken = await exchangeUidForIdToken(tempUser.uid);
      const nonAdminRes = await request('/api/dashboard', {
        token: null,
        headers: { Authorization: 'Bearer ' + nonAdminToken },
      });
      check(
        'GET /api/dashboard with non-admin token returns 403',
        nonAdminRes.status === 403 && nonAdminRes.data && nonAdminRes.data.error === 'Admin access required'
      );
    } finally {
      if (tempUser) {
        try {
          await auth.deleteUser(tempUser.uid);
        } catch (_) {}
      }
    }

    // Hardening checks (helmet headers, strict CORS allowlist)
    const hardenedRes = await fetch(API_URL + '/api/dashboard', {
      headers: { Authorization: 'Bearer ' + ID_TOKEN },
    });
    check(
      'GET /api/dashboard sets x-content-type-options: nosniff',
      hardenedRes.status === 200 &&
        hardenedRes.headers.get('x-content-type-options') === 'nosniff'
    );
    check(
      'GET /api/dashboard omits x-powered-by header',
      hardenedRes.headers.get('x-powered-by') === null
    );

    const allowedOriginRes = await fetch(API_URL + '/api/dashboard', {
      headers: {
        Authorization: 'Bearer ' + ID_TOKEN,
        Origin: 'http://127.0.0.1:5501',
      },
    });
    check(
      'Allowed Origin http://127.0.0.1:5501 returns matching access-control-allow-origin',
      allowedOriginRes.status === 200 &&
        allowedOriginRes.headers.get('access-control-allow-origin') === 'http://127.0.0.1:5501'
    );

    const evilOriginRes = await fetch(API_URL + '/api/dashboard', {
      headers: {
        Authorization: 'Bearer ' + ID_TOKEN,
        Origin: 'http://evil.example',
      },
    });
    const evilOriginData = await evilOriginRes.json().catch(() => null);
    check(
      'Disallowed Origin http://evil.example returns 403 Origin not allowed',
      evilOriginRes.status === 403 &&
        evilOriginRes.headers.get('access-control-allow-origin') === null &&
        evilOriginData &&
        evilOriginData.error === 'Origin not allowed'
    );

    // Input validation checks (EER-74)
    const missingCategory = await request('/api/products', {
      method: 'POST',
      body: { name: 'No Category', sku: 'VAL-01', price: 100 },
    });
    check('POST /api/products without category returns 400', missingCategory.status === 400);

    const badCategory = await request('/api/products', {
      method: 'POST',
      body: { name: 'Bad Cat', sku: 'VAL-02', category: 'Shoes', price: 100 },
    });
    check('POST /api/products with invalid category Shoes returns 400', badCategory.status === 400);

    const negPrice = await request('/api/products', {
      method: 'POST',
      body: { name: 'Neg Price', sku: 'VAL-03', category: 'Shirts', price: -1 },
    });
    check('POST /api/products with price -1 returns 400', negPrice.status === 400);

    const badSku = await request('/api/products', {
      method: 'POST',
      body: { name: 'Bad SKU', sku: 'bad sku', category: 'Shirts', price: 100 },
    });
    check('POST /api/products with sku "bad sku" returns 400', badSku.status === 400);

    const badStockCreate = await request('/api/products', {
      method: 'POST',
      body: { name: 'Bad Stock', sku: 'VAL-05', category: 'Shirts', price: 100, stock: 'lots' },
    });
    check('POST /api/products with stock "lots" returns 400', badStockCreate.status === 400);

    const emptyPutProduct = await request('/api/products/1', {
      method: 'PUT',
      body: {},
    });
    check('PUT /api/products/1 with empty body returns 400', emptyPutProduct.status === 400);

    const badPutPrice = await request('/api/products/1', {
      method: 'PUT',
      body: { price: 'abc' },
    });
    check('PUT /api/products/1 with non-numeric price returns 400', badPutPrice.status === 400);

    const badPutProductId = await request('/api/products/abc', {
      method: 'PUT',
      body: { price: 1 },
    });
    check('PUT /api/products/abc returns 404', badPutProductId.status === 404);

    const badSettingsEmail = await request('/api/settings', {
      method: 'PUT',
      body: { adminEmail: 'nope' },
    });
    check('PUT /api/settings with invalid adminEmail returns 400', badSettingsEmail.status === 400);

    const negDeliveryFee = await request('/api/settings', {
      method: 'PUT',
      body: { deliveryFee: -5 },
    });
    check('PUT /api/settings with deliveryFee -5 returns 400', negDeliveryFee.status === 400);

    const emptyPutSettings = await request('/api/settings', {
      method: 'PUT',
      body: {},
    });
    check('PUT /api/settings with empty body returns 400', emptyPutSettings.status === 400);

    const bogusRestockStatus = await request('/api/restocks?status=Bogus');
    check('GET /api/restocks?status=Bogus returns 400', bogusRestockStatus.status === 400);

    const longSearchQuery = await request('/api/products?q=' + 'a'.repeat(101));
    check('GET /api/products?q=<101 chars> returns 400', longSearchQuery.status === 400);

    const badOrderStatus = await request('/api/orders/000000000000000000000000/status', {
      method: 'PATCH',
      body: { status: 'Nope' },
    });
    check(
      'PATCH /api/orders/:id/status with invalid status returns 400',
      badOrderStatus.status === 400
    );

    const badOrderId = await request('/api/orders/not-an-id/status', {
      method: 'PATCH',
      body: { status: 'Paid' },
    });
    check('PATCH /api/orders/not-an-id/status returns 404', badOrderId.status === 404);

    const badRestockProductId = await request('/api/restocks', {
      method: 'POST',
      body: { productId: 'abc', size: 'M', contact: 'x' },
    });
    check(
      'POST /api/restocks with non-numeric productId returns 400',
      badRestockProductId.status === 400
    );

    const badRestockChannel = await request('/api/restocks', {
      method: 'POST',
      body: { productId: 1, size: 'M', contact: 'smoke@example.com', channel: 'Carrier Pigeon' },
    });
    check(
      'POST /api/restocks with invalid channel returns 400',
      badRestockChannel.status === 400
    );

    check(
      'Validation error response includes non-empty error string and details array with field/message',
      Boolean(badCategory.data) &&
        typeof badCategory.data.error === 'string' &&
        badCategory.data.error.length > 0 &&
        Array.isArray(badCategory.data.details) &&
        badCategory.data.details.length > 0 &&
        typeof badCategory.data.details[0].field === 'string' &&
        badCategory.data.details[0].field.length > 0 &&
        typeof badCategory.data.details[0].message === 'string' &&
        badCategory.data.details[0].message.length > 0
    );

    // Products
    const listProducts = await request('/api/products');
    const productsList = Array.isArray(listProducts.data) ? listProducts.data : [];
    check(
      'GET /api/products returns 200 array with numeric ids',
      listProducts.status === 200 &&
        Array.isArray(listProducts.data) &&
        productsList.every((p) => typeof p.id === 'number')
    );

    const publicProducts = await request('/api/products', { token: null });
    check(
      'GET /api/products is public for the storefront (no token)',
      publicProducts.status === 200 && Array.isArray(publicProducts.data)
    );

    const publicSettings = await request('/api/settings/public', { token: null });
    check(
      'GET /api/settings/public is public and returns the delivery fee',
      publicSettings.status === 200 &&
        publicSettings.data &&
        typeof publicSettings.data.deliveryFee === 'number'
    );

    // Search (?q=) on products
    const firstProductName = productsList[0] ? productsList[0].name : '';
    const searchProduct = await request('/api/products?q=' + encodeURIComponent(firstProductName));
    const searchProductRows = Array.isArray(searchProduct.data) ? searchProduct.data : [];
    check(
      'GET /api/products?q=<name> returns 200 with matching rows',
      Boolean(firstProductName) &&
        searchProduct.status === 200 &&
        searchProductRows.length >= 1 &&
        searchProductRows.every((row) =>
          JSON.stringify(row).toLowerCase().includes(firstProductName.toLowerCase())
        )
    );

    const noMatchProducts = await request('/api/products?q=zzzznomatchzzz');
    check(
      'GET /api/products?q=zzzznomatchzzz returns 200 empty array',
      noMatchProducts.status === 200 &&
        Array.isArray(noMatchProducts.data) &&
        noMatchProducts.data.length === 0
    );

    const regexEscapedProducts = await request('/api/products?q=.*');
    check(
      'GET /api/products?q=.* escapes regex and returns 200 empty array',
      regexEscapedProducts.status === 200 &&
        Array.isArray(regexEscapedProducts.data) &&
        regexEscapedProducts.data.length === 0
    );

    const emptyQueryProducts = await request('/api/products?q=');
    check(
      'GET /api/products?q= returns same count as no q',
      emptyQueryProducts.status === 200 &&
        Array.isArray(emptyQueryProducts.data) &&
        emptyQueryProducts.data.length === productsList.length
    );

    const createProduct = await request('/api/products', {
      method: 'POST',
      body: {
        name: 'Smoke Test Polo',
        sku: 'QA-SMOKE-01',
        category: 'T-Shirts',
        price: 1000,
        stock: 5,
      },
    });
    if (createProduct.data && typeof createProduct.data.id === 'number') {
      createdProductId = createProduct.data.id;
    }
    check(
      'POST /api/products creates Smoke Test Polo with 201',
      createProduct.status === 201 &&
        typeof createdProductId === 'number' &&
        createProduct.data.sku === 'QA-SMOKE-01'
    );

    const duplicateSku = await request('/api/products', {
      method: 'POST',
      body: {
        name: 'Duplicate Polo',
        sku: 'QA-SMOKE-01',
        category: 'T-Shirts',
        price: 1000,
        stock: 5,
      },
    });
    check('POST /api/products rejects duplicate SKU with 400', duplicateSku.status === 400);

    const missingName = await request('/api/products', {
      method: 'POST',
      body: {
        sku: 'QA-NONAME-01',
        category: 'T-Shirts',
        price: 1000,
      },
    });
    check('POST /api/products rejects missing name with 400', missingName.status === 400);

    const updateProduct = await request(`/api/products/${createdProductId}`, {
      method: 'PUT',
      body: { price: 1200, hacked: 'yes' },
    });
    check(
      'PUT /api/products/:id updates price to 1200 with 200',
      updateProduct.status === 200 && updateProduct.data && updateProduct.data.price === 1200
    );
    check(
      'PUT /api/products/:id strips unknown fields (no hacked property)',
      updateProduct.status === 200 &&
        updateProduct.data &&
        !Object.prototype.hasOwnProperty.call(updateProduct.data, 'hacked')
    );

    const updateStock = await request(`/api/products/${createdProductId}/stock`, {
      method: 'PATCH',
      body: { stock: 9 },
    });
    check(
      'PATCH /api/products/:id/stock updates stock to 9 with 200',
      updateStock.status === 200 && updateStock.data && updateStock.data.stock === 9
    );

    const badStock = await request(`/api/products/${createdProductId}/stock`, {
      method: 'PATCH',
      body: { stock: 'abc' },
    });
    check('PATCH /api/products/:id/stock rejects non-numeric stock with 400', badStock.status === 400);

    const deleteProduct = await request(`/api/products/${createdProductId}`, {
      method: 'DELETE',
    });
    check(
      'DELETE /api/products/:id returns 200 { ok: true }',
      deleteProduct.status === 200 && deleteProduct.data && deleteProduct.data.ok === true
    );

    const deleteProductAgain = await request(`/api/products/${createdProductId}`, {
      method: 'DELETE',
    });
    check('DELETE /api/products/:id again returns 404', deleteProductAgain.status === 404);
    if (deleteProduct.status === 200) {
      createdProductId = null;
    }

    // Customers
    const listCustomers = await request('/api/customers');
    const customersList = Array.isArray(listCustomers.data) ? listCustomers.data : [];
    check(
      'GET /api/customers returns 200 with numeric id, orders, and totalSpent',
      listCustomers.status === 200 &&
        Array.isArray(listCustomers.data) &&
        customersList.every(
          (c) =>
            typeof c.id === 'number' &&
            typeof c.orders === 'number' &&
            typeof c.totalSpent === 'number'
        )
    );

    const firstCustomerName = customersList[0] ? customersList[0].name : '';
    const searchCustomer = await request('/api/customers?q=' + encodeURIComponent(firstCustomerName));
    check(
      'GET /api/customers?q=<name> returns 200 with at least 1 row',
      Boolean(firstCustomerName) &&
        searchCustomer.status === 200 &&
        Array.isArray(searchCustomer.data) &&
        searchCustomer.data.length >= 1
    );

    // Settings
    const expectedSettingsKeys = [
      'adminEmail',
      'deliveryFee',
      'emailAlerts',
      'guestCheckout',
      'maintenance',
      'promoBar',
      'storeName',
      'threshold',
    ];
    const getSettings = await request('/api/settings');
    const actualSettingsKeys = getSettings.data ? Object.keys(getSettings.data).sort() : [];
    check(
      'GET /api/settings returns 200 with exactly the 8 contract fields',
      getSettings.status === 200 &&
        JSON.stringify(actualSettingsKeys) === JSON.stringify(expectedSettingsKeys)
    );

    const putSettings = await request('/api/settings', {
      method: 'PUT',
      body: getSettings.data || {},
    });
    check(
      'PUT /api/settings round-trips unchanged storeName with 200',
      putSettings.status === 200 &&
        putSettings.data &&
        getSettings.data &&
        putSettings.data.storeName === getSettings.data.storeName
    );

    // Dashboard
    const getDashboard = await request('/api/dashboard');
    const d = getDashboard.data || {};
    check(
      'GET /api/dashboard returns 200 with numeric counts and valid recentOrders',
      getDashboard.status === 200 &&
        typeof d.products === 'number' &&
        typeof d.orders === 'number' &&
        typeof d.customers === 'number' &&
        typeof d.lowStock === 'number' &&
        Array.isArray(d.recentOrders) &&
        d.recentOrders.every(
          (o) =>
            typeof o.id === 'number' &&
            typeof o.customer === 'string' &&
            typeof o.date === 'string' &&
            typeof o.amount === 'number' &&
            typeof o.status === 'string'
        )
    );

    // Restocks
    const listRestocks = await request('/api/restocks');
    check(
      'GET /api/restocks returns 200 array',
      listRestocks.status === 200 && Array.isArray(listRestocks.data)
    );

    const firstProductId = productsList.length > 0 ? productsList[0].id : 1;
    const createRestock = await request('/api/restocks', {
      method: 'POST',
      body: {
        productId: firstProductId,
        size: 'M',
        color: 'Black',
        channel: 'Email',
        contact: 'smoke@example.com',
      },
    });
    if (createRestock.data && createRestock.data.id) {
      createdRestockId = createRestock.data.id;
    }
    check(
      'POST /api/restocks creates Active alert with 201',
      createRestock.status === 201 &&
        Boolean(createdRestockId) &&
        createRestock.data.status === 'Active'
    );

    const missingProductRestock = await request('/api/restocks', {
      method: 'POST',
      body: {
        productId: 999999,
        size: 'M',
        contact: 'smoke@example.com',
      },
    });
    check(
      'POST /api/restocks with productId 999999 returns 404',
      missingProductRestock.status === 404
    );

    const deleteRestock = await request(`/api/restocks/${createdRestockId}`, {
      method: 'DELETE',
    });
    check(
      'DELETE /api/restocks/:id returns 200 { ok: true }',
      deleteRestock.status === 200 && deleteRestock.data && deleteRestock.data.ok === true
    );
    if (deleteRestock.status === 200) {
      createdRestockId = null;
    }

    // Existing Orders & Stats routes untouched
    const getOrders = await request('/api/orders');
    const ordersList = Array.isArray(getOrders.data) ? getOrders.data : [];
    check(
      'GET /api/orders returns 200 with 4 seeded orders and legacy fields',
      getOrders.status === 200 &&
        ordersList.length === 4 &&
        ordersList.every(
          (o) =>
            typeof o.id === 'string' &&
            typeof o.orderRef === 'string' &&
            typeof o.customer === 'string' &&
            typeof o.date === 'string' &&
            typeof o.amount === 'number' &&
            typeof o.status === 'string'
        )
    );

    const firstOrderRef = ordersList[0] ? ordersList[0].orderRef : '';
    const searchOrder = await request('/api/orders?q=' + encodeURIComponent(firstOrderRef));
    check(
      'GET /api/orders?q=<orderRef> returns 200 with exactly 1 row',
      Boolean(firstOrderRef) &&
        searchOrder.status === 200 &&
        Array.isArray(searchOrder.data) &&
        searchOrder.data.length === 1 &&
        searchOrder.data[0].orderRef === firstOrderRef
    );

    const getStats = await request('/api/stats');
    check(
      'GET /api/stats returns 200 with revenue 21460 (Pending orders are not revenue)',
      getStats.status === 200 && getStats.data && getStats.data.revenue === 21460
    );

    // ---- EER-92: customer self-service order history ----
    await mongoose.connect(process.env.MONGO_URI);
    const stamp = Date.now();
    const emailA = 'e92-a-' + stamp + '@example.com';
    const emailB = 'e92-b-' + stamp + '@example.com';
    const cleanup = { users: [], customers: [], orders: [] };

    try {
      // A: linked by firebaseUid, with two orders - one via the customer ref, one via email only
      const userA = await auth.createUser({ email: emailA, password: 'Smoke-' + stamp });
      cleanup.users.push(userA.uid);
      const customerA = await Customer.create({ name: 'E92 Customer A', email: emailA, firebaseUid: userA.uid });
      cleanup.customers.push(customerA._id);

      const orderRefA1 = 'QA-E92-A1-' + stamp;
      const orderRefA2 = 'QA-E92-A2-' + stamp;
      await Order.create({ orderRef: orderRefA1, customer: customerA._id, customerName: 'E92 Customer A', customerEmail: emailA, totalAmount: 1111, status: 'Paid', createdAt: new Date(stamp - 1000) });
      await Order.create({ orderRef: orderRefA2, customerName: 'E92 Customer A', customerEmail: emailA, totalAmount: 2222, status: 'Pending', createdAt: new Date(stamp) });
      cleanup.orders.push(orderRefA1, orderRefA2);

      // B: no firebaseUid, matched by the token's email (counts only when verified, EER-97)
      const userB = await auth.createUser({ email: emailB, password: 'Smoke-' + stamp, emailVerified: true });
      cleanup.users.push(userB.uid);
      const customerB = await Customer.create({ name: 'E92 Customer B', email: emailB });
      cleanup.customers.push(customerB._id);
      const orderRefB = 'QA-E92-B-' + stamp;
      await Order.create({ orderRef: orderRefB, customerName: 'E92 Customer B', customerEmail: emailB, totalAmount: 3333, status: 'Shipped' });
      cleanup.orders.push(orderRefB);

      const tokenA = await exchangeUidForIdToken(userA.uid);
      const tokenB = await exchangeUidForIdToken(userB.uid);

      const noToken = await request('/api/customers/me/orders', { token: null });
      check('GET /api/customers/me/orders with no token returns 401', noToken.status === 401);

      const badToken = await request('/api/customers/me/orders', { token: 'not-a-real-token' });
      check('GET /api/customers/me/orders with an invalid token returns 401', badToken.status === 401);

      const noProfile = await request('/api/customers/me/orders', { token: ID_TOKEN });
      check(
        'GET /api/customers/me/orders for a user without a customer record returns 404',
        noProfile.status === 404 && noProfile.data && noProfile.data.error === 'No customer account found for this user'
      );

      const mineA = await request('/api/customers/me/orders', { token: tokenA });
      const rowsA = Array.isArray(mineA.data) ? mineA.data : [];
      check('GET /api/customers/me/orders returns 200 for a linked customer', mineA.status === 200 && Array.isArray(mineA.data));
      check('It returns exactly the linked customer two orders', rowsA.length === 2);
      check('It finds an order linked by customer id', rowsA.some((o) => o.orderRef === orderRefA1));
      check('It finds an order linked only by customerEmail', rowsA.some((o) => o.orderRef === orderRefA2));
      check('It never returns another customer order', !rowsA.some((o) => o.orderRef === 'SUP-1024'));
      check('It is sorted newest first', rowsA.length === 2 && rowsA[0].orderRef === orderRefA2);
      check(
        'Rows keep the legacy order shape',
        rowsA.every((o) => typeof o.id === 'string' && typeof o.orderRef === 'string' && typeof o.customer === 'string' && typeof o.amount === 'number' && typeof o.status === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date))
      );

      const mineB = await request('/api/customers/me/orders', { token: tokenB });
      check(
        'A customer without firebaseUid is matched by the token email',
        mineB.status === 200 && Array.isArray(mineB.data) && mineB.data.length === 1 && mineB.data[0].orderRef === orderRefB
      );

      const linkedB = await Customer.findById(customerB._id).lean();
      check(
        'A verified email login links the Firebase uid to the customer record',
        Boolean(linkedB) && linkedB.firebaseUid === userB.uid
      );
    } finally {
      await Order.deleteMany({ orderRef: { $in: cleanup.orders } });
      await Customer.deleteMany({ _id: { $in: cleanup.customers } });
      for (const uid of cleanup.users) {
        await auth.deleteUser(uid).catch(() => {});
      }
      await mongoose.disconnect();
    }
  } catch (err) {
    failed += 1;
    console.log(`FAIL: Unexpected error during smoke test: ${err.message}`);
  } finally {
    if (createdProductId !== null) {
      try {
        await request(`/api/products/${createdProductId}`, { method: 'DELETE' });
      } catch (_) {}
    }
    if (createdRestockId !== null) {
      try {
        await request(`/api/restocks/${createdRestockId}`, { method: 'DELETE' });
      } catch (_) {}
    }
  }

  console.log(`${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

run();

