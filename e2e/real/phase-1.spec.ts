import { expect, type Page, test } from '@playwright/test';
import { signOutInApp } from '../flows/start';
import { expectNoSidewaysScroll, watchErrors } from '../support';

async function localSignIn(page: Page, loginPath: string, email: string): Promise<void> {
  await page.goto(loginPath);
  const panel = page.getByTestId('local-sign-in-panel');
  await expect(panel).toBeVisible();
  await panel.getByLabel('Sign in as').selectOption(email);
  await panel.getByRole('button', { name: 'Sign in' }).click();
}

async function signOutFromShell(page: Page, width: number): Promise<void> {
  if (width < 768) {
    const drawer = page.getByTestId('drawer-sidebar');
    if (await drawer.isVisible()) {
      await drawer.getByTestId('sidebar-user-button').click();
      await page.getByRole('menuitem', { name: /Sign out/i }).click();
      return;
    }
  }
  await expect(page.getByTestId(width < 768 ? 'bottom-nav' : 'topbar-avatar-button')).toBeVisible();
  await signOutInApp(page);
}

async function openProfileMenu(page: Page, width: number): Promise<void> {
  if (width >= 768) {
    await page.getByTestId('topbar-avatar-button').click();
  } else {
    const drawer = page.getByTestId('drawer-sidebar');
    if (!(await drawer.isVisible())) {
      await page.getByTestId('bottom-nav').getByRole('button', { name: /More/i }).click();
      await expect(drawer).toBeVisible();
    }
    await drawer.getByTestId('sidebar-user-button').click();
  }
}

