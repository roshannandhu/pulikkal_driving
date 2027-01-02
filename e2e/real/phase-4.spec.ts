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

test.describe('Phase 4 real API + fake gateway E2E (P4-T15..T17, T23)', () => {
  test('P4-T15..T17 & P4-T23: Admin WhatsApp, templates (T-E2E-14), student messages (T-E2E-02), live queued->sent, and staff Connect WhatsApp', async ({
    page,
  }, testInfo) => {
    const errors = watchErrors(page);
    const widthSuffix = testInfo.project.name.includes('360')
      ? '36'
      : testInfo.project.name.includes('768')
        ? '76'
        : '12';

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
      },
      { provider, journal, sessions, logger: createLogger('silent') },
    );

    try {
      // Bring gateway online cleanly against wrangler dev before UI actions.
      const bootTick = await puller.tick();
      expect(bootTick.ok).toBe(true);

      // 1. P4-T15 (Admin WhatsApp): owner opens /admin/whatsapp, checks online badge and link dialog with fake gateway.
      await signInLocal(page, '/admin/login', 'owner@test', /\/admin\/?$/);
      await goInApp(page, '/admin/whatsapp');
      await expect(page.getByText('WhatsApp server online')).toBeVisible();

      // Re-link sender 1 while driving gateway pull loop until dialog reports "Linked to".
      await page.getByRole('button', { name: 'Link again' }).first().click();
      const linkDialog = page.getByRole('dialog');
      await expect(linkDialog).toBeVisible();

      let linked = false;
      for (let i = 0; i < 8; i += 1) {
        await puller.tick();
        if (await linkDialog.getByText(/Linked to/i).isVisible().catch(() => false)) {
          linked = true;
          break;
        }
        await page.waitForTimeout(250);
      }
      expect(linked).toBe(true);
      await expect(linkDialog).toBeHidden({ timeout: 5_000 });

      // Ensure sending window covers current wall-clock hour and hourly cap accommodates backlog from earlier E2E specs.
      const senderSetupStatus = await page.evaluate(async () => {
        const res = await fetch('/api/admin/wa/senders/1', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'pulikkal',
          },
          body: JSON.stringify({ send_from_min: 0, send_to_min: 1440, per_hour: 200 }),
        });
        return res.status;
      });
      expect(senderSetupStatus).toBe(200);

      // 2. P4-T16 + T-E2E-14 in full: edit Welcome template -> preview updates -> save -> settings class count -> student keeps defaults.
      await goInApp(page, '/b/pulikkal/whatsapp/templates');
      await page.getByRole('button', { name: /^Welcome/ }).first().click();
      const tplTextarea = page.getByLabel('Message text');
      const originalTpl = await tplTextarea.inputValue();
      const marker = `[b05-${widthSuffix}]`;
      await tplTextarea.fill(`${originalTpl}\n${marker}`);
      await expect(page.getByText(marker).first()).toBeVisible({ timeout: 5_000 });
      await page.getByRole('button', { name: 'Save', exact: true }).first().click();
      await expect(page.getByText(/Saved/i).first()).toBeVisible();

      // Switch to staff.a -> update class count -> create student with initial payment (T-E2E-02 in full + T-E2E-14)
      await signInLocal(page, '/b/pulikkal/login', 'staff.a@test', /\/b\/pulikkal\/?$/);
      await goInApp(page, '/b/pulikkal/settings');
      await page.getByLabel('Road classes').fill('28');
      await page
        .getByRole('heading', { name: 'Classes for new students who take classes' })
        .locator('xpath=ancestor::div[.//button[normalize-space()="Save"]][1]')
        .getByRole('button', { name: 'Save', exact: true })
        .click();
      await expect(page.getByText(/Saved/i).first()).toBeVisible();

      const stuName = `PhaseFour ${widthSuffix}`;
      const stuPhone = `98477${widthSuffix}901`;
      await goInApp(page, '/b/pulikkal/students?new=1');
      const stuDialog = page.getByRole('dialog');
      await expect(stuDialog.getByRole('radio', { name: 'Learning + Licence' })).toBeChecked();
      await stuDialog.getByLabel(/^Name/i).fill(stuName);
      await stuDialog.getByLabel(/WhatsApp number/i).fill(stuPhone);
      await stuDialog.getByRole('radio', { name: 'Male', exact: true }).click();
      await stuDialog.getByLabel(/Date of birth/).fill('2003-04-12');
      await stuDialog.getByLabel(/^Amount/i).fill('3000');
      await stuDialog.getByRole('button', { name: 'Save student' }).click();

      await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
      await expect(page.getByText(/\b0\s*\/\s*28\b/).first()).toBeVisible();

      // T-E2E-02 Messages tab against real API
      await page.getByRole('tab', { name: 'Messages' }).click();
      await expect(page.getByText(/Welcome/i).first()).toBeVisible();
      await expect(page.getByText(marker).first()).toBeVisible();
      await expect(page.getByText(/Waiting/i).first()).toBeVisible();

      // 3. P4-T17: Message log (/b/pulikkal/whatsapp) shows Waiting -> Open in WhatsApp -> gateway tick moves Waiting -> Sent
      await goInApp(page, '/b/pulikkal/whatsapp');
      await expect(page.getByText(stuName).first()).toBeVisible();

      await page.evaluate(() => {
        const opened: string[] = [];
        (window as unknown as { __openedWa: string[] }).__openedWa = opened;
        window.open = ((url?: string | URL) => {
          opened.push(String(url));
          return null;
        }) as typeof window.open;
      });
      await page.getByRole('button', { name: 'Open in WhatsApp' }).first().click();
      const openedUrls = await page.evaluate(
        () => (window as unknown as { __openedWa: string[] }).__openedWa,
      );
      expect(openedUrls[0]).toMatch(/^https:\/\/wa\.me\/91/);

      // Drain queued jobs cleanly through real gateway pull + FakeWaProvider + ack (includes backlog from earlier specs).
      for (let i = 0; i < 20; i += 1) {
        const t = await puller.tick();
        if (t.pulledJobs === 0) break;
      }
      expect(provider.sentMessages.some((m) => m.target.value === `91${stuPhone}`)).toBe(true);

      await goInApp(page, `/b/pulikkal/whatsapp?status=sent&q=${encodeURIComponent(stuPhone)}`);
      await expect(page.getByText(stuName).first()).toBeVisible();
      await expect(page.getByText('Sent', { exact: true }).first()).toBeVisible();

      // Restore class defaults & template cleanly for subsequent runs.
      await goInApp(page, '/b/pulikkal/settings');
      await page.getByLabel('Road classes').fill('25');
      await page
        .getByRole('heading', { name: 'Classes for new students who take classes' })
        .locator('xpath=ancestor::div[.//button[normalize-space()="Save"]][1]')
        .getByRole('button', { name: 'Save', exact: true })
        .click();

      // 4. P4-T23: Branch 2 staff "Connect WhatsApp" (first width links it with fake gateway, later widths see it connected).
      await signInLocal(page, '/b/branch2/login', 'staff.b@test', /\/b\/branch2\/?$/);
      await goInApp(page, '/b/branch2/whatsapp');
      const connectBtn = page.getByRole('button', { name: 'Connect WhatsApp' }).first();
      const connectedText = page.getByText(/Connected/i).first();
      await expect(connectBtn.or(connectedText)).toBeVisible();
      if (await connectBtn.isVisible().catch(() => false)) {
        await connectBtn.click();
        const bDialog = page.getByRole('dialog');
        await expect(bDialog).toBeVisible();
        let bLinked = false;
        for (let i = 0; i < 10; i += 1) {
          await puller.tick();
          if (await bDialog.getByText(/Linked to/i).isVisible().catch(() => false)) {
            bLinked = true;
            break;
          }
          await page.waitForTimeout(250);
        }
        expect(bLinked).toBe(true);
        await expect(bDialog).toBeHidden({ timeout: 5_000 });
      }
      await expect(connectedText).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);

      const unexpectedErrors = errors.filter(
        (e) => !e.includes('status of 401') && !e.includes('status of 404'),
      );
      expect(unexpectedErrors).toEqual([]);
    } finally {
      // Restore default Road classes (25) and Sender 1 per_hour (30) even on failure so subsequent projects stay isolated.
      await page
        .evaluate(async () => {
          const signIn = async (email: string) =>
            fetch('/api/test/session', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'pulikkal' },
              body: JSON.stringify({ email, client: 'web' }),
            });
          await signIn('staff.a@test');
          const curRes = await fetch('/api/settings', {
            headers: { 'X-Requested-With': 'pulikkal', 'X-Branch': 'pulikkal' },
          });
          if (curRes.ok) {
            const cur = (await curRes.json()) as {
              class_defaults?: { road_classes?: number; ground_classes?: number; hours_per_class?: number };
            };
            await fetch('/api/settings/class_defaults', {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'pulikkal',
                'X-Branch': 'pulikkal',
              },
              body: JSON.stringify({
                road_classes: 25,
                ground_classes: cur.class_defaults?.ground_classes ?? 5,
                hours_per_class: cur.class_defaults?.hours_per_class ?? 4,
              }),
            }).catch(() => undefined);
          }
          await signIn('owner@test');
          await fetch('/api/admin/wa/senders/1', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'pulikkal' },
            body: JSON.stringify({ per_hour: 30 }),
          }).catch(() => undefined);
        })
        .catch(() => undefined);
      journal.close();
    }
  });
});
