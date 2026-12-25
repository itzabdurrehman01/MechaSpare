// Set prices, repair photos, tips and receipts; fitting with an order; tows;
// back-in-stock alerts; kilometre reminders; Excel downloads; and signing in on the phone app.
const path = require('path');
const { test, expect, devices } = require('@playwright/test');
const { api, loginApi, signInAs, clearActiveRequest, shot } = require('./helpers');

const PHOTO = path.join(__dirname, '..', '..', 'mechaspare-frontend', 'public', 'logo192.png');
const near = { permissions: ['geolocation'], geolocation: { latitude: 33.7230, longitude: 73.0450 } };
const isPdf = async (download) => require('fs').readFileSync(await download.path()).subarray(0, 5).toString() === '%PDF-';

test('phone app: opens on sign in, signs up, logs out and logs in again', async ({ browser }) => {
  const { defaultBrowserType, ...phone } = devices['Pixel 7'];
  const context = await browser.newContext({ ...phone, storageState: undefined });
  await context.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} }; });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page).toHaveURL(/\/auth$/);
  await expect(page.locator('.privacy-banner')).toHaveCount(0);
  await shot(page, 'app-login');

  // A wrong password says so next to the button.
  await page.locator('input[name=email]').fill('user@example.com');
  await page.locator('input[name=password]').fill('wrongpass1');
  await page.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
  await shot(page, 'app-wrong');

  // Looking around first is remembered, and Log in stays in the top bar.
  await page.getByRole('button', { name: 'Look around first' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Log in', exact: true })).toBeVisible();
  await shot(page, 'app-home');
  await page.getByRole('banner').getByRole('link', { name: 'Log in', exact: true }).click();

  const email = `app-${Date.now()}@example.com`;
  await page.getByRole('tab', { name: 'Sign up' }).click();
  await page.locator('input[name=name]').fill('App Person');
  await page.locator('input[name=email]').fill(email);
  await page.locator('input[name=password]').fill('password123');
  await page.locator('input[name=phone]').fill(`0301${String(Date.now()).slice(-7)}`);
  await shot(page, 'app-signup');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).not.toHaveURL(/\/auth/);
  expect(await page.evaluate(() => !!localStorage.getItem('token'))).toBe(true);

  // Closing and opening the app keeps them signed in.
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.profile-dropdown')).toBeVisible();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.goto('/auth');
  await page.locator('input[name=email]').fill(email);
  await page.locator('input[name=password]').fill('password123');
  await page.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(page.locator('.profile-dropdown')).toBeVisible();
  await context.close();
});

