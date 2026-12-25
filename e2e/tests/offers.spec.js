// The inDrive-style rules on screen: who looked, offers that run out, skipping, booking
// by itself, saved chat, why someone cancels, and sending the request out again.
const { test, expect } = require('@playwright/test');
const { api, loginApi, signInAs, clearActiveRequest, shot } = require('./helpers');

const HERE = [33.723, 73.045];
const PHONE = { width: 390, height: 844 };
const ask = async (token, more = {}) => {
  const { data } = await api('POST', '/services/request', token, {
    serviceType: 'repair', problem: 'other', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Something needs fixing',
    location: { coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 2000 }, ...more,
  });
  return data.serviceRequest._id;
};

test('offers, skipping, booking by itself, chat and sending again', async ({ browser }) => {
  test.setTimeout(120_000);
  await clearActiveRequest();
  const token = (await loginApi('customer')).token;
  const theirs = await browser.newContext({ viewport: PHONE });
  const mine = await browser.newContext({ viewport: PHONE, permissions: ['geolocation'], geolocation: { latitude: HERE[0], longitude: HERE[1] } });
  const [customer, mechanic] = [await theirs.newPage(), await mine.newPage()];
  await signInAs(customer, 'customer');
  await signInAs(mechanic, 'mechanic');

  const id = await ask(token);
  await customer.goto('/request-service');
  await mechanic.goto('/mechanic/jobs');
  await expect(customer.getByText('1 mechanic has looked at your request')).toBeVisible();

  // An offer shows how long it counts, on both sides, and can be taken back.
  await mechanic.locator('.req__counter > button').first().click();
  await expect(mechanic.getByRole('timer')).toHaveText(/ ?0:[0-3]\d$/);
  await expect(customer.locator('.offer').getByRole('timer')).toHaveText(/ ?0:[0-3]\d$/);
  await shot(customer, 'offers-1-customer');
  await shot(mechanic, 'offers-2-mechanic');
  await mechanic.getByRole('button', { name: 'Take back my offer' }).click();
  await expect(customer.locator('.offer')).toHaveCount(0);
  await expect(mechanic.locator('.req')).toHaveCount(0);
  await mechanic.reload();
  await expect(mechanic.getByText('No requests right now')).toBeVisible();
  await api('PUT', `/services/${id}/cancel`, token, {});

  // The first to accept the customer's price is booked straight away.
  await ask(token, { autoAccept: true });
  await customer.goto('/request-service');
  await expect(customer.getByRole('checkbox', { name: /Book the first mechanic/ })).toBeChecked();
  await expect(mechanic.getByText('The first to accept this price gets the job straight away.')).toBeVisible();
  await shot(mechanic, 'offers-3-first-gets-it');
  await mechanic.getByRole('button', { name: /^Accept for PKR/ }).click();
  await expect(mechanic).toHaveURL(/\/mechanic\/job\//);
  await expect(customer).toHaveURL(/\/track\//);

  // A message sent while the other side isn't looking is still there later.
  await mechanic.goto('/mechanic/earnings');
  await customer.getByRole('button', { name: /^Chat with/ }).click();
  await customer.getByRole('button', { name: "I'm next to the car" }).click();
  await expect(customer.locator('.job-chat__msg')).toHaveText(/I'm next to the car/);
  await mechanic.goto(customer.url().replace('/track/', '/mechanic/job/'));
  await expect(mechanic.locator('.trip-icon-btn__badge')).toHaveText('1');
  await mechanic.getByRole('button', { name: /^Chat with/ }).click();
  await expect(mechanic.getByText("I'm next to the car")).toBeVisible();
  await mechanic.getByRole('button', { name: 'Close chat' }).click();
  await expect(mechanic.locator('.trip-icon-btn__badge')).toHaveCount(0);

  // The mechanic pulls out and says why; the customer sends the same request again.
  await mechanic.getByRole('button', { name: 'Cancel job' }).click();
  const why = mechanic.getByRole('dialog', { name: 'Why are you cancelling?' });
  await why.getByText('My vehicle broke down').click();
  await shot(mechanic, 'offers-4-why');
  await why.getByRole('button', { name: 'Yes, cancel' }).click();
  const again = customer.getByRole('button', { name: /^Find another mechanic for PKR/ });
  await expect(again).toBeVisible();
  await customer.getByRole('button', { name: 'Close chat' }).click();
  await shot(customer, 'offers-5-again');
  await again.click();
  await expect(customer).toHaveURL(/\/request-service/);
  await expect(customer.getByRole('heading', { name: 'Finding mechanics' })).toBeVisible();
  await clearActiveRequest();
  await mine.close();
  await theirs.close();
});
