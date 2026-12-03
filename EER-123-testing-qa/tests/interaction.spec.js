const { test, expect } = require('@playwright/test');

const DEVICES = [
  { name: 'phone-390', width: 390, height: 844, touch: true },
  { name: 'desktop-1366', width: 1366, height: 768, touch: false },
];

for (const d of DEVICES) {
  test.describe('interaction ' + d.name, () => {
    test.use({ viewport: { width: d.width, height: d.height }, hasTouch: d.touch });

    test('mobile menu opens', async ({ page }) => {
      await page.goto('/shop.html', { waitUntil: 'load' });
      const toggler = page.locator('.navbar-toggler');
      if (!(await toggler.isVisible())) test.skip(!d.touch, 'desktop shows the full menu');
      await toggler.click();
      await expect(page.locator('.navbar-collapse').first()).toHaveClass(/show/);
    });

    test('add to cart from the product page', async ({ page }) => {
      await page.goto('/product.html?id=1', { waitUntil: 'load' });
      await page.locator('#sizeOptions .size-btn[data-out-of-stock="false"]').first().click();
      await page.locator('#addProduct').click();
      const cart = await page.evaluate(() => JSON.parse(localStorage.getItem('supiriCart') || '[]'));
      expect(cart.length).toBeGreaterThan(0);
      if (await page.locator('#offcanvasCart').count()) {
        await expect(page.locator('#offcanvasCart')).toHaveClass(/show/);
      }
    });

    test('wishlist heart saves and survives a reload', async ({ page }) => {
      await page.goto('/shop.html', { waitUntil: 'load' });
      await page.locator('[data-wishlist-toggle]').first().click();
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('supiriWishlist') || '[]'));
      expect(saved.length).toBe(1);
      await page.reload({ waitUntil: 'load' });
      await page.goto('/wishlist.html', { waitUntil: 'load' });
      await expect(page.locator('#wishlistGrid .wishlist-card')).toHaveCount(1);
    });
  });
}
