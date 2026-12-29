import { expect, test, type Page } from '@playwright/test';
import { goInApp, watchErrors } from '../support';

const SAMPLE_PASSWORD = 'pulikkal123';

async function installAndroidShellInitScript(page: Page) {
  await page.addInitScript(() => {
    const win = window as unknown as {
      __PULIKKAL_ANDROID__?: Record<string, unknown>;
      ReactNativeWebView?: { postMessage: (raw: string) => void };
      __pulikkalAndroidReceive?: (msg: unknown) => void;
      __androidPosted?: Array<{ id?: string; type: string; payload?: Record<string, unknown> }>;
      __androidStoredToken?: string | null;
    };

    const posted: Array<{ id?: string; type: string; payload?: Record<string, unknown> }> = [];
    win.__androidPosted = posted;
    let pushOn = false;

    win.__PULIKKAL_ANDROID__ = {
      version: '0.2.0',
      pushConfigured: true,
      updatesEnabled: true,
    };

    win.ReactNativeWebView = {
      postMessage(raw: string) {
        const msg = JSON.parse(raw) as { id?: string; type: string; payload?: Record<string, unknown> };
        posted.push(msg);
        if (!msg.id) return;

        const reply = (result: unknown) => {
          setTimeout(() => {
            win.__pulikkalAndroidReceive?.({ kind: 'response', id: msg.id, ok: true, result });
          }, 0);
        };

        switch (msg.type) {
          case 'get_bootstrap':
            reply({
              token: win.__androidStoredToken ?? null,
              version: '0.2.0',
              pushConfigured: true,
              updatesEnabled: true,
            });
            break;
          case 'set_token':
            win.__androidStoredToken = String(msg.payload?.token ?? '');
            reply({ ok: true });
            break;
          case 'clear_token':
            win.__androidStoredToken = null;
            reply({ ok: true });
            break;
          case 'push_status':
            reply({
              configured: true,
              choice: pushOn ? 'on' : 'off',
              permission: pushOn ? 'granted' : 'askable',
              isOn: pushOn,
              shouldPrompt: false,
              deviceLabel: 'TestPhone',
            });
            break;
          case 'push_request_token':
            reply({
              permission: 'granted',
              token: 'ExponentPushToken[e2e-test-token-12345]',
              deviceLabel: 'TestPhone',
            });
            break;
          case 'push_save_state':
            pushOn = msg.payload?.choice === 'on';
            reply({ ok: true });
            break;
          case 'push_get_stored_token':
            reply({ token: null });
            break;
          case 'update_info':
            reply({ enabled: true, version: '0.2.0', state: 'idle' });
            break;
          case 'update_check':
            reply({ enabled: true, version: '0.2.0', state: 'latest' });
            break;
          default:
            reply({ ok: true });
        }
      },
    };
  });
}

async function fireHardwareBack(page: Page) {
  await page.evaluate(() => {
    const win = window as unknown as {
      __pulikkalAndroidReceive?: (msg: unknown) => void;
    };
    win.__pulikkalAndroidReceive?.({ kind: 'event', event: 'hardware_back' });
  });
}

async function openPhoneProfileMenu(page: Page) {
  await page.getByTestId('bottom-nav').getByRole('button', { name: 'More' }).click();
  const userBtn = page.getByTestId('sidebar-user-button').last();
  await expect(userBtn).toBeVisible();
  await userBtn.click();
}

