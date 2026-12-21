import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test('T-E2E-15: instructor adds extra class and collects cash; staff marks received and checks profile fee (D-073)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'instructor.a@test', '/b/pulikkal/my-students');

  // 1. Add 1 extra class to completed student A04 (PLK-00004, Meera Varma, 25/25, fee ₹9,500)
  await page.getByRole('button', { name: /Add extra class for Meera Varma/i }).click();
  const extraDialog = page.getByRole('dialog', { name: 'Extra classes for Meera Varma' });
  await expect(extraDialog).toBeVisible();
  await extraDialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(extraDialog).toBeHidden();
  await expect(page.getByText(/1 extra class added for Meera Varma\. Fee \+₹500\./i).first()).toBeVisible();
  await expect(page.getByText(/25\s*\/\s*26/).first()).toBeVisible();

  // 2. Collect ₹500 in cash from A02 (PLK-00002, Rahul Menon, initial balance ₹5,000)
  await page.getByText('PLK-00002').click();
  const drawer = page.getByRole('dialog', { name: /Rahul Menon/i });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Collect', exact: true }).click();
  const collectDialog = page.getByRole('dialog', { name: 'Collect from Rahul Menon' });
  await expect(collectDialog).toBeVisible();
  await collectDialog.getByLabel(/Amount/i).fill('500');
  await collectDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(collectDialog).toBeHidden();
  await expect(page.getByText(/₹500 received from Rahul Menon\. Receipt PLK-R-\d+/i).first()).toBeVisible();
  await expect(drawer.getByText('Balance ₹4,500')).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();

  // 3. Switch to staff (Priya), open Payments, mark Arun's cash received
  await switchUser(page, 'staff.a@test');
  await goInApp(page, '/b/pulikkal/payments');
  await expect(page.getByRole('heading', { name: 'Cash with instructors' })).toBeVisible();
  await expect(page.getByText('Arun').first()).toBeVisible();
  await expect(page.getByText('₹500').first()).toBeVisible();
  await expect(page.getByText('1 receipt').first()).toBeVisible();

  await page.getByRole('button', { name: 'Mark received', exact: true }).click();
  const handoverDialog = page.getByRole('dialog', { name: 'Cash from Arun' });
  await expect(handoverDialog).toBeVisible();
  await handoverDialog.getByRole('button', { name: 'Mark ₹500 received', exact: true }).click();
  await expect(handoverDialog).toBeHidden();
  await expect(page.getByText('₹500 from Arun marked received.').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cash with instructors' })).toBeHidden();

  // 4. Open A04's profile and verify total fee is ₹10,000
  await goInApp(page, '/b/pulikkal/students/4');
  await expect(page.getByRole('heading', { name: 'Meera Varma' })).toBeVisible();
  await expect(page.getByText('₹10,000').first()).toBeVisible();

  expect(errors).toEqual([]);
});
