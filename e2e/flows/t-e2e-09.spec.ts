import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';

// Valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function parseINR(text: string): number {
  const cleaned = text.replace(/[^\d-]/g, '');
  return Number(cleaned || '0');
}

test('T-E2E-09: petrol expense with bill photo and salary advance both raise dashboard expenses', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal');

  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  const expCard = page
    .locator('#main-content div.rounded-md')
    .filter({
      has: page.getByText('Expenses', { exact: true }),
    })
    .first();
  await expect(expCard.getByText(/₹/)).toBeVisible();
  const initialExpenses = parseINR(await expCard.getByText(/₹/).first().innerText());

  // Add ₹1,200 petrol expense with bill photo
  await goInApp(page, '/b/pulikkal/money?tab=petrol&new=1');
  const txnDialog = page.getByRole('dialog');
  await expect(txnDialog).toBeVisible();
  await txnDialog.getByLabel(/Amount/i).fill('1200');
  await txnDialog.getByLabel(/Vehicle number/i).fill('KL10AB9999');
  await txnDialog.getByLabel(/Litres/i).fill('12');
  await txnDialog.getByLabel(/Odometer/i).fill('15000');

  await txnDialog.locator('input[type="file"]').setInputFiles({
    name: 'petrol-bill.png',
    mimeType: 'image/png',
    buffer: TINY_PNG,
  });
  await expect(txnDialog.getByText(/petrol-bill\.png/i)).toBeVisible();

  await txnDialog.getByRole('button', { name: 'Save' }).click();
  await expect(txnDialog).toBeHidden();

  // Pay ₹5,000 salary advance to Arun
  await goInApp(page, '/b/pulikkal/staff');
  await expect(page.getByText('Arun').first()).toBeVisible();
  await page.getByRole('button', { name: 'Pay' }).first().click();

  const payDialog = page.getByRole('dialog');
  await expect(payDialog).toBeVisible();
  await payDialog.getByRole('radio', { name: 'Advance' }).click();
  await payDialog.getByLabel(/Amount/i).fill('5000');
  await payDialog.getByRole('button', { name: 'Save payment' }).click();
  await expect(payDialog).toBeHidden();

  // Return to dashboard and confirm expenses increased by 6,200
  await goInApp(page, '/b/pulikkal');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  const afterExpCard = page
    .locator('#main-content div.rounded-md')
    .filter({
      has: page.getByText('Expenses', { exact: true }),
    })
    .first();
  await expect(async () => {
    const afterExpenses = parseINR(await afterExpCard.getByText(/₹/).first().innerText());
    expect(afterExpenses).toBe(initialExpenses + 6200);
  }).toPass({ timeout: 5000 });

  expect(errors).toEqual([]);
});
