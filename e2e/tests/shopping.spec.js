const { test, expect } = require('@playwright/test');
const { signInAs } = require('./helpers');

test('buy a part and pay online on the test payment page', async ({ page }) => {
  await signInAs(page, 'customer');
  await page.goto('/spare-parts');
  await page.locator('a[href^="/spare-parts/"]').first().click();
  await page.getByRole('button', { name: /Add to cart/ }).click();
  await page.goto('/checkout');
  await page.getByLabel('Full name').fill('E2E Buyer');
  await page.getByLabel('Address').fill('House 1, Street 2, F-8');
  await page.getByLabel('City').fill('Islamabad');
  await page.locator('select').first().selectOption('Islamabad Capital Territory');
  await page.getByLabel('Mobile number').fill('03001234567');
  await page.getByRole('radio', { name: /Test payment/ }).click();
  await page.getByRole('button', { name: /^Pay PKR/ }).click();
  await expect(page).toHaveURL(/\/payment\/test\//);
  await page.getByRole('button', { name: /^Pay PKR/ }).click();
  await expect(page).toHaveURL(/\/payment\/result\//);
  await expect(page.getByRole('heading', { name: /paid/ })).toBeVisible();
});
