import { expect, test, type Locator, type Page } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

const PAPERWORK = '/b/pulikkal/paperwork';

/** A job of the list: a table row, or its card on a phone. */
function jobRow(page: Page, customer: string) {
  return page
    .locator('[aria-label="Paperwork jobs"]')
    .locator('tbody tr, [role="listitem"]')
    .filter({ hasText: customer });
}

/** The strip of the list: the totals of the filter (BR-JOB-08). */
async function expectStrip(page: Page, agreed: string, received: string, balance: string) {
  await goInApp(page, PAPERWORK);
  await expect(page.getByRole('heading', { name: 'Paperwork', level: 1 })).toBeVisible();
  const main = page.locator('#main-content');
  for (const amount of [agreed, received, balance]) {
    await expect(main.getByText(amount, { exact: true }).first()).toBeVisible();
  }
}

async function openJob(page: Page, id: number, customer: string): Promise<Locator> {
  await goInApp(page, `${PAPERWORK}?job=${id}`);
  const dialog = page.getByRole('dialog', { name: customer });
  await expect(dialog.getByRole('heading', { name: 'Payments' })).toBeVisible();
  return dialog;
}

async function giveReason(page: Page, title: string, button: string, reason: string) {
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.getByLabel('Reason').fill(reason);
  await dialog.getByRole('button', { name: button }).click();
}

const currentStep = (dialog: Locator) => dialog.locator('li[aria-current="step"]');
const figures = (dialog: Locator) => dialog.locator('dl');

