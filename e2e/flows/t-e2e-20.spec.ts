import { expect, test } from '@playwright/test';
import { goInApp, tickRow, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test("T-E2E-20: the date of birth is asked when a student is added; the learner's test date and the pass need the application number (D-105, D-106)", async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students?new=1');

  // 1. "Save student" with no date of birth saves nothing; with one the student is saved.
  const form = page.getByRole('dialog', { name: 'Add student' });
  await form.getByLabel(/^Name/i).fill('Flow Twenty');
  await form.getByLabel(/WhatsApp number/i).fill('9847066020');
  await form.getByRole('radio', { name: 'Male', exact: true }).click();
  await form.getByRole('button', { name: 'Save student' }).click();
  await expect(form.getByText('Enter the date of birth.')).toBeVisible();
  await expect(page).toHaveURL(/\/b\/pulikkal\/students\?/);
  await form.getByLabel(/Date of birth/).fill('2004-05-14');
  await form.getByRole('button', { name: 'Save student' }).click();
  await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
  await expect(page.getByRole('heading', { name: 'Flow Twenty' })).toBeVisible();

  // 2. A08 has no date of birth (added before D-105): the edit form saves her without one. She has no
  // gender either, which the form asks for.
  await goInApp(page, '/b/pulikkal/students?edit=8');
  const edit = page.getByRole('dialog', { name: 'Edit student' });
  await expect(edit.getByLabel(/^Name/i)).toHaveValue('Devika S');
  await expect(edit.getByLabel(/Date of birth/)).toHaveValue('');
  await edit.getByRole('radio', { name: 'Female', exact: true }).click();
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Saved.').first()).toBeVisible();
  await expect(edit).toBeHidden();

  // 3. A learner's test date for A01 and A11: A11 has no application number and is skipped.
  await tickRow(page, 1);
  await tickRow(page, 11);
  const bar = page.getByRole('region', { name: 'Selection actions' });
  await bar.getByRole('button', { name: "Set learner's test date" }).click();
  const dateDialog = page.getByRole('dialog', { name: "Set learner's test date" });
  await dateDialog.getByLabel("Learner's test date", { exact: true }).fill('2026-12-27');
  await dateDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page
      .getByText(
        "Learner's test date set for 1 students. 1 skipped: 1 with no application number. Add the number with Edit on the student's profile.",
      )
      .first(),
  ).toBeVisible();
  const a01 = page.locator('tr, [role="listitem"]').filter({ hasText: 'PLK-00001' }).first();
  await expect(a01.getByText("Learner's applied")).toBeVisible();
  // From 768 px to 1279 px the table leaves out the Test date column (docs/09 SCR-STUDENTS).
  const width = page.viewportSize()?.width ?? 0;
  if (width < 768 || width >= 1280) {
    await expect(a01.getByText("Learner's test 27 Dec")).toBeVisible();
  }

  // 4. The same two are marked as passed: A11 is listed under Skipped.
  await tickRow(page, 1);
  await tickRow(page, 11);
  await bar.getByRole('button', { name: /Mark learner's test passed/i }).click();
  // D-113: the dialog that marks a pass asks nothing about a group.
  const passed = page.getByRole('dialog');
  await passed.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(passed.getByText('Skipped', { exact: true })).toBeVisible();
  await expect(passed.getByText(/Nikhil Babu/)).toBeVisible();
  await expect(passed.getByText('No application number', { exact: true })).toBeVisible();
  await passed.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(passed).toBeHidden();

  // 5. The instructor's form asks the date of birth too.
  await switchUser(page, 'instructor.a@test');
  await goInApp(page, '/b/pulikkal/my-students');
  await page.getByRole('button', { name: 'Add student', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add student' });
  await add.getByLabel(/^Name/i).fill('Flow Twenty Two');
  await add.getByLabel(/WhatsApp number/i).fill('9847066022');
  await add.getByRole('radio', { name: 'Male', exact: true }).click();
  await add.getByRole('button', { name: 'Send for approval', exact: true }).click();
  await expect(add.getByText('Enter the date of birth.')).toBeVisible();
  await add.getByLabel(/Date of birth/).fill('2005-01-02');
  await add.getByRole('button', { name: 'Send for approval', exact: true }).click();
  await expect(add).toBeHidden();
  await expect(page.getByText(/Flow Twenty Two sent for approval\./).first()).toBeVisible();

  // 6. D-136: that student waits for the office, so the refusal is shown on A11 (Nikhil Babu), a current student
  // with no application number whom Arun now reaches: Learner's passed is refused, and the dialog stays open.
  await page.getByRole('button', { name: /Nikhil Babu — open class history/ }).click();
  const drawer = page.getByRole('dialog', { name: /Nikhil Babu/i });
  // D-116: "Update" is gone; any stage is "Change step by hand" under More.
  await drawer.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Change step by hand' }).click();
  const progress = page.getByRole('dialog', { name: 'Progress of Nikhil Babu' });
  await progress.getByLabel(/^Stage/).selectOption('learners_passed');
  await progress.getByRole('button', { name: 'Save step', exact: true }).click();
  await expect(progress.getByText('Ask the office to add the application number.')).toBeVisible();
  await expect(progress).toBeVisible();

  expect(errors).toEqual([]);
});
