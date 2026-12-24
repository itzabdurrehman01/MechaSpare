// A call on a network that blocks direct connections must end by itself and offer the chat.
const { test, expect } = require('@playwright/test');
const { api, loginApi, signInAs, clearActiveRequest } = require('./helpers');

test('a call that can’t connect offers a message instead', async ({ browser }) => {
  test.setTimeout(120_000);
  await clearActiveRequest();
  const customerToken = (await loginApi('customer')).token;
  const mechanicToken = (await loginApi('mechanic')).token;
  const created = await api('POST', '/services/request', customerToken, {
    serviceType: 'emergency', issue: 'Flat tyre on the front left', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 },
    location: { coordinates: [33.7215, 73.0433], address: 'F-8, Islamabad' }, pricing: { customerOffer: 1500 }, customerOffer: 1500,
  });
  expect(created.status, JSON.stringify(created.data)).toBe(201);
  const id = created.data.serviceRequest._id;
  expect((await api('POST', `/mechanics/jobs/${id}/bid`, mechanicToken, { amount: 1500 })).status).toBeLessThan(300);
  const offers = (await api('GET', `/services/${id}/offers`, customerToken)).data;
  const offer = (offers.offers || offers)[0];
  const accepted = await api('POST', `/services/${id}/offers/${offer._id || offer.id}/accept`, customerToken);
  expect(accepted.status, JSON.stringify(accepted.data)).toBe(200);

  const open = async (role, path) => {
    const page = await (await browser.newContext({ viewport: { width: 375, height: 812 }, permissions: ['geolocation'], geolocation: { latitude: 33.723, longitude: 73.045 } })).newPage();
    await page.addInitScript(() => {
      const Real = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Real { constructor(c) { super({ ...c, iceServers: [], iceTransportPolicy: 'relay' }); } }; // no way through
      navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
    });
    await signInAs(page, role);
    await page.goto(path);
    return page;
  };
  const customer = await open('customer', `/track/${id}`);
  const mechanic = await open('mechanic', `/mechanic/job/${id}`);
  await mechanic.getByRole('button', { name: /^Chat with/ }).waitFor();
  await customer.getByRole('button', { name: /^Call .* in the app/ }).click();
  await mechanic.getByRole('button', { name: 'Answer' }).click();
  const call = customer.locator('.job-call');
  await expect(call.getByRole('button', { name: 'Call again' })).toBeVisible({ timeout: 30_000 });
  await customer.screenshot({ path: test.info().outputPath('call.png') });
  await expect(mechanic.locator('.job-call').getByRole('button', { name: 'Send a message' })).toBeVisible();
  await call.getByRole('button', { name: 'Send a message' }).click();
  await expect(call).toHaveCount(0);
  await expect(customer.getByRole('textbox', { name: /message/i })).toBeVisible();
  await clearActiveRequest();
});
