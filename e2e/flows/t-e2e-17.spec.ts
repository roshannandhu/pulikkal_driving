import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test('T-E2E-17: the owner switches off Take fees for Arun; Arun adds a student with cash, which waits for approval, and has no Take payment button (D-093, D-094, D-136)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'owner@test', '/b/pulikkal/staff/1');

  // 1. The owner turns off "Take fees" for Arun; the three "Add students" switches stay on.
  await expect(page.getByRole('heading', { name: 'What Arun may do' })).toBeVisible();
  await page.getByRole('switch', { name: 'Take fees' }).click();
  await expect(page.getByText('Taking fees is now off for Arun.').first()).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Take fees' })).not.toBeChecked();
  for (const type of ['Learning + Licence', 'Learning', 'Licence Only']) {
    await expect(page.getByRole('switch', { name: type, exact: true })).toBeChecked();
  }

  // 2. Arun adds a student and takes ₹2,000 in cash: money with a new student needs no switch (BR-STU-19).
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
  await dialog.getByRole('button', { name: 'Send for approval', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page
      .getByText('Flow Seventeen sent for approval. The office will check and add them. ₹2,000 waits for approval too.')
      .first(),
  ).toBeVisible();

  // 3. Not in Arun's list; an old student's drawer shows the balance and no "Take payment" button.
  await expect(page.getByTestId(/^my-student-/).filter({ hasText: 'Flow Seventeen' })).toHaveCount(0);
  await page.getByText('PLK-00002').click();
  const drawer = page.getByRole('dialog', { name: /Rahul Menon/i });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText(/^Balance ₹/)).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Take payment', exact: true })).toHaveCount(0);
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();

  // 4. Arun's Home lists the student under "Waiting for approval".
  await goInApp(page, '/b/pulikkal');
  const waiting = page.getByTestId('waiting-card');
  await expect(waiting).toContainText('Flow Seventeen');
  await expect(waiting).toContainText('₹2,000 taken, waiting for approval');

  // 5. The office sees the student under "To approve" on the dashboard, with the cash line.
  await switchUser(page, 'staff.a@test');
  await goInApp(page, '/b/pulikkal');
  const card = page.getByTestId('to-approve-card');
  await expect(card.getByRole('heading', { name: /To approve/ })).toBeVisible();
  const row = card.getByTestId(/^to-approve-student-\d+$/).filter({ hasText: 'Flow Seventeen' });
  await expect(row).toContainText('Added by Arun');
  await expect(row).toContainText('₹2,000 cash taken');

  expect(errors).toEqual([]);
});
