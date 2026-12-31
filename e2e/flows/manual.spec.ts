import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const MANUAL_PAGES = [
  'index.html',
  'signin-and-apps.html',
  'staff-dashboard.html',
  'staff-students.html',
  'staff-student-profile.html',
  'staff-payments.html',
  'staff-groups.html',
  'staff-safety.html',
  'staff-money.html',
  'staff-paperwork.html',
  'staff-staff.html',
  'staff-whatsapp.html',
  'staff-reports-settings.html',
  'whatsapp-automation.html',
  'instructor.html',
  'admin.html',
  'vehicle-incharge.html',
  'quick-reference.html',
] as const;

const SHOT_PAGES = [
  'index.html',
  'staff-dashboard.html',
  'staff-student-profile.html',
  'staff-payments.html',
  'whatsapp-automation.html',
  'instructor.html',
  'admin.html',
  'vehicle-incharge.html',
] as const;

const SHOT_DIR = process.env.MANUAL_SHOT_DIR || '';

async function attachErrorCollectors(page: Page) {
  const errors: string[] = [];
  const failedRequests: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('favicon.ico')) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });
  return { errors, failedRequests };
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${label}: horizontal overflow (${metrics.scrollWidth} > ${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

test.describe('Smart Manual Guidance (18 HTML pages, responsive & interactive)', () => {
  test('every one of the 18 pages loads cleanly with zero errors, zero 404s, and zero horizontal overflow', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { errors, failedRequests } = await attachErrorCollectors(page);
    const width = page.viewportSize()?.width ?? 1280;

    if (SHOT_DIR) {
      fs.mkdirSync(SHOT_DIR, { recursive: true });
    }

    for (const file of MANUAL_PAGES) {
      const res = await page.goto(`/manual/${file}`, { waitUntil: 'networkidle' });
      expect(res?.status(), `/manual/${file} HTTP status`).toBe(200);
      await expect(page.locator('h1.page-title')).toBeVisible();
      await expect(page.locator('#manual-sidebar .nav-link')).toHaveCount(18);
      await assertNoHorizontalOverflow(page, `${file} @ ${width}px`);

      // Verify images loaded cleanly
      const brokenImgs = await page.evaluate(() =>
        [...document.querySelectorAll('img')]
          .filter((img) => !img.complete || img.naturalWidth === 0)
          .map((img) => img.src),
      );
      expect(brokenImgs, `${file} broken images`).toEqual([]);

      if (SHOT_DIR && (SHOT_PAGES as readonly string[]).includes(file)) {
        const stem = file.replace('.html', '');
        await page.screenshot({
          path: path.join(SHOT_DIR, `${stem}-${testInfo.project.name}.png`),
          fullPage: false,
        });
      }

      // Extra scrolled / Malayalam / D-143 captures for visual review at 360px and 1280px
      if (SHOT_DIR && (testInfo.project.name === 'flows-360' || testInfo.project.name === 'flows-1280')) {
        const suffix = testInfo.project.name === 'flows-360' ? '360' : '1280';
        if (file === 'staff-whatsapp.html') {
          await page.locator('#wa-templates-demo').scrollIntoViewIfNeeded();
          await page.waitForTimeout(150);
          await page.screenshot({
            path: path.join(SHOT_DIR, `staff-whatsapp-templates-${suffix}.png`),
            fullPage: false,
          });
          if (suffix === '360') {
            await page.locator('#wa-templates-demo .wa-phone').scrollIntoViewIfNeeded();
            await page.waitForTimeout(150);
            await page.screenshot({
              path: path.join(SHOT_DIR, 'staff-whatsapp-bubble-360.png'),
              fullPage: false,
            });
          }
        } else if (file === 'staff-safety.html') {
          await page.locator('#safety-create').scrollIntoViewIfNeeded();
          await page.waitForTimeout(150);
          await page.screenshot({
            path: path.join(SHOT_DIR, `staff-safety-flows-${suffix}.png`),
            fullPage: false,
          });
          if (suffix === '360') {
            await page.locator('#safety-create .wa-phone').scrollIntoViewIfNeeded();
            await page.waitForTimeout(150);
            await page.screenshot({
              path: path.join(SHOT_DIR, 'staff-safety-bubble-360.png'),
              fullPage: false,
            });
          }
        } else if (file === 'whatsapp-automation.html' && suffix === '1280') {
          await page.locator('.pipeline-stage-grid').scrollIntoViewIfNeeded();
          await page.waitForTimeout(150);
          await page.screenshot({
            path: path.join(SHOT_DIR, 'whatsapp-automation-stages-1280.png'),
            fullPage: false,
          });
        } else if (file === 'staff-payments.html' && suffix === '360') {
          await page.locator('[data-pay-form]').scrollIntoViewIfNeeded();
          await page.waitForTimeout(150);
          await page.screenshot({
            path: path.join(SHOT_DIR, 'staff-payments-demo-360.png'),
            fullPage: false,
          });
        } else if (file === 'vehicle-incharge.html' && suffix === '360') {
          await page.locator('[data-demo="vehicle-demo"] .erp-frame').scrollIntoViewIfNeeded();
          await page.waitForTimeout(150);
          await page.screenshot({
            path: path.join(SHOT_DIR, 'vehicle-incharge-demo-360.png'),
            fullPage: false,
          });
        }
      }
    }

    // Check navigation shell behavior at this viewport
    await page.goto('/manual/index.html', { waitUntil: 'networkidle' });
    if (width < 1024) {
      const menuBtn = page.getByRole('button', { name: 'Open chapters menu' });
      await expect(menuBtn).toBeVisible();
      await expect(page.locator('#manual-sidebar')).toHaveAttribute('aria-hidden', 'true');
      await menuBtn.click();
      await expect(page.locator('#manual-sidebar')).toHaveClass(/open/);
      await expect(page.locator('#manual-sidebar')).not.toHaveAttribute('aria-hidden', 'true');
      await page.getByRole('button', { name: 'Close menu', exact: true }).click();
      await expect(page.locator('#manual-sidebar')).not.toHaveClass(/open/);
      await expect(page.locator('#manual-sidebar')).toHaveAttribute('aria-hidden', 'true');
    } else {
      await expect(page.locator('#manual-sidebar')).toBeVisible();
    }

    expect(errors, `Console/page errors @ ${width}px`).toEqual([]);
    expect(failedRequests, `Failed asset requests @ ${width}px`).toEqual([]);
  });

  test('iPad Landscape (1024x768) responsive pass across all 18 pages', async ({ page }, testInfo) => {
    // Run the dedicated iPad 1024x768 check once under flows-1280 so we do not duplicate 3x.
    test.skip(testInfo.project.name !== 'flows-1280', 'Runs once in flows-1280 project');
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1024, height: 768 });
    const { errors, failedRequests } = await attachErrorCollectors(page);

    if (SHOT_DIR) {
      fs.mkdirSync(SHOT_DIR, { recursive: true });
    }

    for (const file of MANUAL_PAGES) {
      const res = await page.goto(`/manual/${file}`, { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);
      await expect(page.locator('#manual-sidebar')).toBeVisible();
      await assertNoHorizontalOverflow(page, `${file} @ 1024px iPad`);

      if (SHOT_DIR && (SHOT_PAGES as readonly string[]).includes(file)) {
        const stem = file.replace('.html', '');
        await page.screenshot({
          path: path.join(SHOT_DIR, `${stem}-ipad-1024.png`),
          fullPage: false,
        });
      }
    }

    expect(errors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });

  test('interactive button demos, spotlight tours, search, calculators, and quiz work end-to-end', async ({
    page,
  }, testInfo) => {
    // Run full interactive suite at 360px (phone) and 1280px (desktop).
    test.skip(testInfo.project.name === 'flows-768', 'Covered at 360px and 1280px');
    test.setTimeout(120_000);
    const { errors } = await attachErrorCollectors(page);

    // 01 Hub: search modal + role filter + completion toggle
    await page.goto('/manual/index.html', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Search manual chapters' }).click();
    await page.getByRole('searchbox', { name: 'Search manual' }).fill('wrong group');
    await expect(page.locator('#manual-search-modal')).toContainText('07 · WhatsApp Groups');
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Mark chapter as understood' }).click();
    await expect(page.getByRole('button', { name: '✓ Chapter understood' })).toBeVisible();

    // 02 Sign-in: Email Code 6-digit flow + Starting Password + Hardware Back + Guided Tour
    await page.goto('/manual/signin-and-apps.html', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '▶ Play Guided Tour' }).first().click();
    await expect(page.locator('.tour-caption.active')).toBeVisible();
    await page.getByRole('button', { name: 'Next →' }).first().click();
    await expect(page.locator('[data-login-pane="google"]')).toBeVisible();
    await page.getByRole('button', { name: 'Next →' }).first().click();
    await expect(page.locator('[data-login-pane="password"]')).toBeVisible();
    await page.getByRole('button', { name: 'Next →' }).first().click();
    await expect(page.locator('[data-login-pane="code"]')).toBeVisible();
    await page.getByRole('button', { name: 'Reset' }).first().click();

    await page.locator('[data-login-mode="code"]').click();
    await page.locator('[data-send-code]').click();
    await expect(page.locator('[data-resend-code]')).toBeDisabled();
    await page.locator('[data-code-input]').fill('482910');
    await expect(page.locator('.manual-toast-stack')).toContainText('6 digits entered');

    await page.locator('[data-login-mode="password"]').click();
    await page.locator('[data-try-starting-pw]').click();
    await expect(page.locator('[data-forced-box]')).toBeVisible();
    await page.locator('[data-save-new-pw]').click();
    await expect(page.locator('[data-forced-box]')).toBeHidden();

    for (let i = 0; i < 5; i += 1) {
      await page.locator('[data-back-press]').click();
    }
    await expect(page.locator('[data-back-screen]')).toContainText('App exits cleanly');

    // 03 Staff Dashboard: approve student + collection, reject dialog, command search & Alerts drawer
    await page.goto('/manual/staff-dashboard.html', { waitUntil: 'networkidle' });
    await page.locator('[data-alerts-bell]').click();
    await expect(page.locator('[data-alerts-drawer]')).toBeVisible();
    await page.locator('[data-alerts-close]').click();
    await page.locator('[data-cmd-search]').fill('suresh');
    await expect(page.locator('[data-cmd-out]')).toContainText('KL10/2025/00412');
    await page.locator('[data-approve-row][data-kind="student"] [data-approve-action="reject"]').click();
    await expect(page.locator('[data-reject-box]')).toBeVisible();
    await page.locator('[data-reject-cancel]').click();
    await page.locator('[data-approve-row][data-kind="student"] [data-approve-action="approve"]').click();
    await expect(page.locator('[data-approve-count]')).toHaveText('1');
    await page.locator('[data-approve-row][data-kind="collection"] [data-approve-action="approve"]').click();
    await expect(page.locator('[data-dash-fee]')).toHaveText('₹1,50,500');

    // 04 Staff Students: type fee auto-fill (docs/03 §3.1), discount reason, bulk bar & bulk import 4 steps
    await page.goto('/manual/staff-students.html', { waitUntil: 'networkidle' });
    await page.locator('[data-stu-chk]').first().check();
    await expect(page.locator('[data-bulk-bar]')).toBeVisible();
    await page.locator('[data-stu-type="learning"]').click();
    await expect(page.locator('[data-std-fee]')).toHaveText('₹7,000');
    await page.locator('[data-stu-type="licence_only"]').click();
    await expect(page.locator('[data-std-fee]')).toHaveText('₹3,500');
    await page.locator('[data-disc-input]').fill('500');
    await expect(page.locator('[data-disc-reason-wrap]')).toBeVisible();
    await expect(page.locator('[data-fee-to-pay]')).toHaveText('₹3,000');
    await page.locator('[data-save-student]').click();
    await expect(page.locator('[data-enrol-result]')).toContainText('Licence Only');
    await page.locator('[data-imp-opening]').check();
    await expect(page.locator('[data-imp-welcome-row]')).toBeHidden();
    await page.locator('[data-imp-next]').click();
    await page.locator('[data-imp-next]').click();
    await page.locator('[data-imp-next]').click();
    await expect(page.locator('[data-imp-panel="4"]')).toBeVisible();

    // 05 Student Profile: +1 class -> 25/25 green ring + button swap, 5-step licence + Test failed + Undo, APP_NO block, Delete lock
    await page.goto('/manual/staff-student-profile.html', { waitUntil: 'networkidle' });
    await page.locator('[data-prof-plus]').click();
    await page.locator('[data-prof-plus]').click();
    await expect(page.locator('[data-prof-ring-text]')).toHaveText('25/25');
    await expect(page.locator('[data-prof-ring]')).toHaveClass(/complete/);
    await expect(page.locator('[data-prof-plus]')).toBeHidden();
    await expect(page.locator('[data-prof-extra]')).toHaveClass(/btn-primary/);
    await expect(page.locator('[data-lic-node]')).toHaveCount(5);
    await page.locator('[data-lic-next]').click();
    await expect(page.locator('[data-lic-next]')).toHaveText("Learner's test passed");
    await page.getByRole('button', { name: 'Undo' }).last().click();
    await expect(page.locator('[data-lic-next]')).toHaveText("Learner's test applied");
    // Advance to Test scheduled -> Test failed -> Set new test date
    await page.locator('[data-lic-next]').click();
    await page.locator('[data-lic-next]').click();
    await page.locator('[data-lic-next]').click();
    await expect(page.locator('[data-lic-fail]')).toBeVisible();
    await page.locator('[data-lic-fail]').click();
    await expect(page.locator('[data-lic-next]')).toHaveText('Set new test date');
    await page.locator('[data-toggle-appno]').uncheck();
    await expect(page.locator('[data-lic-blocked]')).toBeVisible();
    await expect(page.locator('[data-del-confirm]')).toBeDisabled();
    await page.locator('[data-del-reason]').fill('Entered twice by mistake');
    await page.locator('[data-del-code]').fill('plk-00042');
    await expect(page.locator('[data-del-confirm]')).toBeEnabled();

    // 06 Payments: UPI QR reveal, Save -> Saved view, CANCELLED watermark + IST box, Refund toggle, Dues dry-run
    await page.goto('/manual/staff-payments.html', { waitUntil: 'networkidle' });
    await page.locator('[data-pay-method="upi"]').click();
    await expect(page.locator('[data-pay-qr]')).toBeVisible();
    await page.locator('[data-pay-full]').click();
    await expect(page.locator('[data-pay-after]')).toHaveText('₹0');
    await expect(page.locator('[data-rec-amt]')).toHaveText('₹4,000');
    await page.locator('[data-pay-save]').click();
    await expect(page.locator('[data-pay-saved]')).toBeVisible();
    await page.locator('[data-receipt-cancel-toggle]').check();
    await expect(page.locator('[data-receipt-sheet]')).toHaveClass(/cancelled/);
    await expect(page.locator('[data-receipt-cancel-box]')).toBeVisible();
    await page.locator('[data-receipt-refund-toggle]').check();
    await expect(page.locator('[data-rec-badge]')).toHaveText('REFUND RECEIPT');
    await page.locator('[data-pay-another]').click();
    await page.locator('[data-pay-amount]').fill('');
    await expect(page.locator('[data-rec-amt]')).toHaveText('₹1,000');
    await expect(page.locator('[data-rec-totals]')).toContainText('Paid ₹4,500');
    await page.locator('[data-dues-check]').click();
    await expect(page.locator('[data-dues-step2]')).toBeVisible();

    // 07 Groups: Place waiting, Bring in dry-run (BR-GRP-16 changes nothing!) + confirm, Check who joined, Fix Wrong group
    await page.goto('/manual/staff-groups.html', { waitUntil: 'networkidle' });
    await page.locator('[data-grp-place]').click();
    await expect(page.locator('[data-grp-waiting-row]')).toBeVisible();
    await page.locator('[data-grp-bring]').click();
    await expect(page.locator('[data-grp-bring-dry]')).toBeVisible();
    await expect(page.locator('[data-grp-rahul-chip]')).toHaveText('To add');
    await page.locator('[data-grp-bring-confirm]').click();
    await expect(page.locator('[data-grp-rahul-chip]')).toHaveText('Link sent');
    await page.locator('[data-grp-check]').click();
    await expect(page.locator('[data-grp-rahul-chip]')).toHaveText('In group');
    await page.locator('[data-grp-fix-gender]').click();
    await expect(page.locator('[data-grp-anu-row]')).toBeHidden();

    // 08 Safety (D-143): untick all groups warning, pre-day lock, Copy text + Mark as sent, Mark all present + Save -> Done
    await page.goto('/manual/staff-safety.html', { waitUntil: 'networkidle' });
    const grpChks = page.locator('[data-sc-grp-chk]');
    const grpCount = await grpChks.count();
    for (let i = 0; i < grpCount; i += 1) {
      await grpChks.nth(i).uncheck();
    }
    await expect(page.locator('[data-sc-no-grp-warn]')).toBeVisible();
    await page.locator('[data-saf-before-day]').check();
    await expect(page.locator('[data-saf-early-banner]')).toBeVisible();
    await expect(page.locator('[data-saf-save]')).toBeDisabled();
    await page.locator('[data-saf-before-day]').uncheck();
    await page.locator('[data-saf-copy]').click();
    await page.locator('[data-saf-mark-sent]').click();
    await expect(page.locator('[data-saf-failed-card]')).toBeHidden();
    await page.locator('[data-saf-all]').click();
    await page.locator('[data-saf-save]').click();
    await expect(page.locator('[data-saf-status]')).toHaveText('Done');

    // 09 Money: Tabs switch (with role=tab), Petrol fields + ODOMETER_LOWER warning + Category manager
    await page.goto('/manual/staff-money.html', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-tab="expenses"]')).toHaveAttribute('role', 'tab');
    await page.locator('[data-tab="vehicle-log"]').click();
    await expect(page.locator('[data-panel="vehicle-log"]')).toBeVisible();
    await page.locator('[data-txn-cat]').selectOption('petrol');
    await expect(page.locator('[data-petrol-fields]')).toBeVisible();
    await page.locator('[data-txn-odo]').fill('44000');
    await expect(page.locator('[data-odo-warn]')).toBeVisible();
    await page.locator('[data-cat-mgr-toggle]').click();
    await expect(page.locator('[data-cat-mgr-drawer]')).toBeVisible();

    // 10 Paperwork: 4-step status + Take payment -> Balance ₹0 + Cancel job
    await page.goto('/manual/staff-paperwork.html', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-job-advance]')).toHaveText('Mark as submitted at RTO');
    await page.locator('[data-job-advance]').click();
    await page.locator('[data-job-pay]').click();
    await expect(page.locator('[data-job-bal]')).toHaveText('₹0');
    await page.locator('[data-job-cancel]').click();
    await expect(page.locator('[data-job-badge]')).toHaveText('Cancelled');

    // 11 Staff: Salary & Advance warning (BR-SAL-04) + 5 Super Admin switches unlock
    await page.goto('/manual/staff-staff.html', { waitUntil: 'networkidle' });
    await page.locator('[data-sal-amount]').fill('15000');
    await expect(page.locator('[data-sal-warn]')).toBeVisible();
    await page.locator('[data-sal-kind="advance"]').click();
    await page.locator('[data-sal-amount]').fill('14000');
    await expect(page.locator('[data-sal-warn]')).toBeVisible();
    await expect(page.locator('[data-perm-sw]')).toHaveCount(5);
    await page.locator('[data-perm-role-toggle]').check();
    await expect(page.locator('[data-perm-sw]').first()).toBeEnabled();

    // 12 WhatsApp Log & 12 Templates (D-143 + co.infotura.leads + PLK-R- + Announcement composer + Pin 1 intact)
    await page.goto('/manual/staff-whatsapp.html', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-spot="tpl-picker"] > .spot-pin')).toHaveCount(1);
    await expect(page.locator('[data-tpl-vars]')).toContainText('{student_code}');
    await expect(page.locator('[data-tpl-vars]')).toContainText('{branch_phone}');
    await page.locator('[data-ann-toggle]').click();
    await expect(page.locator('[data-ann-panel]')).toBeVisible();
    await page.locator('[data-ann-check]').click();
    await expect(page.locator('[data-ann-dry]')).toBeVisible();
    await expect(page.locator('[data-tpl-list] button')).toHaveCount(12);
    await expect(page.locator('[data-tpl-pdf]')).toBeVisible();
    await page.locator('[data-tpl-list] button[data-kind="welcome"]').click();
    await expect(page.locator('[data-tpl-pdf]')).toBeHidden();
    await expect(page.locator('[data-tpl-body]')).toContainText('co.infotura.leads');
    await page.locator('[data-tpl-list] button[data-kind="refund_issued"]').click();
    await expect(page.locator('[data-tpl-body]')).toContainText('PLK-R-000148');
    await page.locator('[data-tpl-list] button[data-kind="safety_class_reminder"]').click();
    await expect(page.locator('[data-tpl-body]')).toContainText('എല്ലാവർക്കും നമസ്കാരം');

    // 13 Reports (all 15 kinds + exact titles + Dues live + Pin 1 intact) & Settings UPI QR toggle
    await page.goto('/manual/staff-reports-settings.html', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-spot="rep-grid-spot"] > .spot-pin')).toHaveCount(1);
    await expect(page.locator('[data-rep-grid] button')).toHaveCount(15);
    await page.locator('[data-rep-grid] button[data-kind="income-statement"]').click();
    await expect(page.locator('[data-rep-title]')).toHaveText('Income and expenses');
    await page.locator('[data-rep-grid] button[data-kind="dues"]').click();
    await expect(page.locator('[data-rep-heading]')).toContainText('As on 20 Dec 2026');
    await page.locator('[data-rep-grid] button[data-kind="driver-expense"]').click();
    await expect(page.locator('[data-rep-title]')).toHaveText('Driver expense');
    await page.locator('[data-set-qr-remove]').click();
    await expect(page.locator('[data-set-qr-status]')).toHaveText('No QR set');
    await page.locator('[data-set-qr-upload]').click();
    await expect(page.locator('[data-set-qr-status]')).toHaveText('QR Uploaded');

    // 14 WhatsApp Pipeline (6 scenarios incl. D-143 & Auto-pause) & Time Estimator with gap inputs
    await page.goto('/manual/whatsapp-automation.html', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-pipe-sc]')).toHaveCount(6);
    await page.locator('[data-pipe-sc="safety_group"]').click();
    await expect(page.locator('[data-pipe-log]')).toContainText('D-143');
    await page.locator('[data-pipe-sc="enrol_evening"]').click();
    await expect(page.locator('[data-pipe-log]')).toContainText('db.batch');
    await page.locator('[data-est-count]').fill('200');
    await expect(page.locator('[data-est-output]')).toContainText('continue tomorrow at 8:00 AM');

    // 15 Instructor: 25/25 swaps to Add extra classes, capped Take payment, Enrol waiting list
    await page.goto('/manual/instructor.html', { waitUntil: 'networkidle' });
    await page.locator('[data-inst-plus]').click();
    await expect(page.locator('[data-inst-ring-txt]')).toHaveText('25/25');
    await expect(page.locator('[data-inst-extra]')).toBeVisible();
    await expect(page.locator('[data-inst-comp-badge]')).toBeVisible();
    await page.locator('[data-inst-collect]').click();
    await expect(page.locator('[data-inst-pending-badge]')).toBeVisible();
    await page.locator('[data-inst-collect]').click();
    await expect(page.locator('[data-inst-collect]')).toBeHidden();
    await page.locator('[data-inst-enrol]').click();
    await expect(page.locator('[data-inst-waiting-list]')).toBeVisible();

    // 16 Owner / Admin: Pause all, Reset password, Audit diff, live group pattern preview
    await page.goto('/manual/admin.html', { waitUntil: 'networkidle' });
    await page.locator('[data-admin-pause-all]').check();
    await expect(page.locator('[data-sender-badge]').first()).toHaveText('Paused by you');
    await page.locator('[data-admin-reset-pw]').click();
    await expect(page.locator('[data-admin-pw-state]')).toHaveText('Starting password');
    await page.locator('[data-audit-toggle]').click();
    await expect(page.locator('[data-audit-diff]')).toBeVisible();
    await page.locator('[data-adm-pattern]').fill('{branch} · {gender} ({month} {year})');
    await expect(page.locator('[data-adm-pattern-out]')).toHaveText('Pulikkal · Boys (Dec 2026)');

    // 17 Vehicle In-charge: Diesel badge, START_KM_MISMATCH, + Add expense, Save -> 4 rows, duplicate block
    await page.goto('/manual/vehicle-incharge.html', { waitUntil: 'networkidle' });
    await page.locator('[data-veh-select]').selectOption('KL10EF9012');
    await expect(page.locator('[data-veh-fuel-badge]')).toHaveText('Diesel');
    await page.locator('[data-veh-start]').fill('88900');
    await expect(page.locator('[data-veh-mismatch]')).toBeVisible();
    await page.locator('[data-veh-add-exp]').click();
    await page.locator('[data-veh-save]').click();
    await expect(page.locator('[data-veh-history] tr')).toHaveCount(4);
    await page.locator('[data-veh-save]').click();
    await expect(page.locator('.manual-toast-stack')).toContainText('VEHICLE_LOG_EXISTS');

    // 18 Quick Reference & 6-Question Quiz (incl. Q6 D-143)
    await page.goto('/manual/quick-reference.html', { waitUntil: 'networkidle' });
    await page.locator('[data-qr-role="instructor"]').click();
    await expect(page.locator('[data-qr-block="staff"]')).toBeHidden();
    await expect(page.locator('[data-qr-block="instructor"]')).toBeVisible();
    await expect(page.locator('[data-quiz-q]')).toHaveCount(6);
    await page.locator('[data-quiz-q]').first().locator('[data-quiz-opt="right"]').click();
    await expect(page.locator('[data-quiz-q]').first().locator('[data-quiz-fb]')).toContainText('Correct!');
    await page.locator('[data-quiz-q]').last().locator('[data-quiz-opt="right"]').click();
    await expect(page.locator('[data-quiz-q]').last().locator('[data-quiz-fb]')).toContainText('D-143');

    expect(errors).toEqual([]);
  });

  test('offline file:// opening works cleanly with relative assets', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'flows-1280', 'Runs once in flows-1280 project');
    const { errors } = await attachErrorCollectors(page);
    const indexFileUrl = pathToFileURL(
      path.resolve('apps/web/public/manual/index.html'),
    ).href;
    await page.goto(indexFileUrl, { waitUntil: 'load' });
    await expect(page.locator('h1.page-title')).toContainText('Pulikkal Motor ERP');
    await expect(page.locator('#manual-sidebar .nav-link')).toHaveCount(18);
    expect(errors).toEqual([]);
  });

  test('multi-page smooth page transitions work forward and backward cleanly', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'flows-768', 'Covered at 360px and 1280px');
    const { errors } = await attachErrorCollectors(page);

    await page.goto('/manual/index.html', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toHaveAttribute('data-page', 'index');

    // Navigate forward via Next chapter pager card
    await page.locator('.pager-card.next').click();
    await page.waitForURL('**/manual/signin-and-apps.html');
    await expect(page.locator('body')).toHaveAttribute('data-page', 'signin-and-apps');
    await expect(page.locator('h1.page-title')).toBeVisible();

    // Navigate back via Previous chapter pager card
    await page.locator('.pager-card.prev').click();
    await page.waitForURL('**/manual/index.html');
    await expect(page.locator('body')).toHaveAttribute('data-page', 'index');
    await expect(page.locator('h1.page-title')).toBeVisible();

    // Browser Back after transition never leaves page hidden or stuck
    await page.goBack();
    await page.waitForURL('**/manual/signin-and-apps.html');
    await expect(page.locator('.manual-main')).not.toHaveClass(/page-leave-/);
    await expect(page.locator('h1.page-title')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('single-file shareable HTML manual works offline (file://), across all 18 chapters, with smooth transitions and zero external requests', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { errors, failedRequests } = await attachErrorCollectors(page);
    const externalRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('file://') && !url.startsWith('data:')) {
        externalRequests.push(url);
      }
    });

    const singleFileUrl = pathToFileURL(
      path.resolve('apps/web/public/manual/Pulikkal-ERP-Smart-Manual.html'),
    ).href;
    await page.goto(singleFileUrl, { waitUntil: 'load' });

    const width = page.viewportSize()?.width ?? 1280;
    await expect(page.locator('body')).toHaveAttribute('data-single-file', 'true');
    await expect(page.locator('.manual-chapter-view')).toHaveCount(18);
    await expect(page.locator('.manual-chapter-view.active')).toHaveCount(1);
    await expect(page.locator('#manual-sidebar .nav-link')).toHaveCount(18);
    await assertNoHorizontalOverflow(page, `single-file index @ ${width}px`);

    // Verify zero broken images across the entire single-file bundle
    const brokenImgs = await page.evaluate(() =>
      [...document.querySelectorAll('img')]
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.src.slice(0, 60)),
    );
    expect(brokenImgs, 'single-file broken images').toEqual([]);

    // Forward transition via Next chapter pager -> Chapter 02
    await page.locator('.pager-card.next').click();
    await expect(page.locator('body')).toHaveAttribute('data-page', 'signin-and-apps');
    await expect(page.locator('.manual-chapter-view.active')).toHaveAttribute('data-chapter-id', 'signin-and-apps');
    await expect(page.locator('.topbar-brand-title').first()).toContainText('02 · Sign-In');
    await assertNoHorizontalOverflow(page, `single-file signin @ ${width}px`);

    // Jump via Search modal -> Chapter 12 (WhatsApp Log & 12 Templates)
    await page.getByRole('button', { name: 'Search manual chapters' }).click();
    await page.getByRole('searchbox', { name: 'Search manual' }).fill('malayalam templates');
    await page.locator('#manual-search-modal .search-result-item').first().click();
    await expect(page.locator('body')).toHaveAttribute('data-page', 'staff-whatsapp');
    await expect(page.locator('[data-tpl-list] button')).toHaveCount(12);
    await page.locator('[data-tpl-list] button[data-kind="safety_class_reminder"]').click();
    await expect(page.locator('[data-tpl-body]')).toContainText('എല്ലാവർക്കും നമസ്കാരം');
    await assertNoHorizontalOverflow(page, `single-file staff-whatsapp @ ${width}px`);

    // Browser Back steps cleanly back to Chapter 02 without reload
    await page.goBack();
    await expect(page.locator('body')).toHaveAttribute('data-page', 'signin-and-apps');
    await expect(page.locator('.manual-chapter-view.active')).toHaveAttribute('data-chapter-id', 'signin-and-apps');

    // Jump via inline link on Chapter 01 -> Instructor (Ch 15) + verify interactive demo works in single-file mode
    await page.locator('.topbar-brand').click();
    await expect(page.locator('body')).toHaveAttribute('data-page', 'index');
    await page.locator('.manual-chapter-view.active a[href="./instructor.html"]').first().click();
    await expect(page.locator('body')).toHaveAttribute('data-page', 'instructor');
    await page.locator('.manual-chapter-view.active [data-inst-plus]').click();
    await expect(page.locator('.manual-chapter-view.active [data-inst-ring-txt]')).toHaveText('25/25');
    await assertNoHorizontalOverflow(page, `single-file instructor @ ${width}px`);

    // Jump to Chapter 18 (Quick Reference & Quiz) -> verify data-demo on chapter article works
    if (width < 1024) {
      await page.getByRole('button', { name: 'Open chapters menu' }).click();
    }
    await page.locator('#manual-sidebar .nav-link[href="#quick-reference"]').click();
    await expect(page.locator('body')).toHaveAttribute('data-page', 'quick-reference');
    await page.locator('.manual-chapter-view.active [data-quiz-q]').last().locator('[data-quiz-opt="right"]').click();
    await expect(page.locator('.manual-chapter-view.active [data-quiz-q]').last().locator('[data-quiz-fb]')).toContainText('D-143');
    await assertNoHorizontalOverflow(page, `single-file quick-reference @ ${width}px`);

    // Also verify iPad Landscape 1024px single-file overflow once
    if (testInfo.project.name === 'flows-1280') {
      await page.setViewportSize({ width: 1024, height: 768 });
      await assertNoHorizontalOverflow(page, 'single-file quick-reference @ 1024px iPad');
    }

    expect(externalRequests, 'Single-file manual must make ZERO external requests').toEqual([]);
    expect(errors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });
});
