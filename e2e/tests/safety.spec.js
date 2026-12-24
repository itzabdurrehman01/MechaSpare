const path = require('path');
const { test, expect } = require('@playwright/test');
const { api, loginApi, signInAs } = require('./helpers');

const speakeasy = require(path.join(__dirname, '..', '..', 'mechaspare-backend', 'node_modules', 'speakeasy'));

test('admin turns on two-step sign-in, signs in with a backup code, and turns it off', async ({ page, browser }) => {
  await signInAs(page, 'admin');
  await page.goto('/admin/settings');
  const panel = page.locator('.adm-safety', { hasText: 'Two-step sign-in' });
  await panel.getByRole('button', { name: 'Turn on' }).click();
  await panel.getByLabel('Your password').fill('password123');
  await panel.getByRole('button', { name: 'Continue' }).click();
  await expect(panel.getByAltText('QR code for your authenticator app')).toBeVisible();
  const secret = await panel.locator('code').innerText();
  await panel.getByLabel('Code from the app').fill(speakeasy.totp({ secret, encoding: 'base32' }));
  await panel.getByRole('button', { name: 'Turn on' }).click();
  const codes = await panel.locator('.adm-codes li').allInnerTexts().then(async (c) => (c.length ? c : (await panel.locator('.adm-codes li').first().waitFor(), panel.locator('.adm-codes li').allInnerTexts())));
  expect(codes).toHaveLength(8);
  await panel.getByRole('button', { name: 'I’ve saved them' }).click();

  const other = await (await browser.newContext()).newPage();
  await other.goto('/admin/login');
  await other.locator('input[name="email"]').fill('admin@example.com');
  await other.locator('input[name="password"]').fill('password123');
  await other.getByRole('button', { name: 'Log in' }).click();
  await other.getByLabel('Code from your authenticator app').fill(codes[0]);
  await other.getByRole('button', { name: 'Log in' }).click();
  await expect(other).toHaveURL(/\/admin$/);

  await expect(panel.getByText(/On\. \d backup codes left/)).toBeVisible();
  await panel.getByRole('button', { name: 'Turn off' }).click();
  await panel.getByLabel('Your password').fill('password123');
  await panel.getByLabel('Code from the app').fill(codes[1]);
  await panel.getByRole('button', { name: 'Turn off two-step sign-in' }).click();
  await expect(panel.getByRole('button', { name: 'Turn on' })).toBeVisible();
  await other.context().close();
});

test('admin downloads a backup, and a wrong password is explained', async ({ page }) => {
  await signInAs(page, 'admin');
  await page.goto('/admin/settings');
  const panel = page.locator('.adm-safety', { hasText: 'Download a copy' });
  await panel.getByRole('button', { name: 'Download a backup' }).click();
  await panel.getByLabel('Your password').fill('wrong-password');
  await panel.getByRole('button', { name: 'Download backup' }).click();
  await expect(page.getByText('That password is not correct')).toBeVisible();
  await panel.getByLabel('Your password').fill('password123');
  const [file] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Download backup' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^mechaspare-backup-.*\.tar$/);
  await expect(panel.getByText(/Last downloaded on/)).toBeVisible();
});

test('admin adds a part, changes its stock and hides it', async ({ page }) => {
  await signInAs(page, 'admin');
  await page.goto('/admin/parts');
  await page.getByRole('button', { name: 'Add a part' }).click();
  const form = page.locator('.adm-form');
  const name = `Test Wiper ${Date.now()}`;
  await form.getByLabel('Name').fill(name);
  await form.getByLabel('Part number').fill(`T-${Date.now()}`);
  await form.getByLabel('Category').selectOption('Exterior');
  await form.getByLabel('Brand').fill('Bosch');
  await form.getByLabel('For which car make?').fill('Toyota');
  await form.getByLabel('Price (PKR)').fill('900');
  await form.getByLabel('How many you have').fill('3');
  await form.getByLabel('Description').fill('A wiper added by the browser tests');
  await form.getByRole('button', { name: 'Add part' }).click();
  const card = page.locator('.adm-part', { hasText: name });
  await expect(card.getByText('Only 3 left')).toBeVisible();
  await card.getByRole('button', { name: /Change price or stock/ }).click();
  await card.getByLabel('In stock').fill('40');
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(card.getByText('40 in stock')).toBeVisible();
  const shop = async () => (await api('GET', `/spare-parts?search=${encodeURIComponent(name)}`)).data.spareParts.filter((p) => p.name === name).map((p) => p.stock);
  expect(await shop()).toEqual([40]);
  await card.getByRole('button', { name: /Change price or stock/ }).click();
  await card.getByRole('button', { name: 'Hide from shop' }).click();
  await expect(card.getByText('Hidden from the shop')).toBeVisible();
  expect(await shop()).toEqual([]);
});

test('errors reach the admin and can be marked as fixed', async ({ page }) => {
  await api('POST', '/errors', null, { message: 'Test crash on the cart page', where: '/cart' });
  await signInAs(page, 'admin');
  await page.goto('/admin/errors');
  const card = page.locator('.adm-error', { hasText: 'Test crash on the cart page' });
  await card.getByRole('button', { name: 'Mark as fixed' }).click();
  await expect(card).toHaveCount(0);
  const { token } = await loginApi('admin');
  expect((await api('GET', '/errors', token)).data.errors.some((e) => /Test crash/.test(e.message))).toBe(false);
});
