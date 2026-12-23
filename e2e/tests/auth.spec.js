const { test, expect } = require('@playwright/test');
const { api } = require('./helpers');

test.describe('accounts', () => {
  test('sign up, then confirm the phone with a texted code', async ({ page }) => {
    const stamp = Date.now();
    await page.goto('/auth');
    await page.getByRole('tab', { name: 'Sign up' }).click();
    await page.getByLabel('Full name').fill('E2E Tester');
    await page.locator('input[name="email"]').fill(`e2e${stamp}@example.com`);
    await page.locator('input[name="password"]').fill('e2e-pass-123');
    await page.locator('input[name="phone"]').fill(`0300${String(stamp).slice(-7)}`);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/verify-phone/);
    await page.getByRole('button', { name: 'Text me a code' }).click();
    // Development servers show the code instead of texting it.
    const code = (await page.locator('.phone-verify__dev strong').innerText()).trim();
    await page.locator('#phone-code').fill(code);
    await expect(page).toHaveURL(/localhost:\d+\/$/);
  });

  test('admin sign-in refuses a customer account', async ({ page }) => {
    await page.goto('/admin/login');
    await page.locator('input[name="email"]').fill('user@example.com');
    await page.locator('input[name="password"]').fill('password123');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByText(/doesn['’]t have admin access/)).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test('admin signs in and sees the dashboard', async ({ page }) => {
    await page.goto('/admin/login');
    await page.locator('input[name="email"]').fill('admin@example.com');
    await page.locator('input[name="password"]').fill('password123');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    for (const panel of ['Analytics', 'Problems reported', 'Promo codes', 'Platform settings']) {
      await expect(page.getByRole('heading', { name: panel })).toBeVisible();
    }
  });

  test('the API refuses requests without signing in', async () => {
    expect((await api('GET', '/services/active')).status).toBe(401);
  });
});
