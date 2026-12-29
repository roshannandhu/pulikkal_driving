import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

// D-129 on the mock (docs/13 T-E2E-34): the group chip of every student, the profile's Group card, a gender
// edit that leaves a student in a group of the other gender, and the switch of the daily check. The mock keeps
// its data only while the page is not reloaded, so every move is in-app.

const BOYS = 'Pulikkal Boys Dec 2026';
const GIRLS = 'Pulikkal Girls Dec 2026';

async function api(page: Page, method: string, path: string, body: unknown): Promise<number> {
  return page.evaluate(
    async ([m, p, json]) => {
      const res = await fetch(p, {
        method: m,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer mock.staff.a@test',
          'X-Branch': 'pulikkal',
          'X-Requested-With': 'pulikkal',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: json,
      });
      return res.status;
    },
    [method, path, JSON.stringify(body)] as const,
  );
}

/** The row of a list (a table row, or a card below 768 px) that holds this text. */
function rowOf(page: Page, text: string): Locator {
  const phone = (page.viewportSize()?.width ?? 1280) < 768;
  return page.locator('#main-content').getByRole(phone ? 'listitem' : 'row').filter({ hasText: text });
}

/** The chip is under the name, at every width, because it is not a column. */
async function expectChipUnderName(row: Locator, name: string, chip: string): Promise<void> {
  const nameBox = await row.getByText(name, { exact: true }).first().boundingBox();
  const chipBox = await row.getByText(chip, { exact: true }).first().boundingBox();
  expect(nameBox, `${name} is on screen`).not.toBeNull();
  expect(chipBox, `${chip} is on screen`).not.toBeNull();
  expect(chipBox!.y, `${chip} sits under ${name}`).toBeGreaterThanOrEqual(nameBox!.y + nameBox!.height - 1);
}

