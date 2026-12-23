import { expect, test } from '@playwright/test';
import { watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-02: add a Learning + Licence student with first payment and check profile and Messages tab', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students?new=1');

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // D-090: the form opens on Learning + Licence, the usual type; the fee is the standard fee (D-095).
  await expect(dialog.getByRole('radio', { name: 'Learning + Licence' })).toBeChecked();
  await expect(dialog.getByTestId('standard-fee')).toContainText('₹');

  await dialog.getByLabel(/^Name/i).fill('Kiran Das');
  await dialog.getByLabel(/WhatsApp/i).fill('9847999111');
  await dialog.getByRole('radio', { name: /^Male$/i }).click();
  await dialog.getByLabel(/Date of birth/).fill('2004-05-14');
  await dialog.getByLabel(/^Amount/i).fill('3000');

  await dialog.getByRole('button', { name: /Save/i }).click();

  await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
  await expect(page.getByRole('heading', { name: 'Kiran Das' })).toBeVisible();
  await expect(page.getByText(/PLK-\d+/).first()).toBeVisible();
  await expect(page.getByText(/0\s*\/\s*25/).first()).toBeVisible();
  await expect(page.getByText('₹3,000').first()).toBeVisible();

  await page.getByRole('tab', { name: 'Messages' }).click();
  await expect(page.getByText(/welcome/i).first()).toBeVisible();
  expect(errors).toEqual([]);
});
