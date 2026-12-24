import { expect, type Page, test } from '@playwright/test';
import { signOutInApp } from '../flows/start';
import { watchErrors } from '../support';

async function localSignIn(page: Page, loginPath: string, email: string): Promise<void> {
  await page.goto(loginPath);
  const panel = page.getByTestId('local-sign-in-panel');
  await expect(panel).toBeVisible();
  await panel.getByLabel('Sign in as').selectOption(email);
  await panel.getByRole('button', { name: 'Sign in' }).click();
}

async function signOutFromShell(page: Page, width: number): Promise<void> {
  await expect(page.getByTestId(width < 768 ? 'bottom-nav' : 'topbar-avatar-button')).toBeVisible();
  await signOutInApp(page);
}

test.describe('Phase 1 real API checks (P1-T05, P1-T16, P1-T17, P1-T19)', () => {
  test('T-AUTH-09 rejects unsafe /desktop-login ports and allows 1024..65535', async ({ page }) => {
    const errors = watchErrors(page);
    const validState = 'a'.repeat(43);

    for (const badPort of ['80', '1023', '65536', 'abc', '3000@evil.example']) {
      await page.goto(
        `/desktop-login?port=${encodeURIComponent(badPort)}&slug=pulikkal&state=${validState}`,
      );
      await expect(page.getByText(/This page must be opened from the desktop app/i)).toBeVisible();
    }

    for (const okPort of ['1024', '65535']) {
      await page.goto(`/desktop-login?port=${okPort}&slug=pulikkal&state=${validState}`);
      await expect(page.getByTestId('local-sign-in-panel')).toBeVisible();
    }

    expect(errors.filter((e) => !e.includes('status of 401'))).toEqual([]);
  });

  test('P1-T16 guards, branch isolation, role nav, sign-out and SCR-NOT-FOUND against real local API', async ({
    page,
  }, testInfo) => {
    const errors = watchErrors(page);

    // 1. Staff A signs in at Pulikkal branch login
    await localSignIn(page, '/b/pulikkal/login', 'staff.a@test');
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);

    // Cross-branch route redirects back to own branch; direct X-Branch call is refused with 403
    await page.goto('/b/branch2/students');
    await page.waitForURL(/\/b\/pulikkal\/?$/);

    const forbidden = await page.evaluate(async () => {
      const res = await fetch('/api/test/branch-ping', { headers: { 'X-Branch': 'branch2' } });
      return { status: res.status, body: (await res.json()) as { error: { code: string } } };
    });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('BRANCH_FORBIDDEN');

    // Frame check by viewport width (T-UI-02)
    const width = testInfo.project.name.includes('360')
      ? 360
      : testInfo.project.name.includes('768')
        ? 768
        : 1280;
    if (width < 768) {
      await expect(page.getByTestId('bottom-nav')).toBeVisible();
    } else if (width < 1024) {
      await expect(page.getByLabel('Open navigation menu')).toBeVisible();
    } else {
      await expect(page.getByTestId('desktop-sidebar')).toBeVisible();
    }

    // Unknown route renders Not Found
    await page.goto('/no-such-page-xyz');
    await expect(page.getByText(/Page not found/i)).toBeVisible();

    await page.goto('/b/pulikkal');
    await signOutFromShell(page, width);
    await expect(page).toHaveURL(/\/b\/pulikkal\/login/);

    // 2. Instructor signs in -> lands on instructor home (/b/pulikkal), sees restricted nav
    await localSignIn(page, '/b/pulikkal/login', 'instructor.a@test');
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
    await expect(page.getByRole('heading', { name: /Hello, Arun/i })).toBeVisible();
    if (width >= 1024) {
      const sidebar = page.getByTestId('desktop-sidebar');
      await expect(sidebar.getByRole('link', { name: 'My students' })).toBeVisible();
      await expect(sidebar.getByRole('link', { name: 'Payments' })).toHaveCount(0);
    }

    await signOutFromShell(page, width);
    await expect(page).toHaveURL(/\/b\/pulikkal\/login/);

    // 3. Vehicle In-charge signs in -> lands on /b/pulikkal
    await localSignIn(page, '/b/pulikkal/login', 'vehicle.a@test');
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);

    // Filter out expected HTTP status console logs from unauthenticated 401, intentional 403 branch test, and unbuilt 404 endpoints
    const unexpectedErrors = errors.filter(
      (e) => !e.includes('status of 401') && !e.includes('status of 403') && !e.includes('status of 404'),
    );
    expect(unexpectedErrors).toEqual([]);
  });

  test('P1-T17 & T-E2E-10 Super Admin branches, users, real-API deactivation cutoff, and audit log', async ({
    page,
    browser,
  }) => {
    const errors = watchErrors(page);

    // Verify P1-T19: no "Mock data" badge when connected to real API
    await page.goto('/admin/login');
    await expect(page.getByText('Mock data')).toHaveCount(0);

    await localSignIn(page, '/admin/login', 'owner@test');
    await expect(page).toHaveURL(/\/admin\/?$/);

    // Branches screen (EP-ADM-01)
    await page.goto('/admin/branches');
    await expect(page.getByRole('heading', { name: 'Branches' })).toBeVisible();
    await expect(page.getByLabel('Branch name for pulikkal')).toBeVisible();
    await expect(page.getByLabel('Branch name for branch2')).toBeVisible();

    // Users screen (EP-ADM-04, 05, 06)
    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();

    const suffix = Date.now();
    const uniqueEmail = `e2e.staff.${suffix}@test`;
    const staffName = `E2E Staff ${suffix}`;
    await page.getByRole('button', { name: 'Add user' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(/Gmail address/i).fill(uniqueEmail);
    await dialog.getByLabel(/^Name/i).fill(staffName);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(staffName).first()).toBeVisible();

    // Second browser context signs in as the newly created user via /api/test/session
    const staffCtx = await browser.newContext();
    const staffPage = await staffCtx.newPage();
    await staffPage.goto('/b/pulikkal/login');
    const signed = await staffPage.evaluate(async (email) => {
      const res = await fetch('/api/test/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, client: 'web' }),
      });
      return res.status;
    }, uniqueEmail);
    expect(signed).toBe(200);
    await staffPage.goto('/b/pulikkal');
    await expect(staffPage).toHaveURL(/\/b\/pulikkal\/?$/);

    // Owner switches the user off -> session revoked immediately (T-AUTH-06 / T-E2E-10 real API)
    const userSwitch = page.getByRole('switch', { name: new RegExp(`Active ${staffName}`, 'i') });
    await userSwitch.click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Switch off' }).click();
    await expect(userSwitch).toHaveAttribute('aria-checked', 'false');

    // Next click/reload by deactivated user returns them to login
    await staffPage.reload();
    await expect(staffPage).toHaveURL(/\/b\/pulikkal\/login/);
    await staffCtx.close();

    // Audit log screen (EP-ADM-08) shows real central audit events
    await page.goto('/admin/audit');
    await expect(page.getByRole('heading', { name: 'Activity log' })).toBeVisible();
    await expect(page.getByText(new RegExp(staffName, 'i')).first()).toBeVisible();

    // Filter out expected HTTP status console logs from unauthenticated 401 and unbuilt B05/B08 404 endpoints
    const unexpectedErrors = errors.filter(
      (e) => !e.includes('status of 401') && !e.includes('status of 404'),
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