async function assertBottomNavVisibleAndUnclipped(page: Page) {
  const nav = page.getByTestId('bottom-nav');
  await expect(nav).toBeVisible();
  const box = await nav.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.height).toBeGreaterThanOrEqual(64);
  const vp = page.viewportSize()!;
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function signInOnAppLogin(page: Page, login: string) {
  await page.goto('/app/login');
  const form = page.getByTestId('password-sign-in-form');
  await expect(form).toBeVisible();
  await form.getByLabel('Gmail or user ID').fill(login);
  await form.getByLabel('Password').fill(SAMPLE_PASSWORD);
  await form.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Android WebView shell 1:1 parity (D-127)', () => {
  test.beforeEach(async ({ page }) => {
    const vp = page.viewportSize();
    test.skip(!vp || vp.width > 480, 'Android WebView shell checks run at 360px phone viewport');
    await installAndroidShellInitScript(page);
  });

  test('Super Admin unified /app/login, taskbar visibility, ProfileMenu Android items, and D-122 hardware Back', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await signInOnAppLogin(page, 'owner@test');
    await expect(page).toHaveURL(/\/admin$/);

    await assertBottomNavVisibleAndUnclipped(page);

    // ProfileMenu inside More drawer shows Android Notifications + Check for update on /admin
    await openPhoneProfileMenu(page);
    await expect(page.getByTestId('android-menu-notifications')).toBeVisible();
    await expect(page.getByTestId('android-menu-update')).toContainText('v0.2.0');

    // Hardware Back closes open menu first, then closes More drawer, without leaving /admin
    await fireHardwareBack(page);
    await expect(page.getByTestId('android-menu-notifications')).toBeHidden();
    await fireHardwareBack(page);
    await expect(page).toHaveURL(/\/admin$/);

    // Open Pulikkal branch from the Overview card -> staff taskbar visible -> open Students
    await page.getByRole('button', { name: 'Open branch' }).first().click();
    await expect(page).toHaveURL(/\/b\/pulikkal$/);
    await assertBottomNavVisibleAndUnclipped(page);

    await page.getByTestId('bottom-nav').getByRole('button', { name: 'Students' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students$/);

    // Keyboard visibility event hides BottomNav cleanly under adjustResize and stays hidden even if visualViewport resizes
    await page.evaluate(() => {
      const win = window as unknown as { __pulikkalAndroidReceive?: (msg: unknown) => void };
      win.__pulikkalAndroidReceive?.({
        kind: 'event',
        event: 'keyboard_visibility',
        payload: { open: true },
      });
      window.visualViewport?.dispatchEvent(new Event('resize'));
    });
    await expect(page.getByTestId('bottom-nav')).toBeHidden();
    await page.evaluate(() => {
      const win = window as unknown as { __pulikkalAndroidReceive?: (msg: unknown) => void };
      win.__pulikkalAndroidReceive?.({
        kind: 'event',
        event: 'keyboard_visibility',
        payload: { open: false },
      });
    });
    await expect(page.getByTestId('bottom-nav')).toBeVisible();

    // Hardware Back: Students -> /b/pulikkal -> /admin -> confirm_exit
    await fireHardwareBack(page);
    await expect(page).toHaveURL(/\/b\/pulikkal$/);

    await fireHardwareBack(page);
    await expect(page).toHaveURL(/\/admin$/);

    await fireHardwareBack(page);
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const posted = (
            window as unknown as {
              __androidPosted?: Array<{ type: string; payload?: Record<string, unknown> }>;
            }
          ).__androidPosted;
          return posted?.some(
            (m) => m.type === 'back_result' && m.payload?.result === 'confirm_exit',
          );
        }),
      )
      .toBe(true);

    expect(errors).toEqual([]);
  });

  test('Staff unified login, Past students Excel + Receipt PDF share bridge, and logout cleanup', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await signInOnAppLogin(page, 'staff.a');
    await expect(page).toHaveURL(/\/b\/pulikkal$/);
    await assertBottomNavVisibleAndUnclipped(page);

    // Open More drawer -> Past students -> Download Excel -> bridges share_file (.xlsx)
    await page.getByTestId('bottom-nav').getByRole('button', { name: 'More' }).click();
    await page.getByRole('link', { name: 'Past students' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/past-students$/);
    await page.getByRole('button', { name: /Download Excel/i }).click();

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const posted = (
            window as unknown as {
              __androidPosted?: Array<{ type: string; payload?: Record<string, unknown> }>;
            }
          ).__androidPosted;
          return posted?.some(
            (m) =>
              m.type === 'share_file' &&
              typeof m.payload?.fileName === 'string' &&
              m.payload.fileName.endsWith('.xlsx') &&
              typeof m.payload?.base64 === 'string' &&
              m.payload.base64.length > 50,
          );
        }),
      )
      .toBe(true);

    // Open Receipt -> Download PDF -> bridges share_file (.pdf)
    await goInApp(page, '/b/pulikkal/payments/2/receipt');
    await expect(page.getByText('PLK-R-000002')).toBeVisible();
    await page.getByRole('button', { name: 'Download PDF', exact: true }).click();

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const posted = (
            window as unknown as {
              __androidPosted?: Array<{ type: string; payload?: Record<string, unknown> }>;
            }
          ).__androidPosted;
          return posted?.some(
            (m) =>
              m.type === 'share_file' &&
              typeof m.payload?.fileName === 'string' &&
              m.payload.fileName.endsWith('.pdf') &&
              typeof m.payload?.base64 === 'string' &&
              m.payload.base64.length > 50,
          );
        }),
      )
      .toBe(true);

    // Sign out clears token and returns to /app/login
    await openPhoneProfileMenu(page);
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/app\/login$/);
    const cleared = await page.evaluate(() => {
      const posted = (window as unknown as { __androidPosted?: Array<{ type: string }> })
        .__androidPosted;
      return posted?.some((m) => m.type === 'clear_token');
    });
    expect(cleared).toBe(true);

    expect(errors).toEqual([]);
  });

  test('Instructor and Vehicle In-charge roles get their exact bottom taskbar and Android ProfileMenu', async ({
    page,
  }) => {
    const errors = watchErrors(page);

    await signInOnAppLogin(page, 'instructor.a');
    await expect(page).toHaveURL(/\/b\/pulikkal$/);
    await assertBottomNavVisibleAndUnclipped(page);
    await expect(page.getByTestId('bottom-nav')).toContainText('My students');
    await openPhoneProfileMenu(page);
    await expect(page.getByTestId('android-menu-notifications')).toBeVisible();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/app\/login$/);

    await signInOnAppLogin(page, 'vehicle.a');
    await expect(page).toHaveURL(/\/b\/pulikkal$/);
    await assertBottomNavVisibleAndUnclipped(page);
    await expect(page.getByTestId('bottom-nav')).toContainText('Vehicle log');
    await openPhoneProfileMenu(page);
    await expect(page.getByTestId('android-menu-notifications')).toBeVisible();

    expect(errors).toEqual([]);
  });
});
