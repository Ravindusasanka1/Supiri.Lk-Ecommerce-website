// Customer accounts for the storefront, backed by Firebase Authentication (EER-97).
// Handles sign-up, login, password reset, logout and "My orders" inside the #authModal popup.
// Passwords go straight from the browser to Firebase: this site and our server never store them.

const AUTH_API = (window.SUPIRI_API_BASE || 'https://producing-currently-exceed-addressed.trycloudflare.com').replace(/\/+$/, '');

function orderStatusBadgeClass(status) {
  const map = {
    Pending: 'bg-warning text-dark badge-status-pending',
    Paid: 'bg-success badge-status-paid',
    Shipped: 'bg-primary badge-status-shipped',
    Delivered: 'bg-success-subtle text-success-emphasis border badge-status-delivered',
    Cancelled: 'bg-danger-subtle text-danger-emphasis border badge-status-cancelled',
  };
  return map[status] || 'bg-secondary';
}

/** Fetches the signed-in customer's orders. The server scopes results from the Firebase token. */
async function fetchCustomerOrders(user) {
  if (!user) return [];
  const res = await fetch(`${AUTH_API}/api/customers/me/orders`, {
    headers: { Authorization: `Bearer ${await user.getIdToken()}` },
  });
  if (res.status === 404) return [];
  if (!res.ok) {
    const err = new Error('Your orders could not be loaded right now.');
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

/** Fetches details for a single order owned by the signed-in customer (EER-81). */
async function fetchCustomerOrderDetail(user, orderRef) {
  if (!user || !orderRef) return null;
  const res = await fetch(`${AUTH_API}/api/customers/me/orders/${encodeURIComponent(orderRef)}`, {
    headers: { Authorization: `Bearer ${await user.getIdToken()}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const err = new Error((data && data.error) || 'Order details could not be loaded right now.');
    err.status = res.status;
    throw err;
  }
  const data = await res.json().catch(() => null);
  return data && data.orderRef ? data : null;
}

/**
 * Renders customer orders into `container`.
 * Default `compact` variant powers the #authModal and account.html summary card;
 * `full` variant renders the responsive table/cards for my-orders.html.
 */
function renderCustomerOrders(orders, container, options = {}) {
  if (!container) return;
  const list = Array.isArray(orders) ? orders : [];
  const variant = options.variant || 'compact';

  if (variant !== 'full') {
    container.innerHTML = list.length
      ? list.map((o) => `<div class="d-flex justify-content-between border-bottom py-2"><span>${escapeHtml(o.orderRef)}<br><span class="text-secondary">${escapeHtml(o.date)}</span></span><span class="text-end">Rs. ${Number(o.amount).toLocaleString('en-LK')}<br><span class="text-secondary">${escapeHtml(o.status)}</span></span></div>`).join('')
      : (options.emptyText || 'No orders yet.');
    return;
  }

  if (!list.length) {
    if (options.filtered) {
      container.innerHTML = `
        <div class="border bg-white p-5 text-center">
          <i class="bi bi-funnel display-5 text-muted mb-3 d-block" aria-hidden="true"></i>
          <h2 class="serif h5 mb-2">No orders with this status</h2>
          <p class="small text-secondary mb-0">Try choosing a different status filter above.</p>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="border bg-white p-5 text-center">
          <i class="bi bi-bag-check display-4 text-muted mb-3 d-block" aria-hidden="true"></i>
          <h2 class="serif h4 mb-2">You haven't placed any orders yet.</h2>
          <p class="small text-secondary mb-4">When you complete a purchase, your orders and delivery status will appear here.</p>
          <a href="shop.html" class="btn btn-dark-custom btn-sm px-4 py-2">Start shopping</a>
        </div>
      `;
    }
    return;
  }

  const tableHtml = `
    <div class="table-responsive border bg-white d-none d-md-block">
      <table class="table align-middle mb-0">
        <caption class="visually-hidden">Your orders</caption>
        <thead class="table-light">
          <tr class="small text-uppercase tracking-wider">
            <th scope="col" class="py-3 ps-4">Order</th>
            <th scope="col" class="py-3">Date</th>
            <th scope="col" class="py-3">Total</th>
            <th scope="col" class="py-3 text-end">Status</th>
            <th scope="col" class="py-3 pe-4 text-end"><span class="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          ${list.map((o) => {
            const safeRef = escapeHtml(o.orderRef);
            return `
            <tr>
              <td class="ps-4 fw-semibold font-monospace">${safeRef}</td>
              <td class="text-secondary">${escapeHtml(o.date)}</td>
              <td class="fw-semibold">Rs. ${Number(o.amount).toLocaleString('en-LK')}</td>
              <td class="text-end">
                <span class="badge ${orderStatusBadgeClass(o.status)}">${escapeHtml(o.status)}</span>
              </td>
              <td class="pe-4 text-end">
                <button type="button" class="btn btn-outline-custom btn-sm"
                        data-view-order="${safeRef}"
                        aria-label="View details for order ${safeRef}">View details</button>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;

  const cardsHtml = `
    <div class="d-md-none d-flex flex-column gap-3">
      ${list.map((o) => {
        const safeRef = escapeHtml(o.orderRef);
        return `
        <div class="border bg-white p-3">
          <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
            <span class="fw-semibold font-monospace">${safeRef}</span>
            <span class="badge ${orderStatusBadgeClass(o.status)}">${escapeHtml(o.status)}</span>
          </div>
          <div class="d-flex justify-content-between align-items-center small">
            <span class="text-secondary">${escapeHtml(o.date)}</span>
            <span class="fw-semibold text-dark">Rs. ${Number(o.amount).toLocaleString('en-LK')}</span>
          </div>
          <div class="mt-3 pt-2 border-top">
            <button type="button" class="btn btn-outline-custom btn-sm w-100"
                    data-view-order="${safeRef}"
                    aria-label="View details for order ${safeRef}">View details</button>
          </div>
        </div>`;
      }).join('')}
    </div>
  `;

  container.innerHTML = tableHtml + cardsHtml;
  const wrapper = container.querySelector('.table-responsive');
  if (wrapper) {
    if (wrapper.scrollWidth > wrapper.clientWidth) {
      wrapper.setAttribute('tabindex', '0');
      wrapper.setAttribute('role', 'region');
      wrapper.setAttribute('aria-label', 'Orders table');
    } else {
      wrapper.removeAttribute('tabindex');
      wrapper.removeAttribute('role');
      wrapper.removeAttribute('aria-label');
    }
  }
}

window.fetchCustomerOrders = fetchCustomerOrders;
window.fetchCustomerOrderDetail = fetchCustomerOrderDetail;
window.renderCustomerOrders = renderCustomerOrders;
window.orderStatusBadgeClass = orderStatusBadgeClass;

/** Returns a message if the password is too weak, otherwise an empty string. */
function passwordProblem(password) {
  if (password.length < 8) return 'Use at least 8 characters for your password.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Use both letters and numbers in your password.';
  return '';
}

/** Turns a Firebase error code into a sentence a shopper can understand. */
function customerAuthMessage(err) {
  const messages = {
    'auth/invalid-email': 'That email address is not valid.',
    'auth/email-already-in-use': 'An account with this email already exists. Try logging in.',
    'auth/weak-password': 'That password is too weak.',
    // Same text for "no such user" and "wrong password", so nobody can discover which emails are registered.
    'auth/user-not-found': 'Incorrect email or password.',
    'auth/wrong-password': 'Incorrect email or password.',
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/invalid-login-credentials': 'Incorrect email or password.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.',
  };
  return messages[err && err.code] || 'Something went wrong. Please try again.';
}

/**
 * Puts a show/hide (eye) button beside a password box.
 * Returns a function that hides the password again.
 */
function addPasswordEye(input) {
  const group = document.createElement('div');
  group.className = 'input-group';
  input.replaceWith(group);
  group.append(input);
  group.insertAdjacentHTML('beforeend', '<button type="button" class="password-eye"></button>');
  const button = group.lastElementChild;

  function show(visible) {
    input.type = visible ? 'text' : 'password';
    button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    button.setAttribute('aria-pressed', String(visible));
    button.innerHTML = `<i class="bi ${visible ? 'bi-eye-slash' : 'bi-eye'}" aria-hidden="true"></i>`;
  }
  button.addEventListener('click', () => show(input.type === 'password'));
  show(false);
  return () => show(false);
}

function setupCustomerAuth() {
  const modalEl = document.getElementById('authModal');
  if (!modalEl) return;
  localStorage.removeItem('supiriCustomerUser'); // left over from the old pretend login

  const body = modalEl.querySelector('.modal-body');
  const tabs = modalEl.querySelector('.modal-header .nav');
  const forms = body.querySelector('.tab-content');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const loginPassword = loginForm.querySelector('input[type=password]');
  const regPassword = registerForm.querySelector('input[type=password]');
  loginPassword.autocomplete = 'current-password';
  regPassword.autocomplete = 'new-password';
  regPassword.minLength = 8;

  // Registration asks for the password twice, so a typing mistake cannot lock the customer out.
  regPassword.closest('.mb-4').classList.replace('mb-4', 'mb-3');
  regPassword.closest('.mb-3').insertAdjacentHTML('afterend', `
    <div class="mb-4">
      <label class="form-label small text-uppercase fw-bold" for="regConfirm">Confirm Password</label>
      <input id="regConfirm" type="password" class="form-control rounded-0" placeholder="Type the password again" autocomplete="new-password" required>
    </div>`);
  const regConfirm = registerForm.querySelector('#regConfirm');
  const eyeResets = [loginPassword, regPassword, regConfirm].map(addPasswordEye);
  const hidePasswords = () => eyeResets.forEach((reset) => reset());
  modalEl.addEventListener('hidden.bs.modal', hidePasswords);

  // One message box and one signed-in panel are added here, so the six HTML pages stay the same.
  body.insertAdjacentHTML('afterbegin', '<div id="authMessage" class="alert py-2 small d-none" role="alert"></div>');
  body.insertAdjacentHTML('beforeend', `
    <div id="accountPanel" class="d-none">
      <h4 class="serif mb-1" id="accountName"></h4>
      <p class="text-secondary small mb-3" id="accountEmail"></p>
      <div id="verifyNotice" class="alert alert-warning small d-none">
        Please verify your email using the link we sent you, then open this window again to see your orders.
        <button type="button" class="btn btn-link btn-sm p-0 d-block" id="resendVerifyBtn">Send the link again</button>
      </div>
      <h6 class="text-uppercase small fw-bold" id="ordersTitle">My orders</h6>
      <div id="myOrders" class="small mb-4"></div>
      <div class="d-flex gap-2 mb-2">
        <a href="account.html" class="btn btn-outline-custom flex-fill py-2" id="viewMyAccountLink">View My Account</a>
        <a href="my-orders.html" class="btn btn-outline-custom flex-fill py-2" id="viewMyOrdersLink">My Orders</a>
      </div>
      <button type="button" class="btn btn-dark-custom w-100 py-3" id="logoutBtn">Log Out</button>
    </div>`);
  const el = (id) => document.getElementById(id);

  // Way in for store staff. It sits below both the login form and the signed-in panel.
  // It is only a link: admin-login.html still checks that the person really is an admin.
  body.insertAdjacentHTML('beforeend', `
    <a href="admin-login.html" class="btn btn-outline-custom w-100 py-2 mt-3" id="adminDashboardLink">
      <i class="bi bi-speedometer2 me-2" aria-hidden="true"></i>Admin Dashboard
    </a>`);

  function showMessage(text, type = 'danger') {
    const box = el('authMessage');
    box.textContent = text;
    box.className = `alert alert-${type} py-2 small${text ? '' : ' d-none'}`;
  }

  if (!window.firebase || !firebase.auth) {
    // The Firebase script did not load (offline or blocked). Say so instead of failing silently.
    [loginForm, registerForm].forEach((form) => form.addEventListener('submit', (e) => {
      e.preventDefault();
      showMessage('Accounts are unavailable right now. Check your connection and reload the page.');
    }));
    return;
  }
  const auth = firebase.auth();

  /** Runs one auth action: blocks double clicks and shows any error in the popup. */
  async function run(button, action) {
    showMessage('');
    if (button) button.disabled = true;
    try {
      await action();
    } catch (err) {
      showMessage(customerAuthMessage(err));
    } finally {
      if (button) button.disabled = false;
    }
  }

  const closeModal = () => bootstrap.Modal.getInstance(modalEl)?.hide();

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    run(e.submitter, async () => {
      // "Remember me" keeps the login after the browser closes; without it the login ends with the tab.
      const remember = el('rememberMe')?.checked;
      await auth.setPersistence(remember ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION);
      const { user } = await auth.signInWithEmailAndPassword(el('loginEmail').value.trim(), loginPassword.value);
      loginForm.reset();
      closeModal();
      showToast(`Welcome back, ${escapeHtml(user.displayName || user.email)}!`);
    });
  });

  registerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = el('regName').value.trim();
    let problem = name ? passwordProblem(regPassword.value) : 'Please enter your name.';
    if (!problem && regPassword.value !== regConfirm.value) problem = 'The two passwords do not match.';
    if (problem) return showMessage(problem);
    run(e.submitter, async () => {
      const { user } = await auth.createUserWithEmailAndPassword(el('regEmail').value.trim(), regPassword.value);
      await user.updateProfile({ displayName: name });
      registerForm.reset();
      hidePasswords();
      render(user); // the name was saved after Firebase announced the new user, so draw again
      // The account exists even if this email fails; the panel has a "send again" button.
      await user.sendEmailVerification().catch(() => {});
      showMessage('Account created. We sent a verification link to your email.', 'success');
    });
  });

  // "Forgot password?" link sends password reset email via Firebase (EER-89).
  loginForm.querySelector('a').addEventListener('click', (e) => {
    e.preventDefault();
    const email = el('loginEmail').value.trim();
    if (!email || !el('loginEmail').checkValidity()) return showMessage('Type your email address above first.');
    run(null, async () => {
      try {
        await auth.sendPasswordResetEmail(email);
      } catch (err) {
        if (err.code !== 'auth/user-not-found') throw err; // do not reveal whether the email is registered
      }
      showMessage('If an account exists for that email, a password reset link has been sent.', 'success');
    });
  });

  el('logoutBtn').addEventListener('click', (e) => run(e.currentTarget, async () => {
    await auth.signOut();
    closeModal();
    showToast('You have been logged out.');
  }));

  el('resendVerifyBtn').addEventListener('click', (e) => run(e.currentTarget, async () => {
    await auth.currentUser.sendEmailVerification();
    showMessage('Verification link sent.', 'success');
  }));

  /** Loads the signed-in customer's orders. The server decides whose orders from the Firebase token. */
  async function loadMyOrders(user, targetEl, options) {
    const list = targetEl || el('myOrders');
    if (!list) return [];
    list.textContent = 'Loading…';
    try {
      const orders = await fetchCustomerOrders(user);
      renderCustomerOrders(orders, list, options);
      return orders;
    } catch (err) {
      list.textContent = 'Your orders could not be loaded right now.';
      return [];
    }
  }
  window.loadCustomerOrders = loadMyOrders;

  /** Redraws the popup and the header account button for a signed-in or signed-out visitor. */
  function render(user) {
    tabs.classList.toggle('d-none', !!user);
    forms.classList.toggle('d-none', !!user);
    el('accountPanel').classList.toggle('d-none', !user);

    document.querySelectorAll('[data-bs-target="#authModal"]').forEach((btn) => {
      const label = user ? (user.displayName || 'Account') : 'Login';
      btn.setAttribute('aria-label', user ? `Account: ${label}` : 'Account');
      if (btn.classList.contains('auth-user-btn')) btn.textContent = label; // text button (cart page)
      const icon = btn.querySelector('i');
      if (icon) icon.className = user ? 'bi bi-person-check' : 'bi bi-person';
      else btn.insertAdjacentHTML('afterbegin', `<i class="bi ${user ? 'bi-person-check' : 'bi-person'} me-1"></i> `);
    });

    if (!user) return;
    el('accountName').textContent = user.displayName || 'My account';
    el('accountEmail').textContent = user.email;
    el('verifyNotice').classList.toggle('d-none', user.emailVerified);
    el('ordersTitle').classList.toggle('d-none', !user.emailVerified);
    el('myOrders').classList.toggle('d-none', !user.emailVerified);
    if (user.emailVerified) loadMyOrders(user);
  }

  auth.onAuthStateChanged((user) => {
    showMessage('');
    render(user);
  });

  // The customer may have clicked the email link in another tab, so ask Firebase again when the popup opens.
  modalEl.addEventListener('show.bs.modal', async () => {
    const user = auth.currentUser;
    if (!user || user.emailVerified) return;
    try {
      await user.reload();
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true); // new token that says the email is verified
        render(auth.currentUser);
      }
    } catch (err) { /* offline: keep showing the notice */ }
  });
}

document.addEventListener('DOMContentLoaded', setupCustomerAuth);
