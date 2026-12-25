// Fuller requests, changing one instead of cancelling, a refused extra cost, tags with the
// stars, the mechanic's wallet and selfie, and the admin's live map and accounts.
const path = require('path');
const { test, expect } = require('@playwright/test');
const { api, loginApi, signInAs, clearActiveRequest, shot, startWork } = require('./helpers');

const PHOTO = path.join(__dirname, '..', '..', 'mechaspare-frontend', 'public', 'logo192.png');
const HERE = [33.7230, 73.0450];
const PHONE = { width: 390, height: 844 };
const NEAR = { viewport: PHONE, permissions: ['geolocation'], geolocation: { latitude: HERE[0], longitude: HERE[1] } };
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('a request with a landmark, changed twice, ends with the visit fee', async ({ browser }) => {
  test.setTimeout(180_000);
  await clearActiveRequest();
  const theirs = await browser.newContext(NEAR);
  const mine = await browser.newContext(NEAR);
  const [customer, mechanic] = [await theirs.newPage(), await mine.newPage()];
  await signInAs(customer, 'customer');
  await signInAs(mechanic, 'mechanic');
  for (const p of [customer, mechanic]) p.on('dialog', (d) => d.accept());

  await customer.goto('/request-service');
  await customer.getByRole('button', { name: 'Brakes' }).click();
  await customer.getByText('At home', { exact: true }).click();
  await customer.getByLabel('Type of vehicle').selectOption('suv');
  await customer.getByLabel('Fuel', { exact: true }).selectOption('diesel');
  await customer.getByPlaceholder('Model, e.g. Mehran').fill('Vitara');
  await customer.getByPlaceholder('Year').fill('2018');
  await customer.getByPlaceholder(/^Landmark/).fill('Opposite the park gate');
  await expect(customer.getByText('Good offer. Mechanics usually answer this quickly.')).toBeVisible();
  await shot(customer, 'fair-1-form', { fullPage: true });
  await customer.getByText('Good offer.').scrollIntoViewIfNeeded();
  await shot(customer, 'fair-2-price');
  expect(await fits(customer)).toBe(true);
  await customer.locator('.book__cta').click();
  await expect(customer.getByRole('heading', { name: 'Finding mechanics' })).toBeVisible();

  await mechanic.goto('/mechanic/jobs');
  const card = mechanic.locator('main .req').first();
  await expect(card).toContainText('Opposite the park gate');
  await expect(card).toContainText('SUV or jeep, Diesel');
  await expect(card).toContainText('Visit at their home');

  // A wrong landmark is corrected without posting again.
  await customer.getByRole('button', { name: 'Cancel' }).first().click();
  const why = customer.getByRole('dialog', { name: 'Why are you cancelling?' });
  await why.getByText('I entered the wrong place').click();
  await shot(customer, 'fair-3-change-instead');
  await why.getByRole('button', { name: 'Change it instead' }).click();
  const edit = customer.getByRole('dialog', { name: 'Change your request' });
  await edit.getByLabel(/^Landmark/).fill('Behind the mosque');
  await shot(customer, 'fair-4-edit');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toHaveCount(0);
  await expect(card).toContainText('Behind the mosque');

  await card.getByLabel('I can be there in').selectOption('20');
  await shot(mechanic, 'fair-5-card');
  expect(await fits(mechanic)).toBe(true);
  await card.getByRole('button', { name: /^Accept for PKR/ }).click();
  const offer = customer.locator('.offer').first();
  await expect(offer).toContainText('Says they’ll arrive in 20 min');
  await expect(offer).toContainText('Verified');
  await shot(customer, 'fair-6-offer');
  await offer.getByRole('button', { name: /^Accept/ }).click();
  await expect(customer).toHaveURL(/\/track\//);
  await expect(mechanic).toHaveURL(/\/mechanic\/job\//);

  // Changed after booking: the mechanic has to agree before setting off.
  await customer.getByRole('button', { name: 'Change the place or problem' }).click();
  await edit.getByLabel(/^Landmark/).fill('Next to the bakery');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(customer.getByText(/Waiting for .* to agree to your change/)).toBeVisible();
  await expect(mechanic.getByRole('heading', { name: 'The customer changed the job' })).toBeVisible();
  await expect(mechanic.getByRole('button', { name: 'Start driving to the customer' })).toBeDisabled();
  await shot(mechanic, 'fair-7-changed');
  await mechanic.getByRole('button', { name: 'I agree to the change' }).click();
  await expect(customer.getByText(/to agree to your change/)).toHaveCount(0);
  await shot(customer, 'fair-8-track', { fullPage: true });

  await mechanic.getByRole('button', { name: 'Start driving to the customer' }).click();
  await mechanic.getByRole('button', { name: "I've arrived" }).click();
  await expect(customer.locator('.start-code.is-now')).toBeVisible();
  await startWork(customer, mechanic);
  await mechanic.getByRole('button', { name: 'Ask for an extra cost' }).click();
  await mechanic.getByText('Labour', { exact: true }).click();
  await mechanic.getByLabel('What is it for?').fill('Skim both discs');
  await mechanic.locator('.rule__form input[inputmode="numeric"], .rule__form input[type="number"]').first().fill('3000');
  await mechanic.locator('.rule__form input[type="file"]').setInputFiles(PHOTO);
  await shot(mechanic, 'fair-9-extra');
  await mechanic.locator('.rule__form button[type="submit"]').click();
  await customer.getByRole('button', { name: 'Say no' }).click();
  await mechanic.getByRole('button', { name: 'End the job with the visit fee' }).click();
  await expect(mechanic.getByRole('heading', { name: 'Rate Demo' }).or(mechanic.getByText(/How was/)).first()).toBeVisible();
  await expect(customer.getByText('The visit only')).toBeVisible();
  await expect(customer.getByText('PKR 500').first()).toBeVisible();
  await shot(customer, 'fair-10-visit', { fullPage: true });
  await shot(mechanic, 'fair-11-done', { fullPage: true });
  await theirs.close();
  await mine.close();
});

test('the mechanic’s wallet and selfie, and what the admin does with them', async ({ browser, page: admin }) => {
  test.setTimeout(120_000);
  const [m, a] = [(await loginApi('mechanic')).token, (await loginApi('admin')).token];
  await api('PUT', '/admin/settings', a, { transferAccounts: [{ method: 'JazzCash', title: 'MechaSpare Test', number: '0300 0000000' }], commissionPercent: 10 });
  const context = await browser.newContext(NEAR);
  const mechanic = await context.newPage();
  await signInAs(mechanic, 'mechanic');
  await signInAs(admin, 'admin');
  admin.on('dialog', (d) => d.accept());

  const reference = `E2E${Date.now()}`;
  await mechanic.goto('/mechanic/payouts');
  await mechanic.getByRole('button', { name: 'Pay in' }).click();
  await mechanic.getByLabel('Amount in PKR').fill('1500');
  await mechanic.getByLabel('Transaction ID').fill(reference);
  await shot(mechanic, 'wallet-1-pay-in');
  await mechanic.getByRole('button', { name: 'I’ve sent it' }).click();
  await expect(mechanic.getByText(/We’re checking that it arrived/)).toBeVisible();
  await admin.goto('/admin/payouts');
  await expect(admin.getByText(new RegExp(reference))).toBeVisible();
  await shot(admin, 'wallet-2-admin');
  await admin.getByRole('button', { name: 'It arrived' }).click();
  await expect(admin.getByText(new RegExp(reference))).toHaveCount(0);
  await mechanic.reload();
  await expect(mechanic.locator('.wallet .transaction-item', { hasText: 'You paid in' }).first()).toContainText('+PKR 1,500');
  await shot(mechanic, 'wallet-3-balance');
  expect(await fits(mechanic)).toBe(true);

  await mechanic.goto('/mechanic/profile');
  await mechanic.getByRole('button', { name: 'Take my selfie' }).click();
  await mechanic.getByLabel('Selfie', { exact: true }).setInputFiles(PHOTO);
  await expect(mechanic.getByText('We’re checking your selfie')).toBeVisible();
  await mechanic.getByRole('button', { name: 'Truck', exact: true }).click(); // doesn't do trucks
  await mechanic.getByRole('button', { name: 'Save vehicles and workshop' }).click();
  await expect.poll(async () => (await api('GET', '/mechanics/profile', m)).data.mechanic?.vehicleTypes || []).not.toContain('truck');
  await mechanic.getByLabel('Their name').fill('Bilal');
  await mechanic.getByLabel('Their mobile number').fill('0300 7654321');
  await mechanic.getByRole('button', { name: 'Add person' }).click();
  await expect(mechanic.getByRole('button', { name: 'Remove Bilal' })).toBeVisible();
  await shot(mechanic, 'wallet-4-profile', { fullPage: true });
  expect(await fits(mechanic)).toBe(true);
  await mechanic.getByRole('button', { name: 'Remove Bilal' }).click();
  await mechanic.getByRole('button', { name: 'Truck', exact: true }).click();
  await mechanic.getByRole('button', { name: 'Save vehicles and workshop' }).click();

  await admin.goto('/admin/mechanics');
  await admin.getByRole('button', { name: 'Same person' }).click();
  await expect(admin.getByRole('button', { name: 'Same person' })).toHaveCount(0);
  await mechanic.reload();
  await expect(mechanic.getByText('Your selfie matches')).toBeVisible();
  await api('PUT', '/admin/settings', a, { transferAccounts: [], commissionPercent: 0 });
  await context.close();
});

test('the live map, accounts and the new settings', async ({ page: admin }) => {
  await clearActiveRequest();
  const [c, m, a] = [(await loginApi('customer')).token, (await loginApi('mechanic')).token, (await loginApi('admin')).token];
  await api('PUT', '/mechanics/availability', m, { isAvailable: true });
  await api('POST', '/services/request', c, { serviceType: 'repair', problem: 'brakes', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Brakes - needs help', location: { coordinates: HERE, address: 'F-8, Islamabad' }, pricing: { customerOffer: 2500 } });
  await signInAs(admin, 'admin');
  await admin.goto('/admin/live');
  await expect(admin.locator('.adm-live__list li')).toContainText(['Brakes']);
  await expect(admin.locator('.adm-live .mk-job')).toHaveCount(1);
  await shot(admin, 'admin-live');
  await clearActiveRequest();

  const email = `ban${Date.now()}@example.com`;
  await api('POST', '/auth/register', null, { name: 'Trouble Maker', email, password: 'e2e-pass-123', phone: `0302${String(Date.now()).slice(-7)}`, role: 'customer' });
  await admin.goto('/admin/people');
  await admin.getByPlaceholder(/Search by name/).fill(email);
  await admin.getByPlaceholder(/Search by name/).press('Enter');
  const person = admin.locator('.adm-card', { hasText: email });
  await person.getByRole('button', { name: 'Ban', exact: true }).click();
  await person.locator('textarea').fill('Threatened a mechanic');
  await person.getByRole('button', { name: 'Ban this account' }).click();
  await expect(person).toHaveCount(0);
  expect((await api('POST', '/auth/login', null, { email, password: 'e2e-pass-123' })).status).not.toBe(200);
  await admin.getByRole('button', { name: 'Banned or closed' }).click();
  await expect(person).toContainText('Threatened a mechanic');
  await shot(admin, 'admin-people');
  await person.getByRole('button', { name: 'Let them back in' }).click();
  await expect(person).toHaveCount(0);

  await admin.goto('/admin/settings');
  await admin.getByLabel('Out of fuel').uncheck();
  await admin.getByRole('button', { name: 'Save settings' }).click();
  await expect.poll(async () => (await api('GET', '/settings/public')).data.jobsOff ?? (await api('GET', '/settings/public')).data.settings?.jobsOff).toEqual(['fuel']);
  await shot(admin, 'admin-settings', { fullPage: true });
  await admin.getByLabel('Out of fuel').check();
  await admin.getByRole('button', { name: 'Save settings' }).click();
  await expect.poll(async () => (await api('GET', '/admin/settings', a)).data.settings.jobsOff).toEqual([]);
});
