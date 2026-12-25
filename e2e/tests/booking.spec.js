const { test, expect } = require('@playwright/test');
const { signInAs, clearActiveRequest } = require('./helpers');

test('request a mechanic, then cancel', async ({ page }) => {
  await clearActiveRequest();
  await signInAs(page, 'customer');
  await page.goto('/request-service');
  await expect(page.getByRole('heading', { name: 'Get a mechanic' })).toBeVisible();
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await page.getByRole('button', { name: 'Flat tyre' }).click();
  await page.getByPlaceholder('Model, e.g. Mehran').fill('Mehran');
  await page.getByPlaceholder('Year').fill('2015');
  await expect(page.locator('.range')).toBeVisible(); // the usual price here
  const [created] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/services/request') && r.request().method() === 'POST'),
    page.getByRole('button', { name: /Find a mechanic for PKR/ }).click(),
  ]);
  expect(created.status(), await created.text()).toBe(201);
  await expect(page.getByRole('heading', { name: /Finding mechanics|\d+ offers?/ })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).first().click();
  const why = page.getByRole('dialog', { name: 'Why are you cancelling?' });
  await why.getByText('My car works again').click();
  await why.getByRole('button', { name: 'Yes, cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Get a mechanic' })).toBeVisible();
  await clearActiveRequest();
});

test('a tap while the address is still loading is not lost', async ({ page }) => {
  await clearActiveRequest();
  await signInAs(page, 'customer');
  // Hold every address lookup until the button has been tapped.
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route(/\/locations\/.*reverse|\/reverse/, async (route) => { await held; await route.continue(); });
  await page.goto('/request-service');
  await page.getByRole('button', { name: 'Flat tyre' }).click();
  await page.getByPlaceholder('Model, e.g. Mehran').fill('Mehran');
  await page.getByPlaceholder('Year').fill('2015');
  await expect(page.locator('.range')).toBeVisible();
  await expect(page.getByText('Finding address…')).toBeVisible();
  const created = page.waitForResponse((r) => r.url().endsWith('/services/request') && r.request().method() === 'POST');
  await page.locator('.book__cta').click();
  release();
  expect((await created).status()).toBe(201);
  await clearActiveRequest();
});
