import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { FakeWaProvider } from '../../apps/wa-gateway/src/fake-provider';
import { GatewayJournal } from '../../apps/wa-gateway/src/journal';
import { createLogger } from '../../apps/wa-gateway/src/logger';
import { GatewayPuller } from '../../apps/wa-gateway/src/puller';
import { SessionManager } from '../../apps/wa-gateway/src/sessions';
import { goInApp, watchErrors } from '../support';

function readGatewaySecret(): string {
  const devVarsPath = path.resolve(process.cwd(), 'apps/api/.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    const raw = fs.readFileSync(devVarsPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = /^GATEWAY_SECRET\s*=\s*(.+)$/.exec(line.trim());
      if (m?.[1]) {
        return m[1].trim().replace(/^["']|["']$/g, '');
      }
    }
  }
  return process.env.GATEWAY_SECRET ?? '';
}

function todayIst(): string {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

async function signInLocal(
  page: Page,
  loginPath: string,
  email: string,
  landedUrlRe: RegExp,
): Promise<void> {
  await page.context().clearCookies();
  await page.goto(loginPath);
  const panel = page.getByTestId('local-sign-in-panel');
  await expect(panel).toBeVisible();
  await panel.getByLabel('Sign in as').selectOption(email);
  await panel.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(landedUrlRe);
}

test.describe('Phase 5 real API + fake gateway E2E (P5-T10..T14, T18, T20)', () => {
  test('T-E2E-07, 08, 18, 19 + dues reminders + announcements + test_reminder settings at every width', async ({
    page,
  }, testInfo) => {
    const errors = watchErrors(page);
    const widthSuffix = testInfo.project.name.includes('360')
      ? '36'
      : testInfo.project.name.includes('768')
        ? '76'
        : '12';

    const batchWindow =
      widthSuffix === '36'
        ? { start: '2027-01-01', end: '2027-05-20', monthName: 'Jan 2027' }
        : widthSuffix === '76'
          ? { start: '2027-06-01', end: '2027-10-20', monthName: 'Jun 2027' }
          : { start: '2028-01-01', end: '2028-05-20', monthName: 'Jan 2028' };

    const secret = readGatewaySecret();
    expect(secret.length).toBeGreaterThan(0);

    const journal = new GatewayJournal(':memory:');
    const provider = new FakeWaProvider({
      autoConnectDelayMs: 50,
      initialConnectedSenders: [{ senderId: 1, phone: '919847000000' }],
    });
    const sessions = new SessionManager(provider, createLogger('silent'), [1, 2]);
    const puller = new GatewayPuller(
      {
        apiBaseUrl: 'http://127.0.0.1:8787/api',
        gatewaySecret: secret,
        sleepFn: async () => {},
        randomFn: () => 0,
      },
      { provider, journal, sessions, logger: createLogger('silent') },
    );

    try {
      expect((await puller.tick()).ok).toBe(true);

      // 1. Owner enables open sending window + adds_per_day = 20 and verifies test_reminder settings screen (`P5-T23`, `P5-T13`).
      await signInLocal(page, '/admin/login', 'owner@test', /\/admin\/?$/);
      const limitPatchStatus = await page.evaluate(async () => {
        const res = await fetch('/api/admin/wa/senders/1', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'pulikkal' },
          body: JSON.stringify({
            send_from_min: 0,
            send_to_min: 1440,
            per_hour: 200,
            per_day: 1000,
            adds_per_day: 20,
            paused: false,
          }),
        });
        return res.status;
      });
      expect(limitPatchStatus).toBe(200);

      await goInApp(page, '/b/pulikkal/whatsapp/settings');
      await expect(page.getByText(/Test reminders|Fee reminder/i).first()).toBeVisible();

      // 2. Staff creates an eligible male student with licence_app_no + unpaid balance for this width.
      await signInLocal(page, '/b/pulikkal/login', 'staff.a@test', /\/b\/pulikkal\/?$/);
      const studentName = `GroupBoy ${widthSuffix}`;
      const createdStudent = await page.evaluate(
        async ({ name, suffix }) => {
          const res = await fetch('/api/students', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'pulikkal',
              'X-Branch': 'pulikkal',
              'Idempotency-Key': `b07-stu-${suffix}-${Date.now()}`,
            },
            body: JSON.stringify({
              category: 'learning_licence',
              name,
              whatsapp: `98478${suffix}201`,
              gender: 'male',
              dob: '2001-05-14',
              licence_class: 'LMV',
              licence_app_no: `APP-B07-${suffix}`,
              enrol_date: '2026-12-01',
            }),
          });
          return { status: res.status, data: await res.json() };
        },
        { name: studentName, suffix: widthSuffix },
      );
      expect(createdStudent.status).toBe(200);
      const createdStudentId = createdStudent.data.student.id as number;

      // 3. P5-T10 & P5-T20 (T-E2E-19 >120d batch): New batch period (Boys manual link, Girls create_group via fake gateway).
      await goInApp(page, '/b/pulikkal/groups');
      await page.getByRole('button', { name: 'New batch period' }).first().click();
      const batchDialog = page.getByRole('dialog', { name: 'New batch period' });
      await expect(batchDialog).toBeVisible();
      await batchDialog.getByLabel(/Start date/i).fill(batchWindow.start);
      await batchDialog.getByLabel(/End date/i).fill(batchWindow.end);
      await batchDialog.getByRole('radio', { name: 'Boys group: Use an existing group' }).check();
      await batchDialog.getByLabel('Invite link').fill(`https://chat.whatsapp.com/boys-b07-${widthSuffix}`);
      await batchDialog.getByRole('button', { name: 'Create', exact: true }).click();
      await expect(page.getByText('Two groups created.').first()).toBeVisible();
      await expect(page.getByText(`Pulikkal Boys ${batchWindow.monthName}`).first()).toBeVisible();

      // Drive gateway puller so Girls group transitions from Creating -> Ready!
      for (let i = 0; i < 4; i += 1) {
        await puller.tick();
      }
      await page.reload();
      await expect(page.getByText(`Pulikkal Girls ${batchWindow.monthName}`).first()).toBeVisible();

      // 4. P5-T11 & P5-T20 (T-E2E-07/19): Mark created student passed & choose Boys group in dialog, then verify live direct-add via gateway puller!
      await goInApp(page, `/b/pulikkal/students/${createdStudentId}`);
      await page.getByRole('main').getByRole('button', { name: 'More', exact: true }).click();
      await page.getByRole('menuitem', { name: /Mark learner's test passed/i }).click();
      const passDialog = page.getByRole('dialog');
      await expect(passDialog).toBeVisible();
      await passDialog.locator('input[type="date"]').fill(todayIst());
      const boysSelect = passDialog.getByLabel(/WhatsApp group/i);
      const boysOptionValue = await boysSelect
        .locator('option', { hasText: `Pulikkal Boys ${batchWindow.monthName}` })
        .getAttribute('value');
      expect(boysOptionValue).toBeTruthy();
      await boysSelect.selectOption(boysOptionValue!);
      await expect(passDialog.getByText(/Added to this group on WhatsApp/i)).toBeVisible();
      await passDialog.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(passDialog.getByText(/Placed in a group/i)).toBeVisible();
      await expect(passDialog.getByText('Being added')).toBeVisible();
      await passDialog.getByRole('button', { name: /Done|Close/i }).first().click();

      // Verify student appears on Boys group detail, then pull/ack via gateway until In the group (`P5-T18`, `P5-T20`).
      await goInApp(page, `/b/pulikkal/groups/${boysOptionValue}`);
      await expect(page.getByRole('heading', { name: `Pulikkal Boys ${batchWindow.monthName}` })).toBeVisible();
      await expect(page.getByText(studentName).first()).toBeVisible();
      await expect(page.getByText('Adding', { exact: true }).first()).toBeVisible();

      for (let i = 0; i < 6; i += 1) {
        await puller.tick();
      }
      await page.reload();
      await expect(page.getByText(/1 member.*1 in the group/i).first()).toBeVisible();

      // 5. P5-T12 (T-E2E-08): Create Road Safety Class for that Boys group, mark Present, Create next class.
      await goInApp(page, '/b/pulikkal/safety-classes');
      await page.getByRole('button', { name: 'New class' }).first().click();
      const safDialog = page.getByRole('dialog');
      await expect(safDialog).toBeVisible();
      await safDialog.locator('input[type="date"]').fill(todayIst());
      await safDialog.getByLabel(/Start time/i).fill('10:00');
      await safDialog.getByLabel(/Place/i).fill(`Hall ${widthSuffix}`);
      await safDialog.getByRole('checkbox', { name: new RegExp(`Pulikkal Boys ${batchWindow.monthName}`) }).check();
      await safDialog.getByRole('button', { name: 'Create class' }).click();
      await expect(page).toHaveURL(/\/b\/pulikkal\/safety-classes\/\d+/);

      const presentBtn = page.getByRole('button', { name: /^Present$/i }).first();
      await expect(presentBtn).toBeVisible();
      await presentBtn.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await presentBtn.click();
      await page.getByRole('button', { name: 'Save attendance' }).click();
      await expect(page.getByText(/Attendance saved/i).first()).toBeVisible();

      await page.getByRole('button', { name: 'Create next class' }).click();
      const nextSafDialog = page.getByRole('dialog');
      await nextSafDialog.locator('input[type="date"]').fill('2027-02-01');
      await nextSafDialog.getByLabel(/Start time/i).fill('10:00');
      await nextSafDialog.getByRole('button', { name: /Create/i }).click();
      await expect(nextSafDialog).toBeHidden({ timeout: 5_000 });
      await expect(page.getByText(/01 Feb 2027/).first()).toBeVisible();

      // 6. P5-T13 (bulk dues remind dry run) + P5-T14 (announcement composer dry run + queue).
      await goInApp(page, '/b/pulikkal/dues');
      await page.getByRole('button', { name: /^Remind/i }).first().click();
      const remDialog = page.getByRole('dialog');
      await expect(remDialog).toBeVisible();
      await remDialog.getByRole('button', { name: /Cancel|Close/i }).first().click();

      await goInApp(page, '/b/pulikkal/whatsapp');
      await page.getByRole('button', { name: 'New announcement' }).click();
      const annDialog = page.getByRole('dialog', { name: 'New announcement' });
      await expect(annDialog).toBeVisible();
      await annDialog.getByRole('textbox').first().fill(`B07 announcement test ${widthSuffix}`);
      await annDialog.getByRole('button', { name: 'Check', exact: true }).click();
      const sendBtn = annDialog.getByRole('button', { name: /^Send to \d+/ });
      await expect(sendBtn).toBeVisible();
      await sendBtn.click();
      await expect(annDialog).toBeHidden({ timeout: 5_000 });

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);

      const unexpectedErrors = errors.filter((e) => !e.includes('status of 401'));
      expect(unexpectedErrors).toEqual([]);
    } finally {
      await page
        .evaluate(async () => {
          await fetch('/api/test/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'pulikkal' },
            body: JSON.stringify({ email: 'owner@test', client: 'web' }),
          });
          await fetch('/api/admin/wa/senders/1', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'pulikkal' },
            body: JSON.stringify({
              send_from_min: 480,
              send_to_min: 1260,
              per_hour: 30,
              per_day: 150,
              adds_per_day: 0,
            }),
          });
        })
        .catch(() => undefined);
      journal.close();
    }
  });
});
