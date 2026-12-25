const { test, expect } = require('@playwright/test');
const { api, mailTo, shot } = require('./helpers');

const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('log in with an emailed code, no password', async ({ page }) => {
  const email = 'otp' + Date.now() + '@example.com';
  expect((await api('POST', '/auth/register', null, { name: 'Code Person', email, password: 'my-password', phone: '03001234567' })).status).toBe(201);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/auth?redirect=/garage');
  await page.locator('input[name="email"]').fill(email);
  await shot(page, 'otp-1');
  await page.getByRole('button', { name: 'Email me a code instead' }).click();
  // The email was already typed, so one press is enough.
  await expect(page.getByRole('button', { name: /Send again in/ })).toBeVisible();
  const { code } = await mailTo(email, /login code/);
  await page.getByLabel('6-digit code').fill(code === '111111' ? '222222' : '111111');
  await page.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toContainText('That code is wrong');
  await page.getByLabel('6-digit code').fill(code);
  await fits(page);
  await shot(page, 'otp-2');
  await page.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/garage$/); // where they were going
  await page.reload();
  await expect(page).toHaveURL(/\/garage$/);
});

test('the code login page in Urdu', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mechaspare-language', JSON.stringify({ state: { lang: 'ur' }, version: 0 })));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/auth');
  await page.getByRole('button', { name: 'مجھے ای میل پر کوڈ بھیجیں' }).click();
  await page.locator('input[name="email"]').fill('user@example.com');
  await page.getByRole('button', { name: 'کوڈ بھیجیں' }).click();
  await expect(page.locator('input[name="emailCode"]')).toBeVisible();
  await fits(page);
  await shot(page, 'otp-ur');
});

test('nothing covers the sign-in buttons on a small phone', async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem('cookie_consent')); // a first visit
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Privacy' })).toBeVisible();
  await page.goto('/auth');
  await expect(page.getByRole('button', { name: 'Email me a code instead' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Privacy' })).toHaveCount(0);
});
