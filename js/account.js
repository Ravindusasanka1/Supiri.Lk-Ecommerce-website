/**
 * My Account Page (EER-104 & EER-106)
 * Loads customer profile, inline profile editor, saved address CRUD, and order history.
 * Uses Firebase Auth ID tokens; never stores passwords or sensitive fields locally.
 */
(function () {
  'use strict';

  const ACCOUNT_API = (window.SUPIRI_API_BASE || 'https://supiri-lk-ecommerce-website.onrender.com').replace(/\/+$/, '');
  const FALLBACK_DISTRICTS = [
    'Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle', 'Gampaha', 'Hambantota',
    'Jaffna', 'Kalutara', 'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar', 'Matale',
    'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya', 'Polonnaruwa', 'Puttalam', 'Ratnapura',
    'Trincomalee', 'Vavuniya',
  ];

  let currentUser = null;
  let currentProfile = null;

  const el = (id) => document.getElementById(id);

  function safeText(v) {
    return typeof escapeHtml === 'function' ? escapeHtml(v) : String(v == null ? '' : v);
  }

  function initialsFromName(name, email) {
    const src = String(name || email || 'CU').trim();
    const parts = src.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return src.slice(0, 2).toUpperCase();
  }

  function openLoginModal() {
    const modalEl = el('authModal');
    if (modalEl && window.bootstrap) {
      (bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl)).show();
    }
  }

  function setViewState(state, errorMessage) {
    el('accountSignedOut')?.classList.toggle('d-none', state !== 'signed-out');
    el('accountLoading')?.classList.toggle('d-none', state !== 'loading');
    el('accountError')?.classList.toggle('d-none', state !== 'error');
    el('accountContent')?.classList.toggle('d-none', state !== 'ready');
    if (state === 'error' && el('accountErrorText')) {
      el('accountErrorText').textContent = errorMessage || 'Unable to load your account right now. Please try again.';
    }
  }

  async function meFetch(path, options = {}) {
    if (!currentUser) {
      const err = new Error('Please log in to continue.');
      err.status = 401;
      throw err;
    }

    const token = await currentUser.getIdToken();
    const headers = {
      Accept: 'application/json',
      Authorization: 'Bearer ' + token,
      ...(options.headers || {}),
    };
    const fetchOpts = { method: options.method || 'GET', headers };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      fetchOpts.body = JSON.stringify(options.body);
    }

    let res;
    try {
      res = await fetch(ACCOUNT_API + '/api/customers/me' + path, fetchOpts);
    } catch (networkErr) {
      const err = new Error('Unable to reach the server right now. Please try again.');
      err.status = 503;
      throw err;
    }

    const data = await res.json().catch(() => null);
    if (res.status === 401) {
      setViewState('signed-out');
      openLoginModal();
      const err = new Error('Your session expired. Please log in again.');
      err.status = 401;
      throw err;
    }
    if (!res.ok) {
      const message = res.status >= 500
        ? 'Something went wrong on the server. Please try again in a moment.'
        : (data && data.error) || 'Request failed. Please check your input.';
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function renderProfile(profile) {
    currentProfile = profile;
    const verified = Boolean(profile.emailVerified);

    el('profileInitials').textContent = initialsFromName(profile.name, profile.email);
    el('profileName').textContent = profile.name || 'Customer';
    el('profileEmail').textContent = profile.email || '';
    el('profilePhone').textContent = profile.phone || 'Not added';
    el('profileMemberSince').textContent = profile.memberSince
      ? 'Member since ' + profile.memberSince
      : 'Member profile pending email verification';

    const badge = el('profileVerifyBadge');
    badge.className = verified ? 'badge text-bg-success ms-1' : 'badge text-bg-warning ms-1';
    badge.textContent = verified ? 'Verified' : 'Verify your email';

    el('accountVerifyBanner')?.classList.toggle('d-none', verified);
    el('editProfileBtn').disabled = !verified;
    el('addAddressBtn').disabled = !verified;

    if (!verified) {
      el('profileForm')?.classList.add('d-none');
    }
  }

  function renderAddresses(addresses) {
    const grid = el('addressesGrid');
    if (!grid) return;

    const list = Array.isArray(addresses) ? addresses : [];
    const verified = Boolean(currentProfile && currentProfile.emailVerified);

    if (!list.length) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="border bg-white p-4 text-center">
            <i class="bi bi-geo-alt display-6 text-muted d-block mb-2"></i>
            <p class="mb-3 text-secondary">No saved addresses yet</p>
            ${verified ? '<button type="button" class="btn btn-outline-custom btn-sm px-4" data-open-add-address>+ Add Address</button>' : ''}
          </div>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map((addr) => {
      const lines = [addr.line1, addr.line2].filter(Boolean).map(safeText).join('<br>');
      const cityLine = [addr.city, addr.district, addr.postalCode].filter(Boolean).map(safeText).join(', ');
      return `
        <div class="col-12 col-md-6">
          <div class="border bg-white p-4 h-100 d-flex flex-column justify-content-between">
            <div>
              <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                <h6 class="fw-bold mb-0">${safeText(addr.label || 'Saved Address')}</h6>
                ${addr.isDefault ? '<span class="badge bg-dark text-white">Default</span>' : ''}
              </div>
              <div class="small text-secondary mb-2">${lines}</div>
              ${cityLine ? `<div class="small text-secondary mb-1">${cityLine}</div>` : ''}
              ${addr.phone ? `<div class="small text-muted"><i class="bi bi-telephone me-1"></i>${safeText(addr.phone)}</div>` : ''}
            </div>
            <div class="d-flex flex-wrap gap-2 mt-3 pt-3 border-top">
              <button type="button" class="btn btn-sm btn-outline-custom" data-addr-edit="${safeText(addr.id)}">Edit</button>
              <button type="button" class="btn btn-sm btn-outline-danger" data-addr-delete="${safeText(addr.id)}">Delete</button>
              ${addr.isDefault ? '' : `<button type="button" class="btn btn-sm btn-outline-secondary ms-auto" data-addr-default="${safeText(addr.id)}">Set as default</button>`}
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  async function loadAccountOrders(user) {
    const box = el('accountOrdersList');
    const countEl = el('accountOrdersCount');
    if (!box) return;

    if (!user.emailVerified) {
      if (countEl) countEl.textContent = '';
      box.innerHTML = '<span class="text-secondary">Verify your email address to view your order history.</span>';
      return;
    }

    if (typeof window.loadCustomerOrders === 'function') {
      const orders = await window.loadCustomerOrders(user, box);
      if (countEl) {
        countEl.textContent = Array.isArray(orders) ? `${orders.length} order${orders.length === 1 ? '' : 's'}` : '';
      }
      return;
    }

    box.textContent = 'Orders unavailable right now.';
  }

  // Reload the signed-in user and force-refresh the ID token so a
  // just-clicked email-verification link is reflected by this page and by
  // the server (which reads email_verified from the token claim). Returns
  // the refreshed emailVerified flag. Never throws.
  async function refreshVerificationState(user) {
    if (!user) return false;
    if (typeof user.reload === 'function') {
      await user.reload().catch(() => {});
    }
    if (typeof user.getIdToken === 'function') {
      await user.getIdToken(true).catch(() => {});
    }
    return Boolean(user.emailVerified);
  }

  window.refreshVerificationState = refreshVerificationState;

  async function loadAccount() {
    if (!currentUser) {
      setViewState('signed-out');
      return;
    }

    setViewState('loading');
    try {
      await refreshVerificationState(currentUser);
      const profile = await meFetch('');
      renderProfile(profile);
      renderAddresses(profile.addresses);
      setViewState('ready');
      await loadAccountOrders(currentUser);
    } catch (err) {
      if (err.status !== 401) {
        setViewState('error', err.message);
      }
    }
  }

  function populateDistricts() {
    const sel = el('addrDistrict');
    if (!sel) return;
    const list = typeof SL_DISTRICTS !== 'undefined' && Array.isArray(SL_DISTRICTS) ? SL_DISTRICTS : FALLBACK_DISTRICTS;
    sel.innerHTML = '<option value="">Select district (optional)</option>' +
      list.map((d) => `<option value="${safeText(d)}">${safeText(d)}</option>`).join('');
  }

  function openAddressModal(addr) {
    const formErr = el('addressFormError');
    if (formErr) {
      formErr.textContent = '';
      formErr.classList.add('d-none');
    }

    el('addressModalTitle').textContent = addr ? 'Edit Address' : 'Add Address';
    el('addrId').value = addr ? addr.id : '';
    el('addrLabel').value = addr ? (addr.label || '') : '';
    el('addrLine1').value = addr ? (addr.line1 || '') : '';
    el('addrLine2').value = addr ? (addr.line2 || '') : '';
    el('addrCity').value = addr ? (addr.city || '') : '';
    el('addrDistrict').value = addr ? (addr.district || '') : '';
    el('addrPostalCode').value = addr ? (addr.postalCode || '') : '';
    el('addrPhone').value = addr ? (addr.phone || '') : '';
    el('addrIsDefault').checked = addr ? Boolean(addr.isDefault) : false;

    const modalEl = el('addressModal');
    if (modalEl && window.bootstrap) {
      (bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl)).show();
    }
  }

  function setupAccountUI() {
    if (!el('accountContent')) return;

    populateDistricts();

    el('accountRetryBtn')?.addEventListener('click', loadAccount);

    el('accountResendVerifyBtn')?.addEventListener('click', async (e) => {
      if (!currentUser) return;
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await currentUser.sendEmailVerification();
        if (typeof showToast === 'function') showToast('Verification email sent.');
      } catch (err) {
        if (typeof showToast === 'function') showToast('Could not send verification email right now.');
      } finally {
        btn.disabled = false;
      }
    });

    // Inline profile editor
    el('editProfileBtn')?.addEventListener('click', () => {
      if (!currentProfile || !currentProfile.emailVerified) return;
      el('profName').value = currentProfile.name || '';
      el('profPhone').value = currentProfile.phone || '';
      el('profileFormError')?.classList.add('d-none');
      el('profileForm')?.classList.remove('d-none');
    });

    el('cancelProfileBtn')?.addEventListener('click', () => {
      el('profileForm')?.classList.add('d-none');
    });

    el('profileForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = el('profileFormError');
      const saveBtn = el('saveProfileBtn');
      errBox.classList.add('d-none');
      saveBtn.disabled = true;
      try {
        const updated = await meFetch('', {
          method: 'PATCH',
          body: {
            name: el('profName').value.trim(),
            phone: el('profPhone').value.trim(),
          },
        });
        renderProfile(updated);
        el('profileForm').classList.add('d-none');
        if (typeof showToast === 'function') showToast('Profile updated.');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('d-none');
      } finally {
        saveBtn.disabled = false;
      }
    });

    // Add / edit / delete / default address actions
    el('addAddressBtn')?.addEventListener('click', () => openAddressModal(null));

    el('addressesGrid')?.addEventListener('click', async (e) => {
      if (e.target.closest('[data-open-add-address]')) {
        openAddressModal(null);
        return;
      }
      const editBtn = e.target.closest('[data-addr-edit]');
      if (editBtn) {
        const addr = (currentProfile?.addresses || []).find((a) => a.id === editBtn.dataset.addrEdit);
        if (addr) openAddressModal(addr);
        return;
      }
      const delBtn = e.target.closest('[data-addr-delete]');
      if (delBtn) {
        if (!confirm('Delete this saved address?')) return;
        try {
          await meFetch('/addresses/' + encodeURIComponent(delBtn.dataset.addrDelete), { method: 'DELETE' });
          if (typeof showToast === 'function') showToast('Address deleted.');
          await loadAccount();
        } catch (err) {
          if (typeof showToast === 'function') showToast(safeText(err.message));
        }
        return;
      }
      const defBtn = e.target.closest('[data-addr-default]');
      if (defBtn) {
        try {
          await meFetch('/addresses/' + encodeURIComponent(defBtn.dataset.addrDefault) + '/default', { method: 'PATCH' });
          if (typeof showToast === 'function') showToast('Default address updated.');
          await loadAccount();
        } catch (err) {
          if (typeof showToast === 'function') showToast(safeText(err.message));
        }
      }
    });

    el('addressForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = el('addressFormError');
      const saveBtn = el('saveAddressBtn');
      errBox.classList.add('d-none');
      saveBtn.disabled = true;

      const id = el('addrId').value.trim();
      const payload = {
        label: el('addrLabel').value.trim(),
        line1: el('addrLine1').value.trim(),
        line2: el('addrLine2').value.trim(),
        city: el('addrCity').value.trim(),
        district: el('addrDistrict').value,
        postalCode: el('addrPostalCode').value.trim(),
        phone: el('addrPhone').value.trim(),
        isDefault: el('addrIsDefault').checked,
      };

      try {
        if (id) {
          await meFetch('/addresses/' + encodeURIComponent(id), { method: 'PUT', body: payload });
        } else {
          await meFetch('/addresses', { method: 'POST', body: payload });
        }
        const modalEl = el('addressModal');
        if (modalEl && window.bootstrap) {
          bootstrap.Modal.getInstance(modalEl)?.hide();
        }
        if (typeof showToast === 'function') showToast(id ? 'Address updated.' : 'Address added.');
        await loadAccount();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('d-none');
      } finally {
        saveBtn.disabled = false;
      }
    });

    if (!window.firebase || !firebase.auth) {
      setViewState('signed-out');
      return;
    }

    firebase.auth().onAuthStateChanged((user) => {
      currentUser = user || null;
      if (!currentUser) {
        currentProfile = null;
        setViewState('signed-out');
      } else {
        loadAccount();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', setupAccountUI);
})();
