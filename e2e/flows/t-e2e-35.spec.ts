import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

// D-133 on the mock (docs/13 T-E2E-35): an instructor's collection is a request; staff approve one and
// reject the other. The mock keeps its data only while the page is not reloaded, so every move is in-app.

async function openRahul(page: Page): Promise<Locator> {
  await page.getByText('PLK-00002').click();
  const drawer = page.getByRole('dialog', { name: /Rahul Menon/i });
  await expect(drawer).toBeVisible();
  return drawer;
}

async function sendForApproval(page: Page, drawer: Locator, rupees: string, method: 'Cash' | 'UPI'): Promise<void> {
  await drawer.getByRole('button', { name: 'Take payment', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Take payment from Rahul Menon' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/Amount/i).fill(rupees);
  await dialog.getByRole('radio', { name: method, exact: true }).click();
  await dialog.getByRole('button', { name: 'Send for approval', exact: true }).click();
  await expect(dialog).toBeHidden();
}

test('T-E2E-35: an instructor sends a collection for approval; staff approve one and reject the other (D-133)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'instructor.a@test', '/b/pulikkal/my-students');

  // 1. Arun: ₹1,000 by UPI from A02 (Rahul Menon, balance ₹5,000) goes for approval.
  let drawer = await openRahul(page);
  await sendForApproval(page, drawer, '1000', 'UPI');
  // On a phone no toast lies over the drawer, which shows the line itself (docs/07 CMP-Toast, D-139).
  const sentToast = page.getByText('Sent for approval. ₹1,000 from Rahul Menon will count when the office approves it.');
  if ((page.viewportSize()?.width ?? 1280) >= 768) await expect(sentToast.first()).toBeVisible();
  else await expect(sentToast).toHaveCount(0);
  await expect(page.getByText(/Receipt PLK-R-/)).toHaveCount(0);
  await expect(drawer.getByText('Pending approval')).toBeVisible();
  await expect(drawer.getByText('₹1,000 sent for approval')).toBeVisible();
  // The balance has not moved.
  await expect(drawer.getByText('Balance ₹5,000')).toBeVisible();

  // A second request, so that the office can approve one and reject the other.
  await sendForApproval(page, drawer, '500', 'Cash');
  await expect(drawer.getByText('₹1,500 sent for approval')).toBeVisible();
  await expectNoSidewaysScroll(page);
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();

  // 2. Staff: Payments shows "To approve" with both requests, oldest first.
  await switchUser(page, 'staff.a@test');
  await goInApp(page, '/b/pulikkal/payments');
  const card = page.getByTestId('to-approve-card');
  await expect(card.getByRole('heading', { name: /To approve/ })).toBeVisible();
  const rows = card.getByTestId(/^to-approve-\d+$/);
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('₹1,000');
  await expect(rows.first()).toContainText('Rahul Menon');
  await expect(rows.first()).toContainText('Collected by Arun');
  await expect(rows.first()).toContainText('UPI');
  await expectNoSidewaysScroll(page);

  // Approve the first: the confirm text, then the toast with the receipt number.
  await rows.first().getByRole('button', { name: 'Approve', exact: true }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Approve ₹1,000 from Rahul Menon?');
  await expect(confirm).toContainText(
    'The money will count, a receipt will be made and the student will be told on WhatsApp.',
  );
  await expect(confirm).not.toContainText('The cash is recorded as received');
  await confirm.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.getByText(/Approved\. Receipt PLK-R-\d{6}\. The student has been told\./).first()).toBeVisible();
  await expect(rows).toHaveCount(1);

  // Reject the other: the reason needs 5 characters.
  await rows.first().getByRole('button', { name: 'Reject', exact: true }).click();
  const reject = page.getByRole('dialog', { name: 'Reject ₹500 from Rahul Menon?' });
  await expect(reject).toContainText(
    'Nothing is recorded and the student is not told. Arun will be told it was rejected.',
  );
  await reject.getByLabel(/Reason/).fill('abcd');
  await reject.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(reject.getByText('Give a reason of at least 5 characters.')).toBeVisible();
  await reject.getByLabel(/Reason/).fill('Not received at the office');
  await reject.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(reject).toBeHidden();
  await expect(page.getByText('Rejected.').first()).toBeVisible();
  await expect(card).toBeHidden();
  await expectNoSidewaysScroll(page);

  // 3. Arun again: nothing waits any more, and the approved ₹1,000 has left the balance.
  await switchUser(page, 'instructor.a@test');
  await goInApp(page, '/b/pulikkal/my-students');
  drawer = await openRahul(page);
  await expect(drawer.getByText('Balance ₹4,000')).toBeVisible();
  await expect(drawer.getByText('Pending approval')).toHaveCount(0);

  expect(errors).toEqual([]);
});
