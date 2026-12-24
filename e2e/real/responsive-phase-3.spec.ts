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

test.describe('Phase 3 responsive & accessibility check against real local API', () => {
  test('checks Phase 3 screens across 360, 768, 1024, 1280 and 1920 px for staff, instructor, and owner', async ({
    page,
  }, testInfo) => {
    test.setTimeout(150_000);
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

    const unexpected404Urls: string[] = [];
    page.on('response', (res) => {
      if (res.status() === 404) {
        const pathname = new URL(res.url()).pathname;
        const allowedUnbuilt =
          pathname === '/api/alerts' ||
          pathname === '/api/groups' ||
          pathname === '/api/students/learners-passed/groups' ||
          /^\/api\/staff\/\d+\/salary$/.test(pathname) ||
          /^\/api\/students\/\d+\/messages$/.test(pathname);
        if (!allowedUnbuilt) {
          unexpected404Urls.push(`${res.status()} ${pathname}`);
        }
      }
    });

    await page.goto('/b/pulikkal/login');
    await signInViaApi(page, 'staff.a@test');

    // Ensure at least 1 receipt exists for SCR-RECEIPT
    const receiptId = await page.evaluate(async () => {
      const listRes = await fetch('/api/payments?limit=1');
      const list = (await listRes.json()) as { items: { id: number }[] };
      if (list.items.length > 0) return list.items[0].id;
      const payRes = await fetch('/api/students/1/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'pulikkal',
          'Idempotency-Key': `resp-p3-pay-${Date.now()}`,
        },
        body: JSON.stringify({ amount_paise: 50000, method: 'cash' }),
      });
      const paid = (await payRes.json()) as { payment: { id: number } };
      return paid.payment.id;
    });
    errors.length = 0;

    const staffScreens: RealScreen[] = [
      { id: 'SCR-DASH', path: '/b/pulikkal', ready: '#main-content h1' },
      { id: 'SCR-PAYMENTS', path: '/b/pulikkal/payments', ready: '#main-content h1' },
      { id: 'SCR-DUES', path: '/b/pulikkal/dues', ready: '#main-content h1' },
      { id: 'SCR-RECEIPT', path: `/b/pulikkal/payments/${receiptId}/receipt`, ready: '.print-receipt' },
    ];

    for (const screen of staffScreens) {
      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.goto(screen.path);
        await expect(page.locator(screen.ready).first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForLoadState('networkidle');

        await saveScreenshot(page, `real-B04-${screen.id}-${size.width}.png`);
        await expectNoSidewaysScroll(page);
        if (screen.id !== 'SCR-RECEIPT') {
          await expectFrameLayout(page, size.width);
        }
        if (size.width < 768) await expectTouchTargets(page);
        await expectNoAxeIssues(page);
      }
    }

    // Instructor screens
    await signInViaApi(page, 'instructor.a@test');
    const instructorScreens: RealScreen[] = [
      { id: 'SCR-DASH-INSTRUCTOR', path: '/b/pulikkal', ready: '#main-content h1' },
      { id: 'SCR-MY-STUDENTS', path: '/b/pulikkal/my-students', ready: '#main-content h1' },
    ];
    for (const screen of instructorScreens) {
      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.goto(screen.path);
        await expect(page.locator(screen.ready).first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForLoadState('networkidle');

        await saveScreenshot(page, `real-B04-${screen.id}-${size.width}.png`);
        await expectNoSidewaysScroll(page);
        await expectFrameLayout(page, size.width);
        if (size.width < 768) await expectTouchTargets(page);
        await expectNoAxeIssues(page);
      }
    }

    // Super Admin checks SCR-STAFF-DETAIL (instructor switches card)
    await signInViaApi(page, 'owner@test');
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.goto('/b/pulikkal/staff/1');
      await expect(page.locator('#main-content h1').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForLoadState('networkidle');

      await saveScreenshot(page, `real-B04-SCR-STAFF-DETAIL-${size.width}.png`);
      await expectNoSidewaysScroll(page);
      await expectFrameLayout(page, size.width);
      if (size.width < 768) await expectTouchTargets(page);
      await expectNoAxeIssues(page);
    }

    expect(unexpected404Urls).toEqual([]);
    const unexpectedErrors = errors.filter((e) => !e.includes('status of 404'));
    expect(unexpectedErrors).toEqual([]);
  });
});
