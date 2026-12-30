import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-16: staff add a student with a discount, issue the licence, and find the student under Past students (D-090, D-091, D-095)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students?new=1');

  // 1. Add a Learning + Licence student at the standard fee, with a discount and its reason.
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: 'Learning + Licence' })).toBeChecked();
  await dialog.getByLabel(/^Name/i).fill('Flow Sixteen');
  await dialog.getByLabel(/WhatsApp number/i).fill('9847066016');
  await dialog.getByRole('radio', { name: 'Male', exact: true }).click();
  await dialog.getByLabel(/Date of birth/).fill('2004-05-14');
  // The licence is issued in step 3, and that needs the application number (BR-STU-20, D-105).
  await dialog.getByLabel(/Licence application number/).fill('KL1020260000016');
  await expect(dialog.getByTestId('standard-fee')).toContainText('₹9,500');
  await dialog.getByLabel('Discount', { exact: true }).fill('500');
  await dialog.getByLabel(/Reason for the discount/).fill('Family discount');
  await expect(dialog.getByTestId('fee-to-pay')).toContainText('₹9,000');
  await dialog.getByRole('button', { name: 'Save student' }).click();

  // 2. The profile shows the standard fee, the discount and its reason.
  await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
  await expect(page.getByRole('heading', { name: 'Flow Sixteen' })).toBeVisible();
  await expect(page.getByText(/Standard fee/).first()).toBeVisible();
  await expect(page.getByText(/Family discount/).first()).toBeVisible();

  // 3. More → "Change step by hand" → Licence issued (D-116): the number and the date are asked, and the student
  // becomes a past student.
  await page.getByRole('button', { name: 'More', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Change step by hand' }).click();
  const step = page.getByRole('dialog', { name: 'Change step by hand' });
  await step.getByLabel(/^Stage/).selectOption('licence_issued');
  await step.getByRole('button', { name: 'Save step', exact: true }).click();
  const licence = page.getByRole('dialog', { name: 'Licence issued' });
  await expect(licence).toBeVisible();
  await licence.getByLabel('Licence number').fill('KL10 2026 0016');
  await licence.getByRole('button', { name: 'Save step', exact: true }).click();
  await expect(licence).toBeHidden();
  await expect(page.getByText('Licence issued saved for Flow Sixteen.').first()).toBeVisible();
  await expect(page.getByText('Past', { exact: true }).first()).toBeVisible();

  // 4. The student has left the Students list.
  await goInApp(page, '/b/pulikkal/students?q=Flow%20Sixteen');
  await expect(page.getByText('No students match these filters.')).toBeVisible();

  // 5. Past students: found by the licence number, in the "No instructor" folder (D-136: no assigned instructor).
  await goInApp(page, '/b/pulikkal/past-students');
  await expect(page.getByRole('heading', { name: 'Past students' })).toBeVisible();
  await page.getByPlaceholder(/licence number/i).fill('KL10 2026 0016');
  await expect(page.getByText('Flow Sixteen').first()).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Folders' })
    .getByRole('button', { name: /^No instructor/ })
    .click();
  await expect(page.getByText('Flow Sixteen').first()).toBeVisible();

  expect(errors).toEqual([]);
});
