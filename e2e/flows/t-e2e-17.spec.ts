import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test('T-E2E-17: the owner switches off Take fees for Arun; Arun adds a student with cash and has no Collect button (D-093, D-094)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'owner@test', '/b/pulikkal/staff/1');

  // 1. The owner turns off "Take fees from own students" for Arun; "Add students" stays on.
  await expect(page.getByRole('heading', { name: 'What Arun may do' })).toBeVisible();
  await page.getByRole('switch', { name: 'Take fees from own students' }).click();
  await expect(page.getByText('Taking fees is now off for Arun.').first()).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Learning + Licence' })).toBeChecked();

  // 2. Arun adds a student and takes ₹2,000 in cash.
  await switchUser(page, 'instructor.a@test');
  await goInApp(page, '/b/pulikkal/my-students');
  await page.getByRole('button', { name: 'Add student', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add student' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Learning + Licence' })).toBeChecked();
  await dialog.getByLabel(/^Name/i).fill('Flow Seventeen');
  await dialog.getByLabel(/WhatsApp number/i).fill('9847066017');
  await dialog.getByRole('radio', { name: 'Male', exact: true }).click();
  await dialog.getByLabel(/Date of birth/).fill('2004-05-14');
  await expect(dialog.getByTestId('standard-fee')).toContainText('₹9,500');
  await dialog.getByLabel(/Amount taken now/i).fill('2000');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(/Flow Seventeen added \(PLK-\d+\)\. Balance ₹7,500\. Receipt PLK-R-\d+/).first(),
  ).toBeVisible();

  // 3. The new student is in My students; an old student's drawer has no Collect button.
  await expect(page.getByText('Flow Seventeen').first()).toBeVisible();
  await page.getByText('PLK-00002').click();
  const drawer = page.getByRole('dialog', { name: /Rahul Menon/i });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText(/^Balance ₹/)).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Collect', exact: true })).toHaveCount(0);
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();

  // 4. The office sees the cash that is with Arun.
  await switchUser(page, 'staff.a@test');
  await goInApp(page, '/b/pulikkal/payments');
  await expect(page.getByRole('heading', { name: 'Cash with instructors' })).toBeVisible();
  await expect(page.getByText('Arun').first()).toBeVisible();
  await expect(page.getByText('₹2,000').first()).toBeVisible();
  await expect(page.getByText('1 receipt').first()).toBeVisible();

  expect(errors).toEqual([]);
});
