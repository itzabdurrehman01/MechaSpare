const fs = require('fs');
const { test, expect } = require('@playwright/test');
const { MAILS } = require('../settings');
const { api, shot } = require('./helpers');

const mailTo = async (email) => {
  let mail;
  await expect.poll(() => {
    mail = fs.readFileSync(MAILS, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.to === email && /password/.test(m.subject)).pop();
    return !!mail;
  }).toBe(true);
  return { code: mail.html.match(/>(\d{6})</)[1], link: mail.html.match(/href="([^"]*reset-password[^"]*)"/)[1].replace(/&#(\d+);/g, (m, n) => String.fromCharCode(n)) };
};
const account = async (name) => {
  const email = `${name}${Date.now()}@example.com`;
  expect((await api('POST', '/auth/register', null, { name: 'Forgetful Person', email, password: 'old-password', phone: '03001234567' })).status).toBe(201);
  return email;
};
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('forgot password: the emailed code sets a new one without leaving the app', async ({ page }) => {
  const email = await account('code');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/auth');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill('not-my-password');
  await page.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await shot(page, 'forgot-1');
  await page.getByRole('button', { name: 'Forgot your password?' }).click();
  await expect(page.locator('input[name="email"]')).toHaveValue(email); // no need to type it again
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByText(/we’ve sent it a code/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Send again in \d+ s/ })).toBeDisabled();
  const { code } = await mailTo(email);
  await page.getByLabel('6-digit code').fill(code === '111111' ? '222222' : '111111');
  await page.locator('input[name="password"]').fill('new-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('alert')).toContainText('That code is wrong');
  await page.getByLabel('6-digit code').fill(code);
  await shot(page, 'forgot-2');
  await fits(page);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(page.locator('input[name="email"]')).toHaveValue(email);
  await page.locator('input[name="password"]').fill('new-password');
  await page.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('forgot password: the link in the email works once, then offers a new one', async ({ page }) => {
  const email = await account('link');
  await api('POST', '/auth/forgot-password', null, { email });
  const { link } = await mailTo(email);
  const change = async (password) => {
    await page.goto(link);
    await page.getByLabel('New password').fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', { name: 'Update password' }).click();
  };
  await change('new-password');
  await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible();
  expect((await api('POST', '/auth/login', null, { email, password: 'new-password' })).status).toBe(200);
  await change('third-password');
  await expect(page.getByRole('alert')).toContainText('already used');
  await page.getByRole('link', { name: 'Request a new one' }).click();
  await expect(page.getByRole('button', { name: 'Send code' })).toBeVisible();
});

test('admins can reset from their own sign-in page', async ({ page }) => {
  await page.goto('/admin/login');
  await page.getByRole('button', { name: 'Forgot your password?' }).click();
  await page.locator('input[name="email"]').fill('admin@example.com');
  await page.getByRole('button', { name: 'Send code' }).click();
  await mailTo('admin@example.com'); // the demo password is left as it is
  await shot(page, 'forgot-admin');
  await page.getByRole('button', { name: 'Back to login' }).click();
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible();
});

test('changing the password in Settings keeps you signed in', async ({ page }) => {
  const email = await account('settings');
  await page.goto('/auth');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill('old-password');
  await page.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.waitForTimeout(1100); // sign-ins are timed to the second
  await page.goto('/settings');
  await page.getByRole('button', { name: /password/i }).first().click();
  await page.locator('#p-cur').fill('old-password');
  for (const box of await page.locator('input[autocomplete="new-password"]').all()) await box.fill('new-password');
  await page.locator('form').filter({ has: page.locator('#p-cur') }).getByRole('button').last().click();
  await expect(page.getByText('Password changed', { exact: true })).toBeVisible();
  await page.goto('/garage');
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/\/garage$/);
});
