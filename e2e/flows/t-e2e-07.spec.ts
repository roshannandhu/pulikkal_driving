import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-07: mark two students learner test passed from list and verify group page', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students');

  await expect(page.getByRole('heading', { name: /Students/i })).toBeVisible();
  // Pick two active students who have not yet passed learner's test (A01=id 1, A02=id 2)
  await page.getByRole('checkbox', { name: /^Select row 1$/ }).click();
  await page.getByRole('checkbox', { name: /^Select row 2$/ }).click();

  const selBar = page.getByRole('region', { name: 'Selection actions' });
  await expect(selBar).toBeVisible();
  await selBar.getByRole('button', { name: /Mark learner's test passed/i }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('input[type="date"]').fill('2026-12-20');
  await dialog.getByRole('button', { name: /Save|Mark|Confirm/i }).click();

  // Result dialog lists placed/not-placed groups
  await expect(dialog.getByText(/Placed|group/i).first()).toBeVisible();
  await dialog
    .getByRole('button', { name: /Done|Close/i })
    .first()
    .click();

  await goInApp(page, '/b/pulikkal/groups');
  await expect(page.getByRole('heading', { name: /Groups/i })).toBeVisible();
  await expect(page.getByText(/Boys|Girls/i).first()).toBeVisible();
  expect(errors).toEqual([]);
});
