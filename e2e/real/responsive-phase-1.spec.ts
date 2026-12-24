import { expect, type Page, test } from '@playwright/test';
import {
  expectFrameLayout,
  expectNoAxeIssues,
  expectNoSidewaysScroll,
  expectTouchTargets,
  saveScreenshot,
  watchErrors,
} from '../support';

interface RealScreen {
  id: string;
  path: string;
  ready: string;
  frame?: boolean;
  touch?: false;
}

const DESKTOP_STATE = 'e2e-state-0123456789-0123456789-0123456789-0123456789';

const SIGNED_OUT_SCREENS: RealScreen[] = [
  { id: 'SCR-LOGIN-admin', path: '/admin/login', ready: '[data-testid="local-sign-in-panel"]' },
  {
    id: 'SCR-LOGIN-branch',
    path: '/b/pulikkal/login',
    ready: '[data-testid="local-sign-in-panel"]',
  },
  {
    id: 'SCR-LOGIN-desktop',
    path: `/desktop-login?port=43210&slug=pulikkal&state=${DESKTOP_STATE}`,
    ready: '[data-testid="local-sign-in-panel"]',
  },
  { id: 'SCR-NOT-FOUND-public', path: '/no-such-page', ready: 'text=/Page not found/i' },
  { id: 'DEV-COMPONENTS', path: '/dev/components', ready: 'h1' },
  { id: 'DEV-MOTION', path: '/dev/motion', ready: 'h1', touch: false },
];

const OWNER_SCREENS: RealScreen[] = [
  { id: 'SCR-ADMIN-BRANCHES', path: '/admin/branches', ready: '#main-content h1', frame: true },
  { id: 'SCR-ADMIN-USERS', path: '/admin/users', ready: '#main-content h1', frame: true },
  { id: 'SCR-ADMIN-AUDIT', path: '/admin/audit', ready: '#main-content h1', frame: true },
];

const STAFF_SCREENS: RealScreen[] = [
  {
    id: 'SCR-NOT-FOUND-in-app',
    path: '/b/pulikkal/no-such-page',
    ready: 'text=/Page not found/i',
    frame: true,
  },
];

async function signInViaApi(page: Page, email: string): Promise<void> {
  const status = await page.evaluate(async (targetEmail) => {
    const res = await fetch('/api/test/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'pulikkal',
      },
      body: JSON.stringify({ email: targetEmail, client: 'web' }),
    });
    return res.status;
  }, email);
  expect(status).toBe(200);
}

async function checkViewport(
  page: Page,
  screen: RealScreen,
  size: { width: number; height: number },
  errors: string[],
): Promise<void> {
  await page.setViewportSize(size);
  await page.goto(screen.path);
  await expect(page.locator(screen.ready).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');

  await saveScreenshot(page, `real-B02-${screen.id}-${size.width}.png`);
  await expectNoSidewaysScroll(page);
  if (screen.frame) await expectFrameLayout(page, size.width);
  if (size.width < 768 && screen.touch !== false) await expectTouchTargets(page);

  // Check page errors before running axe-core (axe probes external GSI stylesheet via XHR).
  const beforeAxeUnexpected = errors.filter(
    (e) => !e.includes('status of 401') && !e.includes('status of 404'),
  );
  expect(beforeAxeUnexpected).toEqual([]);

  const beforeCount = errors.length;
  await expectNoAxeIssues(page);
  // Drop only axe-core's internal XHR fetch noise against Google's GSI stylesheet.
  const addedDuringAxe = errors
    .slice(beforeCount)
    .filter(
      (e) =>
        !e.includes('accounts.google.com/gsi/style') &&
        !e.includes('Failed to load resource: net::ERR_FAILED'),
    );
  errors.splice(beforeCount, errors.length - beforeCount, ...addedDuringAxe);
}

test.describe('Phase 1 responsive & accessibility check against real local API', () => {
  test('checks signed-out, Super Admin, Staff in-frame and dev screens across project widths and 1920px', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const sizes = testInfo.project.name.includes('360')
      ? [{ width: 360, height: 740 }]
      : testInfo.project.name.includes('768')
        ? [{ width: 768, height: 1024 }]
        : [
            { width: 1280, height: 800 },
            { width: 1920, height: 1080 },
          ];

    for (const screen of SIGNED_OUT_SCREENS) {
      for (const size of sizes) {
        await checkViewport(page, screen, size, errors);
      }
    }

    await signInViaApi(page, 'owner@test');
    for (const screen of OWNER_SCREENS) {
      for (const size of sizes) {
        await checkViewport(page, screen, size, errors);
      }
    }

    await signInViaApi(page, 'staff.a@test');
    for (const screen of STAFF_SCREENS) {
      for (const size of sizes) {
        await checkViewport(page, screen, size, errors);
      }
    }

    const unexpectedErrors = errors.filter(
      (e) => !e.includes('status of 401') && !e.includes('status of 404'),
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
