const { test, expect } = require('@playwright/test');

const SAMPLE_ORDERS = [
  { orderRef: 'SUP-1001', date: '2026-12-01', amount: 4500, status: 'Pending' },
  { orderRef: 'SUP-1002', date: '2026-11-30', amount: 6200, status: 'Paid' },
  { orderRef: 'SUP-1003', date: '2026-11-29', amount: 8900, status: 'Shipped' },
  { orderRef: 'SUP-1004', date: '2026-11-28', amount: 3400, status: 'Delivered' },
  { orderRef: 'SUP-1005', date: '2026-11-27', amount: 2100, status: 'Cancelled' },
];

const ALL_WIDTHS = [320, 360, 375, 390, 414, 576, 768, 992, 1366, 1920];

test.describe('my-orders responsive, accessibility, and interactions', () => {
  test('responsive header, overflow, and 44px touch targets across viewports', async ({ page }) => {
    for (const width of ALL_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/my-orders.html', { waitUntil: 'load' });
      await expect(page.locator('#ordersSignedOut')).toBeVisible({ timeout: 10000 });

      const m = await page.evaluate(() => {
        const nav = document.querySelector('nav.navbar');
        const themeBtn = document.getElementById('themeToggleBtn');
        const actionBtns = [...document.querySelectorAll('.nav-action-btn')].filter((e) => e.offsetParent !== null);
        const mainBtns = [...document.querySelectorAll('main a.btn, main button.btn')].filter((e) => e.offsetParent !== null);
        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          navH: nav ? nav.getBoundingClientRect().height : 0,
          themeRect: themeBtn ? themeBtn.getBoundingClientRect() : null,
          actionRects: actionBtns.map((b) => {
            const r = b.getBoundingClientRect();
            return { text: b.textContent.trim(), w: r.width, h: r.height, top: Math.round(r.top) };
          }),
          mainRects: mainBtns.map((b) => {
            const r = b.getBoundingClientRect();
            return { text: b.textContent.trim(), w: r.width, h: r.height };
          }),
        };
      });

      expect(m.scrollW, `overflow at ${width}px`).toBeLessThanOrEqual(m.innerW + 1);

      if (width < 576) {
        expect(m.navH, `nav height at ${width}px`).toBeLessThanOrEqual(120);
      } else if (width < 992) {
        expect(m.navH, `nav height at ${width}px`).toBeLessThanOrEqual(120);
      } else {
        expect(m.navH, `desktop nav height at ${width}px`).toBeGreaterThanOrEqual(107);
        expect(m.navH, `desktop nav height at ${width}px`).toBeLessThanOrEqual(115);
      }

      if (width === 320) {
        const tops = new Set(m.actionRects.map((r) => r.top));
        expect(tops.size, '320px header actions must stay on one line').toBe(1);
      }

      if (width < 992) {
        expect(m.themeRect.width, `theme toggle width at ${width}px`).toBeGreaterThanOrEqual(44);
        expect(m.themeRect.height, `theme toggle height at ${width}px`).toBeGreaterThanOrEqual(44);
        for (const r of m.actionRects) {
          expect(r.w, `nav action "${r.text}" width at ${width}px`).toBeGreaterThanOrEqual(44);
          expect(r.h, `nav action "${r.text}" height at ${width}px`).toBeGreaterThanOrEqual(44);
        }
        for (const r of m.mainRects) {
          expect(r.w, `main control "${r.text}" width at ${width}px`).toBeGreaterThanOrEqual(44);
          expect(r.h, `main control "${r.text}" height at ${width}px`).toBeGreaterThanOrEqual(44);
        }
      }
    }
  });

  test('heading hierarchy, form labels, and tab/tabpanel ARIA semantics', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 800 });
    await page.goto('/my-orders.html', { waitUntil: 'load' });
    await expect(page.locator('#ordersSignedOut')).toBeVisible({ timeout: 10000 });

    const headingLevels = await page.evaluate(() => {
      return [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
        .filter((h) => h.offsetParent !== null)
        .map((h) => Number(h.tagName.slice(1)));
    });
    expect(headingLevels[0]).toBe(1);
    for (let i = 1; i < headingLevels.length; i += 1) {
      expect(headingLevels[i] - headingLevels[i - 1], 'no heading-level skip').toBeLessThanOrEqual(1);
    }

    await page.locator('#ordersSignedOut [data-bs-target="#authModal"]').click();
    await expect(page.locator('#authModal')).toHaveClass(/show/);

    const authChecks = await page.evaluate(() => {
      const tabs = [...document.querySelectorAll('#authModal [role="tab"]')];
      const panels = [...document.querySelectorAll('#authModal [role="tabpanel"]')];
      const fields = ['loginEmail', 'loginPassword', 'rememberMe', 'regName', 'regEmail', 'regPassword', 'regConfirm'];
      return {
        tabsOk: tabs.length === 2 && tabs.every((t) => Boolean(t.getAttribute('aria-controls')) && t.hasAttribute('aria-selected')),
        panelsOk: panels.length === 2 && panels.every((p) => Boolean(p.getAttribute('aria-labelledby'))),
        labelsOk: fields.every((id) => {
          const el = document.getElementById(id);
          return el && el.labels && el.labels.length > 0;
        }),
      };
    });
    expect(authChecks.tabsOk).toBe(true);
    expect(authChecks.panelsOk).toBe(true);
    expect(authChecks.labelsOk).toBe(true);

    await page.locator('#authModal .btn-close').click();
    await expect(page.locator('#authModal')).not.toHaveClass(/show/);
    await expect(page.locator('#contactForm')).toHaveAttribute('data-bound', '1', { timeout: 10000 });
    await page.locator('.contact-tab').click();
    await expect(page.locator('#contactModal')).toHaveClass(/show/);

    const contactLabelsOk = await page.evaluate(() => {
      return ['contactName', 'contactEmail', 'contactMessage'].every((id) => {
        const el = document.getElementById(id);
        return el && el.labels && el.labels.length > 0;
      });
    });
    expect(contactLabelsOk).toBe(true);
  });

  test('sample orders fixture: table semantics, empty states, 44px View details, and badge contrast in light/dark', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/my-orders.html', { waitUntil: 'load' });
    await expect(page.locator('#ordersSignedOut')).toBeVisible({ timeout: 10000 });

    await page.evaluate((orders) => {
      document.getElementById('ordersSignedOut')?.classList.add('d-none');
      document.getElementById('ordersContent')?.classList.remove('d-none');
      window.renderCustomerOrders(orders, document.getElementById('ordersList'), { variant: 'full' });
    }, SAMPLE_ORDERS);

    const mobileMetrics = await page.evaluate(() => {
      const btn = document.querySelector('#ordersList .d-md-none [data-view-order]');
      const btnRect = btn && btn.offsetParent !== null ? btn.getBoundingClientRect() : null;
      const caption = document.querySelector('#ordersList table caption');
      const ths = [...document.querySelectorAll('#ordersList table thead th')];
      return {
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        btnH: btnRect ? btnRect.height : 0,
        hasCaption: Boolean(caption && caption.textContent.trim()),
        allScopeCol: ths.length === 5 && ths.every((th) => th.getAttribute('scope') === 'col'),
      };
    });
    expect(mobileMetrics.scrollW).toBeLessThanOrEqual(mobileMetrics.innerW + 1);
    expect(mobileMetrics.btnH).toBeGreaterThanOrEqual(44);
    expect(mobileMetrics.hasCaption).toBe(true);
    expect(mobileMetrics.allScopeCol).toBe(true);

    async function readBadgeContrast() {
      return page.evaluate(() => {
        function parseRgb(str) {
          const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
        }
        function luminance([r, g, b]) {
          const a = [r, g, b].map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
        }
        function contrast(fg, bg) {
          const l1 = luminance(fg);
          const l2 = luminance(bg);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        }
        const badges = [...document.querySelectorAll('#ordersList .d-md-none .badge')];
        return badges.map((b) => {
          const cs = getComputedStyle(b);
          return {
            status: b.textContent.trim(),
            ratio: Number(contrast(parseRgb(cs.color), parseRgb(cs.backgroundColor)).toFixed(2)),
          };
        });
      });
    }

    const lightBadges = await readBadgeContrast();
    for (const b of lightBadges) {
      const min = (b.status === 'Paid' || b.status === 'Shipped') ? 5.0 : 4.5;
      expect(b.ratio, `light mode contrast for ${b.status}`).toBeGreaterThanOrEqual(min);
    }

    await page.click('#themeToggleBtn');
    const darkBadges = await readBadgeContrast();
    for (const b of darkBadges) {
      const min = (b.status === 'Paid' || b.status === 'Shipped') ? 5.0 : 4.5;
      expect(b.ratio, `dark mode contrast for ${b.status}`).toBeGreaterThanOrEqual(min);
    }

    // Empty state heading levels must be H2 (no skipped levels)
    const emptyTags = await page.evaluate(() => {
      const list = document.getElementById('ordersList');
      window.renderCustomerOrders([], list, { variant: 'full', filtered: false });
      const tag1 = list.querySelector('h1,h2,h3,h4,h5,h6')?.tagName;
      window.renderCustomerOrders([], list, { variant: 'full', filtered: true });
      const tag2 = list.querySelector('h1,h2,h3,h4,h5,h6')?.tagName;
      return [tag1, tag2];
    });
    expect(emptyTags).toEqual(['H2', 'H2']);
  });

  test('signed-in flow: no flash, filter live region, Load more focus retention, modal dark table & Escape focus return', async ({ page }) => {
    test.setTimeout(90000);
    const fifteenOrders = Array.from({ length: 15 }, (_, i) => ({
      orderRef: `SUP-${2001 + i}`,
      date: `2026-12-${String(15 - i).padStart(2, '0')}`,
      amount: 3500 + i * 250,
      status: i < 3 ? 'Paid' : (i < 6 ? 'Shipped' : 'Pending'),
    }));

    await page.addInitScript(() => {
      window.__signedOutFlashed = false;
      document.addEventListener('DOMContentLoaded', () => {
        const el = document.getElementById('ordersSignedOut');
        if (!el) return;
        if (!el.classList.contains('d-none')) window.__signedOutFlashed = true;
        new MutationObserver(() => {
          if (!el.classList.contains('d-none')) window.__signedOutFlashed = true;
        }).observe(el, { attributes: true, attributeFilter: ['class'] });
      });
    });

    await page.route('https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js', (route) => {
      route.fulfill({
        contentType: 'application/javascript',
        body: 'window.firebase = window.firebase || { apps: [{}], initializeApp: function () {} };',
      });
    });
    await page.route('https://www.gstatic.com/firebasejs/10.12.5/firebase-auth-compat.js', (route) => {
      route.fulfill({
        contentType: 'application/javascript',
        body: `
          (function () {
            var user = {
              uid: 'qa-user-1',
              email: 'qa@example.com',
              displayName: 'QA Shopper',
              emailVerified: true,
              getIdToken: async function () { return 'qa-token'; },
              reload: async function () {}
            };
            window.firebase = window.firebase || { apps: [{}], initializeApp: function () {} };
            window.firebase.auth = function () {
              return {
                currentUser: user,
                onAuthStateChanged: function (cb) {
                  setTimeout(function () { cb(user); }, 200);
                  return function () {};
                }
              };
            };
            window.firebase.auth.Auth = { Persistence: { LOCAL: 'local', SESSION: 'session' } };
          })();
        `,
      });
    });
    await page.route('**/api/customers/me/orders', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(fifteenOrders),
      });
    });
    await page.route('**/api/customers/me/orders/*', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          orderRef: 'SUP-2001',
          status: 'Paid',
          placedAt: '2026-12-15T10:00:00.000Z',
          paymentMethod: 'Cash on Delivery',
          subtotal: 3150,
          deliveryFee: 350,
          totalAmount: 3500,
          customerName: 'QA Shopper',
          customerPhone: '0771234567',
          shippingAddress: { line1: '10 Galle Rd', city: 'Colombo', district: 'Colombo', postalCode: '00300' },
          items: [{ name: 'Classic Oxford Shirt', size: 'M', color: 'White', qty: 1, price: 3150, lineTotal: 3150 }],
          statusHistory: [
            { status: 'Pending', changedAt: '2026-12-15T09:00:00.000Z' },
            { status: 'Paid', changedAt: '2026-12-15T10:00:00.000Z' },
          ],
        }),
      });
    });

    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/my-orders.html', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('#ordersContent')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#ordersSignedOut')).toHaveClass(/d-none/);
    const flashed = await page.evaluate(() => window.__signedOutFlashed);
    expect(flashed, 'signed-out prompt must never flash for signed-in users').toBe(false);

    // Live region count & filter pill ARIA
    const countLabel = page.locator('#ordersCountLabel');
    await expect(countLabel).toHaveAttribute('role', 'status');
    await expect(countLabel).toHaveAttribute('aria-live', 'polite');
    await expect(countLabel).toHaveText('Showing 10 of 15 orders');

    const paidPill = page.locator('#orderStatusFilters [data-status="Paid"]');
    await expect(paidPill).toHaveAttribute('aria-controls', 'ordersList');
    await paidPill.click();
    await expect(paidPill).toHaveAttribute('aria-pressed', 'true');
    await expect(countLabel).toHaveText('3 orders');

    await page.locator('#orderStatusFilters [data-status="All"]').click();
    await expect(countLabel).toHaveText('Showing 10 of 15 orders');

    // Load more >= 44px and focus moves to first newly revealed button (not body)
    const loadMoreBtn = page.locator('#ordersLoadMoreBtn');
    const lmRect = await loadMoreBtn.boundingBox();
    expect(lmRect.height).toBeGreaterThanOrEqual(44);
    await loadMoreBtn.click();

    await expect(page.locator('#ordersLoadMoreWrap')).toHaveClass(/d-none/);
    await expect(countLabel).toHaveText('Showing all 15 orders');
    const focusedOrder = await page.evaluate(() => document.activeElement?.getAttribute('data-view-order'));
    expect(focusedOrder).toBe('SUP-2011');

    // Dark mode modal table header + Escape focus return + 320px overflow check
    await page.setViewportSize({ width: 320, height: 800 });
    await page.click('#themeToggleBtn');

    const trigger = page.locator('#ordersList .d-md-none [data-view-order="SUP-2001"]');
    await trigger.click();
    await expect(page.locator('#orderDetailModal')).toHaveClass(/show/);
    await expect(page.locator('#orderDetailBody')).toContainText('Classic Oxford Shirt');

    const modalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    expect(modalOverflow).toBe(true);

    await page.waitForFunction(() => {
      const modal = document.getElementById('orderDetailModal');
      return modal && modal.contains(document.activeElement);
    });
    await page.keyboard.press('Escape');
    await expect(page.locator('#orderDetailModal')).toBeHidden();
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-view-order') === 'SUP-2001');
    const returnedTo = await page.evaluate(() => document.activeElement?.getAttribute('data-view-order'));
    expect(returnedTo).toBe('SUP-2001');

    // Check dark modal table header at desktop width
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.locator('#ordersList .d-none.d-md-block [data-view-order="SUP-2001"]').click();
    await expect(page.locator('#orderDetailModal')).toHaveClass(/show/);
    const darkTheadBg = await page.evaluate(() => {
      const th = document.querySelector('#orderDetailBody thead.table-light th');
      return th ? getComputedStyle(th).backgroundColor : '';
    });
    expect(darkTheadBg).not.toBe('rgb(248, 249, 250)');
  });
});
