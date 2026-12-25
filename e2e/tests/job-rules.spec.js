// When a job doesn't go to plan: the start code, an extra cost, a late
// cancellation and a free repair under the guarantee.
const path = require('path');
const { test, expect } = require('@playwright/test');
const { MongoClient, ObjectId } = require('../../mechaspare-backend/node_modules/mongodb');
const { MONGODB_URI } = require('../settings');
const { api, loginApi, signInAs, clearActiveRequest, shot, startWork } = require('./helpers');

const PHOTO = path.join(__dirname, '..', '..', 'mechaspare-frontend', 'public', 'logo192.png');
const HERE = [33.7230, 73.0450];

/** A brake job already agreed at PKR 2,500, made through the API. */
const bookBrakes = async (customer, mechanic) => {
  const { data } = await api('POST', '/services/request', customer, { serviceType: 'repair', problem: 'brakes', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Brakes - needs help', location: { coordinates: HERE, address: 'F-8, Islamabad' }, pricing: { customerOffer: 2500 } });
  const id = data.serviceRequest._id;
  await api('POST', `/mechanics/jobs/${id}/bid`, mechanic, { amount: 2500 });
  const { data: o } = await api('GET', `/services/${id}/offers`, customer);
  await api('POST', `/services/${id}/offers/${o.offers[0]._id}/accept`, customer);
  return id;
};

test('start code, extra cost and a free repair', async ({ browser, page: customer }) => {
  test.setTimeout(150_000);
  await clearActiveRequest();
  const [c, m] = [(await loginApi('customer')).token, (await loginApi('mechanic')).token];
  const id = await bookBrakes(c, m);
  const context = await browser.newContext({ permissions: ['geolocation'], geolocation: { latitude: HERE[0], longitude: HERE[1] }, viewport: { width: 375, height: 800 } });
  const mechanic = await context.newPage();
  for (const p of [customer, mechanic]) p.on('dialog', (d) => d.accept());
  await signInAs(customer, 'customer');
  await signInAs(mechanic, 'mechanic');
  await customer.goto(`/track/${id}`);
  await mechanic.goto(`/mechanic/job/${id}`);
  await mechanic.getByRole('button', { name: 'Start driving to the customer' }).click();
  await mechanic.getByRole('button', { name: "I've arrived" }).click();

  // The wrong code doesn't start the work.
  await expect(customer.getByText(/then read them this code/)).toBeVisible();
  await shot(customer, 'rules-code');
  const right = (await customer.locator('.start-code > strong').innerText()).trim();
  await expect(mechanic.getByRole('button', { name: 'Start work' })).toBeDisabled();
  await mechanic.getByLabel('Start code').fill(right === '1111' ? '2222' : '1111');
  await mechanic.getByRole('button', { name: 'Start work' }).click();
  await expect(mechanic.getByText(/That code isn’t right/)).toBeVisible();
  await mechanic.getByLabel('Start code').scrollIntoViewIfNeeded();
  await shot(mechanic, 'rules-mechanic-code');
  await startWork(customer, mechanic);

  // An extra cost: refused once, then approved.
  const askExtra = async (label, amount) => {
    await mechanic.getByRole('button', { name: 'Ask for an extra cost' }).click();
    await mechanic.getByLabel('What is it for?').fill(label);
    await mechanic.getByLabel('Cost in PKR').fill(amount);
    await mechanic.locator('.extra-photo input[type=file]').setInputFiles(PHOTO);
    await expect(mechanic.getByRole('img', { name: 'Extra cost' })).toBeVisible();
    await shot(mechanic, 'rules-ask');
    await mechanic.getByRole('button', { name: /^Send to / }).click();
  };
  await askExtra('Gold wheel nuts', '9000');
  await customer.getByRole('button', { name: 'Say no' }).click();
  await expect(mechanic.getByText('The customer said no')).toBeVisible();
  await askExtra('New front brake pads', '1500');
  await expect(customer.getByText(/from PKR 2,500 to PKR 4,000/)).toBeVisible();
  await customer.setViewportSize({ width: 375, height: 800 });
  await customer.getByRole('button', { name: 'Approve PKR 1,500' }).scrollIntoViewIfNeeded();
  await shot(customer, 'rules-extra');
  await customer.getByRole('button', { name: 'Approve PKR 1,500' }).click();
  await expect(mechanic.locator('.trip-facts__price')).toHaveText('PKR 4,000');
  await mechanic.getByRole('button', { name: 'Mark job done' }).click();
  await expect(customer.getByRole('button', { name: 'Pay PKR 4,000' })).toBeVisible();
  expect((await api('POST', '/payments/confirm-payment', c, { serviceRequestId: id, method: 'cash', amount: 4000 })).status).toBe(200);

  // The brakes are bad again: the same mechanic comes back for free.
  await customer.reload();
  await customer.getByRole('button', { name: 'The problem is back' }).click();
  await customer.getByLabel('What is happening now?').fill('The brakes squeak again when I stop');
  await customer.getByRole('button', { name: 'Ask for a free repair' }).scrollIntoViewIfNeeded();
  await shot(customer, 'rules-guarantee');
  await customer.getByRole('button', { name: 'Ask for a free repair' }).click();
  await expect(customer.getByText(/You asked .* for a free repair/)).toBeVisible();
  await mechanic.goto('/mechanic/jobs');
  await expect(mechanic.getByText('A free repair is waiting for you')).toBeVisible();
  await shot(mechanic, 'rules-free');
  await mechanic.getByRole('button', { name: 'Go there now' }).click();
  await expect(mechanic.locator('.trip-facts__price')).toHaveText('Free repair');
  await customer.getByRole('link', { name: 'Follow the visit' }).click();
  await mechanic.getByRole('button', { name: 'Start driving to the customer' }).click();
  await mechanic.getByRole('button', { name: "I've arrived" }).click();
  await startWork(customer, mechanic);
  await mechanic.getByRole('button', { name: 'Mark job done' }).click();
  await expect(customer.getByText('This repair was free.')).toBeVisible();
  await expect(customer.getByRole('button', { name: /^Pay|^Rate/ })).toHaveCount(0);
  for (const p of [customer, mechanic]) expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await context.close();
});

test('three late cancellations pause booking, and an admin can end it', async ({ page, browser }) => {
  await clearActiveRequest();
  const [c, m, a] = [(await loginApi('customer')).token, (await loginApi('mechanic')).token, (await loginApi('admin')).token];
  await signInAs(page, 'customer');
  const mongo = await MongoClient.connect(MONGODB_URI);
  let id;
  for (let i = 0; i < 3; i += 1) {
    id = await bookBrakes(c, m);
    // Changing your mind in the first 2 minutes is free, so this one was agreed a while ago.
    await mongo.db().collection('servicerequests').updateOne({ _id: new ObjectId(id) }, { $set: { acceptedAt: new Date(Date.now() - 5 * 60_000) } });
    await api('PUT', `/mechanics/jobs/${id}/status`, m, { status: 'on_the_way' });
    if (i < 2) await api('PUT', `/services/${id}/cancel`, c, {});
  }
  await mongo.close();
  await page.goto(`/track/${id}`);
  await page.getByRole('button', { name: 'Cancel job' }).click();
  const why = page.getByRole('dialog', { name: 'Why are you cancelling?' });
  await expect(why.getByText(/number 3 of 3 in 30 days/)).toBeVisible();
  await expect(why.getByText(/the trip costs PKR 200/)).toBeVisible();
  await expect(why.getByRole('button', { name: 'Yes, cancel' })).toBeDisabled();
  await why.getByText('My car works again').click();
  await shot(page, 'rules-why-cancel');
  await why.getByRole('button', { name: 'Yes, cancel' }).click();
  await expect(page.getByText(/You’ve cancelled late 3 times/)).toBeVisible();
  await page.goto('/request-service');
  await expect(page.getByRole('heading', { name: /You can’t book until/ })).toBeVisible();
  await shot(page, 'rules-paused');

  const context = await browser.newContext();
  const admin = await context.newPage();
  await signInAs(admin, 'admin');
  await admin.goto('/admin/problems');
  await expect(admin.getByRole('heading', { name: 'Paused accounts' })).toBeVisible();
  await shot(admin, 'rules-admin');
  await admin.getByRole('button', { name: 'End pause' }).click();
  await expect(admin.getByRole('heading', { name: 'Paused accounts' })).toHaveCount(0);
  await context.close();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Get a mechanic' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /You can’t book until/ })).toHaveCount(0);
  expect((await api('GET', '/job-rules/pauses', a)).data.paused).toHaveLength(0);
});
