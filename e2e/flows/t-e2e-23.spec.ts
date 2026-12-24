import { expect, test, type Page } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

const EXISTS_TEXT =
  'This vehicle already has an entry for that day. Ask the office to cancel it if it is wrong.';

/** A row of a table, or its card on a phone. */
function rowOf(page: Page, list: string, ...texts: string[]) {
  let row = page.locator(`[aria-label="${list}"]`).locator('tbody tr, [role="listitem"]');
  for (const text of texts) row = row.filter({ hasText: text });
  return row;
}

async function openMoneyTab(page: Page, tab: string) {
  await goInApp(page, `/b/pulikkal/money?tab=${tab}`);
  await expect(page.getByRole('heading', { name: 'Expenses and income' })).toBeVisible();
}

test('T-E2E-23: the in-charge enters the day’s log; the office reads it under Money, sees it in Expenses at once and cancels it (D-110)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  // Today is 2026-12-20: the seed's last entries are dated 19 Dec, and no vehicle has one for today.
  await startFlow(page, 'vehicle.a@test', '/b/pulikkal');
  await expect(page.getByRole('heading', { name: 'Vehicle log', level: 1 })).toBeVisible();

  const vehicle = page.getByLabel('Vehicle');
  const startKm = page.getByLabel('Start km');
  const endKm = page.getByLabel('End km');
  const save = page.getByRole('button', { name: 'Save entry' });

  // 1. The start km is filled with the last end km; fuel and one other expense.
  await vehicle.selectOption('KL10AB1234');
  await expect(startKm).toHaveValue('45280');
  await expect(page.getByText('Last entry: 45,280 km on 19 Dec 2026')).toBeVisible();
  await endKm.fill('45330');
  await page.getByRole('switch', { name: 'Fuel bought today' }).click();
  const fuel = page.getByRole('group', { name: 'Fuel' });
  await fuel.getByLabel('Amount').fill('1000');
  await fuel.getByLabel('Litres').fill('10');
  await page.getByRole('button', { name: 'Add expense' }).click();
  const expense = page.getByRole('group', { name: 'Expense 1' });
  await expense.getByLabel('Amount').fill('150');
  await expense.getByLabel('What for').fill('Air and wash');
  await expect(page.getByText('Total today: ₹1,150')).toBeVisible();
  await save.click();
  await expect(page.getByText('Entry saved. 50 km, ₹1,150.').first()).toBeVisible();

  // The entry heads "My entries", and the form is ready with the new start km.
  await expect(rowOf(page, 'My entries').first()).toContainText('20 Dec 2026');
  await expect(rowOf(page, 'My entries').first()).toContainText('₹1,150');
  await expect(startKm).toHaveValue('45330');

  // 2. A second entry for the same vehicle today is refused.
  await endKm.fill('45400');
  await save.click();
  await expect(page.getByText(EXISTS_TEXT)).toBeVisible();

  // 3. "Yesterday" for a vehicle that has an entry for that day (Suresh's) is refused too.
  await page.getByRole('radio', { name: 'Yesterday' }).click();
  await expect(page.getByText(EXISTS_TEXT)).toHaveCount(0);
  await expect(page.getByText('19 Dec 2026', { exact: true }).first()).toBeVisible();
  await vehicle.selectOption('KL10CD5678');
  await expect(startKm).toHaveValue('82060');
  await endKm.fill('82100');
  await save.click();
  await expect(page.getByText(EXISTS_TEXT)).toBeVisible();
  await expect(rowOf(page, 'My entries', 'Bolero')).toHaveCount(0);

  // 4. Today, with a start km that is not the last end km: asked, then saved.
  await page.getByRole('radio', { name: 'Today' }).click();
  await startKm.fill('82100');
  await endKm.fill('82150');
  await save.click();
  const confirm = page.getByRole('alertdialog');
  await expect(
    confirm.getByText(
      'The start km is not the last end km of this vehicle (82,060 km on 19 Dec 2026). Save anyway?',
    ),
  ).toBeVisible();
  await confirm.getByRole('button', { name: 'Continue anyway' }).click();
  await expect(page.getByText('Entry saved. 50 km, ₹0.').first()).toBeVisible();
  await expect(rowOf(page, 'My entries', 'Bolero', '20 Dec 2026')).toHaveCount(1);

  // 5. Staff read the new entries, the totals, "By vehicle" and "Driver expense".
  await switchUser(page, 'staff.a@test');
  await openMoneyTab(page, 'vehicle-log');
  await expect(rowOf(page, 'Vehicle log entries', 'Swift', '20 Dec 2026')).toHaveCount(1);
  await expect(rowOf(page, 'Vehicle log entries', 'Bolero', '20 Dec 2026')).toHaveCount(1);
  // The seed's 300 km and ₹4,200, with the two new entries: 50 km and ₹1,150, and 50 km.
  await expect(page.getByText('400 km').first()).toBeVisible();
  await expect(page.getByText('₹5,350').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'By vehicle' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Driver expense' })).toBeVisible();
  await expect(rowOf(page, 'Driver expense', 'Ravi')).toContainText('₹3,550');
  await expect(page.getByRole('button', { name: /^Add (expense|petrol bill|income)$/ })).toHaveCount(0);

  // The Petrol row of the entry carries a "Vehicle log" badge and has no "Edit" or "Cancel".
  await openMoneyTab(page, 'petrol');
  const petrolRow = page
    .locator('tbody tr, [role="listitem"]')
    .filter({ hasText: '20 Dec 2026' })
    .filter({ hasText: '₹1,000' });
  await expect(petrolRow).toHaveCount(1);
  await expect(petrolRow.getByRole('button', { name: 'Vehicle log' })).toBeVisible();
  await expect(petrolRow.getByRole('button', { name: /Edit|Cancel/ })).toHaveCount(0);

  // The dashboard's Expenses rose by ₹1,150 at once: 4,200 + 1,150.
  await goInApp(page, '/b/pulikkal');
  await expect(page.locator('#main-content').getByText('₹5,350').first()).toBeVisible();

  // 6. Staff cancel the first new entry with a reason.
  await openMoneyTab(page, 'vehicle-log');
  await rowOf(page, 'Vehicle log entries', 'Swift', '20 Dec 2026')
    .getByRole('button', { name: 'Cancel' })
    .click();
  const cancel = page.getByRole('dialog');
  await expect(
    cancel.getByRole('heading', { name: 'Cancel the entry of Swift for 20 Dec 2026?' }),
  ).toBeVisible();
  await expect(
    cancel.getByText('Its fuel and other expenses (₹1,150) are cancelled with it and leave all totals.'),
  ).toBeVisible();
  await cancel.getByLabel('Reason').fill('Entered for the wrong day');
  await cancel.getByRole('button', { name: 'Cancel entry' }).click();
  await expect(page.getByText('Vehicle log entry cancelled.').first()).toBeVisible();

  // The totals fall by 50 km and ₹1,150; with "Show cancelled" the entry is there, muted, with its reason.
  await expect(page.getByText('350 km').first()).toBeVisible();
  await expect(page.getByText('₹5,350')).toHaveCount(0);
  await expect(rowOf(page, 'Vehicle log entries', 'Swift', '20 Dec 2026')).toHaveCount(0);
  // The dialog is leaving: wait until it is gone, so the click is not swallowed by it.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Show cancelled').click();
  const cancelled = rowOf(page, 'Vehicle log entries', 'Swift', '20 Dec 2026');
  await expect(cancelled).toContainText('Cancelled: Entered for the wrong day');
  await expect(cancelled.getByRole('button', { name: 'Cancel' })).toHaveCount(0);

  // Expenses fall by the same ₹1,150.
  await goInApp(page, '/b/pulikkal');
  await expect(page.locator('#main-content').getByText('₹4,200').first()).toBeVisible();
  await expect(page.locator('#main-content').getByText('₹5,350')).toHaveCount(0);

  expect(errors).toEqual([]);
});
