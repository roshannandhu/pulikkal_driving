import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test('T-E2E-22: the owner adds a Vehicle In-charge; the in-charge sees only the vehicle log and every other address returns home (D-109)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'owner@test', '/admin/users');
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();

  // 1. The owner: four roles; the staff list holds people with no login, instructors or not.
  await page.getByRole('button', { name: 'Add user' }).click();
  const dialog = page.getByRole('dialog');
  const roles = ['Owner', 'Branch staff', 'Instructor', 'Vehicle In-charge'];
  const radios = dialog.getByRole('radio');
  if ((await radios.count()) > 0) {
    await expect(radios).toHaveText(roles);
    await dialog.getByRole('radio', { name: 'Vehicle In-charge' }).click();
  } else {
    // Below 768 px the role is a select with the same four.
    await expect(dialog.getByLabel('Role').locator('option')).toHaveText(roles);
    await dialog.getByLabel('Role').selectOption('vehicle_incharge');
  }
  await expect(
    dialog.getByText('The person must first be added under Staff and salary in that branch.'),
  ).toBeVisible();
  await expect(dialog.getByText('A Vehicle In-charge sees only the vehicle log.')).toBeVisible();

  const staffRecord = dialog.getByLabel('Staff record');
  await expect(staffRecord.locator('option', { hasText: 'Suresh' })).toHaveCount(1);
  // Arun, Priya and Ravi have a login.
  await expect(staffRecord.locator('option', { hasText: /Arun|Priya|Ravi/ })).toHaveCount(0);

  await dialog.getByLabel('Gmail address').fill('suresh.vi@test');
  await dialog.getByLabel('Name').fill('Suresh');
  await staffRecord.selectOption({ label: 'Suresh' });
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Suresh can now sign in with suresh.vi@test.').first()).toBeVisible();
  await expect(
    page
      .locator('tr, [role="listitem"]')
      .filter({ hasText: 'suresh.vi@test' })
      .getByText('Vehicle In-charge'),
  ).toBeVisible();

  // 2. The in-charge lands on the vehicle log, and it is all there is.
  await switchUser(page, 'vehicle.a@test');
  await expect(page).toHaveURL(/\/b\/pulikkal$/);
  await expect(page.getByRole('heading', { name: 'Vehicle log', level: 1 })).toBeVisible();

  // One navigation item (the sidebar is in the page at every width; below 1024 px it is a drawer).
  await expect(page.getByTestId('desktop-sidebar').locator('nav a')).toHaveText(['Vehicle log']);
  await expect(page.getByTestId('bottom-nav').locator('button')).toHaveText(['Vehicle log', 'More']);

  // No search, no alerts bell, no payment or "Add student" control. Hidden ones are counted too.
  await expect(page.getByTestId('topbar-search-trigger')).toHaveCount(0);
  await expect(page.getByLabel('Search students')).toHaveCount(0);
  await expect(page.getByText('Alerts', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Add student|Record payment/)).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 3. Each address typed returns to the vehicle log.
  for (const address of [
    '/b/pulikkal/students',
    '/b/pulikkal/money',
    '/b/pulikkal/dues',
    '/b/pulikkal/paperwork',
    '/admin',
  ]) {
    await goInApp(page, address);
    await expect(page, `from ${address}`).toHaveURL(/\/b\/pulikkal$/);
    await expect(page.getByRole('heading', { name: 'Vehicle log', level: 1 })).toBeVisible();
  }

  // 4. No student's name and no other staff member's name is on the page: only Ravi's own entries.
  await expect(page.locator('[aria-label="My entries"]').first()).toBeVisible();
  for (const part of [page.locator('#main-content'), page.getByTestId('desktop-sidebar')]) {
    await expect(part).not.toContainText(/Suresh|Priya|Arun|Ananya|Aarav|Fathima|Karthik|Meera/);
  }

  expect(errors).toEqual([]);
});
