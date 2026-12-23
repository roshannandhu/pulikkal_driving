import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test('T-E2E-21: the two test lists on the dashboards; the two test reminders under Templates; the Test reminders card (D-107)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal');
  const group = (name: string) => page.getByRole('region', { name, exact: true });

  // 1. Staff: every student with a test in the next 7 days, by day. Today is 2026-12-20.
  await expect(group("Learner's tests: Tomorrow").getByText('Roshan Kumar')).toBeVisible();
  await expect(group("Learner's tests: Next 7 days").getByText('Vishnu Raj')).toBeVisible();
  await expect(group("Learner's tests: Next 7 days").getByText('PLK-00007 · 25 Dec')).toBeVisible();
  await expect(group('Driving tests: Tomorrow').getByText('Karthik Pillai')).toBeVisible();
  const later = group('Driving tests: Next 7 days');
  await expect(later.getByRole('link')).toHaveText(['Ananya Krishnan', 'Fathima Beevi', 'Meera Varma']);

  // A03 has no balance: no amount and no "Remind". A05 has both.
  const a03 = later.getByRole('listitem').filter({ hasText: 'Ananya Krishnan' });
  await expect(a03.getByText(/₹/)).toHaveCount(0);
  await expect(a03.getByRole('button')).toHaveCount(0);
  const a05 = group('Driving tests: Tomorrow').getByRole('listitem').filter({ hasText: 'Karthik Pillai' });
  await expect(a05.getByText('₹3,500')).toBeVisible();
  await a05.getByRole('button', { name: 'Remind', exact: true }).click();
  await expect(page.getByText('Reminder queued for Karthik Pillai.').first()).toBeVisible();

  // 2. Arun sees the two lists for his own students, with no amount anywhere in them.
  await switchUser(page, 'instructor.a@test');
  await goInApp(page, '/b/pulikkal');
  await expect(page.getByRole('heading', { name: /Hello, Arun/ })).toBeVisible();
  await expect(group("Learner's tests: Tomorrow").getByText('Roshan Kumar')).toBeVisible();
  await expect(group('Driving tests: Next 7 days').getByRole('listitem')).toHaveCount(3);
  for (const name of ['Ananya Krishnan', 'Fathima Beevi', 'Meera Varma']) {
    await expect(group('Driving tests: Next 7 days').getByText(name)).toBeVisible();
  }
  // A07 is Suresh's student and A05 has no instructor.
  await expect(group("Learner's tests: Next 7 days")).toHaveCount(0);
  await expect(group('Driving tests: Tomorrow')).toHaveCount(0);
  for (const name of ["Learner's tests: Tomorrow", 'Driving tests: Next 7 days']) {
    await expect(group(name).getByText(/₹/)).toHaveCount(0);
    await expect(group(name).getByRole('button')).toHaveCount(0);
  }

  // 3. The owner reads the two new messages: each preview is in Malayalam and holds a date.
  await switchUser(page, 'owner@test');
  await goInApp(page, '/b/pulikkal/whatsapp/templates');
  for (const label of ["Learner's test reminder", 'Driving test reminder']) {
    await page
      .getByRole('button', { name: new RegExp(`^${label}`) })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible();
    await expect(page.getByText(/നമസ്കാരം[\s\S]*\d{2}-\d{2}-\d{4}/).first()).toBeVisible();
    // On a phone the list and the editor are two steps.
    const back = page.getByRole('button', { name: 'Back to messages' });
    if (await back.isVisible()) await back.click();
  }

  // 4. The Test reminders card: a new time is saved and is there when the page reads its data again.
  await goInApp(page, '/b/pulikkal/whatsapp/settings');
  const card = page
    .getByRole('heading', { name: 'Test reminders' })
    .locator('xpath=ancestor::div[.//button[normalize-space()="Save"]][1]');
  await expect(card.getByLabel('Send at')).toHaveValue('18:00');
  await card.getByLabel('Send at').fill('17:30');
  await card.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.').first()).toBeVisible();
  await goInApp(page, '/b/pulikkal/whatsapp/templates');
  await expect(page.getByRole('heading', { name: 'Message templates' })).toBeVisible();
  await goInApp(page, '/b/pulikkal/whatsapp/settings');
  await expect(
    page
      .getByRole('heading', { name: 'Test reminders' })
      .locator('xpath=ancestor::div[.//button[normalize-space()="Save"]][1]')
      .getByLabel('Send at'),
  ).toHaveValue('17:30');

  expect(errors).toEqual([]);
});
