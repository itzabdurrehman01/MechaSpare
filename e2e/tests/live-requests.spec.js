// A request reaches the mechanic the moment it is sent, both sides bargain, and the
// map leads the mechanic to the customer.
const { test, expect } = require('@playwright/test');
const { signInAs, clearActiveRequest, shot } = require('./helpers');

const START = { latitude: 33.7230, longitude: 73.0450 };
const PHONE = { width: 390, height: 844 };

test('live request, prices both ways, then directions by GPS', async ({ browser }) => {
  test.setTimeout(120_000);
  await clearActiveRequest();
  const mine = await browser.newContext({ permissions: ['geolocation'], geolocation: START, viewport: PHONE });
  const theirs = await browser.newContext({ viewport: PHONE });
  const mechanic = await mine.newPage();
  const customer = await theirs.newPage();
  for (const p of [customer, mechanic]) p.on('dialog', (d) => d.accept());
  await signInAs(customer, 'customer');
  await signInAs(mechanic, 'mechanic');

  // A route known in advance: north along one road, then right to the customer.
  let asked = 0;
  await mechanic.route('**/locations/route?**', (route) => {
    asked += 1;
    const url = new URL(route.request().url());
    const [lat, lng] = url.searchParams.get('from').split(',').map(Number);
    const to = url.searchParams.get('to').split(',').map(Number);
    const corner = [lat + 0.009, lng]; // 1 km up the road
    route.fulfill({ json: { distanceKm: 2, durationMin: 6, path: [[lat, lng], corner, to], turns: [{ kind: 'right', road: 'Jinnah Avenue', at: 1000 }, { kind: 'arrive', road: '', at: 2000 }] } });
  });

  // The mechanic is on another page, not on the list.
  await mechanic.goto('/mechanic/earnings');
  await expect(mechanic.getByRole('button', { name: 'Online' })).toBeVisible();
  await mechanic.waitForTimeout(1500); // the live connection opens

  await customer.goto('/request-service');
  await customer.getByRole('button', { name: 'Flat tyre' }).click();
  await customer.getByPlaceholder('Model, e.g. Mehran').fill('Mehran');
  await customer.getByPlaceholder('Year').fill('2015');
  const [created] = await Promise.all([
    customer.waitForResponse((r) => r.url().endsWith('/services/request') && r.request().method() === 'POST'),
    customer.getByRole('button', { name: /Find a mechanic for PKR/ }).click(),
  ]);
  expect(created.status(), await created.text()).toBe(201);
  const popup = mechanic.getByRole('alertdialog');
  await expect(popup).toBeVisible({ timeout: 3000 }); // well before any 15 second check
  await shot(mechanic, 'live-1-new-request');

  // The mechanic asks for more, the customer answers with a price in between.
  await popup.locator('.req__counter > button').last().click();
  await expect(popup).toBeHidden();
  await customer.getByRole('button', { name: /another price/ }).click();
  await shot(customer, 'live-2-customer-counter');
  await customer.locator('.counter__row button').nth(1).click();
  await expect(customer.getByText(/^You offered .* Waiting for the answer/)).toBeVisible();
  await expect(popup.getByText(/The customer offers you PKR/)).toBeVisible({ timeout: 3000 });
  await shot(mechanic, 'live-3-mechanic-answer');

  // Taking it books the job on both sides, and the directions open by themselves.
  await popup.getByRole('button', { name: /^Take it for PKR/ }).click();
  await expect(mechanic).toHaveURL(/\/mechanic\/job\//);
  await expect(customer).toHaveURL(/\/track\//, { timeout: 4000 });
  const turn = mechanic.locator('.navmap__turn');
  await expect(turn).toContainText('Turn right onto Jinnah Avenue');
  await mechanic.getByRole('button', { name: 'Start driving to the customer' }).click();
  await expect(mechanic.getByRole('button', { name: "I've arrived" })).toBeVisible();

  // Driving up the road: the distance counts down and the map follows.
  const before = asked;
  await mine.setGeolocation({ latitude: START.latitude + 0.006, longitude: START.longitude });
  await expect(turn).toContainText(/^3\d0 m/);
  await mechanic.waitForTimeout(1500);
  const arrow = await mechanic.locator('.mk-driver').boundingBox();
  const map = await mechanic.locator('.navmap').boundingBox();
  expect(arrow.x + arrow.width / 2 - map.x).toBeGreaterThan(map.width * 0.4);
  expect(arrow.x + arrow.width / 2 - map.x).toBeLessThan(map.width * 0.6);
  expect(asked).toBe(before); // still on the route, so no new one was asked for
  await shot(mechanic, 'live-4-directions');

  // Looking around stops following, one press brings it back.
  await mechanic.getByRole('button', { name: 'Show the whole way' }).click();
  await mechanic.getByRole('button', { name: 'Follow me' }).click();
  await expect(mechanic.getByRole('button', { name: 'Follow me' })).toBeHidden();

  // A wrong turn: a new way is found from where the mechanic is now.
  await mine.setGeolocation({ latitude: START.latitude + 0.006, longitude: START.longitude - 0.004 });
  await expect.poll(() => asked, { timeout: 15_000 }).toBeGreaterThan(before);
  await expect(turn).toContainText('Turn right onto Jinnah Avenue');

  // At the customer.
  const id = mechanic.url().split('/').pop();
  const spot = await mechanic.evaluate(async (job) => {
    const base = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/api/')).split('/api/')[0];
    const res = await fetch(`${base}/api/services/${job}/status`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
    return (await res.json()).serviceRequest.location.coordinates;
  }, id);
  await mine.setGeolocation({ latitude: spot[0], longitude: spot[1] });
  await expect(turn).toContainText('You’re at the customer’s place', { timeout: 15_000 });
  await mechanic.getByRole('button', { name: "I've arrived" }).click();
  await expect(mechanic.getByRole('heading', { name: 'You’ve arrived' })).toBeVisible();
  await clearActiveRequest();
  await mine.close();
  await theirs.close();
});
