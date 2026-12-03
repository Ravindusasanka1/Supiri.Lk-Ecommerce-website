const { test, expect } = require('@playwright/test');

const PAGES = [
  { name: 'home', path: '/index.html' },
  { name: 'shop', path: '/shop.html' },
  { name: 'product', path: '/product.html?id=1' },
  { name: 'cart', path: '/cart.html' },
  { name: 'wishlist', path: '/wishlist.html' },
  { name: 'size-finder', path: '/size-finder.html' },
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

const RESOURCE_FAILURE = /Failed to load resource|net::ERR_|favicon/i;

for (const vp of VIEWPORTS) {
  test.describe('smoke ' + vp.name, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch });

    for (const p of PAGES) {
      test(p.name + ' renders with no script errors', async ({ page }, testInfo) => {
        const scriptErrors = [];
        const resourceFailures = [];
        page.on('pageerror', (e) => scriptErrors.push('pageerror: ' + e.message));
        page.on('console', (m) => {
          if (m.type() !== 'error') return;
          const text = m.text();
          if (RESOURCE_FAILURE.test(text)) resourceFailures.push(text);
          else scriptErrors.push('console.error: ' + text);
        });

        const res = await page.goto(p.path, { waitUntil: 'load' });
        expect(res && res.status(), 'HTTP status for ' + p.path).toBeLessThan(400);
        await expect(page.locator('body')).toBeVisible();
        await expect(page.locator('h1, h2, header, form').first()).toBeVisible();

        if (resourceFailures.length) {
          testInfo.annotations.push({ type: 'resource-failures', description: resourceFailures.slice(0, 8).join(' | ') });
        }
        expect(scriptErrors, 'uncaught JS errors on ' + p.path).toEqual([]);
      });
    }
  });
}
