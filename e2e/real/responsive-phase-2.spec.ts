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
}

const PHASE2_SCREENS: RealScreen[] = [
  { id: 'SCR-STUDENTS', path: '/b/pulikkal/students', ready: '#main-content h1' },
  { id: 'SCR-STUDENT-PROFILE', path: '/b/pulikkal/students/1', ready: '#main-content h1' },
  { id: 'SCR-PAST-STUDENTS', path: '/b/pulikkal/past-students', ready: '#main-content h1' },
  { id: 'SCR-BULK-IMPORT', path: '/b/pulikkal/students/import', ready: '#main-content h1' },
  { id: 'SCR-SETTINGS', path: '/b/pulikkal/settings', ready: '#main-content h1' },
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

test.describe('Phase 2 responsive & accessibility check against real local API', () => {
  test('checks Phase 2 screens across 360, 768, 1024, 1280 and 1920 px for staff and owner', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const sizes = testInfo.project.name.includes('360')
      ? [{ width: 360, height: 740 }]
      : testInfo.project.name.includes('768')
        ? [{ width: 768, height: 1024 }]
        : [
            { width: 1024, height: 768 },
            { width: 1280, height: 800 },
            { width: 1920, height: 1080 },
          ];

    const ALLOWED_UNBUILT_B03_PATHS = new Set(['/api/alerts', '/api/payments', '/api/groups']);
    const unexpected404Urls: string[] = [];
    page.on('response', (res) => {
      if (res.status() === 404) {
        const pathname = new URL(res.url()).pathname;
        // Later-stage endpoints referenced on mount (B04 payments, B05 messages, B07 groups, B08 alerts).
        if (!ALLOWED_UNBUILT_B03_PATHS.has(pathname) && !/^\/api\/students\/\d+\/messages$/.test(pathname)) {
          unexpected404Urls.push(`${res.status()} ${pathname}`);
        }
      }
    });

    await page.goto('/b/pulikkal/login');
    await signInViaApi(page, 'staff.a@test');
    errors.length = 0;

    for (const screen of PHASE2_SCREENS) {
      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.goto(screen.path);
        await expect(page.locator(screen.ready).first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForLoadState('networkidle');

        await saveScreenshot(page, `real-B03-${screen.id}-${size.width}.png`);
        await expectNoSidewaysScroll(page);
        await expectFrameLayout(page, size.width);
        if (size.width < 768) await expectTouchTargets(page);
        await expectNoAxeIssues(page);
      }
    }

    // Super Admin views SCR-SETTINGS (includes BranchSwitcher + WhatsApp settings link)
    await signInViaApi(page, 'owner@test');
    const checkWidth = sizes[0];
    await page.setViewportSize(checkWidth);
    await page.goto('/b/pulikkal/settings');
    await expect(page.locator('#main-content h1').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState('networkidle');
    await expectNoSidewaysScroll(page);
    await expectFrameLayout(page, checkWidth.width);
    await expectNoAxeIssues(page);

    expect(unexpected404Urls).toEqual([]);
    const unexpectedErrors = errors.filter((e) => !e.includes('status of 404'));
    expect(unexpectedErrors).toEqual([]);
  });
});
