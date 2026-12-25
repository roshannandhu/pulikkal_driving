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
  skipFrame?: boolean;
}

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

test.describe('Phase 6 responsive & accessibility check against real local API', () => {
  test('checks Stage B08 screens across 360, 768, 1280 and 1920 px for staff, vehicle in-charge, and owner', async ({
    page,
  }, testInfo) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    const sizes = testInfo.project.name.includes('360')
      ? [{ width: 360, height: 740 }]
      : testInfo.project.name.includes('768')
        ? [{ width: 768, height: 1024 }]
        : [
            { width: 1280, height: 800 },
            { width: 1920, height: 1080 },
          ];

    await page.goto('/b/pulikkal/login');
    await signInViaApi(page, 'staff.a@test');
    errors.length = 0;

    const staffScreens: RealScreen[] = [
      { id: 'SCR-DASH', path: '/b/pulikkal', ready: '#main-content h1' },
      { id: 'SCR-MONEY-EXPENSES', path: '/b/pulikkal/money?tab=expenses', ready: '#main-content h1' },
      { id: 'SCR-MONEY-PETROL', path: '/b/pulikkal/money?tab=petrol', ready: '#main-content h1' },
      { id: 'SCR-MONEY-INCOME', path: '/b/pulikkal/money?tab=income', ready: '#main-content h1' },
      { id: 'SCR-MONEY-VEHICLE-LOG', path: '/b/pulikkal/money?tab=vehicle-log', ready: '#main-content h1' },
      { id: 'SCR-STAFF', path: '/b/pulikkal/staff', ready: '#main-content h1' },
      { id: 'SCR-STAFF-DETAIL', path: '/b/pulikkal/staff/1', ready: '#main-content h1' },
      { id: 'SCR-PAPERWORK', path: '/b/pulikkal/paperwork', ready: '#main-content h1' },
      { id: 'SCR-PAPERWORK-DIALOG', path: '/b/pulikkal/paperwork?job=2', ready: '[role="dialog"]', skipFrame: true },
      { id: 'SCR-REPORTS', path: '/b/pulikkal/reports', ready: '#main-content h1' },
      { id: 'SCR-REPORT-COLLECTIONS', path: '/b/pulikkal/reports/collections', ready: '#main-content h1' },
      { id: 'SCR-AUDIT', path: '/b/pulikkal/audit', ready: '#main-content h1' },
      { id: 'SCR-SETTINGS', path: '/b/pulikkal/settings', ready: '#main-content h1' },
    ];

    async function checkList(screens: RealScreen[]) {
      for (const screen of screens) {
        for (const size of sizes) {
          await page.setViewportSize(size);
          await page.goto(screen.path);
          await expect(page.locator(screen.ready).first()).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          await page.waitForLoadState('networkidle');

          await saveScreenshot(page, `real-B08-${screen.id}-${size.width}.png`);
          await expectNoSidewaysScroll(page);
          if (!screen.skipFrame) {
            await expectFrameLayout(page, size.width);
          }
          if (size.width < 768) {
            await expectTouchTargets(page);
          }
          await expectNoAxeIssues(page);
        }
      }
    }

    await checkList(staffScreens);

    // Vehicle In-charge (D-109)
    await signInViaApi(page, 'vehicle.a@test');
    await checkList([{ id: 'SCR-VEHICLE-LOG', path: '/b/pulikkal', ready: '#main-content h1' }]);

    // Super Admin
    await signInViaApi(page, 'owner@test');
    await checkList([
      { id: 'SCR-ADMIN-OVERVIEW', path: '/admin', ready: '#main-content h1' },
      { id: 'SCR-ADMIN-AUDIT', path: '/admin/audit', ready: '#main-content h1' },
    ]);

    expect(errors).toEqual([]);
  });
});
