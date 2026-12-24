const { test, expect } = require('@playwright/test');
const { api, loginApi, signInAs } = require('./helpers');

const noOverflow = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('shop adds contact details and an account, a customer pays by transfer, and the shop confirms it', async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  await signInAs(admin, 'admin');
  await admin.goto('/admin/settings');
  const contact = admin.locator('.adm-safety', { hasText: 'Contact details' });
  await contact.getByLabel('Phone number').fill('0300 1234567');
  await contact.getByRole('button', { name: 'Save contact details' }).click();
  await expect(admin.getByText('Contact details saved')).toBeVisible();
  const accounts = admin.locator('.adm-safety', { hasText: 'Payment by transfer' });
  await accounts.getByRole('button', { name: 'Add an account' }).click();
  await accounts.getByLabel('Bank or wallet').fill('JazzCash');
  await accounts.getByLabel('Name on the account').fill('Test Shop');
  await accounts.getByLabel('Account number').fill('0300 0000000');
  await accounts.getByRole('button', { name: 'Save accounts' }).click();
  await expect(admin.getByText('Accounts saved')).toBeVisible();

  const page = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  await signInAs(page, 'customer');
  await page.goto('/contact');
  await expect(page.locator('.contact-lines a[href="tel:+923001234567"]')).toBeVisible();
  await page.goto('/spare-parts');
  await page.locator('a[href^="/spare-parts/"]').first().click();
  await page.getByRole('button', { name: /Add to cart/ }).click();
  await page.goto('/checkout');
  await page.getByLabel('Full name').fill('E2E Transfer');
  await page.getByLabel('Address').fill('House 1, Street 2, F-8');
  await page.getByLabel('City').fill('Islamabad');
  await page.locator('select').first().selectOption('Islamabad Capital Territory');
  await page.getByLabel('Mobile number').fill('03001234567');
  await page.getByRole('radio', { name: /Bank or wallet transfer/ }).click();
  await page.getByRole('button', { name: 'Place order' }).click();
  const panel = page.locator('.transfer').first();
  await expect(panel.getByText('0300 0000000')).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath('transfer-phone.png') });
  await panel.getByLabel('Transaction ID').fill('TX-E2E-1');
  await panel.getByRole('button', { name: 'I’ve sent it' }).click();
  await expect(page.getByText(/We’re checking that your transfer \(ID TX-E2E-1\)/)).toBeVisible();

  await admin.goto('/admin/orders');
  const card = admin.locator('.adm-order', { hasText: 'TX-E2E-1' });
  await admin.screenshot({ path: test.info().outputPath('orders.png') });
  await card.getByRole('button', { name: 'Money arrived' }).click();
  await expect(admin.getByText('Payment confirmed')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Paid by transfer').first()).toBeVisible();

  const { token } = await loginApi('admin');
  await api('PUT', '/admin/settings', token, { supportPhone: '', transferAccounts: [] });
});

test('waiting emails show the address to approve', async ({ page }) => {
  await signInAs(page, 'admin');
  await page.route('**/api/errors?*', (r) => r.fulfill({ json: { errors: [], open: 0, emails: { waiting: 2, blockedAddress: '203.0.113.9' } } }));
  await page.route('**/api/errors/emails/retry', (r) => r.fulfill({ json: { sent: 2, waiting: 0 } }));
  await page.goto('/admin/errors');
  await expect(page.getByRole('heading', { name: '2 emails are waiting to go out' })).toBeVisible();
  await expect(page.getByText('203.0.113.9')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('emails.png') });
  await page.getByRole('button', { name: 'Send them now' }).click();
  await expect(page.getByText('2 emails sent')).toBeVisible();
  await expect(page.locator('.adm-waiting')).toHaveCount(0);
});

for (const [build, shown] of [[41, true], [42, false]]) {
  test(`the app ${shown ? 'offers' : 'doesn’t offer'} an update on build ${build}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript((b) => {
      localStorage.setItem('cookie_consent', 'true');
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { App: { addListener() {}, getInfo: async () => ({ build: String(b) }) } } };
    }, build);
    await page.route('**/api/app/latest', (r) => r.fulfill({ json: { android: { build: 42, url: 'https://example.com/app.apk' } } }));
    const asked = page.waitForResponse('**/api/app/latest');
    await page.goto('/');
    await asked;
    const banner = page.locator('.app-update');
    await expect(banner).toHaveCount(shown ? 1 : 0);
    if (!shown) return;
    await expect(banner.getByRole('link', { name: 'Update' })).toHaveAttribute('href', 'https://example.com/app.apk');
    await page.screenshot({ path: test.info().outputPath('update.png') });
    await banner.getByRole('button', { name: 'Not now' }).click();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(banner).toHaveCount(0);
  });
}