test('T-E2E-24: staff enter a paperwork job, move it to delivered, take and cancel payments, cancel a job; the money is other income (D-108)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  // Today is 2026-12-20: the six jobs of the seed and their payments are all dated in December.
  await startFlow(page, 'staff.a@test', PAPERWORK);
  await expectStrip(page, '₹4,800', '₹2,800', '₹2,200');

  // 1. Add a job: the agreed fee is filled from the kind; a first payment of ₹400.
  await page.getByRole('button', { name: 'Add job' }).click();
  const add = page.getByRole('dialog', { name: 'Add job' });
  await add.getByLabel('Customer name').fill('Kiran Raj');
  await add.getByLabel('Phone').fill('9847000107');
  await add.getByLabel('Kind').selectOption({ label: 'RC work' });
  await expect(add.getByLabel('Agreed fee')).toHaveValue('1,000');
  await add.getByLabel('Amount').fill('400');
  await expect(add.getByText('Balance after this: ₹600')).toBeVisible();
  await add.getByRole('button', { name: 'Save job' }).click();
  await expect(page.getByText('Job saved. ₹400 received.').first()).toBeVisible();
  await expect(add).toHaveCount(0);

  // The job heads the list with a balance of ₹600, and the strip follows.
  const newRow = jobRow(page, 'Kiran Raj');
  await expect(newRow).toContainText('₹600');
  await expect(newRow).toContainText('Received');
  await expectStrip(page, '₹5,800', '₹3,200', '₹2,800');

  // 2. The badge follows each step.
  await newRow.getByText('Kiran Raj').click();
  const job = page.getByRole('dialog', { name: 'Kiran Raj' });
  await expect(currentStep(job)).toContainText('Received');
  await job.getByRole('button', { name: 'Mark as submitted at RTO' }).click();
  await expect(page.getByText('Marked as Submitted at RTO.').first()).toBeVisible();
  await expect(currentStep(job)).toContainText('Submitted at RTO');
  await job.getByRole('button', { name: 'Mark as finished' }).click();
  await expect(page.getByText('Marked as Finished.').first()).toBeVisible();
  await expect(currentStep(job)).toContainText('Finished');

  // 3. ₹700 is refused as more than the balance; ₹600 is saved with balance ₹0.
  await job.getByRole('button', { name: 'Take payment' }).click();
  const pay = page.getByRole('dialog', { name: 'Take payment' });
  await expect(pay.getByLabel('Amount')).toHaveValue('600');
  await pay.getByLabel('Amount').fill('700');
  await pay.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(pay.getByText('The amount is more than the balance of ₹600.')).toBeVisible();
  await pay.getByLabel('Amount').fill('600');
  await pay.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('₹600 received. Balance ₹0.').first()).toBeVisible();
  await expect(pay).toHaveCount(0);
  await expect(figures(job)).toContainText(/Paid\s*₹1,000/);
  await expect(figures(job)).toContainText(/Balance\s*₹0/);
  await expect(job.getByRole('button', { name: 'Take payment' })).toHaveCount(0);

  await job.getByRole('button', { name: 'Mark as delivered' }).click();
  await expect(page.getByText('Marked as Delivered.').first()).toBeVisible();
  await expect(currentStep(job)).toContainText('Delivered');
  await expect(job.getByRole('button', { name: /Mark as|Cancel job/ })).toHaveCount(0);
  await expectStrip(page, '₹5,800', '₹3,800', '₹2,200');
  await expect(jobRow(page, 'Kiran Raj')).toContainText('Delivered');

  // 4. J02: its payment is cancelled with a reason.
  const beena = await openJob(page, 2, 'Beena Thomas');
  await beena.getByRole('button', { name: 'Cancel payment' }).click();
  await giveReason(page, 'Cancel this payment of ₹500?', 'Cancel payment', 'Entered twice');
  await expect(page.getByText('Payment cancelled.').first()).toBeVisible();
  await expect(beena.getByText('Cancelled: Entered twice')).toBeVisible();
  await expect(beena.locator('.line-through')).toHaveText('₹500');
  await expect(figures(beena)).toContainText(/Paid\s*₹0/);
  await expect(figures(beena)).toContainText(/Balance\s*₹1,000/);
  await expectStrip(page, '₹5,800', '₹3,300', '₹2,700');

  // 5. J01 is cancelled with a reason: it reads "Cancelled" and is read-only.
  const anil = await openJob(page, 1, 'Anil Kumar');
  await anil.getByRole('button', { name: 'Cancel job' }).click();
  await giveReason(page, 'Cancel this job?', 'Cancel job', 'Customer changed mind');
  await expect(page.getByText('Job cancelled.').first()).toBeVisible();
  await expect(anil.getByText('Cancelled: Customer changed mind')).toBeVisible();
  await expect(anil.getByLabel('Customer name')).toBeDisabled();
  await expect(anil.getByLabel('Agreed fee')).toBeDisabled();
  await expect(
    anil.getByRole('button', { name: /Mark as|Cancel job|Save changes|Take payment/ }),
  ).toHaveCount(0);
  // Agreed and balance leave out the cancelled job.
  await expectStrip(page, '₹4,300', '₹3,300', '₹1,200');
  await expect(jobRow(page, 'Anil Kumar')).toContainText('Cancelled');

  // 6. The payments are in Other income with a "Paperwork" badge and no "Edit" or "Cancel".
  await goInApp(page, '/b/pulikkal/money?tab=income');
  await expect(page.getByRole('heading', { name: 'Expenses and income' })).toBeVisible();
  const incomeRow = page
    .locator('tbody tr, [role="listitem"]')
    .filter({ hasText: '20 Dec 2026' })
    .filter({ hasText: '₹400' });
  await expect(incomeRow).toHaveCount(1);
  await expect(page.locator('#main-content').getByText('₹3,300', { exact: true }).first()).toBeVisible();
  await expect(page.locator('#main-content').getByRole('button', { name: /^(Edit|Cancel)$/ })).toHaveCount(0);
  // The badge opens the job.
  await incomeRow.getByRole('button', { name: 'Paperwork' }).click();
  await expect(page).toHaveURL(/\/b\/pulikkal\/paperwork\?job=7$/);
  await expect(page.getByRole('dialog', { name: 'Kiran Raj' })).toBeVisible();

  // 7. The dashboard's "Other income" is ₹3,300 (2,800 + 1,000 − 500).
  await goInApp(page, '/b/pulikkal');
  await expect(page.locator('#main-content').getByText('₹3,300').first()).toBeVisible();

  // 8. An instructor who types the address lands on Students (SCR-MY-STUDENTS).
  await switchUser(page, 'instructor.a@test');
  await goInApp(page, PAPERWORK);
  await expect(page).toHaveURL(/\/b\/pulikkal\/my-students$/);
  await expect(page.getByRole('heading', { name: 'Students', level: 1 })).toBeVisible();

  expect(errors).toEqual([]);
});
