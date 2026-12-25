const { test, expect } = require('@playwright/test');
const { signInAs } = require('./helpers');

// The smallest valid PNG, standing in for a photo of a document.
const PHOTO = { name: 'document.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') };

test('someone applies to be a mechanic and only gets in once an admin approves', async ({ page, browser }) => {
  const stamp = String(Date.now());
  const name = `Applicant ${stamp.slice(-5)}`;
  await page.goto('/become-a-mechanic');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page.getByRole('button', { name: 'Mechanic', exact: true })).toHaveCount(0); // nobody is asked which they are
  await page.getByLabel('Full name').fill(name);
  await page.locator('input[name="email"]').fill(`apply${stamp}@example.com`);
  await page.locator('input[name="password"]').fill('e2e-pass-123');
  await page.locator('input[name="phone"]').fill(`0301${stamp.slice(-7)}`);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('button', { name: 'Text me a code' }).click();
  await page.locator('#phone-code').fill((await page.locator('.phone-verify__dev strong').innerText()).trim());
  await expect(page).toHaveURL(/\/become-a-mechanic$/);

  // Not a mechanic: the portal sends them away.
  await page.goto('/mechanic/jobs');
  await expect(page).not.toHaveURL(/\/mechanic\//);

  // Admins can see they started, and what's missing.
  const context = await browser.newContext();
  const admin = await context.newPage();
  await signInAs(admin, 'admin');
  await admin.goto('/admin/mechanics');
  const card = admin.locator('.adm-mech', { hasText: name });
  await admin.getByRole('button', { name: 'Not finished' }).click();
  await expect(card).toContainText('Photo of the licence');
  await expect(card.getByRole('link', { name: 'Remind on WhatsApp' })).toHaveAttribute('href', new RegExp(`^https://wa\\.me/92301${stamp.slice(-7)}\\?text=`));

  await page.goto('/become-a-mechanic');
  await page.getByLabel('CNIC number').fill(`611${stamp.slice(-10)}`);
  await page.getByLabel('Licence number').fill(`E2E-${stamp.slice(-8)}`);
  await page.getByLabel('Years of experience').fill('5');
  await page.getByLabel(/Lowest price/).fill('900');
  await page.getByRole('button', { name: 'Brakes' }).click();
  await page.getByLabel('Describe a repair').fill('Replaced the brake pads on a 2015 Corolla');
  await page.getByRole('button', { name: 'Save details' }).click();
  const send = page.getByRole('button', { name: 'Send application' });
  await expect(send).toBeDisabled();
  for (const i of [0, 1, 2, 3]) {
    await page.locator('.id-docs input[type="file"]').nth(i).setInputFiles(PHOTO);
    await expect(page.locator('.id-docs li').nth(i)).toContainText('Waiting for review');
  }
  await expect(send).toBeDisabled(); // the selfie is still missing
  await page.getByRole('button', { name: 'Take my selfie' }).click();
  await page.getByLabel('Selfie', { exact: true }).setInputFiles(PHOTO);
  await expect(page.getByText('We’re checking your selfie')).toBeVisible();
  await send.click();
  await expect(page.getByRole('heading', { name: 'We’re checking your application' })).toBeVisible();

  await admin.getByRole('button', { name: 'Waiting', exact: true }).click();
  await card.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(admin.getByText(/Approve these documents first/)).toBeVisible();
  await expect(card).toContainText('Replaced the brake pads');
  for (const doc of ['CNIC (front)', 'CNIC (back)', 'Driving or trade licence', 'Work demo']) {
    await card.getByRole('button', { name: `Approve ${doc}` }).click();
    await expect(card.getByRole('button', { name: `Approve ${doc}` })).toHaveCount(0);
  }
  await card.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(admin.getByText(/Compare their selfie with the CNIC/)).toBeVisible();
  await card.getByRole('button', { name: 'Same person' }).click();
  await expect(card.getByRole('button', { name: 'Same person' })).toHaveCount(0);
  await card.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(card).toHaveCount(0);

  await page.reload();
  await expect(page).toHaveURL(/\/mechanic\/dashboard/);

  // Mechanics use the same login form as everyone else.
  const fresh = await browser.newContext();
  const again = await fresh.newPage();
  await again.goto('/auth');
  await expect(again.getByText('Log in as')).toHaveCount(0);
  await again.locator('input[name="email"]').fill(`apply${stamp}@example.com`);
  await again.locator('input[name="password"]').fill('e2e-pass-123');
  await again.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(again).toHaveURL(/\/mechanic\/dashboard/);
  await fresh.close();

  // Removing them takes the access away again.
  await admin.getByRole('button', { name: 'Approved', exact: true }).click();
  await card.getByRole('button', { name: 'Remove', exact: true }).click();
  await card.getByRole('textbox').fill('Licence has expired');
  await card.getByRole('button', { name: 'Remove mechanic' }).click();
  await expect(card).toHaveCount(0);

  // Moving between lists that have people in them.
  await admin.getByRole('button', { name: 'Rejected', exact: true }).click();
  await expect(card).toBeVisible();
  await admin.getByRole('button', { name: 'Not finished' }).click();
  await expect(card).toHaveCount(0);
  await expect(admin.getByRole('heading', { name: 'Mechanics', exact: true })).toBeVisible();
  await admin.getByRole('button', { name: 'Rejected', exact: true }).click();
  await expect(card).toBeVisible();
  await context.close();
  await page.reload();
  await expect(page).not.toHaveURL(/\/mechanic\//);
});
