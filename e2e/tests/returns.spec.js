const { test, expect } = require('@playwright/test');
const { api, loginApi, signInAs, shot } = require('./helpers');

const noOverflow = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

const deliveredOrder = async (quantity) => {
  const customer = await loginApi('customer');
  const admin = await loginApi('admin');
  const part = (await api('GET', '/spare-parts?limit=50')).data.spareParts.find((p) => p.stock > 5);
  const { data } = await api('POST', '/orders', customer.token, {
    items: [{ part: part._id, quantity }],
    shippingAddress: { fullName: 'E2E Return', phone: '03001234567', addressLine1: 'House 1, F-8', city: 'Islamabad', province: 'Islamabad Capital Territory' },
  });
  for (const status of ['processing', 'shipped', 'delivered']) expect((await api('PUT', `/admin/orders/${data.order._id}/status`, admin.token, { status })).status).toBe(200);
  return { order: data.order, part };
};
const stockOf = async (id) => (await api('GET', `/spare-parts/${id}?t=${Date.now()}`)).data.sparePart.stock;

test('a customer returns a part, the shop accepts it and refunds the money as credit', async ({ browser }) => {
  const { order, part } = await deliveredOrder(2);
  const before = await stockOf(part._id);
  const ref = order._id.slice(-6).toUpperCase();
  const page = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  await signInAs(page, 'customer');
  await page.goto('/history?tab=orders');
  const card = page.locator('.hist-list > li', { hasText: ref });
  await card.getByRole('button', { name: 'Return parts' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: 'Send return' }).click();
  await expect(form.getByRole('alert')).toHaveText('Confirm that the parts were not installed');
  await form.getByLabel(/not installed and are in the same condition/).check();
  await shot(page, 'return-form');
  await noOverflow(page);
  await form.getByRole('button', { name: 'Send return' }).click();
  await expect(card.getByText('We’re checking your return.')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Return parts' })).toHaveCount(0);

  const admin = await (await browser.newContext()).newPage();
  await signInAs(admin, 'admin');
  await admin.goto('/admin/returns');
  const item = admin.locator('.adm-card', { hasText: ref });
  await item.getByRole('button', { name: 'Accept' }).click();
  await item.getByLabel(/How should they send the parts back/).fill('Send it to Shop 5, F-8 Markaz.');
  await item.getByRole('button', { name: 'Accept return' }).click();
  await page.reload();
  await expect(card.getByText('Send it to Shop 5, F-8 Markaz.')).toBeVisible();
  await shot(page, 'return-accepted');

  await item.getByRole('button', { name: 'The parts arrived' }).click();
  await shot(admin, 'return-refund');
  await item.getByRole('button', { name: /^Refund PKR/ }).click();
  await expect(admin.getByText(/^Refunded\. Added as MechaSpare credit/)).toBeVisible();
  await expect(item).toHaveCount(0);
  await admin.getByRole('button', { name: 'Finished' }).click();
  await expect(item.getByText(/Parts are back in stock/)).toBeVisible();
  await page.reload();
  await expect(card.getByText(/^Refunded PKR .* as MechaSpare credit\.$/)).toBeVisible();
  await expect(card.getByRole('button', { name: 'Return parts' })).toBeVisible(); // the second one can still go back
  expect(await stockOf(part._id)).toBe(before + 1);
});

test('a refused return shows the reason, and another can be cancelled, in Urdu too', async ({ page }) => {
  const { order } = await deliveredOrder(1);
  const { token } = await loginApi('customer');
  const admin = await loginApi('admin');
  const ask = () => api('POST', '/returns', token, { order: order._id, items: [{ part: order.items[0].part, quantity: 1 }], reason: 'wrong_part' });
  const first = (await ask()).data.return;
  await api('PUT', `/returns/${first._id}/decide`, admin.token, { accept: false, message: 'This is the part you ordered' });
  expect((await ask()).status).toBe(201);
  await signInAs(page, 'customer');
  await page.goto('/history?tab=orders');
  const card = page.locator('.hist-list > li', { hasText: order._id.slice(-6).toUpperCase() });
  await expect(card.getByText('This is the part you ordered')).toBeVisible();
  page.on('dialog', (d) => d.accept());
  await card.getByRole('button', { name: 'Cancel return' }).click();
  await expect(page.getByText('Return cancelled')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Return parts' })).toBeVisible();
  await page.getByRole('button', { name: /Urdu/ }).first().click();
  await card.getByRole('button', { name: 'پارٹس واپس کریں' }).click();
  await expect(page.getByRole('dialog').getByText('آپ کیا واپس بھیج رہے ہیں؟')).toBeVisible();
});
