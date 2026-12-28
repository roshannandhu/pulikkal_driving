import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, goInApp, watchErrors } from '../support';
import { signOutInApp, startFlow } from './start';
import { switchUser } from './users';

// D-121: the Super Admin sets a starting password and can reset it; the person must then choose
// their own. The mock keeps its data only while the page is not reloaded, so every move is in-app.
const NEW_EMAIL = 'new.person@test';
const NEW_NAME = 'New Person';
const HELP_LINE = 'First time? Use the password the office gave you, or sign in with Google.';

function userRow(page: Page, email: string): Locator {
  const phone = (page.viewportSize()?.width ?? 1280) < 768;
  // Inside the page only: a toast is a list item too, and it names the email.
  return page.locator('#main-content').getByRole(phone ? 'listitem' : 'row').filter({ hasText: email });
}

/** The Password column is hidden between 768 and 1279 px (docs/09 SCR-ADMIN-USERS). */
function passwordColumnShown(page: Page): boolean {
  const width = page.viewportSize()?.width ?? 1280;
  return width < 768 || width >= 1280;
}

async function expectSheetFits(page: Page, dialog: Locator, buttons: string[]): Promise<void> {
  if ((page.viewportSize()?.width ?? 1280) >= 768) return;
  await expectNoSidewaysScroll(page);
  for (const name of buttons) {
    const box = await dialog.getByRole('button', { name, exact: true }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
}

async function passwordSignIn(page: Page, login: string, password: string): Promise<void> {
  await goInApp(page, '/b/pulikkal/login');
  const form = page.getByTestId('password-sign-in-form');
  await expect(form).toBeVisible();
  await form.getByLabel('Gmail or user ID').fill(login);
  await form.getByLabel('Password').fill(password);
  await form.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !/login/.test(url.pathname), { timeout: 10_000 });
}

async function openProfileMenu(page: Page): Promise<void> {
  const avatar = page.getByTestId('topbar-avatar-button');
  if (await avatar.isVisible()) {
    await avatar.click();
  } else {
    await page.getByTestId('bottom-nav').getByRole('button', { name: /More/i }).click();
    await page.getByTestId('drawer-sidebar').getByTestId('sidebar-user-button').click();
  }
}

test('T-E2E-31: a starting password, a reset and the forced change (D-121)', async ({ page }) => {
  const errors = watchErrors(page);
  await startFlow(page, 'owner@test', '/admin/users');
  await expect(userRow(page, 'staff.a@test')).toBeVisible();

  // Add a user: a 5-character starting password is refused, a good one is saved.
  await page.getByRole('button', { name: 'Add user' }).click();
  const add = page.getByRole('dialog', { name: 'Add user' });
  await add.getByLabel('Gmail address').fill(NEW_EMAIL);
  await add.getByLabel('Name').fill(NEW_NAME);
  await add.getByLabel('Starting password').fill('short');
  await add.getByRole('button', { name: 'Save' }).click();
  await expect(add.getByText('Use at least 8 characters.')).toBeVisible();
  await expect(userRow(page, NEW_EMAIL)).toHaveCount(0);
  await add.getByLabel('Starting password').fill('start-1234');
  await add.getByRole('button', { name: 'Save' }).click();
  await expect(
    page.getByText(`${NEW_NAME} can now sign in with ${NEW_EMAIL} and the starting password.`).first(),
  ).toBeVisible();
  await expect(add).toBeHidden();
  if (passwordColumnShown(page)) {
    await expect(userRow(page, NEW_EMAIL).getByText('Starting password', { exact: true })).toBeVisible();
  }

  // Reset the password of staff.a: the empty field is refused first.
  const staffRow = userRow(page, 'staff.a@test');
  await staffRow.getByRole('button', { name: 'Reset password' }).click();
  const reset = page.getByRole('dialog', { name: 'Reset password for Priya?' });
  await expect(reset).toBeVisible();
  await expectSheetFits(page, reset, ['Reset password', 'Go back']);
  await reset.getByRole('button', { name: 'Reset password' }).click();
  await expect(reset.getByText('Use at least 8 characters.')).toBeVisible();
  await reset.getByLabel('New starting password').fill('office-3456');
  await reset.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByText('Password reset for Priya.').first()).toBeVisible();
  await expect(reset).toBeHidden();
  if (passwordColumnShown(page)) {
    await expect(staffRow.getByText('Starting password', { exact: true })).toBeVisible();
  }

  // One's own row has Edit and no Reset password.
  const ownRow = userRow(page, 'owner@test');
  await expect(ownRow.getByRole('button', { name: 'Edit' })).toBeVisible();
  await expect(ownRow.getByRole('button', { name: 'Reset password' })).toHaveCount(0);

  // The login page tells a new person what to do.
  await signOutInApp(page);
  await page.waitForURL(/\/login/);
  await goInApp(page, '/b/pulikkal/login');
  await expect(page.getByText(HELP_LINE)).toBeVisible();

  // The new person signs in and cannot get past "Choose your own password".
  await passwordSignIn(page, NEW_EMAIL, 'start-1234');
  const forced = page.getByRole('dialog', { name: 'Choose your own password' });
  await expect(forced).toBeVisible();
  await expect(forced.getByRole('button', { name: /close/i })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(forced).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(forced).toBeVisible();
  await goInApp(page, '/b/pulikkal/students');
  await expect(forced).toBeVisible();
  await expectSheetFits(page, forced, ['Save password', 'Sign out']);

  await forced.getByLabel('New password', { exact: true }).fill('my-own-5678');
  await forced.getByLabel('Repeat new password').fill('other-own-5678');
  await forced.getByRole('button', { name: 'Save password' }).click();
  await expect(forced.getByText('The two passwords are not the same.')).toBeVisible();
  await forced.getByLabel('Repeat new password').fill('my-own-5678');
  await forced.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('Password saved.').first()).toBeVisible();
  await expect(forced).toBeHidden();

  // From now on a change asks for the current password.
  await openProfileMenu(page);
  await page.getByRole('menuitem', { name: 'Password', exact: true }).click();
  const change = page.getByRole('dialog', { name: 'Change password' });
  await expect(change.getByLabel('Current password')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(change).toBeHidden();
  // On a phone the profile menu was opened from the More drawer, which is still open behind it.
  const drawer = page.getByTestId('drawer-sidebar');
  if (await drawer.isVisible()) await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();

  // Their own password signs in, and the dialog does not come back.
  await signOutInApp(page);
  await page.waitForURL(/\/login/);
  await passwordSignIn(page, NEW_EMAIL, 'my-own-5678');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('dialog', { name: 'Choose your own password' })).toHaveCount(0);

  // The owner now reads "Set" on that row.
  await switchUser(page, 'owner@test');
  await goInApp(page, '/admin/users');
  await expect(userRow(page, NEW_EMAIL)).toBeVisible();
  if (passwordColumnShown(page)) {
    await expect(userRow(page, NEW_EMAIL).getByText('Set', { exact: true })).toBeVisible();
  }

  // The person whose password was reset can sign out from the dialog.
  await signOutInApp(page);
  await page.waitForURL(/\/login/);
  await passwordSignIn(page, 'staff.a@test', 'office-3456');
  const staffForced = page.getByRole('dialog', { name: 'Choose your own password' });
  await expect(staffForced).toBeVisible();
  await staffForced.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login/);

  expect(errors).toEqual([]);
});
