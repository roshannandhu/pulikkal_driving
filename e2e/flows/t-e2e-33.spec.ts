import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, goInApp, watchErrors } from '../support';
import { startFlow } from './start';

// D-129 on the mock (docs/13 T-E2E-33): who has joined the WhatsApp group, "Bring in", "Place waiting
// students" and the red "Wrong group" mark. The mock keeps its data only while the page is not reloaded, so
// every move is in-app.

interface MockWindow {
  __mock?: { set(values: Record<string, unknown>): unknown };
}

const GIRLS = 'Pulikkal Girls Dec 2026';

/** A request to the mock API as a sample user (the same Bearer form the pages use). */
async function api(page: Page, method: string, path: string, as: string, body: unknown): Promise<number> {
  return page.evaluate(
    async ([m, p, user, json]) => {
      const res = await fetch(p, {
        method: m,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer mock.${user}`,
          'X-Branch': 'pulikkal',
          'X-Requested-With': 'pulikkal',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: json,
      });
      return res.status;
    },
    [method, path, as, JSON.stringify(body)] as const,
  );
}

/** Below 768 px a dialog is a bottom sheet that fits the screen, and every button in it is 44 px tall. */
async function expectSheetFits(page: Page, dialog: Locator): Promise<void> {
  if ((page.viewportSize()?.width ?? 1280) >= 768) return;
  await expect(dialog).toHaveAttribute('data-sheet', 'true');
  await expectNoSidewaysScroll(page);
  for (const button of await dialog.getByRole('button').all()) {
    if (!(await button.isVisible())) continue;
    const box = await button.boundingBox();
    expect(box?.height ?? 0, 'a button in the sheet is at least 44 px tall').toBeGreaterThanOrEqual(44);
  }
}

async function openAlerts(page: Page): Promise<void> {
  const buttons = page.getByRole('button', { name: /Alerts/i });
  for (let i = 0; i < (await buttons.count()); i += 1) {
    if (await buttons.nth(i).isVisible()) {
      await buttons.nth(i).click();
      return;
    }
  }
  throw new Error('No visible Alerts button found');
}

test('T-E2E-33: bring in everyone not joined, place waiting students, and the "Wrong group" mark (D-129)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const phone = (page.viewportSize()?.width ?? 1280) < 768;

  // "Direct adds a day" is set to 0 first, as the Super Admin does on the number (V-22 is not proved).
  await startFlow(page, 'staff.a@test');
  expect(await api(page, 'PATCH', '/api/admin/wa/senders/1', 'owner@test', { adds_per_day: 0 })).toBe(200);
  await goInApp(page, '/b/pulikkal/groups/2');
  await expect(page.getByRole('heading', { name: GIRLS, level: 1 })).toBeVisible();

  // The Girls group: A04 was sent the link yesterday and has not joined. A03 is in the group.
  const header = page.locator('#main-content');
  await expect(header.getByText('Meera Varma').first()).toBeVisible();
  await expect(header.getByText(/^Link sent 19 Dec/).first()).toBeVisible();

  // The Add students dialog: A10, marked Do not message, is To add. A person with no gender cannot be ticked.
  await header.getByRole('button', { name: 'Add students' }).click();
  const add = page.getByRole('dialog', { name: /Add students/ });
  await add.getByLabel('Search students').fill('Fathima');
  await add.getByRole('checkbox', { name: /Fathima Beevi/ }).click();
  await add.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/^\d+ added, \d+ moved from another group\.$/)).toBeVisible();
  await expect(add).toBeHidden();

  // "Bring in 2 not joined" (A04 and A10) is the primary button; "Check who joined" is not.
  const bringIn = header.getByRole('button', { name: 'Bring in 2 not joined' });
  await expect(bringIn).toBeVisible();
  await expect(bringIn).toHaveClass(/bg-red/);
  await expect(header.getByRole('button', { name: 'Check who joined' })).not.toHaveClass(/bg-red/);
  if (phone) {
    // Two columns, no sideways scroll, every button at least 44 px tall.
    await expectNoSidewaysScroll(page);
    for (const name of ['Bring in 2 not joined', 'Place waiting students', 'Check who joined', 'Save contacts', 'Add students', 'Post in group', 'Edit']) {
      const box = await header.getByRole('button', { name, exact: true }).boundingBox();
      expect(box?.height ?? 0, `${name} is at least 44 px tall`).toBeGreaterThanOrEqual(44);
    }
  }

  // The dialog: who is sent the link, who is skipped and why, and the time line. Cancel changes nothing.
  await bringIn.click();
  const dry = page.getByRole('dialog', { name: /Bring in/ });
  await expect(dry.getByText('1 will be sent the link.')).toBeVisible();
  await expect(
    dry.getByText('Direct adding is off for this number, so everyone is sent the link.'),
  ).toBeVisible();
  await expect(dry.getByText(/^Takes about/)).toBeVisible();
  await dry.getByRole('button', { name: '1 skipped' }).click();
  await expect(dry.getByText('Fathima Beevi (PLK-00010)')).toBeVisible();
  await expect(
    dry.getByText('Cannot be messaged: not on WhatsApp, marked Do not message, or archived. Add them by hand.'),
  ).toBeVisible();
  await expectSheetFits(page, dry);
  await dry.getByRole('button', { name: 'Cancel' }).click();
  await expect(dry).toBeHidden();
  await expect(header.getByText(/^Link sent 19 Dec/).first()).toBeVisible();

  // "Bring in 1": a link is queued for A04, and the one left out stays on screen until it is dismissed.
  await bringIn.click();
  const real = page.getByRole('dialog', { name: /Bring in/ });
  await expect(real.getByText('1 will be sent the link.')).toBeVisible();
  await real.getByRole('button', { name: 'Bring in 1', exact: true }).click();
  await expect(page.getByText('1 link queued.')).toBeVisible();
  await expect(page.getByText('1 not brought in.')).toBeVisible();
  await expect(page.getByText(/^Fathima Beevi: Cannot be messaged/)).toBeVisible();
  await expect(real).toBeHidden();
  await expect(header.getByText(/^Link sent 20 Dec, 10:\d\d/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss' }).first().click();

  // "Place waiting students": the names, then "Place 2".
  await header.getByRole('button', { name: 'Place waiting students' }).click();
  const place = page.getByRole('dialog', { name: /Place waiting students/ });
  await expect(
    place.getByText(
      `2 students are in no group and match this group's gender. They will be added to ${GIRLS}.`,
    ),
  ).toBeVisible();
  await expect(place.getByText('Sneha Thomas')).toBeVisible();
  await expect(place.getByText('Sandra Joseph')).toBeVisible();
  // Not A08 (no gender), nor A15 (past), nor A09 (archived), nor a boy.
  for (const name of ['Devika S', 'Faisal Ahmed', 'Arjun Das', 'Aarav Nair']) {
    await expect(place.getByText(name)).toHaveCount(0);
  }
  await expectSheetFits(page, place);
  await place.getByRole('button', { name: 'Place 2', exact: true }).click();
  await expect(page.getByText(`2 placed in ${GIRLS}. 2 Link sent.`)).toBeVisible();
  await expect(place).toBeHidden();
  await expect(header.getByText('Sneha Thomas').first()).toBeVisible();
  await expect(header.getByText('Sandra Joseph').first()).toBeVisible();

  // The button counts the four who have not joined; the dialog sends nobody a second link today.
  const bringInFour = header.getByRole('button', { name: 'Bring in 4 not joined' });
  await expect(bringInFour).toBeVisible();
  await bringInFour.click();
  const again = page.getByRole('dialog', { name: /Bring in/ });
  await expect(again.getByText('Nobody can be brought in now.')).toBeVisible();
  await expect(again.getByRole('button', { name: 'Bring in 0', exact: true })).toBeDisabled();
  await again.getByRole('button', { name: '4 skipped' }).click();
  await expect(again.getByText('Already sent the link today')).toHaveCount(3);
  await expect(again.getByText(/^Cannot be messaged/)).toHaveCount(1);
  await again.getByRole('button', { name: 'Cancel' }).click();
  await expect(again).toBeHidden();

  // "Add students": A08 shows "Set gender first" and cannot be ticked; a boy asks first, then wears the mark.
  await header.getByRole('button', { name: 'Add students' }).click();
  const addBoy = page.getByRole('dialog', { name: /Add students/ });
  await addBoy.getByLabel('Search students').fill('Devika');
  await expect(addBoy.getByRole('checkbox', { name: /Devika S/ })).toBeDisabled();
  await expect(addBoy.getByText('Set gender first')).toBeVisible();
  await addBoy.getByLabel('Search students').fill('Aarav');
  await addBoy.getByRole('checkbox', { name: /Aarav Nair/ }).click();
  // The mock raises a soft rule only through "fail next" (docs/17 section 2.3).
  await page.evaluate(() => {
    (window as unknown as MockWindow).__mock?.set({
      failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['GENDER_MISMATCH'] },
    });
  });
  await addBoy.getByRole('button', { name: 'Add', exact: true }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(
    confirm.getByText(
      'Some of these students do not match this group (Boys or Girls). They will be added and shown as "Wrong group". Add anyway?',
    ),
  ).toBeVisible();
  await confirm.getByRole('button', { name: 'Continue anyway' }).click();
  await expect(confirm).toBeHidden();
  await expect(addBoy).toBeHidden();
  await expect(header.getByText('Aarav Nair').first()).toBeVisible();
  await expect(header.getByText('Wrong group').first()).toBeVisible();

  // The bell: one student in a group of the other gender, and five who have not joined.
  await openAlerts(page);
  const alerts = page.getByRole('dialog', { name: 'Alerts' });
  await expect(alerts.getByText('1 student is in a group of the other gender.')).toBeVisible();
  await expect(alerts.getByText('5 students have not joined their WhatsApp group.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(alerts).toBeHidden();

  // An archived group shows neither button.
  await goInApp(page, '/b/pulikkal/groups/1');
  await expect(page.getByRole('button', { name: 'Place waiting students' })).toBeVisible();
  expect(await api(page, 'PATCH', '/api/groups/1', 'staff.a@test', { archived: true })).toBe(200);
  await goInApp(page, '/b/pulikkal/groups/2');
  await goInApp(page, '/b/pulikkal/groups/1');
  await expect(page.getByRole('heading', { name: 'Pulikkal Boys Dec 2026', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Place waiting students' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Bring in/ })).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  expect(errors).toEqual([]);
});
