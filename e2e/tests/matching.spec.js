// Finding the right mechanic and staying safe: the best offer, a wider search,
// working hours, nobody at the car, the emergency button, and the portal in Urdu.
const { test, expect } = require('@playwright/test');
const { MongoClient, ObjectId } = require('../../mechaspare-backend/node_modules/mongodb');
const { MONGODB_URI } = require('../settings');
const { api, loginApi, signInAs, clearActiveRequest, shot } = require('./helpers');

const HERE = [33.7230, 73.0450];
const PHONE = { width: 375, height: 800 };
const NEAR = { permissions: ['geolocation'], geolocation: { latitude: HERE[0], longitude: HERE[1] }, viewport: PHONE };
let mongo; let db;
test.beforeAll(async () => { mongo = await MongoClient.connect(MONGODB_URI); db = mongo.db(); });
test.afterAll(() => mongo.close());
test.beforeEach(clearActiveRequest);

const login = async (email) => (await api('POST', '/auth/login', null, { email, password: 'password123' })).data.token;
const ask = async (customer, coordinates = HERE) => (await api('POST', '/services/request', customer, { serviceType: 'repair', problem: 'brakes', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Brakes - needs help', location: { coordinates, address: 'F-8, Islamabad' }, pricing: { customerOffer: 2500 } })).data.serviceRequest._id;
const book = async (c, m) => {
  const id = await ask(c);
  await api('POST', `/mechanics/jobs/${id}/bid`, m, { amount: 2500 });
  await api('POST', `/services/${id}/offers/${(await api('GET', `/services/${id}/offers`, c)).data.offers[0]._id}/accept`, c);
  return id;
};
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('the best of several offers is marked, and an unanswered request is sent further', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const c = (await loginApi('customer')).token;
  const [one, two] = [await login('mechanic@example.com'), await login('mechanic2@example.com')];
  const id = await ask(c);
  await db.collection('servicerequests').updateOne({ _id: new ObjectId(id) }, { $set: { createdAt: new Date(Date.now() - 3 * 60_000) } });
  await signInAs(page, 'customer');
  await page.goto('/request-service');
  // Nobody new within 50 km either, so it goes straight on to 100.
  await expect(page.getByText(/asking mechanics up to 100 km away/)).toBeVisible();
  await page.getByText(/asking mechanics up to 100 km away/).scrollIntoViewIfNeeded();
  await shot(page, 'match-wider');
  await api('POST', `/mechanics/jobs/${id}/bid`, one, { amount: 2500 });
  await expect(page.locator('.offer')).toHaveCount(1);
  await expect(page.getByText('Best offer')).toHaveCount(0); // nothing to compare yet
  await api('POST', `/mechanics/jobs/${id}/bid`, two, { amount: 3500 });
  await expect(page.locator('.offer')).toHaveCount(2);
  await expect(page.locator('.offer.is-best')).toHaveCount(1);
  await expect(page.locator('.offer.is-best')).toContainText('PKR 2,500');
  await expect(page.locator('.offer.is-best')).toContainText('Lowest price');
  await page.locator('.offer.is-best').scrollIntoViewIfNeeded();
  await shot(page, 'match-best');
  expect(await fits(page)).toBe(true);
});

test('nobody is at the car, and an admin decides', async ({ browser, page: admin }) => {
  const [c, m, a] = [(await loginApi('customer')).token, (await loginApi('mechanic')).token, (await loginApi('admin')).token];
  const id = await book(c, m);
  const context = await browser.newContext(NEAR);
  const mechanic = await context.newPage();
  for (const p of [mechanic, admin]) p.on('dialog', (d) => d.accept());
  await signInAs(mechanic, 'mechanic');
  await mechanic.goto(`/mechanic/job/${id}`);
  await mechanic.getByRole('button', { name: 'Start driving to the customer' }).click();
  await mechanic.getByRole('button', { name: "I've arrived" }).click();
  const report = async () => {
    await mechanic.getByRole('button', { name: 'Report and cancel the job' }).click();
  };
  await mechanic.getByRole('button', { name: 'Nobody is at the car' }).click();
  await mechanic.getByLabel(/What happened/).fill('The phone is switched off');
  await mechanic.getByRole('button', { name: 'Report and cancel the job' }).scrollIntoViewIfNeeded();
  await shot(mechanic, 'match-nobody');
  await report();
  await expect(mechanic.getByText(/wait 5 minutes at the car/)).toBeVisible();
  await db.collection('servicerequests').updateOne({ _id: new ObjectId(id) }, { $set: { actualArrival: new Date(Date.now() - 6 * 60_000) } });
  await report();
  await expect(mechanic.getByRole('heading', { name: 'This job was cancelled' })).toBeVisible();

  // The next mechanic is warned.
  const next = await ask(c);
  await mechanic.goto('/mechanic/jobs');
  await expect(mechanic.getByText(/another mechanic reported that nobody was at the car/)).toBeVisible();
  await mechanic.getByText(/another mechanic reported/).scrollIntoViewIfNeeded();
  await shot(mechanic, 'match-warning');
  await api('PUT', `/services/${next}/cancel`, c, {});

  await signInAs(admin, 'admin');
  await admin.goto('/admin/problems');
  await expect(admin.getByText(/The phone is switched off/)).toBeVisible();
  await shot(admin, 'match-admin-fake');
  await admin.getByRole('button', { name: 'It was fake' }).click();
  await expect(admin.getByText(/reported for a fake request/)).toBeVisible();
  expect((await api('GET', '/job-rules/pause', c)).data.message).toMatch(/nobody was at the car/);
  await admin.getByRole('button', { name: 'End pause' }).click();
  await expect(admin.getByRole('heading', { name: 'Paused accounts' })).toHaveCount(0);
  expect((await api('GET', '/job-rules/fake-reports', a)).data.reports).toHaveLength(0);
  await context.close();
});

test('the emergency button reaches the team', async ({ browser, page: admin }) => {
  const [c, m] = [(await loginApi('customer')).token, (await loginApi('mechanic')).token];
  const id = await book(c, m);
  const context = await browser.newContext(NEAR);
  const customer = await context.newPage();
  admin.on('dialog', (d) => d.accept());
  await signInAs(customer, 'customer');
  await customer.goto(`/track/${id}`);
  await customer.getByRole('button', { name: 'Emergency' }).click();
  const sheet = customer.getByRole('dialog', { name: 'Emergency' });
  await expect(sheet.getByRole('link', { name: /Rescue 1122/ })).toHaveAttribute('href', 'tel:1122');
  await expect(sheet.getByRole('link', { name: /Police 15/ })).toHaveAttribute('href', 'tel:15');
  await sheet.getByRole('button', { name: 'Add someone to message' }).click();
  await sheet.getByLabel('Their name').fill('Sana');
  await sheet.getByLabel('Their mobile number').fill('0300 1234567');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(sheet.getByRole('link', { name: 'WhatsApp Sana' })).toHaveAttribute('href', /wa\.me\/923001234567\?text=.*maps.*33\.72300/);
  await shot(customer, 'match-sos');
  await sheet.getByRole('button', { name: 'Alert the MechaSpare team' }).click();
  await expect(sheet.getByText(/Our team has your name/)).toBeVisible();
  expect(await fits(customer)).toBe(true);
  await shot(customer, 'match-sos-sent');

  await signInAs(admin, 'admin');
  await admin.goto('/admin');
  await admin.getByRole('link', { name: /Someone pressed the emergency button/ }).click();
  await expect(admin.getByRole('heading', { name: /pressed the emergency button/ })).toBeVisible();
  await expect(admin.getByRole('link', { name: 'Their position on the map' })).toBeVisible();
  await shot(admin, 'match-sos-admin');
  await admin.getByRole('button', { name: 'Mark as handled' }).click();
  await expect(admin.getByRole('heading', { name: /pressed the emergency button/ })).toHaveCount(0);
  await expect(admin.getByRole('link', { name: /Someone pressed the emergency button/ })).toHaveCount(0);
  await context.close();
});

test('working hours, and the whole mechanic portal in Urdu', async ({ browser }) => {
  test.setTimeout(120_000);
  const [c, m] = [(await loginApi('customer')).token, (await loginApi('mechanic')).token];
  const context = await browser.newContext(NEAR);
  const page = await context.newPage();
  await signInAs(page, 'mechanic');
  await page.goto('/mechanic/profile');
  await page.getByLabel('Only send me requests in my working hours').check();
  await page.getByLabel('From').fill('00:00');
  await page.getByLabel('Until').fill('00:01');
  await page.getByRole('button', { name: 'Save working hours' }).click();
  await expect(page.getByText('Working hours saved')).toBeVisible();
  expect((await api('GET', '/mechanics/profile', m)).data.mechanic).toMatchObject({ availability: { useHours: true, workingHours: { start: '00:00', end: '00:01' } } });
  await page.goto('/mechanic/jobs');
  await expect(page.getByText(/outside your working hours/)).toBeVisible();

  await page.getByRole('button', { name: /Urdu/ }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.portal__top h1')).toHaveText('آپ کے قریب درخواستیں');
  const id = await ask(c);
  await expect(page.locator('.req').getByRole('heading', { name: 'بریک' })).toBeVisible();
  await shot(page, 'urdu-jobs', { fullPage: true });
  await api('POST', `/mechanics/jobs/${id}/bid`, m, { amount: 2500 });
  await api('POST', `/services/${id}/offers/${(await api('GET', `/services/${id}/offers`, c)).data.offers[0]._id}/accept`, c);
  // signInAs would set English again on every load, so move with the app's own links.
  const go = async (path) => { await page.evaluate((p) => { window.history.pushState({}, '', p); window.dispatchEvent(new PopStateEvent('popstate')); }, path); await expect(page).toHaveURL(new RegExp(`${path}$`)); };
  for (const [path, words] of [[`/mechanic/job/${id}`, 'گاہک کی طرف روانہ ہوں'], ['/mechanic/dashboard', 'آج کی کمائی'], ['/mechanic/earnings', 'ماہانہ حساب'], ['/mechanic/payouts', 'رقم نکلوائیں'], ['/mechanic/profile', 'کام کے اوقات'], ['/mechanic/reviews', 'آپ کی ریٹنگ'], ['/mechanic/support', 'ہمیں پیغام بھیجیں']]) {
    await go(path);
    await expect(page.locator('.portal__content').getByText(words).first()).toBeVisible();
    await shot(page, `urdu-${path.split('/')[2]}`);
    expect(await fits(page), path).toBe(true);
    // Only names, addresses, brand words and the map's credit may still be in English.
    const english = await page.locator('.portal__content').evaluate((el) => (el.innerText.match(/[A-Za-z][A-Za-z’' ]{14,}/g) || []).filter((x) => !/OpenStreetMap/.test(x)));
    expect(english, path).toEqual([]);
  }
  await api('PUT', '/mechanics/availability', m, { useHours: false });
  await context.close();
});
