/**
 * My Orders Page (EER-105)
 * Lists the signed-in, verified customer's order history using shared helpers
 * from js/customer-auth.js (fetchCustomerOrders & renderCustomerOrders).
 */
(function () {
  'use strict';

  const PAGE_SIZE = 10;

  let currentUser = null;
  let allOrders = [];
  let activeStatus = 'All';
  let visibleCount = PAGE_SIZE;

  const el = (id) => document.getElementById(id);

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

  function applyFilterAndRender() {
    const filtered = activeStatus === 'All'
      ? allOrders
      : allOrders.filter((o) => o.status === activeStatus);

    const slice = filtered.slice(0, visibleCount);

    const countEl = el('ordersCountLabel');
    if (countEl) {
      countEl.textContent = `${filtered.length} order${filtered.length === 1 ? '' : 's'}`;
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
      visibleCount += PAGE_SIZE;
      applyFilterAndRender();
    });

    if (!window.firebase || !firebase.auth) {
      setViewState('signed-out');
      return;
    }

    firebase.auth().onAuthStateChanged((user) => {
      currentUser = user || null;
      allOrders = [];
      activeStatus = 'All';
      visibleCount = PAGE_SIZE;
      loadOrdersPage();
    });
  }

  document.addEventListener('DOMContentLoaded', setupMyOrdersUI);
})();
