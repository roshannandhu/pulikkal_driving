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

test.describe('Phase 5 real API + fake gateway E2E (D-113 · P5-T10..T14, T18, T20, T26)', () => {
  test('T-E2E-07, 08, 18, 19 + check who joined + dues reminders + announcements + test_reminder settings at every width', async ({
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
        ? { start: '2026-12-01', end: '2026-12-06', monthName: 'Dec 2026' }
        : widthSuffix === '76'
          ? { start: '2026-12-07', end: '2026-12-12', monthName: 'Dec 2026' }
          : { start: '2026-11-01', end: '2026-11-30', monthName: 'Nov 2026' };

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

      // 1. Owner enables open sending window + adds_per_day = 20 and checks whatsapp settings screen (`P5-T23`, `P5-T13`).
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
            adds_per_day: 100,
            paused: false,
          }),
        });
        return res.status;
      });
      expect(limitPatchStatus).toBe(200);

      await goInApp(page, '/b/pulikkal/whatsapp/settings');
      await expect(page.getByText(/Test reminders|Fee reminder/i).first()).toBeVisible();

      // 2. D-113 (P5-T10, T26): Staff creates a batch period with both Boys and Girls pasted links.
      await signInLocal(page, '/b/pulikkal/login', 'staff.a@test', /\/b\/pulikkal\/?$/);
      const boysLink = `https://chat.whatsapp.com/boys-b11-${widthSuffix}`;
      const girlsLink = `https://chat.whatsapp.com/girls-b11-${widthSuffix}`;

      await goInApp(page, '/b/pulikkal/groups');
      await page.getByRole('button', { name: 'New batch period' }).first().click();
      const batchDialog = page.getByRole('dialog', { name: 'New batch period' });
      await expect(batchDialog).toBeVisible();
      await batchDialog.getByLabel(/Start date/i).fill(batchWindow.start);
      await batchDialog.getByLabel(/End date/i).fill(batchWindow.end);
      await batchDialog.getByLabel('Boys group link').fill(boysLink);
      await batchDialog.getByLabel('Girls group link').fill(girlsLink);

      const batchResponsePromise = page.waitForResponse(
        (res) => res.url().endsWith('/api/groups/batch') && res.request().method() === 'POST',
      );
      await batchDialog.getByRole('button', { name: 'Create', exact: true }).click();
      const batchRes = await batchResponsePromise;
      expect(batchRes.status()).toBe(200);
      const batchJson = (await batchRes.json()) as {
        groups: Array<{ id: number; name: string; gender: string; wa_status: string }>;
        placed: number;
      };
      const boysGroupId = batchJson.groups.find((g) => g.gender === 'male')!.id;
      expect(batchJson.groups.map((g) => g.wa_status)).toEqual(['manual', 'manual']);

      await expect(page.getByText('Two groups added.').first()).toBeVisible();
      if (batchJson.placed > 0) {
        await expect(page.getByRole('dialog', { name: 'Students placed in these groups' })).toBeVisible();
        await page.getByRole('button', { name: 'Open Boys group' }).click();
        await expect(page).toHaveURL(new RegExp(`/b/pulikkal/groups/${boysGroupId}$`));
      } else {
        await expect(batchDialog).toBeHidden({ timeout: 5_000 });
        await expect(page.getByText(`Pulikkal Boys ${batchWindow.monthName}`).first()).toBeVisible();
      }

      // 3. D-113 (BR-GRP-03): Create a male student enrolled inside `batchWindow` -> placed in Boys group at enrolment!
      const studentName = `GroupBoy ${widthSuffix}`;
      const studentPhone = `98478${widthSuffix}201`;
      const createdStudent = await page.evaluate(
        async ({ name, phone, enrolDate, suffix }) => {
          const res = await fetch('/api/students', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'pulikkal',
              'X-Branch': 'pulikkal',
              'Idempotency-Key': `b11-stu-${suffix}-${Date.now()}`,
            },
            body: JSON.stringify({
              category: 'learning_licence',
              name,
              whatsapp: phone,
              gender: 'male',
              dob: '2001-05-14',
              licence_class: 'LMV',
              licence_app_no: `APP-B11-${suffix}`,
              enrol_date: enrolDate,
            }),
          });
          return { status: res.status, data: await res.json() };
        },
        { name: studentName, phone: studentPhone, enrolDate: batchWindow.start, suffix: widthSuffix },
      );
      expect(createdStudent.status).toBe(200);
      expect(createdStudent.data.placement).toMatchObject({
        group: { id: boysGroupId },
        step: 'adding',
      });
      const createdStudentId = createdStudent.data.student.id as number;

      // 4. Open Boys group detail -> student shows Adding -> drive gateway puller -> In the group (`P5-T18`, `P5-T26`).
      await goInApp(page, `/b/pulikkal/groups/${boysGroupId}`);
      await expect(page).toHaveURL(new RegExp(`/b/pulikkal/groups/${boysGroupId}$`));
      await expect(
        page.getByRole('heading', { level: 1, name: `Pulikkal Boys ${batchWindow.monthName}` }),
      ).toBeVisible();
      await expect(page.getByText(studentName).first()).toBeVisible();
      await expect(page.getByText('Adding', { exact: true }).first()).toBeVisible();

      for (let i = 0; i < 12; i += 1) {
        await puller.tick();
      }
      await page.reload();
      if (widthSuffix === '36') {
        await page.getByRole('tab', { name: /In the group/i }).click();
      } else {
        await expect(page.getByRole('heading', { name: /In the group \(/i })).toBeVisible();
      }
      await expect(page.getByText(studentName).first()).toBeVisible();
      await expect(page.getByText('In the group', { exact: true }).first()).toBeVisible();

      // 5. D-113 (`EP-GRP-11`): Check who joined reads the group via gateway & updates `Last checked`.
      provider.setGroupMembers(boysLink, [studentPhone]);
      const [checkMembersRes] = await Promise.all([
        page.waitForResponse(
          (res) => res.url().includes('/check-members') && res.request().method() === 'POST',
        ),
        page.getByRole('button', { name: 'Check who joined' }).click(),
      ]);
      expect(checkMembersRes.status()).toBe(200);
      await expect(async () => {
        await puller.tick();
        await page.reload();
        await expect(page.getByText(/Last checked /i).first()).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 30_000 });

      // 6. D-113 (`EP-STU-07`): Mark learner's test passed has no group picker and updates cleanly.
      await goInApp(page, `/b/pulikkal/students/${createdStudentId}`);
      // D-116: the pass is the next-step button on the Licence card (the old More item is gone).
      // Put the student at "Learner's applied" through EP-STU-04, then press the card's button.
      const appliedStatus = await page.evaluate(async (id) => {
        const res = await fetch(`/api/students/${id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'pulikkal',
            'X-Branch': 'pulikkal',
          },
          body: JSON.stringify({ stage: 'learners_applied' }),
        });
        return res.status;
      }, createdStudentId);
      expect(appliedStatus).toBe(200);
      await page.reload();
      await page
        .getByTestId('card-licence')
        .getByRole('button', { name: "Learner's test passed" })
        .click();
      const passDialog = page.getByRole('dialog');
      await expect(passDialog).toBeVisible();
      await expect(passDialog.getByLabel(/WhatsApp group/i)).toHaveCount(0);
      await passDialog.locator('input[type="date"]').fill(todayIst());
      await passDialog.getByRole('button', { name: 'Save step', exact: true }).click();
      await expect(passDialog).toBeHidden();
      await expect(
        page.getByTestId('card-licence').getByRole('button', { name: 'Set driving test date' }),
      ).toBeVisible();

      // 7. P5-T12 (T-E2E-08): Create Road Safety Class for the Boys group, mark Present, Create next class.
      await goInApp(page, '/b/pulikkal/safety-classes');
      await page.getByRole('button', { name: 'New class' }).first().click();
      const safDialog = page.getByRole('dialog');
      await expect(safDialog).toBeVisible();
      await safDialog.locator('input[type="date"]').fill(todayIst());
      await safDialog.getByLabel(/Start time/i).fill('10:00');
      await safDialog.getByLabel(/Place/i).fill(`Hall ${widthSuffix}`);
      await safDialog
        .getByRole('checkbox', { name: new RegExp(`Pulikkal Boys ${batchWindow.monthName}`) })
        .first()
        .check();
      await safDialog.getByRole('button', { name: 'Create class' }).click();
      await expect(page).toHaveURL(/\/b\/pulikkal\/safety-classes\/\d+/);
      // D-143: the class page names the group it tells on WhatsApp.
      await expect(page.getByText('Tells on WhatsApp:').locator('..')).toContainText(
        `Pulikkal Boys ${batchWindow.monthName}`,
      );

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

      // 8. P5-T13 (bulk dues remind dry run) + P5-T14 (announcement composer dry run + queue).
      await goInApp(page, '/b/pulikkal/dues');
      await page.getByRole('button', { name: /^Remind/i }).first().click();
      const remDialog = page.getByRole('dialog');
      await expect(remDialog).toBeVisible();
      await remDialog.getByRole('button', { name: /Cancel|Close/i }).first().click();

      await goInApp(page, '/b/pulikkal/whatsapp');
      await page.getByRole('button', { name: 'New announcement' }).click();
      const annDialog = page.getByRole('dialog', { name: 'New announcement' });
      await expect(annDialog).toBeVisible();
      await annDialog.getByRole('textbox').first().fill(`B11 announcement test ${widthSuffix}`);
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
