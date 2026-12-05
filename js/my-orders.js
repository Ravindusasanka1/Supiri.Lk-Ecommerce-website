/**
 * My Orders Page (EER-105)
 * Lists the signed-in, verified customer's order history using shared helpers
 * from js/customer-auth.js (fetchCustomerOrders & renderCustomerOrders).
 */
(function () {
  'use strict';

  const PAGE_SIZE = 10;
  const detailCache = new Map();

  let currentUser = null;
  let allOrders = [];
  let activeStatus = 'All';
  let visibleCount = PAGE_SIZE;
  let detailRequestSeq = 0;
  let lastDetailTrigger = null;

  const el = (id) => document.getElementById(id);

  function safeText(v) {
    return typeof escapeHtml === 'function' ? escapeHtml(v) : String(v == null ? '' : v);
  }

  function formatMoney(v) {
    return typeof money === 'function' ? money(v) : `Rs. ${Number(v || 0).toLocaleString('en-LK')}`;
  }

  function formatReadableDate(iso, fallback) {
    if (iso) {
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('en-LK', {
          year: 'numeric',
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
    return fallback || '';
  }

  function renderOrderDetail(detail) {
    const badgeClass = typeof window.orderStatusBadgeClass === 'function'
      ? window.orderStatusBadgeClass(detail.status)
      : 'bg-secondary';
    const placedLabel = formatReadableDate(detail.placedAt, detail.date) || detail.date || '—';

    const items = Array.isArray(detail.items) ? detail.items : [];
    let itemsHtml;
    if (!items.length) {
      itemsHtml = '<p class="small text-secondary mb-0">Item details are not available for this order.</p>';
    } else {
      const desktopItems = `
        <div class="table-responsive d-none d-md-block">
          <table class="table table-sm align-middle mb-0">
            <thead class="table-light">
              <tr class="small text-uppercase tracking-wider">
                <th scope="col">Item</th>
                <th scope="col">Variant</th>
                <th scope="col" class="text-end">Qty &times; Price</th>
                <th scope="col" class="text-end">Total</th>
              </tr>
            </thead>
            <tbody>
              ${items.map((item) => {
                const variant = [item.size, item.color].filter(Boolean).map(safeText).join(' / ');
                return `
                  <tr>
                    <td class="fw-semibold text-break">${safeText(item.name)}</td>
                    <td class="small text-secondary">${variant || '—'}</td>
                    <td class="text-end small text-nowrap">${Number(item.qty) || 0} &times; ${safeText(formatMoney(item.price))}</td>
                    <td class="text-end fw-semibold text-nowrap">${safeText(formatMoney(item.lineTotal))}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;

      const mobileItems = `
        <div class="d-md-none d-flex flex-column gap-2">
          ${items.map((item) => {
            const variant = [item.size, item.color].filter(Boolean).map(safeText).join(' / ');
            return `
              <div class="border p-2 bg-light-subtle">
                <div class="fw-semibold small text-break">${safeText(item.name)}</div>
                ${variant ? `<div class="small text-secondary">${variant}</div>` : ''}
                <div class="d-flex justify-content-between align-items-center small mt-1">
                  <span class="text-secondary">${Number(item.qty) || 0} &times; ${safeText(formatMoney(item.price))}</span>
                  <span class="fw-semibold text-dark">${safeText(formatMoney(item.lineTotal))}</span>
                </div>
              </div>`;
          }).join('')}
        </div>
      `;

      itemsHtml = desktopItems + mobileItems;
    }

    const subtotal = Number(detail.subtotal) || 0;
    const deliveryFee = Number(detail.deliveryFee) || 0;
    const totalAmount = Number(detail.totalAmount) || 0;
    const showSubtotal = subtotal > 0;
    const showDelivery = deliveryFee > 0 || showSubtotal;

    const totalsHtml = `
      <div class="border-top pt-3 mt-3 small">
        ${showSubtotal ? `
          <div class="d-flex justify-content-between mb-1">
            <span class="text-secondary">Subtotal</span>
            <span>${safeText(formatMoney(subtotal))}</span>
          </div>` : ''}
        ${showDelivery ? `
          <div class="d-flex justify-content-between mb-2">
            <span class="text-secondary">Delivery</span>
            <span>${deliveryFee > 0 ? safeText(formatMoney(deliveryFee)) : 'Free'}</span>
          </div>` : ''}
        <div class="d-flex justify-content-between fw-bold fs-6${showSubtotal || showDelivery ? ' border-top pt-2' : ''}">
          <span>Total</span>
          <span>${safeText(formatMoney(totalAmount))}</span>
        </div>
      </div>
    `;

    const addr = detail.shippingAddress || {};
    const hasAddress = Boolean(addr.line1 || addr.line2 || addr.city || addr.district || addr.postalCode);
    const cityLine = [addr.city, addr.district, addr.postalCode].filter(Boolean).map(safeText).join(', ');
    let deliveryHtml;
    if (hasAddress) {
      deliveryHtml = `
        <div class="small">
          ${detail.customerName ? `<div class="fw-semibold text-break">${safeText(detail.customerName)}</div>` : ''}
          ${addr.line1 ? `<div class="text-secondary text-break">${safeText(addr.line1)}</div>` : ''}
          ${addr.line2 ? `<div class="text-secondary text-break">${safeText(addr.line2)}</div>` : ''}
          ${cityLine ? `<div class="text-secondary text-break">${cityLine}</div>` : ''}
          ${detail.customerPhone ? `<div class="text-secondary mt-1"><i class="bi bi-telephone me-1"></i>${safeText(detail.customerPhone)}</div>` : ''}
        </div>
      `;
    } else {
      deliveryHtml = `
        <p class="small text-secondary mb-0">No delivery address recorded.</p>
        ${detail.customerName ? `<div class="small text-muted mt-1 text-break">${safeText(detail.customerName)}${detail.customerPhone ? ' · ' + safeText(detail.customerPhone) : ''}</div>` : ''}
      `;
    }

    const rawHistory = Array.isArray(detail.statusHistory) ? detail.statusHistory : [];
    const sortedHistory = rawHistory
      .map((entry, idx) => ({
        status: entry.status || detail.status || 'Pending',
        changedAt: entry.changedAt || detail.placedAt || '',
        idx,
      }))
      .sort((a, b) => {
        const ta = a.changedAt ? new Date(a.changedAt).getTime() : 0;
        const tb = b.changedAt ? new Date(b.changedAt).getTime() : 0;
        const na = Number.isNaN(ta) ? 0 : ta;
        const nb = Number.isNaN(tb) ? 0 : tb;
        return na !== nb ? na - nb : a.idx - b.idx;
      });

    // The final step is only "current" when it matches the order's real status. Orders whose
    // status was changed before the API recorded history would otherwise mark a stale step as
    // current, contradicting the badge in the header.
    const actualStatus = detail.status || 'Pending';
    const lastEntry = sortedHistory[sortedHistory.length - 1];
    if (!lastEntry || lastEntry.status !== actualStatus) {
      sortedHistory.push({ status: actualStatus, changedAt: '', idx: sortedHistory.length, undated: true });
    }

    const timelineHtml = sortedHistory.length
      ? `
        <ol class="list-unstyled mb-0">
          ${sortedHistory.map((entry, index) => {
            const isCurrent = index === sortedHistory.length - 1;
            const entryBadge = typeof window.orderStatusBadgeClass === 'function'
              ? window.orderStatusBadgeClass(entry.status)
              : 'bg-secondary';
            const when = entry.undated
              ? 'Date not recorded'
              : (formatReadableDate(entry.changedAt, detail.date) || '—');
            return `
              <li class="d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 ${index < sortedHistory.length - 1 ? 'border-bottom' : ''}"${isCurrent ? ' aria-current="step"' : ''}>
                <div class="d-flex align-items-center flex-wrap gap-2">
                  <span class="badge ${entryBadge}">${safeText(entry.status)}</span>
                  ${isCurrent ? '<span class="badge bg-dark text-white">Current</span>' : ''}
                </div>
                <span class="small text-secondary">${safeText(when)}</span>
              </li>`;
          }).join('')}
        </ol>`
      : '<p class="small text-secondary mb-0">No status history available.</p>';

    return `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 pb-3 mb-3 border-bottom">
        <div class="d-flex align-items-center flex-wrap gap-2">
          <span class="badge ${badgeClass}">${safeText(detail.status)}</span>
          <span class="small text-secondary">Placed ${safeText(placedLabel)}</span>
        </div>
        <div class="small fw-semibold text-dark">${safeText(detail.paymentMethod || 'Cash on Delivery')}</div>
      </div>

      <section class="mb-4">
        <h3 class="text-uppercase tracking-wider small fw-bold mb-2">Items</h3>
        ${itemsHtml}
        ${totalsHtml}
      </section>

      <div class="row g-3">
        <section class="col-12 col-md-6">
          <div class="border p-3 h-100 bg-white">
            <h3 class="text-uppercase tracking-wider small fw-bold mb-2">Delivery</h3>
            ${deliveryHtml}
          </div>
        </section>
        <section class="col-12 col-md-6">
          <div class="border p-3 h-100 bg-white">
            <h3 class="text-uppercase tracking-wider small fw-bold mb-2">Status Timeline</h3>
            ${timelineHtml}
          </div>
        </section>
      </div>
    `;
  }

  async function openOrderDetail(orderRef, options = {}) {
    const modalEl = el('orderDetailModal');
    const titleEl = el('orderDetailTitle');
    const bodyEl = el('orderDetailBody');
    if (!modalEl || !bodyEl || !orderRef) return;

    if (options.triggerEl) {
      lastDetailTrigger = options.triggerEl;
    }

    if (titleEl) {
      titleEl.textContent = `Order ${orderRef}`;
    }

    if (window.bootstrap && window.bootstrap.Modal) {
      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
      modal.show(options.triggerEl || undefined);
    }

    const bypassCache = Boolean(options.bypassCache);
    if (!bypassCache && detailCache.has(orderRef)) {
      bodyEl.setAttribute('aria-busy', 'false');
      bodyEl.innerHTML = renderOrderDetail(detailCache.get(orderRef));
      return;
    }

    const seq = ++detailRequestSeq;
    bodyEl.setAttribute('aria-busy', 'true');
    bodyEl.innerHTML = `
      <div class="text-center py-4">
        <div class="spinner-border text-dark mb-2" role="status"><span class="visually-hidden">Loading...</span></div>
        <p class="small text-secondary mb-0">Loading order details…</p>
      </div>
    `;

    try {
      const detail = typeof window.fetchCustomerOrderDetail === 'function'
        ? await window.fetchCustomerOrderDetail(currentUser, orderRef)
        : null;
      if (seq !== detailRequestSeq) return;

      if (!detail) {
        bodyEl.innerHTML = '<div class="alert alert-warning mb-0" role="alert">Order not found.</div>';
        return;
      }

      detailCache.set(orderRef, detail);
      bodyEl.innerHTML = renderOrderDetail(detail);
    } catch (err) {
      if (seq !== detailRequestSeq) return;
      if (err && err.status === 401) {
        if (window.bootstrap && window.bootstrap.Modal) {
          bootstrap.Modal.getInstance(modalEl)?.hide();
        }
        setViewState('signed-out');
        return;
      }
      const safeRef = safeText(orderRef);
      const errMsg = (err && err.message) || 'Order details could not be loaded right now.';
      bodyEl.innerHTML = `
        <div class="alert alert-danger d-flex align-items-center justify-content-between flex-wrap gap-2 mb-0" role="alert">
          <span>${safeText(errMsg)}</span>
          <button type="button" class="btn btn-sm btn-outline-danger" data-retry-order="${safeRef}">Retry</button>
        </div>
      `;
    } finally {
      if (seq === detailRequestSeq) {
        bodyEl.setAttribute('aria-busy', 'false');
      }
    }
  }

  function setViewState(state, errorMessage) {
    el('ordersSignedOut')?.classList.toggle('d-none', state !== 'signed-out');
    el('ordersUnverified')?.classList.toggle('d-none', state !== 'unverified');
    el('ordersLoading')?.classList.toggle('d-none', state !== 'loading');
    el('ordersError')?.classList.toggle('d-none', state !== 'error');
    el('ordersContent')?.classList.toggle('d-none', state !== 'ready');
    if (state === 'error' && el('ordersErrorText')) {
      el('ordersErrorText').textContent = errorMessage || 'Your orders could not be loaded right now.';
    }
  }

  function syncScrollableTableRegion() {
    const wrapper = el('ordersList')?.querySelector('.table-responsive');
    if (!wrapper) return;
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

  function syncNavBadgeLabels() {
    const wishLink = el('navWishlistLink');
    if (wishLink) {
      const count = wishLink.querySelector('.wishlist-count')?.textContent?.trim() || '0';
      wishLink.setAttribute('aria-label', `Wishlist (${count} item${count === '1' ? '' : 's'})`);
    }
    const cartLink = el('navCartLink');
    if (cartLink) {
      const count = cartLink.querySelector('.cart-count')?.textContent?.trim() || '0';
      cartLink.setAttribute('aria-label', `Cart (${count} item${count === '1' ? '' : 's'})`);
    }
  }

  function applyFilterAndRender() {
    const filtered = activeStatus === 'All'
      ? allOrders
      : allOrders.filter((o) => o.status === activeStatus);

    const slice = filtered.slice(0, visibleCount);

    const countEl = el('ordersCountLabel');
    if (countEl) {
      if (filtered.length > slice.length) {
        countEl.textContent = `Showing ${slice.length} of ${filtered.length} orders`;
      } else if (visibleCount > PAGE_SIZE && filtered.length > PAGE_SIZE) {
        countEl.textContent = `Showing all ${filtered.length} orders`;
      } else {
        countEl.textContent = `${filtered.length} order${filtered.length === 1 ? '' : 's'}`;
      }
    }

    const filterBar = el('orderStatusFilters');
    if (filterBar) {
      filterBar.classList.toggle('d-none', allOrders.length === 0);
    }

    if (typeof window.renderCustomerOrders === 'function') {
      window.renderCustomerOrders(slice, el('ordersList'), {
        variant: 'full',
        filtered: activeStatus !== 'All',
      });
      syncScrollableTableRegion();
    }

    const loadMoreWrap = el('ordersLoadMoreWrap');
    if (loadMoreWrap) {
      loadMoreWrap.classList.toggle('d-none', filtered.length <= visibleCount);
    }
  }

  async function loadOrdersPage() {
    if (!currentUser) {
      setViewState('signed-out');
      return;
    }

    if (!currentUser.emailVerified && typeof currentUser.reload === 'function') {
      await currentUser.reload().catch(() => {});
      if (currentUser.emailVerified) {
        await currentUser.getIdToken(true).catch(() => {});
      }
    }

    if (!currentUser.emailVerified) {
      setViewState('unverified');
      return;
    }

    setViewState('loading');
    try {
      allOrders = typeof window.fetchCustomerOrders === 'function'
        ? await window.fetchCustomerOrders(currentUser)
        : [];
      visibleCount = PAGE_SIZE;
      setViewState('ready');
      applyFilterAndRender();
    } catch (err) {
      if (err && err.status === 401) {
        setViewState('signed-out');
        return;
      }
      setViewState('error', (err && err.message) || 'Your orders could not be loaded right now.');
    }
  }

  function setupMyOrdersUI() {
    if (!el('ordersList')) return;

    el('ordersRetryBtn')?.addEventListener('click', loadOrdersPage);

    el('ordersResendVerifyBtn')?.addEventListener('click', async (e) => {
      if (!currentUser) return;
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await currentUser.sendEmailVerification();
        if (typeof showToast === 'function') showToast('Verification link sent.');
      } catch (err) {
        if (typeof showToast === 'function') showToast('Could not send verification link right now.');
      } finally {
        btn.disabled = false;
      }
    });

    el('orderStatusFilters')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-status]');
      if (!btn) return;
      activeStatus = btn.dataset.status || 'All';
      visibleCount = PAGE_SIZE;
      el('orderStatusFilters').querySelectorAll('[data-status]').forEach((b) => {
        const isMatch = b === btn;
        b.classList.toggle('active', isMatch);
        b.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      });
      applyFilterAndRender();
    });

    el('ordersLoadMoreBtn')?.addEventListener('click', () => {
      const listEl = el('ordersList');
      const prevVisible = listEl
        ? Array.from(listEl.querySelectorAll('[data-view-order]')).filter((b) => b.offsetParent !== null).length
        : 0;
      visibleCount += PAGE_SIZE;
      applyFilterAndRender();

      const loadMoreWrap = el('ordersLoadMoreWrap');
      if (loadMoreWrap && loadMoreWrap.classList.contains('d-none')) {
        const nextButtons = listEl
          ? Array.from(listEl.querySelectorAll('[data-view-order]')).filter((b) => b.offsetParent !== null)
          : [];
        const target = nextButtons[prevVisible] || el('ordersCountLabel');
        if (target && typeof target.focus === 'function') {
          target.focus();
        }
      }
    });

    window.addEventListener('resize', syncScrollableTableRegion);

    syncNavBadgeLabels();
    if (typeof MutationObserver === 'function') {
      const obs = new MutationObserver(syncNavBadgeLabels);
      [el('navWishlistLink'), el('navCartLink')].forEach((link) => {
        if (link) obs.observe(link, { childList: true, subtree: true, characterData: true });
      });
    }

    el('ordersList')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-view-order]');
      if (!btn) return;
      const orderRef = btn.dataset.viewOrder;
      if (orderRef) {
        openOrderDetail(orderRef, { triggerEl: btn });
      }
    });

    el('orderDetailBody')?.addEventListener('click', (e) => {
      const retryBtn = e.target.closest('[data-retry-order]');
      if (!retryBtn) return;
      const orderRef = retryBtn.dataset.retryOrder;
      if (orderRef) {
        openOrderDetail(orderRef, { bypassCache: true });
      }
    });

    el('orderDetailModal')?.addEventListener('hidden.bs.modal', () => {
      if (lastDetailTrigger && document.contains(lastDetailTrigger)) {
        lastDetailTrigger.focus();
      }
    });

    if (!window.firebase || !firebase.auth) {
      setViewState('signed-out');
      return;
    }

    let authResolved = false;
    const authTimeout = setTimeout(() => {
      if (!authResolved) {
        setViewState('signed-out');
      }
    }, 6000);

    firebase.auth().onAuthStateChanged((user) => {
      authResolved = true;
      clearTimeout(authTimeout);
      currentUser = user || null;
      allOrders = [];
      detailCache.clear();
      activeStatus = 'All';
      visibleCount = PAGE_SIZE;
      loadOrdersPage();
    });
  }

  document.addEventListener('DOMContentLoaded', setupMyOrdersUI);
})();
