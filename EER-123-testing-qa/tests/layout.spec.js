const { test, expect } = require('@playwright/test');

const PAGES = [
  { name: 'home', path: '/index.html' },
  { name: 'shop', path: '/shop.html' },
  { name: 'product', path: '/product.html?id=1' },
  { name: 'cart', path: '/cart.html' },
  { name: 'wishlist', path: '/wishlist.html' },
  { name: 'size-finder', path: '/size-finder.html' },
  { name: 'my-orders', path: '/my-orders.html' },
  { name: 'admin-login', path: '/admin-login.html' },
];

const VIEWPORTS = [
  { name: 'phone-360', width: 360, height: 640, touch: true },
  { name: 'phone-390', width: 390, height: 844, touch: true },
  { name: 'phone-414', width: 414, height: 896, touch: true },
  { name: 'tablet-768', width: 768, height: 1024, touch: true },
  { name: 'laptop-1366', width: 1366, height: 768, touch: false },
  { name: 'desktop-1920', width: 1920, height: 1080, touch: false },
];

for (const vp of VIEWPORTS) {
  test.describe('layout ' + vp.name, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch });

    for (const p of PAGES) {
      test(p.name + ' fits inside the viewport', async ({ page }) => {
        await page.goto(p.path, { waitUntil: 'load' });
        const m = await page.evaluate(() => {
          const vw = window.innerWidth;
          const offenders = [];
          for (const el of document.querySelectorAll('body *')) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (getComputedStyle(el).position === 'fixed') continue;
            if (r.right > vw + 1) {
              offenders.push({
                tag: el.tagName.toLowerCase(),
                cls: String(el.className || '').slice(0, 60),
                right: Math.round(r.right),
              });
            }
          }
          return { scrollWidth: document.documentElement.scrollWidth, vw, offenders: offenders.slice(0, 5) };
        });
        expect(
          m.scrollWidth,
          'page is ' + m.scrollWidth + 'px wide in a ' + m.vw + 'px viewport; overflowing: ' + JSON.stringify(m.offenders)
        ).toBeLessThanOrEqual(m.vw + 1);
      });
    }
  });
}
