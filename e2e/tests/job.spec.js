// A whole job in two browsers: the customer asks, a mechanic does the work, the
// customer pays online, both leave ratings, and the mechanic gets paid out.
const { test, expect } = require('@playwright/test');
const { api, loginApi, signInAs, clearActiveRequest, startWork } = require('./helpers');

test('a job from request to rating and payout', async ({ browser, page: customer }) => {
  test.setTimeout(120_000);
  await clearActiveRequest();
  const context = await browser.newContext({ permissions: ['geolocation'], geolocation: { latitude: 33.7230, longitude: 73.0450 } });
  const mechanic = await context.newPage();
  for (const p of [customer, mechanic]) p.on('dialog', (d) => d.accept());
  await signInAs(customer, 'customer');
  await signInAs(mechanic, 'mechanic');

  // The customer asks for help.
  await customer.goto('/request-service');
  await customer.getByRole('button', { name: 'Flat tyre' }).click();
  await customer.getByPlaceholder('Model, e.g. Mehran').fill('Mehran');
  await customer.getByPlaceholder('Year').fill('2015');
  const [created] = await Promise.all([
    customer.waitForResponse((r) => r.url().endsWith('/services/request') && r.request().method() === 'POST'),
    customer.getByRole('button', { name: /Find a mechanic for PKR/ }).click(),
  ]);
  expect(created.status(), await created.text()).toBe(201);

  // The mechanic offers PKR 100 more; the customer accepts.
  await mechanic.goto('/mechanic/jobs');
  await mechanic.locator('.req__counter button').first().click();
  await expect(mechanic.getByText(/Waiting for the customer/)).toBeVisible();
  await customer.getByRole('button', { name: /^Accept PKR/ }).click();
  await expect(customer).toHaveURL(/\/track\//);

  // The mechanic does the work, and the customer's page follows along.
  await expect(mechanic).toHaveURL(/\/mechanic\/job\//);
  for (const step of ['Start driving to the customer', "I've arrived"]) await mechanic.getByRole('button', { name: step }).click();
  await startWork(customer, mechanic);
  await mechanic.getByRole('button', { name: 'Mark job done' }).click();
  await expect(mechanic.getByRole('heading', { name: 'Job done' })).toBeVisible();

  // The customer pays online on the test payment page, then rates.
  const { token } = await loginApi('mechanic');
  const before = (await api('GET', '/payouts/mine', token)).data.balance.available;
  await customer.getByRole('button', { name: /^Pay PKR/ }).click();
  await customer.getByRole('dialog').getByRole('button', { name: /^Pay PKR .* with/ }).click();
  await expect(customer).toHaveURL(/\/payment\/test\//);
  await customer.getByRole('button', { name: /^Pay PKR/ }).click();
  await expect(customer.getByRole('heading', { name: /PKR .* paid/ })).toBeVisible();
  await customer.getByRole('link', { name: 'Back to your job' }).click();
  await customer.getByRole('button', { name: /^Rate / }).click();
  await customer.getByRole('dialog').getByLabel('5 stars').check({ force: true });
  await customer.getByRole('button', { name: 'Submit review' }).click();
  await expect(customer.getByText('All done. You gave 5 stars.')).toBeVisible();

  // The mechanic sees the payment and rates the customer.
  await expect(mechanic.getByText(/^Paid PKR/)).toBeVisible();
  await mechanic.getByRole('radio', { name: '4 stars' }).click();
  await mechanic.getByRole('button', { name: 'Send rating' }).click();
  await expect(mechanic.getByText(/Thanks for rating/)).toBeVisible();

  // Then asks for the money.
  expect((await api('GET', '/payouts/mine', token)).data.balance.available).toBeGreaterThan(before);
  await mechanic.goto('/mechanic/payouts');
  await mechanic.getByLabel('Bank or wallet name').fill('HBL');
  await mechanic.getByLabel('Account holder name').fill('Zain Ahmed');
  await mechanic.getByLabel('Account number or IBAN').fill('01234567890123');
  await mechanic.getByRole('button', { name: 'Save bank account' }).click();
  await mechanic.getByRole('button', { name: 'Request payout' }).click();
  await expect(mechanic.getByText('Being paid', { exact: true })).toBeVisible();

  // The admin sends it and writes down the reference.
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signInAs(admin, 'admin');
  await admin.goto('/admin/payouts');
  await admin.getByRole('button', { name: 'I’ve sent the money' }).click();
  await admin.getByLabel('Reference from your bank or wallet').fill('TID 0123456');
  await admin.getByRole('button', { name: /^Mark PKR/ }).click();
  await expect(admin.getByText('Nobody is waiting for money')).toBeVisible();
  await mechanic.reload();
  await expect(mechanic.getByText(/reference TID 0123456/)).toBeVisible();
  await context.close();
  await adminContext.close();
});
