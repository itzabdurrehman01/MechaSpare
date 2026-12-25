// Lowest, fair and highest prices by area: the customer's slider, the mechanic's limits and the admin page.
const { test, expect } = require('@playwright/test');
const { api, loginApi, signInAs, clearActiveRequest, shot } = require('./helpers');

const number = async (locator) => Number((await locator.innerText()).replace(/\D/g, ''));

test('the customer offers inside the range, and the mechanic sees it too', async ({ browser, page }) => {
  await clearActiveRequest();
  await signInAs(page, 'customer');
  // The address stays unknown for now: a refused tap must not be kept and sent later.
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route(/\/reverse/, async (route) => { await held; await route.continue(); });
  let sent = 0;
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/services/request')) sent += 1; });
  await page.goto('/request-service');
  await page.getByRole('button', { name: 'Brakes' }).click();
  const [min, max] = [await number(page.locator('.range__ends b').first()), await number(page.locator('.range__ends b').last())];
  const fair = await number(page.locator('.range__fair strong'));
  expect(min < fair && fair < max).toBe(true);
  const offer = page.getByLabel('Offer in PKR');
  await expect(offer).toHaveValue(String(fair));
  await page.getByPlaceholder('Model, e.g. Mehran').fill('Mehran');
  await page.getByPlaceholder('Year').fill('2015');

  await offer.fill(String(max + 1000));
  await expect(page.locator('.range').getByRole('alert')).toContainText('Offers for this job here are between');
  await page.locator('.range').scrollIntoViewIfNeeded();
  await shot(page, 'range-out');
  await page.getByRole('button', { name: /Find a mechanic for PKR/ }).click();
  await expect(page.getByRole('heading', { name: 'Get a mechanic' })).toBeVisible(); // not sent
  await page.getByRole('button', { name: 'Use the fair price' }).click();
  await expect(offer).toHaveValue(String(fair));
  await page.getByLabel('Choose your offer').press('ArrowRight');
  await expect(offer).toHaveValue(String(fair + 50));
  await expect(page.getByText('Finding address…')).toBeVisible();
  release();
  await expect(page.getByText('Finding address…')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(sent).toBe(0);
  await shot(page, 'range-desktop');
  await page.setViewportSize({ width: 375, height: 800 });
  await page.locator('.range').scrollIntoViewIfNeeded();
  await shot(page, 'range-phone');
  await page.getByRole('button', { name: /Find a mechanic for PKR/ }).click();
  await expect(page.getByRole('heading', { name: /Finding mechanics|offer/ })).toBeVisible();

  const context = await browser.newContext({ permissions: ['geolocation'], geolocation: { latitude: 33.7230, longitude: 73.0450 } });
  const mechanic = await context.newPage();
  await signInAs(mechanic, 'mechanic');
  await mechanic.goto('/mechanic/jobs');
  await expect(mechanic.locator('.req__range')).toContainText('A fair price is about');
  await mechanic.getByLabel('Your price in PKR').fill(String(max + 500));
  await mechanic.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(mechanic.getByText(/The highest price for this job here is/)).toBeVisible();
  await shot(mechanic, 'range-mechanic');
  await context.close();
  await clearActiveRequest();
});

test('admin: sees prices by area, adds a local price and switches limits', async ({ page }) => {
  await signInAs(page, 'admin');
  await page.goto('/admin/prices');
  const fuel = page.getByRole('row', { name: /Out of fuel/ }).locator('strong');
  const before = await number(fuel);
  await shot(page, 'admin-area-prices', { fullPage: true });
  await page.locator('.prices-form').getByRole('combobox', { name: /^Job/ }).selectOption('fuel');
  for (const price of ['5000', '5200']) {
    await page.getByLabel('Price in PKR').fill(price);
    await page.getByRole('button', { name: 'Add price' }).click();
    await expect(page.getByRole('button', { name: `Remove Out of fuel, PKR ${Number(price).toLocaleString('en-US')}` })).toBeVisible();
  }
  await expect.poll(() => number(fuel)).toBeGreaterThan(before + 800);
  await page.setViewportSize({ width: 375, height: 800 });
  await shot(page, 'admin-area-phone', { fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const price of ['5,000', '5,200']) await page.getByRole('button', { name: `Remove Out of fuel, PKR ${price}` }).click();
  await expect.poll(() => number(fuel)).toBe(before);

  const limit = page.getByRole('switch', { name: /Refuse offers outside the range/ });
  await limit.click();
  await expect(limit).toHaveAttribute('aria-checked', 'false');
  await limit.click();
  await expect(limit).toHaveAttribute('aria-checked', 'true');
  const { token } = await loginApi('admin');
  expect((await api('GET', '/admin/settings', token)).data.settings.limitPrices).toBe(true);
});
