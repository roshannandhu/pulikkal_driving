import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import readXlsxFile from 'read-excel-file/node';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

/** The cells of the first worksheet of a saved file. */
async function sheetOf(filePath: string) {
  const sheets = await readXlsxFile(filePath);
  return sheets[0].data;
}

interface SavedFile {
  name: string;
  /** Row 1 is the heading, row 2 the labels, then the data rows, then the total row. */
  data: unknown[][];
}

/**
 * Presses "Download Excel" (the `which`th one of the page), keeps Month or picks Whole year,
 * presses "Download" and reads the saved file back.
 */
async function saveExcel(page: Page, which: 'first' | 'last' = 'first', year = false): Promise<SavedFile> {
  const open = page.getByRole('button', { name: 'Download Excel' });
  await (which === 'first' ? open.first() : open.last()).click();
  // A popover from 640 px, a dialog below it.
  const control = page.getByRole('dialog').last();
  if (year) await control.getByRole('radio', { name: 'Whole year' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    control.getByRole('button', { name: 'Download', exact: true }).click(),
  ]);
  await expect(page.getByText('File saved.').first()).toBeVisible();
  // A toast left on screen can cover the next control, so each one is dismissed.
  for (const dismiss of await page.getByRole('button', { name: 'Dismiss' }).all()) {
    await dismiss.click({ timeout: 1000 }).catch(() => undefined);
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return { name: download.suggestedFilename(), data: await sheetOf(await download.path()) };
}

const totalRow = (file: SavedFile) => file.data[file.data.length - 1];

test('T-E2E-25: every money page saves an Excel file with the right name and figures (D-111)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const libraryRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('write-excel-file')) libraryRequests.push(request.url());
  });

  // Today is 2026-12-20; the seed's December is the month of every file.
  await startFlow(page, 'staff.a@test', '/b/pulikkal/money');
  await expect(page.getByRole('heading', { name: 'Expenses and income', level: 1 })).toBeVisible();
  // Nothing is loaded for the library until a download is made.
  expect(libraryRequests).toEqual([]);

  // Money, Expenses: the total of the strip, 4,200.
  const expenses = await saveExcel(page);
  expect(libraryRequests.length).toBeGreaterThan(0);
  expect(expenses.name).toBe('pulikkal-expenses-2026-12-01-to-2026-12-31.xlsx');
  expect(expenses.data[0][0]).toMatch(
    /^Pulikkal Motor Driving School — .+ — Expenses — December 2026$/,
  );
  expect(totalRow(expenses)).toContain(4200);

  // Money, Petrol and Other income.
  await page.getByRole('tab', { name: 'Petrol' }).click();
  expect((await saveExcel(page)).name).toBe('pulikkal-petrol-2026-12-01-to-2026-12-31.xlsx');
  await page.getByRole('tab', { name: 'Other income' }).click();
  expect((await saveExcel(page)).name).toBe('pulikkal-other-income-2026-12-01-to-2026-12-31.xlsx');

  // Money, Vehicle log: a whole year, then the card "Driver expense" for the month.
  await page.getByRole('tab', { name: 'Vehicle log' }).click();
  await expect(page.getByRole('heading', { name: 'Driver expense' })).toBeVisible();
  const log = await saveExcel(page, 'first', true);
  expect(log.name).toBe('pulikkal-vehicle-log-2026-01-01-to-2026-12-31.xlsx');
  expect(log.data).toHaveLength(2 + 7 + 1);
  expect(totalRow(log)).toContain(4200);
  const drivers = await saveExcel(page, 'last');
  expect(drivers.name).toBe('pulikkal-driver-expense-2026-12-01-to-2026-12-31.xlsx');
  expect(drivers.data).toHaveLength(2 + 2 + 1);

  // Staff and salary.
  await goInApp(page, '/b/pulikkal/staff');
  await expect(page.getByRole('heading', { name: 'Staff and salary', level: 1 })).toBeVisible();
  expect((await saveExcel(page)).name).toBe('pulikkal-salary-2026-12-01-to-2026-12-31.xlsx');

  // Paperwork: 6 jobs, agreed 4,800.
  await goInApp(page, '/b/pulikkal/paperwork');
  await expect(page.getByRole('heading', { name: 'Paperwork', level: 1 })).toBeVisible();
  const paperwork = await saveExcel(page);
  expect(paperwork.name).toBe('pulikkal-paperwork-2026-12-01-to-2026-12-31.xlsx');
  expect(paperwork.data).toHaveLength(2 + 6 + 1);
  expect(totalRow(paperwork)).toContain(4800);

  // Reports, Collections: the Excel file, then the CSV as in T-E2E-13.
  await goInApp(page, '/b/pulikkal/reports/collections');
  await expect(page.getByRole('heading', { name: 'Collections', level: 1 })).toBeVisible();
  expect((await saveExcel(page)).name).toBe('pulikkal-collections-2026-12-01-to-2026-12-31.xlsx');
  const csvButton = page.getByRole('button', { name: 'Export CSV' });
  await expect(csvButton).toBeEnabled();
  const [csv] = await Promise.all([page.waitForEvent('download'), csvButton.click()]);
  expect(csv.suggestedFilename()).toBe('pulikkal-collections-2026-12-01-to-2026-12-20.csv');
  const bytes = fs.readFileSync(await csv.path());
  expect(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(true);

  // Instructor and Vehicle In-charge: no screen shows the button.
  await switchUser(page, 'instructor.a@test');
  await expect(page.locator('#main-content h1').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download Excel' })).toHaveCount(0);
  await switchUser(page, 'vehicle.a@test');
  await expect(page.locator('#main-content h1').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download Excel' })).toHaveCount(0);

  expect(errors).toEqual([]);
});