/** More, then one of its items (a menu on a computer, a bottom sheet on a phone). */
async function chooseMore(page: Page, item: string): Promise<void> {
  await page.locator('#main-content').getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

async function setGenderAndSave(page: Page, gender: 'Male' | 'Female'): Promise<void> {
  const form = page.getByRole('dialog', { name: 'Edit student' });
  await form.getByRole('radio', { name: gender, exact: true }).click();
  await form.getByRole('button', { name: 'Save changes' }).click();
}

test('T-E2E-34: the group chip of every student, the Group card, a gender edit and the daily check switch (D-129)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students');
  const main = page.locator('#main-content');

  // 1. The list: one chip under each name, the group beside it, at every width.
  await expect(rowOf(page, 'Rahul Menon')).toBeVisible();
  const chips: [string, string, string][] = [
    ['Rahul Menon', 'In group', BOYS],
    ['Meera Varma', 'Link sent', GIRLS],
    ['Karthik Pillai', 'No group', ''],
    ['Devika S', 'Set gender', ''],
    ['Fathima Beevi', 'To add', GIRLS],
  ];
  for (const [name, chip, group] of chips) {
    const row = rowOf(page, name);
    await expect(row.getByText(chip, { exact: true })).toBeVisible();
    if (group) await expect(row.getByText(group)).toBeVisible();
    await expectChipUnderName(row, name, chip);
  }
  await expect(rowOf(page, 'Devika S').getByText('No group')).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  // 2. A08's profile: "Set gender", the line, and a disabled "Add to group".
  await goInApp(page, '/b/pulikkal/students/8');
  const card = page.getByTestId('card-group');
  await expect(card.getByText('Set gender')).toBeVisible();
  await expect(card.getByText('Set the gender first (Edit details).')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Add to group' })).toBeDisabled();

  // 3. A03 is changed to Male. No Boys group covers her enrolment date (2026-10-10), so no dialog opens,
  // the toast says why she stays, and the red mark shows.
  await goInApp(page, '/b/pulikkal/students/3');
  await expect(page.getByTestId('card-group').getByText('In group')).toBeVisible();
  await chooseMore(page, 'Edit details');
  await setGenderAndSave(page, 'Male');
  await expect(
    page.getByText(`Saved. Ananya Krishnan stays in ${GIRLS}: no group of the new gender covers 2026-10-10.`),
  ).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('card-group').getByText('Wrong group')).toBeVisible();
  await expect(
    page.getByTestId('card-group').getByText('Ananya Krishnan is a boy and this is a Girls group.'),
  ).toBeVisible();

  // 4. Two students put in the Boys group by hand (A01 and A12, both enrolled on 2026-12-01, so the Girls
  // group covers the date) are changed to Female. "Not now" moves nobody; "Move to {group}" moves.
  expect(await api(page, 'POST', '/api/groups/1/members', { student_ids: [1, 12] })).toBe(200);

  await goInApp(page, '/b/pulikkal/students/1');
  await expect(page.getByTestId('card-group').getByText(BOYS)).toBeVisible();
  await chooseMore(page, 'Edit details');
  await setGenderAndSave(page, 'Female');
  const ask = page.getByRole('alertdialog');
  await expect(ask.getByText(`Move Aarav Nair to ${GIRLS}?`)).toBeVisible();
  await expect(
    ask.getByText(
      `Aarav Nair is in ${BOYS}, which is a group for the other gender. ${GIRLS} is the group of the new gender that covers 2026-12-01.`,
    ),
  ).toBeVisible();
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    await expectNoSidewaysScroll(page);
    for (const name of ['Not now', `Move to ${GIRLS}`]) {
      const box = await ask.getByRole('button', { name, exact: true }).boundingBox();
      expect(box?.height ?? 0, `${name} is at least 44 px tall`).toBeGreaterThanOrEqual(44);
    }
  }
  await ask.getByRole('button', { name: 'Not now' }).click();
  await expect(ask).toBeHidden();
  await expect(page.getByTestId('card-group').getByText('Wrong group')).toBeVisible();
  await expect(page.getByTestId('card-group').getByText(BOYS)).toBeVisible();

  await goInApp(page, '/b/pulikkal/students/12');
  await chooseMore(page, 'Edit details');
  await setGenderAndSave(page, 'Female');
  const move = page.getByRole('alertdialog');
  await expect(move.getByText(`Move Roshan Kumar to ${GIRLS}?`)).toBeVisible();
  await move.getByRole('button', { name: `Move to ${GIRLS}`, exact: true }).click();
  await expect(
    page.getByText(`Moved to ${GIRLS}. The software adds them on WhatsApp, or sends the link.`),
  ).toBeVisible();
  await expect(move).toBeHidden();
  await expect(page.getByTestId('card-group').getByRole('link', { name: GIRLS })).toBeVisible();
  await expect(page.getByTestId('card-group').getByText('Wrong group')).toHaveCount(0);

  // 5. A boy in the Girls group (put there by hand, as T-E2E-33 does): the chip, the red mark and the line.
  expect(await api(page, 'POST', '/api/groups/2/members', { student_ids: [7], confirm: ['GENDER_MISMATCH'] })).toBe(200);
  await goInApp(page, '/b/pulikkal/students/7');
  const boy = page.getByTestId('card-group');
  await expect(boy.getByText('Wrong group')).toBeVisible();
  await expect(boy.getByText('Vishnu Raj is a boy and this is a Girls group.')).toBeVisible();
  await expect(boy.getByRole('link', { name: GIRLS })).toBeVisible();
  await goInApp(page, '/b/pulikkal/students');
  await expect(rowOf(page, 'Vishnu Raj').getByText('Wrong group')).toBeVisible();
  await expectNoSidewaysScroll(page);

  // 6. The instructor sees no chip, no group and no "Wrong group", on My students or in a drawer.
  await switchUser(page, 'instructor.a@test');
  await goInApp(page, '/b/pulikkal/my-students');
  await expect(main.getByText('Rahul Menon').first()).toBeVisible();
  const noChip = async () => {
    for (const text of ['In group', 'Link sent', 'To add', 'Adding', 'No group', 'Set gender', 'Wrong group', BOYS, GIRLS]) {
      await expect(page.getByText(text, { exact: true }), `the instructor does not see "${text}"`).toHaveCount(0);
    }
  };
  await noChip();
  await main.getByText('Rahul Menon').first().click();
  await expect(page.getByRole('dialog', { name: /Rahul Menon/ })).toBeVisible();
  await noChip();
  await page.keyboard.press('Escape');

  // 7. The owner: the switch of the daily check is off with its help line; it is on after "Save" and a return.
  await switchUser(page, 'owner@test');
  await goInApp(page, '/b/pulikkal/whatsapp/settings');
  const groups = page.getByRole('heading', { name: 'Groups', level: 2 }).locator('xpath=ancestor::div[contains(@class,"rounded-md")][1]');
  const toggle = groups.getByRole('switch', { name: 'Check who joined every day' });
  await expect(toggle).not.toBeChecked();
  await expect(groups.getByText('Switch on only after the real-number test (V-21).')).toBeVisible();
  await toggle.click();
  await groups.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await goInApp(page, '/b/pulikkal/whatsapp');
  await goInApp(page, '/b/pulikkal/whatsapp/settings');
  await expect(
    page
      .getByRole('heading', { name: 'Groups', level: 2 })
      .locator('xpath=ancestor::div[contains(@class,"rounded-md")][1]')
      .getByRole('switch', { name: 'Check who joined every day' }),
  ).toBeChecked();
  await expectNoSidewaysScroll(page);

  // 8. The staff user cannot open the page.
  await switchUser(page, 'staff.a@test');
  await goInApp(page, '/b/pulikkal/whatsapp/settings');
  await expect(page).toHaveURL(/\/b\/pulikkal\/whatsapp$/);

  expect(errors).toEqual([]);
});
