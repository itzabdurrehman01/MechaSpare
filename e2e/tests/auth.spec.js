const { test, expect } = require('@playwright/test');
const { api, signInAs } = require('./helpers');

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
    await expect(page.getByRole('link', { name: /to approve|No mechanics waiting/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'How it’s going' })).toBeVisible();
    // Every section opens from the side menu and shows its own content.
    const menu = page.getByRole('navigation', { name: 'Admin portal' }).first();
    for (const [link, url, content] of [
      ['Mechanics', 'mechanics', page.getByRole('button', { name: 'Waiting' })],
      ['Jobs', 'jobs', page.getByRole('searchbox')],
      ['Payouts', 'payouts', page.getByRole('button', { name: 'To pay' })],
      ['Orders', 'orders', page.getByRole('button', { name: 'Packing' })],
      ['Parts', 'parts', page.getByText('Add photo').first()],
      ['Promo codes', 'promos', page.getByRole('button', { name: 'Create code' })],
      ['Problems', 'problems', page.getByRole('button', { name: 'To settle' })],
      ['Errors', 'errors', page.getByText('New ones are emailed to you.')],
      ['Support', 'support', page.getByRole('button', { name: 'In progress' })],
      ['Settings', 'settings', page.getByRole('button', { name: 'Save settings' })],
    ]) {
      await menu.getByRole('link', { name: link }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/${url}$`));
      await expect(page.getByRole('heading', { level: 1, name: link })).toBeVisible();
      await expect(content).toBeVisible();
    }
  });

  test('the API refuses requests without signing in', async () => {
    expect((await api('GET', '/services/active')).status).toBe(401);
  });
});

test('switching to Urdu also switches the language of notifications and emails', async ({ page }) => {
  const { token } = await signInAs(page, 'customer');
  const language = async () => (await api('GET', '/auth/me', token)).data.user.preferences.language;
  await page.goto('/support');
  await page.getByRole('button', { name: /Urdu/ }).first().click();
  await expect.poll(language).toBe('ur');
  await page.getByRole('button', { name: /English/ }).first().click();
  await expect.poll(language).toBe('en');
});
