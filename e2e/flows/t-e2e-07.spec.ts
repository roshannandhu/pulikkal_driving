import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-07: mark a boy and a girl as passed from the list; the group of each is shown first, and both are added on WhatsApp (D-103)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students');

  await expect(page.getByRole('heading', { name: /Students/i })).toBeVisible();
  // A01 is a boy and A06 a girl; neither has passed the learner's test yet.
  await page.getByRole('checkbox', { name: /^Select row 1$/ }).click();
  await page.getByRole('checkbox', { name: /^Select row 6$/ }).click();

  const selBar = page.getByRole('region', { name: 'Selection actions' });
  await expect(selBar).toBeVisible();
  await selBar.getByRole('button', { name: /Mark learner's test passed/i }).click();

  // The dialog shows the group of each gender before the pass is saved (BR-GRP-12).
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('input[type="date"]').fill('2026-12-20');
  await expect(dialog.getByLabel(/Boys group/)).toHaveValue('1');
  await expect(dialog.getByLabel(/Girls group/)).toHaveValue('2');
  await expect(dialog.getByText('Added to this group on WhatsApp.').first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();

  // The result names each group and the step: the school's number adds the student.
  await expect(dialog.getByText('Placed in a group')).toBeVisible();
  await expect(dialog.getByText(/Pulikkal Boys Dec 2026/)).toBeVisible();
  await expect(dialog.getByText(/Pulikkal Girls Dec 2026/)).toBeVisible();
  await expect(dialog.getByText('Being added')).toHaveCount(2);
  await dialog
    .getByRole('button', { name: /Done|Close/i })
    .first()
    .click();

  // The Boys group lists the student as "Adding"; a few seconds later he is in the group.
  await goInApp(page, '/b/pulikkal/groups/1');
  await expect(page.getByRole('heading', { name: 'Pulikkal Boys Dec 2026' })).toBeVisible();
  await expect(page.getByText('Aarav Nair').first()).toBeVisible();
  await expect(page.getByText('Adding', { exact: true }).first()).toBeVisible();
  await page.clock.fastForward(6000);
  await expect(page.getByText('2 members · 2 in the group')).toBeVisible({ timeout: 20_000 });
  expect(errors).toEqual([]);
});