test('a set-price job with photos, a tip and a receipt', async ({ browser, page: customer }) => {
  test.setTimeout(120_000);
  await clearActiveRequest();
  const context = await browser.newContext(near);
  const mechanic = await context.newPage();
  for (const p of [customer, mechanic]) p.on('dialog', (d) => d.accept());
  await signInAs(customer, 'customer');
  await signInAs(mechanic, 'mechanic');

  // Past work first, so the customer has something to see.
  await mechanic.goto('/mechanic/profile');
  await mechanic.getByLabel('What the photo shows').fill('New clutch on a Corolla');
  await mechanic.getByLabel('Photo of your work').setInputFiles(PHOTO);
  await expect(mechanic.getByRole('button', { name: 'Remove New clutch on a Corolla' })).toBeVisible();
  await shot(mechanic, 'mech-profile', { fullPage: true });

  await customer.goto('/request-service');
  await customer.locator('[data-fixed=oil_change]').click();
  await expect(customer.getByLabel('Offer in PKR')).toHaveCount(0);
  await customer.getByPlaceholder('Model, e.g. Mehran').fill('Mehran');
  await customer.getByPlaceholder('Year').fill('2015');
  await shot(customer, 'book-set-price');
  await customer.getByRole('button', { name: 'Find a mechanic for PKR 1,500' }).click();
  await expect(customer.getByText(/The first mechanic to take your job/)).toBeVisible();
  await expect(customer.getByText('Raise your offer')).toHaveCount(0);

  await mechanic.goto('/mechanic/jobs');
  await expect(mechanic.locator('.req__counter')).toHaveCount(0);
  await shot(mechanic, 'mech-jobs');
  await mechanic.getByRole('button', { name: 'Take job for PKR 1,500' }).click();
  await expect(mechanic).toHaveURL(/\/mechanic\/job\//);
  await expect(customer).toHaveURL(/\/track\//);

  await customer.getByRole('button', { name: 'See their work' }).click();
  await expect(customer.getByRole('dialog').getByText('New clutch on a Corolla')).toBeVisible();
  await shot(customer, 'mech-public');
  await customer.keyboard.press('Escape');
  await expect(customer.getByRole('dialog')).toHaveCount(0);

  await mechanic.getByRole('button', { name: 'Start driving to the customer' }).click();
  await mechanic.getByRole('button', { name: "I've arrived" }).click();
  await mechanic.locator('.mjob__photos input[type=file]').first().setInputFiles(PHOTO);
  await expect(mechanic.getByRole('img', { name: 'Before the work' })).toBeVisible();
  await mechanic.getByRole('button', { name: 'Start work' }).click();
  await mechanic.locator('.mjob__photos input[type=file]').nth(1).setInputFiles(PHOTO);
  await expect(mechanic.getByRole('img', { name: 'After the work' })).toBeVisible();
  await shot(mechanic, 'mech-active', { fullPage: true });
  await mechanic.getByRole('button', { name: 'Mark job done' }).click();

  await expect(customer.getByRole('img', { name: 'Before', exact: true })).toBeVisible();
  await expect(customer.getByRole('img', { name: 'After', exact: true })).toBeVisible();
  await customer.getByRole('button', { name: 'Pay PKR 1,500' }).click();
  await customer.getByRole('radio', { name: 'PKR 100', exact: true }).click();
  await customer.getByRole('radio', { name: /I paid cash/ }).click();
  await shot(customer, 'pay-tip');
  await customer.getByRole('button', { name: 'Confirm payment of PKR 1,600' }).click();
  await expect(mechanic.getByText(/plus a PKR 100 tip for you/)).toBeVisible();
  await customer.keyboard.press('Escape');
  await shot(customer, 'track-done', { fullPage: true });
  const [receipt] = await Promise.all([customer.waitForEvent('download'), customer.getByRole('button', { name: 'Receipt' }).click()]);
  expect(await isPdf(receipt)).toBe(true);
  if (process.env.E2E_SHOTS) await receipt.saveAs(`${process.env.E2E_SHOTS}/receipt.pdf`);

  await mechanic.goto('/mechanic/profile');
  await mechanic.getByRole('button', { name: 'Remove New clutch on a Corolla' }).click();
  await expect(mechanic.getByRole('button', { name: 'Remove New clutch on a Corolla' })).toHaveCount(0);
  await context.close();
});

test('a tow: the price follows the distance, and only tow trucks see it', async ({ page }) => {
  await clearActiveRequest();
  await page.route('**/locations/search**', (r) => r.fulfill({ json: { results: [{ id: '1', name: 'City Workshop', address: 'Saddar, Rawalpindi', coordinates: [33.5973, 73.0479], city: 'Rawalpindi' }] } }));
  await page.route('**/locations/route**', (r) => r.fulfill({ json: { distanceKm: 20, durationMin: 35, path: [] } }));
  await signInAs(page, 'customer');
  await page.goto('/request-service');
  await page.getByRole('button', { name: 'Towing' }).click();
  await page.getByLabel('Where should the car go?').fill('City Workshop');
  await page.getByRole('button', { name: /City Workshop/ }).click();
  await expect(page.getByText('About 20 km by road.')).toBeVisible();
  // The offer starts at the fair price here for 20 km.
  await expect(page.locator('.range__fair strong')).toBeVisible();
  const fair = (await page.locator('.range__fair strong').innerText()).replace(/\D/g, '');
  expect(Number(fair)).toBeGreaterThan(3000);
  await expect(page.getByLabel('Offer in PKR')).toHaveValue(fair);
  await page.getByPlaceholder('Model, e.g. Mehran').fill('Mehran');
  await page.getByPlaceholder('Year').fill('2015');
  await page.getByText('About 20 km by road.').scrollIntoViewIfNeeded();
  await shot(page, 'book-tow');
  await page.getByRole('button', { name: `Find a mechanic for PKR ${Number(fair).toLocaleString('en-US')}` }).click();
  await expect(page.getByText('Take the car to: Saddar, Rawalpindi')).toBeVisible();
  const { token } = await loginApi('mechanic'); // repairs only
  expect((await api('GET', '/mechanics/available-jobs?maxDistance=50', token)).data.jobs.filter((j) => j.tow)).toHaveLength(0);
  await clearActiveRequest();
});

test('parts: fitting booked with the order, then sent for; and back in stock', async ({ page }) => {
  await clearActiveRequest();
  const admin = (await loginApi('admin')).token;
  const parts = (await api('GET', '/spare-parts?limit=50')).data.spareParts;
  const [part, soldOut] = parts.filter((p) => p.stock > 3);
  await signInAs(page, 'customer');
  await page.goto(`/spare-parts/${part._id}`);
  await page.getByRole('checkbox', { name: /Send a mechanic to fit it/ }).check();
  await shot(page, 'part-fitting');
  await page.getByRole('button', { name: 'Buy now' }).click();
  await expect(page.getByRole('checkbox', { name: /Send a mechanic to fit it, PKR/ })).toBeChecked();
  for (const [name, value] of [['fullName', 'Demo Customer'], ['address', 'House 1, F-7'], ['city', 'Islamabad'], ['phone', '03001234567']]) await page.locator(`input[name=${name}]`).fill(value);
  await page.locator('#province').selectOption('Punjab');
  await page.getByLabel('Model').fill('Corolla');
  await page.getByLabel('Year').fill('2018');
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByText('Show on the map where the mechanic should come')).toBeVisible();
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page.getByText('Move the map to where the car will be')).toHaveCount(0);
  await page.locator('#fitting').scrollIntoViewIfNeeded();
  await shot(page, 'checkout-fitting', { fullPage: true });
  const [made] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/orders') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Place order' }).click(),
  ]);
  expect(made.status(), await made.text()).toBe(201);
  const { order } = await made.json();
  await expect(page).toHaveURL(/\/history/);
  await expect(page.getByText(/Fitting booked for PKR/).first()).toBeVisible();
  for (const status of ['processing', 'shipped', 'delivered']) await api('PUT', `/admin/orders/${order._id}/status`, admin, { status });
  await page.reload();
  await shot(page, 'orders');
  await page.getByRole('button', { name: 'Send my mechanic' }).first().click();
  await expect(page).toHaveURL(/\/request-service/);
  await expect(page.getByText(/Fit parts from order/)).toBeVisible();
  await clearActiveRequest();

  // Sold out: ask to be told.
  await api('PATCH', `/admin/spare-parts/${soldOut._id}`, admin, { stock: 0 });
  await page.goto(`/spare-parts/${soldOut._id}`);
  await page.getByRole('button', { name: 'Tell me when it’s back' }).click();
  await expect(page.getByRole('button', { name: 'We’ll tell you when it’s back' })).toBeVisible();
  await shot(page, 'part-soldout');
  await api('PATCH', `/admin/spare-parts/${soldOut._id}`, admin, { stock: soldOut.stock });
});