async function openProfileMenuItem(page: Page, width: number, itemName: RegExp): Promise<void> {
  await openProfileMenu(page, width);
  await page.getByRole('menuitem', { name: itemName }).click();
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
      await expect(sidebar.getByRole('link', { name: 'Students', exact: true })).toBeVisible();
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

  test('T-E2E-26 password sign-in, wrong password, User ID, Password change, and Vehicle In-charge against real API (P1-T23)', async ({
    page,
  }, testInfo) => {
    const errors = watchErrors(page);
    const width = testInfo.project.name.includes('360')
      ? 360
      : testInfo.project.name.includes('768')
        ? 768
        : 1280;
    let syntheticIp = `198.51.100.${width === 360 ? 36 : width === 768 ? 76 : 128}`;
    await page.route('**/api/**', async (route) => {
      const headers = { ...route.request().headers(), 'cf-connecting-ip': syntheticIp };
      await route.continue({ headers });
    });

    await page.goto('/b/pulikkal/login');
    const pwForm = page.getByTestId('password-sign-in-form');
    await expect(pwForm).toBeVisible();

    // Wrong password shows BAD_CREDENTIALS message
    await pwForm.getByLabel('Gmail or user ID').fill('staff.a');
    await pwForm.getByLabel('Password').fill('wrongpass99');
    await pwForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    // Right sample password signs in with user ID
    await pwForm.getByLabel('Password').fill('pulikkal123');
    await pwForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);

    // Change User ID from Profile menu, then restore it
    const tempUserId = `priya_${width}`;
    await openProfileMenuItem(page, width, /^User ID$/i);
    const uidDialog = page.getByRole('dialog', { name: 'User ID' });
    await expect(uidDialog).toBeVisible();
    await uidDialog.getByLabel('User ID').fill(tempUserId);
    await uidDialog.getByRole('button', { name: 'Save' }).click();
    await expect(uidDialog).toBeHidden();

    await openProfileMenuItem(page, width, /^User ID$/i);
    await expect(uidDialog.getByLabel('User ID')).toHaveValue(tempUserId);
    await uidDialog.getByLabel('User ID').fill('staff.a');
    await uidDialog.getByRole('button', { name: 'Save' }).click();
    await expect(uidDialog).toBeHidden();

    // Change Password from Profile menu, sign out, sign in with new password, then restore
    await openProfileMenuItem(page, width, /^Password$/i);
    const pwDialog = page.getByRole('dialog', { name: /Change password|Set password/i });
    await expect(pwDialog).toBeVisible();
    await pwDialog.getByLabel('Current password').fill('pulikkal123');
    await pwDialog.getByLabel('New password', { exact: true }).fill('pulikkal456');
    await pwDialog.getByLabel('Repeat new password').fill('pulikkal456');
    await pwDialog.getByRole('button', { name: 'Save' }).click();
    await expect(pwDialog).toBeHidden();

    // Close More drawer if open on mobile before signing out cleanly
    if (width < 768) {
      const drawer = page.getByTestId('drawer-sidebar');
      if (await drawer.isVisible()) {
        await drawer.getByTestId('sidebar-user-button').click();
        await page.getByRole('menuitem', { name: /Sign out/i }).click();
      } else {
        await signOutFromShell(page, width);
      }
    } else {
      await signOutFromShell(page, width);
    }
    await expect(page).toHaveURL(/\/b\/pulikkal\/login/);

    await pwForm.getByLabel('Gmail or user ID').fill('staff.a');
    await pwForm.getByLabel('Password').fill('pulikkal456');
    await pwForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);

    // Restore original password so later viewport runs use pulikkal123
    await openProfileMenuItem(page, width, /^Password$/i);
    await expect(pwDialog).toBeVisible();
    await pwDialog.getByLabel('Current password').fill('pulikkal456');
    await pwDialog.getByLabel('New password', { exact: true }).fill('pulikkal123');
    await pwDialog.getByLabel('Repeat new password').fill('pulikkal123');
    await pwDialog.getByRole('button', { name: 'Save' }).click();
    await expect(pwDialog).toBeHidden();

    if (width < 768) {
      const drawer = page.getByTestId('drawer-sidebar');
      if (await drawer.isVisible()) {
        await drawer.getByTestId('sidebar-user-button').click();
        await page.getByRole('menuitem', { name: /Sign out/i }).click();
      } else {
        await signOutFromShell(page, width);
      }
    } else {
      await signOutFromShell(page, width);
    }
    await expect(page).toHaveURL(/\/b\/pulikkal\/login/);

    // Forgot password screen + invalid reset link state
    await pwForm.getByRole('link', { name: /Forgot password/i }).click();
    await expect(page).toHaveURL(/\/forgot-password/);
    await page.getByLabel('Gmail or user ID').fill('staff.a');
    await page.getByRole('button', { name: /Send reset link/i }).click();
    await expect(
      page.getByText(/If this account exists, a link was sent to its Gmail/i),
    ).toBeVisible();

    await page.goto('/reset-password');
    await expect(page.getByRole('alert')).toBeVisible();

    // Vehicle In-charge signs in with password, sees Password + User ID in profile menu, and stays on vehicle log
    await page.goto('/b/pulikkal/login');
    await pwForm.getByLabel('Gmail or user ID').fill('vehicle.a');
    await pwForm.getByLabel('Password').fill('pulikkal123');
    await pwForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
    await openProfileMenu(page, width);
    await expect(page.getByRole('menuitem', { name: /^Password$/i })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /^User ID$/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.goto('/b/pulikkal/students');
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
    await signOutFromShell(page, width);
    await expect(page).toHaveURL(/\/b\/pulikkal\/login/);

    // 5 wrong passwords lock staff.b for 15 minutes (using dedicated IP so rate limit stays clear)
    syntheticIp = `198.51.100.${width === 360 ? 236 : width === 768 ? 246 : 254}`;
    await page.goto('/b/branch2/login');
    const b2Form = page.getByTestId('password-sign-in-form');
    await expect(b2Form).toBeVisible();
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await b2Form.getByLabel('Gmail or user ID').fill('staff.b');
      await b2Form.getByLabel('Password').fill('wrongpass99');
      const [res] = await Promise.all([
        page.waitForResponse(
          (r) => r.url().includes('/api/auth/password') && r.request().method() === 'POST',
        ),
        b2Form.getByRole('button', { name: 'Sign in' }).click(),
      ]);
      await expect(page.getByRole('alert')).toBeVisible();
      if (res.status() === 429) {
        break;
      }
    }
    await expect(page.getByRole('alert')).toContainText(/15 minutes|locked|too many wrong passwords/i);

    const unexpectedErrors = errors.filter(
      (e) => !e.includes('status of 401') && !e.includes('status of 429'),
    );
    expect(unexpectedErrors).toEqual([]);
  });

  test('T-E2E-31 D-121 starting password, admin reset, and forced password dialog against real API (P1-T27)', async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const width = testInfo.project.name.includes('360')
      ? 360
      : testInfo.project.name.includes('768')
        ? 768
        : 1280;
    const widthSuffix = width === 360 ? '36' : width === 768 ? '76' : '12';
    const syntheticIp = `198.51.100.${width === 360 ? 136 : width === 768 ? 146 : 156}`;
    await page.route('**/api/**', async (route) => {
      const headers = { ...route.request().headers(), 'cf-connecting-ip': syntheticIp };
      await route.continue({ headers });
    });

    const newEmail = `d121.user.${widthSuffix}@test`;
    const newName = `Start User ${widthSuffix}`;

    // 1. Owner opens /admin/users, checks own row has no Reset password, adds user with starting password
    await localSignIn(page, '/admin/login', 'owner@test');
    await expect(page).toHaveURL(/\/admin\/?$/);
    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();

    const ownerRow = page.locator('tr, [role="listitem"]', { hasText: 'owner@test' }).first();
    await expect(ownerRow).toBeVisible();
    await expect(ownerRow.getByRole('button', { name: 'Reset password' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Add user' }).click();
    const addDialog = page.getByRole('dialog');
    await expect(addDialog).toBeVisible();
    await addDialog.getByLabel(/Gmail address/i).fill(newEmail);
    await addDialog.getByLabel(/^Name/i).fill(newName);
    await addDialog.getByLabel('Starting password').fill('short');
    await addDialog.getByRole('button', { name: 'Save' }).click();
    await expect(addDialog.getByText('Use at least 8 characters.')).toBeVisible();

    await addDialog.getByLabel('Starting password').fill('start-1234');
    await addDialog.getByRole('button', { name: 'Save' }).click();
    await expect(addDialog).toBeHidden();
    await expect(
      page.getByText(`${newName} can now sign in with ${newEmail} and the starting password.`).first(),
    ).toBeVisible();

    const newUserRow = page
      .locator('tr, [role="listitem"]')
      .filter({ hasText: newEmail })
      .first();
    if (width < 768 || width >= 1280) {
      await expect(newUserRow.getByText('Starting password')).toBeVisible();
    }

    // 2. Owner resets staff.a@test password from Users list
    const staffRow = page
      .locator('tr, [role="listitem"]')
      .filter({ hasText: 'staff.a@test' })
      .first();
    await staffRow.getByRole('button', { name: 'Reset password' }).click();
    const resetDialog = page.getByRole('dialog', { name: 'Reset password for Priya?' });
    await expect(resetDialog).toBeVisible();
    if (width < 768) {
      await expectNoSidewaysScroll(page);
      for (const name of ['Reset password', 'Go back']) {
        const box = await resetDialog.getByRole('button', { name }).boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    }
    await resetDialog.getByRole('button', { name: 'Reset password' }).click();
    await expect(resetDialog.getByText('Use at least 8 characters.')).toBeVisible();
    await resetDialog.getByLabel('New starting password').fill('office-3456');
    await resetDialog.getByRole('button', { name: 'Reset password' }).click();
    await expect(resetDialog).toBeHidden();
    await expect(page.getByText('Password reset for Priya.').first()).toBeVisible();
    if (width < 768 || width >= 1280) {
      await expect(staffRow.getByText('Starting password')).toBeVisible();
    }

    // Sign out of admin
    await signOutFromShell(page, width);
    await expect(page).toHaveURL(/\/(?:admin|b\/pulikkal)\/login/);

    // 3. Branch login help line & forced password change dialog for newUser
    await page.goto('/b/pulikkal/login');
    await expect(
      page.getByText('First time? Use the password the office gave you, or sign in with Google.'),
    ).toBeVisible();

    const pwForm = page.getByTestId('password-sign-in-form');
    await pwForm.getByLabel('Gmail or user ID').fill(newEmail);
    await pwForm.getByLabel('Password').fill('start-1234');
    await pwForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);

    const forced = page.getByRole('dialog', { name: 'Choose your own password' });
    await expect(forced).toBeVisible();
    await expect(forced.getByRole('button', { name: /Close/i })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(forced).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(forced).toBeVisible();
    if (width < 768) {
      await expectNoSidewaysScroll(page);
      for (const name of ['Save password', 'Sign out']) {
        const box = await forced.getByRole('button', { name }).boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    }

    await page.goto('/b/pulikkal/students');
    await expect(forced).toBeVisible();

    await forced.getByLabel('New password', { exact: true }).fill('my-own-5678');
    await forced.getByLabel('Repeat new password').fill('different-5678');
    await forced.getByRole('button', { name: 'Save password' }).click();
    await expect(forced.getByText('The two passwords are not the same.')).toBeVisible();

    await forced.getByLabel('Repeat new password').fill('my-own-5678');
    await forced.getByRole('button', { name: 'Save password' }).click();
    await expect(forced).toBeHidden();
    await expect(page.getByText('Password saved.').first()).toBeVisible();

    // Open Profile -> Password -> Change password asks for Current password
    await openProfileMenuItem(page, width, /^Password$/i);
    const changePw = page.getByRole('dialog', { name: 'Change password' });
    await expect(changePw).toBeVisible();
    await expect(changePw.getByLabel('Current password')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(changePw).toBeHidden();

    await signOutFromShell(page, width);
    await expect(page).toHaveURL(/\/b\/pulikkal\/login/);
    await pwForm.getByLabel('Gmail or user ID').fill(newEmail);
    await pwForm.getByLabel('Password').fill('my-own-5678');
    await pwForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
    await expect(page.getByRole('dialog', { name: 'Choose your own password' })).toHaveCount(0);
    await signOutFromShell(page, width);

    // 4. Owner confirms newUser row now shows Set
    await localSignIn(page, '/admin/login', 'owner@test');
    await expect(page).toHaveURL(/\/admin\/?$/);
    await page.goto('/admin/users');
    const updatedUserRow = page
      .locator('tr, [role="listitem"]')
      .filter({ hasText: newEmail })
      .first();
    await expect(updatedUserRow).toBeVisible();
    if (width < 768 || width >= 1280) {
      await expect(updatedUserRow.getByText('Set', { exact: true })).toBeVisible();
    }
    await signOutFromShell(page, width);

    // 5. Sign in as staff.a with starting password -> Sign out from forced dialog -> sign back in and restore pulikkal123
    await page.goto('/b/pulikkal/login');
    await pwForm.getByLabel('Gmail or user ID').fill('staff.a');
    await pwForm.getByLabel('Password').fill('office-3456');
    await pwForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
    const staffForced = page.getByRole('dialog', { name: 'Choose your own password' });
    await expect(staffForced).toBeVisible();
    await staffForced.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/login/);

    await pwForm.getByLabel('Gmail or user ID').fill('staff.a');
    await pwForm.getByLabel('Password').fill('office-3456');
    await pwForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(staffForced).toBeVisible();
    await staffForced.getByLabel('New password', { exact: true }).fill('pulikkal123');
    await staffForced.getByLabel('Repeat new password').fill('pulikkal123');
    await staffForced.getByRole('button', { name: 'Save password' }).click();
    await expect(staffForced).toBeHidden();

    const unexpectedErrors = errors.filter((e) => !e.includes('status of 401'));
    expect(unexpectedErrors).toEqual([]);
  });
});
