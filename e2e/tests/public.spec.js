const { test, expect } = require('@playwright/test');

test.describe('public pages', () => {
  test('home page shows the main actions', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('mechanic');
    await expect(page.getByRole('link', { name: 'Request a mechanic' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Shop spare parts' }).first()).toBeVisible();
  });

  test('city page has its own title and structured data', async ({ page }) => {
    await page.goto('/car-mechanic/lahore');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Lahore/);
    await expect(page).toHaveTitle(/Car Mechanic in Lahore/);
    expect(await page.locator('script[type="application/ld+json"]').count()).toBeGreaterThanOrEqual(2);
  });

  test('shop lists parts and opens one', async ({ page }) => {
    await page.goto('/spare-parts');
    const first = page.locator('a[href^="/spare-parts/"]').first();
    await expect(first).toBeVisible();
    await first.click();
    await expect(page).toHaveURL(/\/spare-parts\/[a-f0-9]{24}/);
    await expect(page.getByRole('button', { name: /Add to cart/ })).toBeVisible();
    await expect(page).toHaveTitle(/PKR/);
  });

  test('switches to Urdu, right to left', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Urdu/ }).first().click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ur');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('مکینک');
  });

  test('unknown address shows the not-found page', async ({ page }) => {
    await page.goto('/this-does-not-exist');
    await expect(page.getByText(/not found|can’t find|can't find|404/i).first()).toBeVisible();
  });

  test('basic accessibility: skip link, image alts, named buttons', async ({ page }) => {
    for (const path of ['/', '/spare-parts', '/auth', '/car-mechanic/islamabad']) {
      await page.goto(path);
      await page.waitForLoadState('load');
      await page.locator('main').waitFor();
      await page.waitForTimeout(1500);
      expect(await page.getByText('Skip to content').count(), path).toBe(1);
      expect(await page.locator('img:not([alt])').count(), `${path} images without alt`).toBe(0);
      const unnamed = await page.$$eval('button', (bs) => bs.filter((b) => b.offsetParent !== null && !(b.innerText || '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('title') && !b.getAttribute('aria-labelledby')).length);
      expect(unnamed, `${path} buttons without a name`).toBe(0);
    }
  });
});
