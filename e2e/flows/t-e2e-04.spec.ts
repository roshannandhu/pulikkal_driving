import { expect, test } from '@playwright/test';
import { watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-04: record then cancel payment with reason, struck through and balance restored', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students/2');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const initialBalanceText = await page
    .getByText(/₹[\d,]+/)
    .first()
    .textContent();

  await page.getByRole('button', { name: 'Record payment' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Amount/i).fill('1000');
  await dialog.getByRole('button', { name: 'Save payment' }).click();
  const receiptText = await dialog.getByText(/PLK-R-\d+/).textContent();
  await dialog.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('tab', { name: 'Payments' }).click();
  await expect(page.getByText(receiptText!.trim()).first()).toBeVisible();

  // Click Cancel on the newly recorded receipt row/card
  const cancelBtn = page.getByRole('button', { name: 'Cancel' }).first();
  await cancelBtn.click();

  const cancelDialog = page.getByRole('dialog');
  await expect(cancelDialog).toBeVisible();
  await cancelDialog.getByLabel(/Reason/i).fill('Duplicate cash entry');
  await cancelDialog.getByRole('button', { name: /Cancel payment/i }).click();

  await expect(page.getByText('Cancelled').first()).toBeVisible();
  await expect(page.locator('.line-through').first()).toBeVisible();
  if (initialBalanceText) {
    await expect(page.getByText(initialBalanceText.trim()).first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});