test('garage: a reminder by kilometres', async ({ page }) => {
  await signInAs(page, 'customer');
  const { token } = await loginApi('customer');
  await api('PUT', '/garage/mileage', token, { vehicle: 'Suzuki Alto 2020', km: 40000 });
  await page.goto('/garage');
  const car = page.locator('.garage__car', { hasText: 'Suzuki Alto 2020' });
  await car.getByLabel('Kilometres now').fill('42000');
  await car.getByRole('button', { name: 'Save' }).click();
  await expect(car.getByText('42,000 km', { exact: true })).toBeVisible();
  await car.getByRole('button', { name: 'Oil change at 47,000 km' }).click();
  await expect(car.getByText(/At 47,000 km, around/)).toBeVisible();
  await shot(page, 'garage', { fullPage: true });
});

test('admin: downloads for Excel and the new prices', async ({ page }) => {
  await signInAs(page, 'admin');
  for (const [where, file] of [['orders', /mechaspare-orders-.*\.csv/], ['payouts', /mechaspare-earnings-.*\.csv/]]) {
    await page.goto(`/admin/${where}`);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download for Excel' }).click()]);
    expect(download.suggestedFilename()).toMatch(file);
    await shot(page, `admin-${where}`);
  }
  await page.goto('/admin/settings');
  await expect(page.getByLabel('Battery jump start')).toHaveValue('1200');
  await shot(page, 'admin-prices');
  await page.getByLabel('Battery jump start').fill('1300');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();
  await shot(page, 'admin-settings');
  await page.getByLabel('Battery jump start').fill('1200');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.goto('/admin/jobs');
  await shot(page, 'admin-jobs');
});
