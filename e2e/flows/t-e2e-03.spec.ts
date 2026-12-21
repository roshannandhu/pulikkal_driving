import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-03: record payment, open receipt, and check print view hides navigation', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students/2');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Record payment' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/Amount/i).fill('1000');
  await dialog.getByRole('button', { name: 'Save payment' }).click();

  const receiptNo = (await dialog.getByText(/PLK-R-\d+/).textContent())?.trim() ?? '';
  expect(receiptNo).toMatch(/PLK-R-\d+/);

  // "Print receipt" uses target="_blank"; navigate in-app so the in-memory mock session stays intact.
  const receiptHref = await dialog
    .getByRole('link', { name: 'Print receipt' })
    .getAttribute('href');
  expect(receiptHref).toMatch(/\/b\/pulikkal\/payments\/\d+\/receipt/);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toBeHidden();
  // Wait for phone sheet history.back() cleanup before pushing the receipt route.
  await page.waitForTimeout(100);
  await goInApp(page, receiptHref!);

  await expect(page).toHaveURL(/\/b\/pulikkal\/payments\/\d+\/receipt/);
  await expect(page.locator('.print-receipt')).toBeVisible();
  await expect(page.getByText(receiptNo).first()).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('header[data-shell-chrome="true"]')).toBeHidden();
  await expect(page.getByTestId('bottom-nav')).toBeHidden();
  await expect(page.getByTestId('desktop-sidebar')).toBeHidden();
  expect(errors).toEqual([]);
});
