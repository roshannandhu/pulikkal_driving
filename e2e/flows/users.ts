import { expect, type Page } from '@playwright/test';

/**
 * Signs out in the app and signs in as another sample user with the local sign-in panel of the
 * login page (docs/17 section 3). No reload: the mock keeps the data and the controls.
 * Every click has its own timeout, so a blocked click names the problem instead of waiting for the
 * whole test to time out.
 */
export async function switchUser(page: Page, email: string): Promise<void> {
  const avatar = page.getByTestId('topbar-avatar-button');
  if (await avatar.isVisible()) {
    await avatar.click({ timeout: 10_000 });
  } else {
    await page
      .getByTestId('bottom-nav')
      .getByRole('button', { name: /More/i })
      .click({ timeout: 10_000 });
    await page
      .getByTestId('drawer-sidebar')
      .getByTestId('sidebar-user-button')
      .click({ timeout: 10_000 });
  }
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click({ timeout: 10_000 });

  const panel = page.getByTestId('local-sign-in-panel');
  await expect(panel).toBeVisible({ timeout: 10_000 });
  await page.getByLabel('Other email (optional)').fill(email);
  await panel.getByRole('button', { name: 'Sign in', exact: true }).click({ timeout: 10_000 });
  // The login page sends the user home after the sign-in answer. Wait for that, so a later
  // navigation of the test is not overtaken by it.
  await page.waitForURL((url) => !/login/.test(url.pathname), { timeout: 10_000 });
  await page.waitForLoadState('networkidle');
}
