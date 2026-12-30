import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, goInApp, signInBeforeLoad, watchErrors } from '../support';
import { startFlow } from './start';

// D-120: delete a student with all their records (EP-STU-22). Sample students: A06 Sneha Thomas
// (Licence Only, active), A09 Arjun Das (archived), A14 Midhun Raj (past), A02 Rahul Menon.
const REASON = 'Entered twice by mistake';

interface MockWindow {
  __mock?: { set(values: Record<string, unknown>): unknown };
}

async function openMore(page: Page): Promise<Locator> {
  await page.locator('#main-content').getByRole('button', { name: 'More', exact: true }).click();
  return page.getByRole('menu');
}

async function openDelete(page: Page): Promise<Locator> {
  const menu = await openMore(page);
  await menu.getByRole('menuitem', { name: 'Delete student' }).click();
  return page.getByRole('dialog');
}

test('T-E2E-30: staff delete a student after a reason and the typed code (D-120)', async ({ page }) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students/6');

  // "Delete student" is the last item of More.
  const menu = await openMore(page);
  await expect(menu.getByRole('menuitem').last()).toHaveText('Delete student');
  await menu.getByRole('menuitem').last().click();

  let dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Delete Sneha Thomas?' })).toBeVisible();
  // Licence Only: no classes in the text.
  await expect(dialog).toContainText(
    'This deletes Sneha Thomas (PLK-00006) for good: ₹3,500 paid, messages and group place. It cannot be undone, and totals and reports for past months will change.',
  );

  const confirm = dialog.getByRole('button', { name: 'Delete student' });
  const reason = dialog.getByLabel(/Reason/);
  const code = dialog.getByLabel(/Type PLK-00006 to confirm/);
  await expect(confirm).toBeDisabled();
  await reason.fill('abc');
  await code.fill('PLK-00006');
  await expect(confirm).toBeDisabled();
  await reason.fill(REASON);
  await code.fill('PLK-00007');
  await expect(confirm).toBeDisabled();
  await code.fill('plk-00006');
  await expect(confirm).toBeEnabled();

  // On a phone: no sideways scrolling, and both buttons are at least 44 px tall.
  await expectNoSidewaysScroll(page);
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    for (const name of ['Delete student', 'Go back']) {
      const box = await dialog.getByRole('button', { name }).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  }

  // "Go back" closes it, and it opens empty the next time.
  await dialog.getByRole('button', { name: 'Go back' }).click();
  await expect(dialog).toBeHidden();
  dialog = await openDelete(page);
  await expect(dialog.getByLabel(/Reason/)).toHaveValue('');
  await expect(dialog.getByLabel(/Type PLK-00006 to confirm/)).toHaveValue('');

  await dialog.getByLabel(/Reason/).fill(REASON);
  await dialog.getByLabel(/Type PLK-00006 to confirm/).fill('PLK-00006');
  await dialog.getByRole('button', { name: 'Delete student' }).click();

  await expect(page.getByText('Deleted Sneha Thomas.')).toBeVisible();
  await expect(page).toHaveURL(/\/b\/pulikkal\/students$/);
  await expect(page.locator('#main-content').getByText('Sneha Thomas')).toHaveCount(0);

  // An archived student: only Refund (BR-FEE-07), Restore and Delete student can be pressed.
  await goInApp(page, '/b/pulikkal/students/9');
  const archivedMenu = await openMore(page);
  await expect(archivedMenu.locator('[role="menuitem"]:not([data-disabled])')).toHaveText([
    'Refund',
    'Restore',
    'Delete student',
  ]);
  await page.keyboard.press('Escape');

  // A refused delete shows its reason inside the dialog, and the student stays.
  await goInApp(page, '/b/pulikkal/students/2');
  dialog = await openDelete(page);
  await expect(dialog).toContainText('₹5,000 paid, 12 classes, messages and group place.');
  await dialog.getByLabel(/Reason/).fill(REASON);
  await dialog.getByLabel(/Type PLK-00002 to confirm/).fill('PLK-00002');
  await page.evaluate(() => {
    (window as unknown as MockWindow).__mock?.set({
      failNext: { on: 'save', code: 'CASH_NOT_HANDED_OVER' },
    });
  });
  await dialog.getByRole('button', { name: 'Delete student' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'An instructor still holds cash from this student. Record the hand-over first.',
  );
  await expect(page).toHaveURL(/\/students\/2$/);
  await dialog.getByRole('button', { name: 'Go back' }).click();

  // A past student goes back to the Past students list.
  await goInApp(page, '/b/pulikkal/students/14');
  dialog = await openDelete(page);
  await dialog.getByLabel(/Reason/).fill(REASON);
  await dialog.getByLabel(/Type PLK-00014 to confirm/).fill('PLK-00014');
  await dialog.getByRole('button', { name: 'Delete student' }).click();
  await expect(page.getByText('Deleted Midhun Raj.')).toBeVisible();
  await expect(page).toHaveURL(/\/b\/pulikkal\/past-students$/);

  expect(errors).toEqual([]);
});

test('T-E2E-30: an instructor has no "Delete student" (D-120)', async ({ page }) => {
  await signInBeforeLoad(page, 'instructor.a@test');
  await startFlow(page, null, '/b/pulikkal/my-students');
  await expect(page.getByRole('heading', { name: 'Students', level: 1 })).toBeVisible();
  await expect(page.getByText('Delete student')).toHaveCount(0);
  // The staff profile is closed to an instructor.
  await goInApp(page, '/b/pulikkal/students/2');
  await expect(page.locator('#main-content').getByRole('button', { name: 'More', exact: true })).toHaveCount(0);
});
