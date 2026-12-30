import { expect, test, type Locator } from '@playwright/test';
import { expectNoSidewaysScroll, goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

// D-136 on the mock (docs/13 T-E2E-36): no assigned instructor, and a student an instructor adds waits for the
// office's approval. The mock keeps its data only while the page is not reloaded, so every move is in-app.

async function fillRequired(dialog: Locator, name: string, phone: string): Promise<void> {
  await dialog.getByLabel(/^Name/i).fill(name);
  await dialog.getByLabel(/WhatsApp number/i).fill(phone);
  await dialog.getByRole('radio', { name: 'Male', exact: true }).click();
  await dialog.getByLabel(/Date of birth/).fill('2004-05-14');
}

test('T-E2E-36: Arun sees every current student and adds two; staff reject one and approve the other with a discount, then its collection (D-136)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'instructor.a@test', '/b/pulikkal/my-students');

  // 1. Students: A07 (Vishnu Raj) with its class buttons, and A05 (Karthik Pillai, Licence Only) with no ring and
  // no class buttons.
  await expect(page.getByRole('heading', { name: 'Students', level: 1 })).toBeVisible();
  const a07 = page.getByTestId('my-student-7');
  await expect(a07).toContainText('Vishnu Raj');
  await expect(a07.getByRole('button', { name: '+1 class for Vishnu Raj' })).toBeVisible();
  const a05 = page.getByTestId('my-student-5');
  await expect(a05).toContainText('Karthik Pillai');
  await expect(a05.locator('[role="progressbar"]')).toHaveCount(0);
  await expect(a05.getByRole('button', { name: /^(\+1|−1) class/ })).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  // 2. "Add student" is the office's form with no Discount and no instructor: every field, and ₹1,000 in cash.
  await page.getByRole('button', { name: 'Add student', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add student' });
  await expect(add.getByLabel('Discount', { exact: true })).toHaveCount(0);
  await expect(add.getByLabel('Instructor', { exact: true })).toHaveCount(0);
  await expect(add.getByText('The office may give a discount when it approves.')).toBeVisible();
  await fillRequired(add, 'Nikhil Raj', '9847055501');
  await expect(add.getByLabel(/Enrolment date/)).toHaveValue('2026-12-20');
  await add.getByLabel(/Alternative phone/).fill('9847055599');
  await add.getByLabel(/Licence application number/).fill('KL10APP3601');
  await add.getByLabel(/^Address/).fill('Near the bus stand, Pulikkal');
  await add.getByLabel(/^Notes/).fill('Pays the rest on Monday');
  await add.getByLabel(/Amount taken now/i).fill('1000');
  await add.getByRole('radio', { name: 'Cash', exact: true }).click();
  await expectNoSidewaysScroll(page);
  await add.getByRole('button', { name: 'Send for approval', exact: true }).click();
  await expect(add).toBeHidden();
  await expect(
    page
      .getByText('Nikhil Raj sent for approval. The office will check and add them. ₹1,000 waits for approval too.')
      .first(),
  ).toBeVisible();

  // A second student, with no money.
  await page.getByRole('button', { name: 'Add student', exact: true }).click();
  await fillRequired(add, 'Second Student', '9847055502');
  await add.getByRole('button', { name: 'Send for approval', exact: true }).click();
  await expect(add).toBeHidden();
  await expect(page.getByText('Second Student sent for approval. The office will check and add them.').first()).toBeVisible();
  // Neither is a student yet.
  await expect(page.getByTestId(/^my-student-/).filter({ hasText: /Nikhil Raj|Second Student/ })).toHaveCount(0);

  // 3. Home: both wait, the first with the money taken.
  await goInApp(page, '/b/pulikkal');
  const waiting = page.getByTestId('waiting-card');
  await expect(waiting.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();
  await expect(waiting).toContainText('Nikhil Raj');
  await expect(waiting).toContainText('Second Student');
  await expect(waiting).toContainText('₹1,000 taken, waiting for approval');
  await expectNoSidewaysScroll(page);

  // 4. Staff: the dashboard starts with "To approve", above the stat cards.
  await switchUser(page, 'staff.a@test');
  await goInApp(page, '/b/pulikkal');
  const card = page.getByTestId('to-approve-card');
  await expect(card.getByRole('heading', { name: /To approve/ })).toContainText('2');
  await expect(page.getByText('Fee income').first()).toBeVisible();
  const cardTop = (await card.boundingBox())?.y ?? Infinity;
  const statTop = (await page.getByText('Fee income').first().boundingBox())?.y ?? 0;
  expect(cardTop).toBeLessThan(statTop);
  const studentRows = card.getByTestId(/^to-approve-student-\d+$/);
  const first = studentRows.filter({ hasText: 'Nikhil Raj' });
  const second = studentRows.filter({ hasText: 'Second Student' });
  await expect(first).toContainText('Added by Arun');
  await expect(first).toContainText('₹1,000 cash taken');
  await expectNoSidewaysScroll(page);

  // Reject the second: the reason needs 5 characters.
  await second.getByRole('button', { name: 'Reject', exact: true }).click();
  const reject = page.getByRole('dialog', { name: 'Reject Second Student?' });
  await expect(reject).toContainText(
    'Nothing is saved and Second Student is not told. Arun will be told it was rejected.',
  );
  await reject.getByLabel(/Reason/).fill('abcd');
  await reject.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(reject.getByText('Give a reason of at least 5 characters.')).toBeVisible();
  await reject.getByLabel(/Reason/).fill('Duplicate entry');
  await reject.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(reject).toBeHidden();
  await expect(page.getByText('Rejected.').first()).toBeVisible();
  await expect(second).toHaveCount(0);

  // Approve the first: the form holds Arun's details and the cash he took, and no first payment.
  await first.getByRole('button', { name: 'Approve', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Approve Nikhil Raj' });
  await expect(form).toContainText('Added by Arun');
  await expect(form.getByLabel(/^Name/i)).toHaveValue('Nikhil Raj');
  await expect(form.getByLabel(/Licence application number/)).toHaveValue('KL10APP3601');
  await expect(form.getByTestId('taken-line')).toContainText(
    'Arun took ₹1,000 in cash. After you approve, it waits in To approve like any collection.',
  );
  await expect(form.getByText('First payment (optional)')).toHaveCount(0);
  await form.getByLabel(/^Name/i).fill('Nikhil K Raj');
  await form.getByLabel('Discount', { exact: true }).fill('500');
  await form.getByLabel(/Reason for the discount/).fill('Family discount');
  await expect(form.getByTestId('fee-to-pay')).toContainText('₹9,000');
  await expectNoSidewaysScroll(page);
  await form.getByRole('button', { name: 'Approve student', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText(/Student PLK-\d{5} saved\..*₹1,000 from Arun now waits in To approve\./).first()).toBeVisible();

  // The collection row appears; its approval gives a receipt.
  const collection = card.getByTestId(/^to-approve-\d+$/).filter({ hasText: 'Nikhil K Raj' });
  await expect(collection).toContainText('₹1,000');
  await collection.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.getByText(/Approved\. Receipt PLK-R-\d{6}\./).first()).toBeVisible();
  await expect(card).toBeHidden();

  // 5. Arun: the approved student is in the list, the rejected one never, and nothing waits.
  await switchUser(page, 'instructor.a@test');
  await goInApp(page, '/b/pulikkal/my-students');
  await expect(page.getByTestId(/^my-student-/).filter({ hasText: 'Nikhil K Raj' })).toHaveCount(1);
  await expect(page.getByText('Second Student')).toHaveCount(0);
  await goInApp(page, '/b/pulikkal');
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();
  await expect(page.getByTestId('waiting-card')).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  expect(errors).toEqual([]);
});
