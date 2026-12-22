import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-18: a batch with the Boys group on an existing link and the Girls group created; students get the link of their own group (D-100, D-096)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/groups');

  // 1. November batch: the Boys group uses an existing WhatsApp group, the Girls group is created.
  await page.getByRole('button', { name: 'New batch period' }).click();
  const batch = page.getByRole('dialog', { name: 'New batch period' });
  await batch.getByLabel(/Start date/i).fill('2026-11-01');
  await batch.getByLabel(/End date/i).fill('2026-11-30');
  await batch.getByRole('radio', { name: 'Boys group: Use an existing group' }).check();
  await batch.getByLabel('Invite link').fill('https://chat.whatsapp.com/boys-nov-existing');
  await batch.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByText('Two groups created.').first()).toBeVisible();

  // A05 passed in November and had no group: he is placed in the Boys group and sent its link at once.
  const placed = page.getByRole('dialog', { name: 'Students placed in these groups' });
  await expect(placed.getByText(/sent the link of their group by itself/)).toBeVisible();
  await placed.getByRole('button', { name: 'Open Boys group' }).click();
  await expect(page.getByRole('heading', { name: 'Pulikkal Boys Nov 2026' })).toBeVisible();
  await expect(page.getByText('Karthik Pillai').first()).toBeVisible();
  await expect(page.getByText(/Link sent/).first()).toBeVisible();
  // The mock keeps its data in the page, so every later move stays inside the app (no reload).
  const boysPath = new URL(page.url()).pathname;

  // 2. A boy (A07) and a girl (A06) pass the learner's test in November.
  await goInApp(page, '/b/pulikkal/students');
  await page.getByRole('checkbox', { name: /^Select row 6$/ }).click();
  await page.getByRole('checkbox', { name: /^Select row 7$/ }).click();
  await page
    .getByRole('region', { name: 'Selection actions' })
    .getByRole('button', { name: /Mark learner's test passed/i })
    .click();
  const passed = page.getByRole('dialog');
  await passed.locator('input[type="date"]').fill('2026-11-20');
  await passed.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(passed.getByText('Pulikkal Boys Nov 2026')).toBeVisible();
  await expect(passed.getByText('Pulikkal Girls Nov 2026')).toBeVisible();
  await expect(passed.getByText(/Each is sent the link of their group by itself/)).toBeVisible();
  await passed
    .getByRole('button', { name: /Done|Close/i })
    .first()
    .click();

  // 3. Boys group: both boys have the link. One is marked as added; a second link today is skipped.
  await goInApp(page, boysPath);
  await expect(page.getByText('Vishnu Raj').first()).toBeVisible();
  await page.getByRole('checkbox', { name: /^Select row 7$/ }).click();
  await page
    .getByRole('region', { name: 'Selection actions' })
    .getByRole('button', { name: 'Mark 1 as added' })
    .click();
  await expect(page.getByText('1 marked as added.').first()).toBeVisible();

  await page.getByRole('checkbox', { name: /^Select row 5$/ }).click();
  await page
    .getByRole('region', { name: 'Selection actions' })
    .getByRole('button', { name: 'Send link to 1' })
    .click();
  const send = page.getByRole('dialog', { name: /Send link/ });
  await expect(send.getByText(/0 links will be sent/)).toBeVisible();
  await send.getByRole('button', { name: /1 skipped/ }).click();
  await expect(send.getByText('Already sent a link today')).toBeVisible();
  await send.getByRole('button', { name: 'Cancel' }).click();

  // 4. Girls group: created by the software. Once it is ready the girl who waited is sent its link.
  await page.clock.fastForward(6000);
  await goInApp(page, '/b/pulikkal/groups');
  await expect(page.getByText('Pulikkal Girls Nov 2026').first()).toBeVisible();
  await page
    .getByText('Pulikkal Girls Nov 2026')
    .first()
    .locator('xpath=ancestor::*[.//button[normalize-space()="Open"]][1]')
    .getByRole('button', { name: 'Open', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Pulikkal Girls Nov 2026' })).toBeVisible();
  await expect(page.getByText('Sneha Thomas').first()).toBeVisible();
  await expect(page.getByText(/Link sent/).first()).toBeVisible({ timeout: 20_000 });

  expect(errors).toEqual([]);
});
