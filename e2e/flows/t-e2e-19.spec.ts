import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test('T-E2E-19: a long batch period; the group shown at the learner test and chosen by staff; Add on WhatsApp; the instructor sees the group and cannot change it (D-102, D-103)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/groups');

  // 1. A batch period of 200 days is accepted (D-102). Its Boys group uses an existing link.
  await page.getByRole('button', { name: 'New batch period' }).click();
  const batch = page.getByRole('dialog', { name: 'New batch period' });
  await batch.getByLabel(/Start date/i).fill('2027-01-01');
  await batch.getByLabel(/End date/i).fill('2027-07-19');
  await batch.getByRole('radio', { name: 'Boys group: Use an existing group' }).check();
  await batch.getByLabel('Invite link').fill('https://chat.whatsapp.com/boys-jan-existing');
  await batch.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByText('Two groups created.').first()).toBeVisible();
  await expect(page.getByText('Pulikkal Boys Jan 2027').first()).toBeVisible();

  // 2. A boy (A07) passes: the dialog shows the group of the pass date and what will happen there.
  await goInApp(page, '/b/pulikkal/students');
  await page.getByRole('checkbox', { name: /^Select row 7$/ }).click();
  const bar = page.getByRole('region', { name: 'Selection actions' });
  await bar.getByRole('button', { name: /Mark learner's test passed/i }).click();
  const passed = page.getByRole('dialog');
  await passed.locator('input[type="date"]').fill('2026-12-20');
  await expect(passed.getByLabel(/WhatsApp group/)).toHaveValue('1');
  await expect(passed.getByText('Added to this group on WhatsApp.')).toBeVisible();
  await passed.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(passed.getByText(/→ Pulikkal Boys Dec 2026/)).toBeVisible();
  await expect(passed.getByText('Being added', { exact: true })).toBeVisible();
  await passed
    .getByRole('button', { name: /Done|Close/i })
    .first()
    .click();
  await expect(passed).toBeHidden();

  // 3. Another boy (A01) passes, and staff choose the January group and not the group of the date.
  await page.getByRole('checkbox', { name: /^Select row 1$/ }).click();
  await bar.getByRole('button', { name: /Mark learner's test passed/i }).click();
  await passed.locator('input[type="date"]').fill('2026-12-20');
  await expect(passed.getByLabel(/WhatsApp group/)).toHaveValue('1');
  // The January Boys group made in step 1 is group 3 (the seed has groups 1 and 2).
  await expect(passed.getByRole('option', { name: /Pulikkal Boys Jan 2027/ })).toHaveCount(1);
  await passed.getByLabel(/WhatsApp group/).selectOption('3');
  await passed.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(passed.getByText(/→ Pulikkal Boys Jan 2027/)).toBeVisible();
  await passed
    .getByRole('button', { name: /Done|Close/i })
    .first()
    .click();

  // 4. Girls group: Meera has the link and has not joined. One press adds her on WhatsApp.
  await goInApp(page, '/b/pulikkal/groups/2');
  await expect(page.getByRole('heading', { name: 'Pulikkal Girls Dec 2026' })).toBeVisible();
  await page.getByRole('checkbox', { name: /^Select row 4$/ }).click();
  await page
    .getByRole('region', { name: 'Selection actions' })
    .getByRole('button', { name: 'Add 1 on WhatsApp' })
    .click();
  await expect(page.getByText('Meera Varma is being added to the WhatsApp group.').first()).toBeVisible();
  await expect(page.getByText('Adding', { exact: true }).first()).toBeVisible();
  // The add is settled a few seconds later, and the page reads the group again by itself.
  await page.clock.fastForward(6000);
  await expect(page.getByText('3 members · 2 in the group · 1 waiting')).toBeVisible({ timeout: 20_000 });

  // 5. Arun sets one of his students to "Learner's passed": he sees the group and cannot change it.
  await switchUser(page, 'instructor.a@test');
  await goInApp(page, '/b/pulikkal/my-students');
  // The dashboard lists Roshan under "Learner's tests" too (D-107), so the card is named by its button.
  await page.getByRole('button', { name: /Roshan Kumar — open class history/ }).click();
  const drawer = page.getByRole('dialog', { name: /Roshan Kumar/i });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Update', exact: true }).click();
  const progress = page.getByRole('dialog', { name: 'Progress of Roshan Kumar' });
  await progress.getByLabel(/^Stage/).selectOption('learners_passed');
  await expect(progress.getByText('Pulikkal Boys Dec 2026')).toBeVisible();
  await expect(progress.getByText('Added to this group on WhatsApp.')).toBeVisible();
  // The only choice in the dialog is the stage: there is no field for the group.
  await expect(progress.getByRole('combobox')).toHaveCount(1);
  await progress.getByRole('button', { name: 'Save', exact: true }).click();

  const saved = page.getByRole('dialog', { name: 'Progress saved for Roshan Kumar' });
  await expect(saved.getByText('Roshan Kumar is being added to Pulikkal Boys Dec 2026.')).toBeVisible();
  await saved.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(saved).toBeHidden();

  expect(errors).toEqual([]);
});
