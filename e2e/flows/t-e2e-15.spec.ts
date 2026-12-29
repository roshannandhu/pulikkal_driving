import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test('T-E2E-15: instructor adds an extra class and sends cash for approval; staff approve it and check the profile fee (D-073, D-133)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'instructor.a@test', '/b/pulikkal/my-students');

  // 1. Add 1 extra class to completed student A04 (PLK-00004, Meera Varma, 25/25, fee ₹9,500)
  await page.getByRole('button', { name: 'Add extra classes for Meera Varma', exact: true }).click();
  const extraDialog = page.getByRole('dialog', { name: 'Extra classes for Meera Varma' });
  await expect(extraDialog).toBeVisible();
  await extraDialog.getByRole('button', { name: 'Add classes', exact: true }).click();
  await expect(extraDialog).toBeHidden();
  await expect(page.getByText(/1 extra class added for Meera Varma\. Fee \+₹500\./i).first()).toBeVisible();
  await expect(page.getByText(/25\s*\/\s*26/).first()).toBeVisible();

  // 2. Send ₹500 in cash from A02 (PLK-00002, Rahul Menon, balance ₹5,000) for approval: the balance stays.
  await page.getByText('PLK-00002').click();
  const drawer = page.getByRole('dialog', { name: /Rahul Menon/i });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Take payment', exact: true }).click();
  const collectDialog = page.getByRole('dialog', { name: 'Take payment from Rahul Menon' });
  await expect(collectDialog).toBeVisible();
  await collectDialog.getByLabel(/Amount/i).fill('500');
  await collectDialog.getByRole('button', { name: 'Send for approval', exact: true }).click();
  await expect(collectDialog).toBeHidden();
  await expect(
    page.getByText('Sent for approval. ₹500 from Rahul Menon will count when the office approves it.').first(),
  ).toBeVisible();
  await expect(drawer.getByText('Pending approval')).toBeVisible();
  await expect(drawer.getByText('Balance ₹5,000')).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();

  // 3. Switch to staff (Priya): Payments shows "To approve" with the request; approving it empties the card.
  await switchUser(page, 'staff.a@test');
  await goInApp(page, '/b/pulikkal/payments');
  const card = page.getByTestId('to-approve-card');
  await expect(card.getByRole('heading', { name: /To approve/ })).toBeVisible();
  await expect(card).toContainText('Rahul Menon');
  await expect(card).toContainText('Collected by Arun');
  await expect(card).toContainText('₹500');
  await card.getByRole('button', { name: 'Approve', exact: true }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Approve ₹500 from Rahul Menon?');
  await expect(confirm).toContainText('The cash is recorded as received from Arun.');
  await confirm.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(
    page
      .getByText(/Approved\. Receipt PLK-R-\d{6}\. The student has been told\. Cash recorded as received from Arun\./)
      .first(),
  ).toBeVisible();
  await expect(card).toBeHidden();
  // The cash was handed over by the approval, so nothing is "with the instructor".
  await expect(page.getByRole('heading', { name: 'Cash with instructors' })).toBeHidden();

  // A02's balance has now fallen by ₹500.
  await goInApp(page, '/b/pulikkal/students/2');
  await expect(page.getByRole('heading', { name: 'Rahul Menon' })).toBeVisible();
  await expect(page.getByText('₹4,500').first()).toBeVisible();

  // 4. Open A04's profile and verify total fee is ₹10,000
  await goInApp(page, '/b/pulikkal/students/4');
  await expect(page.getByRole('heading', { name: 'Meera Varma' })).toBeVisible();
  await expect(page.getByText('₹10,000').first()).toBeVisible();

  expect(errors).toEqual([]);
});
