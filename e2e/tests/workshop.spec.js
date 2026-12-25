// A visit to the mechanic's workshop with a voice note, a selfie with the camera, and a safety
// report. Chrome plays a made-up camera and microphone.
const { test, expect } = require('@playwright/test');
const { api, loginApi, signInAs, clearActiveRequest, shot, startWork } = require('./helpers');

const HERE = [33.7230, 73.0450];
const NEAR = { viewport: { width: 390, height: 844 }, permissions: ['geolocation', 'camera', 'microphone'], geolocation: { latitude: HERE[0], longitude: HERE[1] } };
test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } });

test('voice note, workshop visit, camera selfie and a safety report', async ({ browser }) => {
  test.setTimeout(150_000);
  await clearActiveRequest();
  const [m, a] = [(await loginApi('mechanic')).token, (await loginApi('admin')).token];
  await api('PUT', '/mechanics/profile', m, { workshop: { address: 'Shop 4, G-9 Markaz', coordinates: [33.7100, 73.0400] } });
  const theirs = await browser.newContext(NEAR);
  const mine = await browser.newContext(NEAR);
  const [customer, mechanic] = [await theirs.newPage(), await mine.newPage()];
  for (const p of [customer, mechanic]) p.on('dialog', (d) => d.accept());
  await signInAs(customer, 'customer');
  await signInAs(mechanic, 'mechanic');

  await mechanic.goto('/mechanic/profile');
  await mechanic.getByRole('button', { name: /^Take (my|a new) selfie$/ }).click();
  await expect.poll(() => mechanic.locator('.selfie video').evaluate((v) => v.videoWidth)).toBeGreaterThan(0);
  await shot(mechanic, 'work-1-camera');
  await mechanic.getByRole('button', { name: 'Take the photo' }).click();
  await expect(mechanic.getByText('We’re checking your selfie')).toBeVisible();

  await customer.goto('/request-service');
  await customer.getByRole('button', { name: 'Brakes' }).click();
  await customer.getByText('At a workshop', { exact: true }).click();
  await customer.getByPlaceholder('Model, e.g. Mehran').fill('Mehran');
  await customer.getByPlaceholder('Year').fill('2015');
  await customer.getByRole('button', { name: 'Record a voice note' }).click();
  await customer.waitForTimeout(2000);
  await customer.getByRole('button', { name: 'Finish' }).click();
  await expect(customer.locator('.voice-note audio')).toHaveCount(1);
  await expect(customer.locator('.range')).toBeVisible();
  await customer.locator('.book__cta').click();
  await expect(customer.getByRole('heading', { name: 'Finding mechanics' })).toBeVisible();

  await mechanic.goto('/mechanic/jobs');
  const card = mechanic.locator('main .req').first();
  await expect(card).toContainText('The customer comes to your workshop');
  await expect(card.locator('audio')).toHaveCount(1);
  await expect(card.getByLabel('I can be there in')).toHaveCount(0);
  await card.getByRole('button', { name: /^Accept for PKR/ }).click();
  const offer = customer.locator('.offer').first();
  await expect(offer).toContainText('Shop 4, G-9 Markaz');
  await offer.scrollIntoViewIfNeeded();
  await shot(customer, 'work-2-offer');
  await offer.getByRole('button', { name: /^Accept/ }).click();
  await expect(customer.getByRole('heading', { name: 'Drive to Zain’s workshop' })).toBeVisible();
  await expect(customer.getByRole('link', { name: 'Directions to the workshop' })).toHaveAttribute('href', /destination=33\.71,73\.04/);
  await shot(customer, 'work-3-track');
  await expect(mechanic.getByRole('heading', { name: 'The customer is coming to you' })).toBeVisible();
  await expect(mechanic.getByRole('button', { name: 'Start driving to the customer' })).toHaveCount(0);
  await shot(mechanic, 'work-4-job');
  await mechanic.getByRole('button', { name: 'The customer is here' }).click();
  await startWork(customer, mechanic);

  // A safety report puts both accounts on hold until the admin decides.
  await mechanic.getByRole('button', { name: 'Mark job done' }).click();
  await mechanic.getByRole('button', { name: 'Report a problem' }).click();
  await mechanic.getByText('I felt unsafe').click();
  await mechanic.locator('.report__details textarea').fill('The customer shouted and threatened me.');
  await shot(mechanic, 'work-5-report');
  await mechanic.getByRole('button', { name: 'Send report' }).click();
  await expect.poll(async () => (await api('GET', '/job-rules/pauses', a)).data.paused.length).toBe(2);
  await mechanic.goto('/mechanic/jobs');
  await expect(mechanic.getByRole('heading', { name: 'Your account is on hold' })).toBeVisible();
  await shot(mechanic, 'work-6-hold');
  const report = (await api('GET', '/disputes?status=open', a)).data.disputes.find((d) => d.froze);
  await api('PUT', `/disputes/${report._id}/resolve`, a, { status: 'rejected', resolution: 'We spoke to both of them.' });
  expect((await api('GET', '/job-rules/pauses', a)).data.paused).toHaveLength(0);
  await api('PUT', '/mechanics/profile', m, { workshop: { address: '', coordinates: null } });
  await api('PUT', '/mechanics/availability', m, { isAvailable: true });
  await theirs.close();
  await mine.close();
});
