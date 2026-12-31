import { expect, test } from '@playwright/test';
import { watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-08: create Road Safety Class with group, mark attendance on date, create next class', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/safety-classes');

  await expect(page.getByRole('heading', { level: 1, name: /Road Safety/i })).toBeVisible();
  await page.getByRole('button', { name: 'New class' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('input[type="date"]').fill('2026-12-20');
  await dialog.getByLabel(/Start time/i).fill('10:00');
  await dialog.getByLabel(/Place/i).fill('Main Hall');

  // Tick the seed's Boys group inside the By group tab
  const groupCheck = dialog.getByRole('checkbox', { name: 'Pulikkal Boys Dec 2026' });
  await groupCheck.click();

  await dialog.getByRole('button', { name: 'Create class' }).click();
  await expect(page).toHaveURL(/\/b\/pulikkal\/safety-classes\/\d+/);

  // D-143: the class page names the group it tells on WhatsApp.
  await expect(page.getByText('Tells on WhatsApp:').locator('..')).toContainText(
    'Pulikkal Boys Dec 2026',
  );

  // Mark attendance on the class date (2026-12-20). The invitees load after the page opens, so
  // wait for them before counting the rows.
  const presentBtns = page.getByRole('button', { name: /^Present$/i });
  const absentBtns = page.getByRole('button', { name: /^Absent$/i });
  await expect(presentBtns.first()).toBeVisible();
  const count = await presentBtns.count();
  // On a phone the last rows of the page can sit under the bottom navigation; move the row into the
  // middle of the screen first, so the tap reaches the button.
  const reveal = (button: ReturnType<typeof page.getByRole>) =>
    button.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  if (count >= 2) {
    await reveal(presentBtns.nth(0));
    await presentBtns.nth(0).click();
    await reveal(absentBtns.nth(1));
    await absentBtns.nth(1).click();
  } else if (count === 1) {
    await reveal(absentBtns.nth(0));
    await absentBtns.nth(0).click();
  }
  await page.getByRole('button', { name: 'Save attendance' }).click();

  // Create next class for absent/unmarked students
  await page.getByRole('button', { name: 'Create next class' }).click();
  const nextDialog = page.getByRole('dialog');
  await expect(nextDialog).toBeVisible();
  await nextDialog.locator('input[type="date"]').fill('2026-12-27');
  await nextDialog.getByLabel(/Start time/i).fill('10:00');
  await nextDialog.getByRole('button', { name: /Create/i }).click();

  await expect(page).toHaveURL(/\/b\/pulikkal\/safety-classes\/\d+/);
  expect(errors).toEqual([]);
});
