import fs from 'node:fs';
import { expect, type Locator, type Page, test } from '@playwright/test';
import readXlsxFile from 'read-excel-file/node';
import { goInApp, watchErrors } from '../support';

function todayIst(): string {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

function shiftIstDate(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

function fmtDisplayDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')} ${months[m - 1]} ${y}`;
}

function parseINR(text: string): number {
  const cleaned = text.replace(/[^\d-]/g, '');
  return Number(cleaned || '0');
}

async function signInLocal(page: Page, loginPath: string, email: string): Promise<void> {
  await page.goto(loginPath);
  const panel = page.getByTestId('local-sign-in-panel');
  await expect(panel).toBeVisible();
  await panel.getByLabel('Sign in as').selectOption(email);
  await panel.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/(b\/pulikkal|admin)\/?$/);
}

async function switchUserReal(page: Page, email: string, landUrl = '/b/pulikkal'): Promise<void> {
  const status = await page.evaluate(async (targetEmail) => {
    const res = await fetch('/api/test/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'pulikkal',
      },
      body: JSON.stringify({ email: targetEmail, client: 'web' }),
    });
    return res.status;
  }, email);
  expect(status).toBe(200);
  await page.goto(landUrl);
}

function rowOf(page: Page, list: string, ...texts: string[]) {
  let row = page.locator(`[aria-label="${list}"]`).locator('tbody tr, [role="listitem"]');
  for (const text of texts) row = row.filter({ hasText: text });
  return row;
}

async function openMoneyTab(page: Page, tab: string): Promise<void> {
  await goInApp(page, `/b/pulikkal/money?tab=${tab}`);
  await expect(page.getByRole('heading', { name: 'Expenses and income', level: 1 })).toBeVisible();
}

async function sheetOf(filePath: string) {
  const sheets = await readXlsxFile(filePath);
  return sheets[0].data;
}

interface SavedFile {
  name: string;
  data: unknown[][];
}

async function saveExcel(page: Page, which: 'first' | 'last' = 'first', year = false): Promise<SavedFile> {
  const open = page.getByRole('button', { name: 'Download Excel' });
  await (which === 'first' ? open.first() : open.last()).click();
  const control = page.getByRole('dialog').last();
  if (year) await control.getByRole('radio', { name: 'Whole year' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    control.getByRole('button', { name: 'Download', exact: true }).click(),
  ]);
  await expect(page.getByText('File saved.').first()).toBeVisible();
  for (const dismiss of await page.getByRole('button', { name: 'Dismiss' }).all()) {
    await dismiss.click({ timeout: 1000 }).catch(() => undefined);
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return { name: download.suggestedFilename(), data: await sheetOf(await download.path()) };
}

const totalRow = (file: SavedFile) => file.data[file.data.length - 1];

test.describe('Phase 6 real API checks (P6-T09..T13, T22..T26)', () => {
  test('T-E2E-25 & T-E2E-13 Excel downloads and Collections CSV BOM against real API', async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    const isFirstProject = testInfo.project.name.includes('360');
    const today = todayIst();

    const libraryRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('write-excel-file')) libraryRequests.push(request.url());
    });

    await signInLocal(page, '/b/pulikkal/login', 'staff.a@test');
    errors.length = 0;

    await goInApp(page, '/b/pulikkal/money');
    await expect(page.getByRole('heading', { name: 'Expenses and income', level: 1 })).toBeVisible();
    expect(libraryRequests).toEqual([]);

    const expenses = await saveExcel(page);
    expect(libraryRequests.length).toBeGreaterThan(0);
    expect(expenses.name).toBe('pulikkal-expenses-2026-12-01-to-2026-12-31.xlsx');
    expect(expenses.data[0][0]).toMatch(
      /^Pulikkal Motor Driving School — .+ — Expenses — December 2026$/,
    );
    if (isFirstProject) {
      expect(totalRow(expenses)).toContain(4200);
    }

    await page.getByRole('tab', { name: 'Petrol' }).click();
    expect((await saveExcel(page)).name).toBe('pulikkal-petrol-2026-12-01-to-2026-12-31.xlsx');
    await page.getByRole('tab', { name: 'Other income' }).click();
    expect((await saveExcel(page)).name).toBe('pulikkal-other-income-2026-12-01-to-2026-12-31.xlsx');

    await page.getByRole('tab', { name: 'Vehicle log' }).click();
    await expect(page.getByRole('heading', { name: 'Driver expense' })).toBeVisible();
    const log = await saveExcel(page, 'first', true);
    expect(log.name).toBe('pulikkal-vehicle-log-2026-01-01-to-2026-12-31.xlsx');
    if (isFirstProject) {
      expect(log.data).toHaveLength(2 + 7 + 1);
      expect(totalRow(log)).toContain(4200);
    }
    const drivers = await saveExcel(page, 'last');
    expect(drivers.name).toBe('pulikkal-driver-expense-2026-12-01-to-2026-12-31.xlsx');
    if (isFirstProject) {
      expect(drivers.data).toHaveLength(2 + 2 + 1);
    }

    await goInApp(page, '/b/pulikkal/staff');
    await expect(page.getByRole('heading', { name: 'Staff and salary', level: 1 })).toBeVisible();
    expect((await saveExcel(page)).name).toBe('pulikkal-salary-2026-12-01-to-2026-12-31.xlsx');

    await goInApp(page, '/b/pulikkal/paperwork');
    await expect(page.getByRole('heading', { name: 'Paperwork', level: 1 })).toBeVisible();
    const paperwork = await saveExcel(page);
    expect(paperwork.name).toBe('pulikkal-paperwork-2026-12-01-to-2026-12-31.xlsx');
    if (isFirstProject) {
      expect(paperwork.data).toHaveLength(2 + 6 + 1);
      expect(totalRow(paperwork)).toContain(4800);
    }

    await goInApp(page, '/b/pulikkal/reports/collections');
    await expect(page.getByRole('heading', { name: 'Collections', level: 1 })).toBeVisible();
    expect((await saveExcel(page)).name).toBe('pulikkal-collections-2026-12-01-to-2026-12-31.xlsx');

    const csvButton = page.getByRole('button', { name: 'Export CSV' });
    await expect(csvButton).toBeEnabled();
    const [csv] = await Promise.all([page.waitForEvent('download'), csvButton.click()]);
    expect(csv.suggestedFilename()).toBe(`pulikkal-collections-2026-12-01-to-${today}.csv`);
    const bytes = fs.readFileSync(await csv.path());
    expect(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(true);

    await switchUserReal(page, 'instructor.a@test');
    await expect(page.locator('#main-content h1').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download Excel' })).toHaveCount(0);

    await switchUserReal(page, 'vehicle.a@test');
    await expect(page.locator('#main-content h1').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download Excel' })).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('T-E2E-09 & T-FILE-03 compressed petrol bill upload and salary advance raise dashboard expenses', async ({
    page,
  }, testInfo) => {
    test.setTimeout(30_000);
    const errors = watchErrors(page);
    const widthSuffix = testInfo.project.name.includes('360')
      ? '36'
      : testInfo.project.name.includes('768')
        ? '76'
        : '12';

    await signInLocal(page, '/b/pulikkal/login', 'staff.a@test');
    errors.length = 0;

    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    const expCard = page
      .locator('#main-content div.rounded-md')
      .filter({ has: page.getByText('Expenses', { exact: true }) })
      .first();
    await expect(expCard.getByText(/₹/)).toBeVisible();
    const initialExpenses = parseINR(await expCard.getByText(/₹/).first().innerText());

    // Build a >1600px PNG in browser so T-FILE-03 client compression runs for real
    const bigPngBase64 = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 2000;
      canvas.height = 2000;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#D91E2A';
        ctx.fillRect(0, 0, 2000, 2000);
      }
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) return '';
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = '';
      for (const b of bytes) bin += String.fromCharCode(b);
      return btoa(bin);
    });
    expect(bigPngBase64.length).toBeGreaterThan(100);

    const vehNo = `KL10AB99${widthSuffix}`;
    await goInApp(page, '/b/pulikkal/money?tab=petrol&new=1');
    const txnDialog = page.getByRole('dialog');
    await expect(txnDialog).toBeVisible();
    await txnDialog.getByLabel(/Amount/i).fill('1200');
    await txnDialog.getByLabel(/Vehicle number/i).fill(vehNo);
    await txnDialog.getByLabel(/Litres/i).fill('12');
    await txnDialog.getByLabel(/Odometer/i).fill('15000');
    await txnDialog.locator('input[type="file"]').setInputFiles({
      name: 'petrol-bill-large.png',
      mimeType: 'image/png',
      buffer: Buffer.from(bigPngBase64, 'base64'),
    });
    await expect(txnDialog.getByText(/petrol-bill-large\.png/i)).toBeVisible();
    await txnDialog.getByRole('button', { name: 'Save' }).click();
    await expect(txnDialog).toBeHidden();

    // T-FILE-03: uploaded file retrieved via /api/files/:key has max dimension <= 1600px
    const uploadedDim = await page.evaluate(async (searchVeh) => {
      const headers = { 'X-Branch': 'pulikkal' };
      const res = await fetch(`/api/transactions?type=expense&q=${encodeURIComponent(searchVeh)}`, { headers });
      if (!res.ok) return null;
      const body = (await res.json()) as { items?: Array<{ bill_key?: string | null }> };
      const billKey = body.items?.[0]?.bill_key;
      if (!billKey) return null;
      const fileRes = await fetch(`/api/files/${billKey}`, { headers });
      if (!fileRes.ok) return null;
      const blob = await fileRes.blob();
      const bmp = await createImageBitmap(blob);
      const dims = { width: bmp.width, height: bmp.height };
      bmp.close();
      return dims;
    }, vehNo);
    expect(uploadedDim).not.toBeNull();
    expect(Math.max(uploadedDim!.width, uploadedDim!.height)).toBeLessThanOrEqual(1600);

    await goInApp(page, '/b/pulikkal/staff');
    await expect(page.getByText('Arun').first()).toBeVisible();
    await page.getByRole('button', { name: 'Pay' }).first().click();
    const payDialog = page.getByRole('dialog');
    await expect(payDialog).toBeVisible();
    await payDialog.getByRole('radio', { name: 'Advance' }).click();
    await payDialog.getByLabel(/Amount/i).fill('5000');
    await payDialog.getByRole('button', { name: 'Save payment' }).click();
    await expect(payDialog).toBeHidden();

    await goInApp(page, '/b/pulikkal');
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    const afterExpCard = page
      .locator('#main-content div.rounded-md')
      .filter({ has: page.getByText('Expenses', { exact: true }) })
      .first();
    await expect(async () => {
      const afterExpenses = parseINR(await afterExpCard.getByText(/₹/).first().innerText());
      expect(afterExpenses).toBe(initialExpenses + 6200);
    }).toPass({ timeout: 5000 });

    expect(errors).toEqual([]);
  });

  test('T-E2E-23 Vehicle In-charge log flow, validation, staff Money views and cancellation', async ({
    page,
  }) => {
    test.setTimeout(30_000);
    const errors = watchErrors(page);
    const today = todayIst();
    const yesterday = shiftIstDate(today, -1);
    const todayLabel = fmtDisplayDate(today);
    const yesterdayLabel = fmtDisplayDate(yesterday);
    const existsText =
      'This vehicle already has an entry for that day. Ask the office to cancel it if it is wrong.';

    await signInLocal(page, '/b/pulikkal/login', 'vehicle.a@test');
    await expect(page.getByRole('heading', { name: 'Vehicle log', level: 1 })).toBeVisible();
    errors.length = 0;

    const vehicle = page.getByLabel('Vehicle');
    const startKm = page.getByLabel('Start km');
    const endKm = page.getByLabel('End km');
    const save = page.getByRole('button', { name: 'Save entry' });

    await vehicle.selectOption('KL10AB1234');
    await expect(startKm).toHaveValue('45280');
    await expect(page.getByText(`Last entry: 45,280 km on ${yesterdayLabel}`)).toBeVisible();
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

    await expect(rowOf(page, 'My entries').first()).toContainText(todayLabel);
    await expect(rowOf(page, 'My entries').first()).toContainText('₹1,150');
    await expect(startKm).toHaveValue('45330');

    // Duplicate today refused
    await endKm.fill('45400');
    await save.click();
    await expect(page.getByText(existsText)).toBeVisible();

    // Yesterday for Bolero refused too
    await page.getByRole('radio', { name: 'Yesterday' }).click();
    await expect(page.getByText(existsText)).toHaveCount(0);
    await expect(page.getByText(yesterdayLabel, { exact: true }).first()).toBeVisible();
    await vehicle.selectOption('KL10CD5678');
    await expect(startKm).toHaveValue('82060');
    await endKm.fill('82100');
    await save.click();
    await expect(page.getByText(existsText)).toBeVisible();
    await expect(rowOf(page, 'My entries', 'Bolero').filter({ hasNotText: 'Cancelled' })).toHaveCount(0);

    // Today Bolero with start km mismatch confirmation
    await page.getByRole('radio', { name: 'Today' }).click();
    await startKm.fill('82100');
    await endKm.fill('82150');
    await save.click();
    const confirm = page.getByRole('alertdialog');
    await expect(
      confirm.getByText(
        `The start km is not the last end km of this vehicle (82,060 km on ${yesterdayLabel}). Save anyway?`,
      ),
    ).toBeVisible();
    await confirm.getByRole('button', { name: 'Continue anyway' }).click();
    await expect(page.getByText('Entry saved. 50 km, ₹0.').first()).toBeVisible();
    await expect(
      rowOf(page, 'My entries', 'Bolero', todayLabel).filter({ hasNotText: 'Cancelled' }),
    ).toHaveCount(1);

    // Staff opens Money -> Vehicle log + Petrol + Dashboard
    await switchUserReal(page, 'staff.a@test');
    await goInApp(page, '/b/pulikkal');
    const expBeforeCard = page
      .locator('#main-content div.rounded-md')
      .filter({ has: page.getByText('Expenses', { exact: true }) })
      .first();
    await expect(expBeforeCard.getByText(/₹/)).toBeVisible();
    const dashExpWithSwift = parseINR(await expBeforeCard.getByText(/₹/).first().innerText());

    await openMoneyTab(page, 'vehicle-log');
    await expect(rowOf(page, 'Vehicle log entries', 'Swift', todayLabel)).toHaveCount(1);
    await expect(rowOf(page, 'Vehicle log entries', 'Bolero', todayLabel)).toHaveCount(1);
    await expect(page.getByText('400 km').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'By vehicle' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Driver expense' })).toBeVisible();
    await expect(rowOf(page, 'Driver expense', 'Ravi')).toContainText('₹3,550');
    await expect(page.getByRole('button', { name: /^Add (expense|petrol bill|income)$/ })).toHaveCount(0);

    await openMoneyTab(page, 'petrol');
    const petrolRow = page
      .locator('tbody tr, [role="listitem"]')
      .filter({ hasText: todayLabel })
      .filter({ hasText: '₹1,000' });
    await expect(petrolRow).toHaveCount(1);
    await expect(petrolRow.getByRole('button', { name: 'Vehicle log' })).toBeVisible();
    await expect(petrolRow.getByRole('button', { name: /Edit|Cancel/ })).toHaveCount(0);

    // Staff cancels Swift entry
    await openMoneyTab(page, 'vehicle-log');
    await rowOf(page, 'Vehicle log entries', 'Swift', todayLabel)
      .getByRole('button', { name: 'Cancel' })
      .click();
    const cancel = page.getByRole('dialog');
    await expect(
      cancel.getByRole('heading', { name: `Cancel the entry of Swift for ${todayLabel}?` }),
    ).toBeVisible();
    await expect(
      cancel.getByText('Its fuel and other expenses (₹1,150) are cancelled with it and leave all totals.'),
    ).toBeVisible();
    await cancel.getByLabel('Reason').fill('Entered for the wrong day');
    await cancel.getByRole('button', { name: 'Cancel entry' }).click();
    await expect(page.getByText('Vehicle log entry cancelled.').first()).toBeVisible();

    await expect(page.getByText('350 km').first()).toBeVisible();
    await expect(rowOf(page, 'Vehicle log entries', 'Swift', todayLabel)).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByLabel('Show cancelled').click();
    const cancelled = rowOf(page, 'Vehicle log entries', 'Swift', todayLabel).first();
    await expect(cancelled).toContainText('Cancelled: Entered for the wrong day');
    await expect(cancelled.getByRole('button', { name: 'Cancel' })).toHaveCount(0);

    // Dashboard drops by 1,150
    await goInApp(page, '/b/pulikkal');
    const expAfterCard = page
      .locator('#main-content div.rounded-md')
      .filter({ has: page.getByText('Expenses', { exact: true }) })
      .first();
    await expect(async () => {
      const afterVal = parseINR(await expAfterCard.getByText(/₹/).first().innerText());
      expect(afterVal).toBe(dashExpWithSwift - 1150);
    }).toPass({ timeout: 5000 });

    // Clean up today's Bolero entry so next viewport width sees zero today entries
    await openMoneyTab(page, 'vehicle-log');
    await rowOf(page, 'Vehicle log entries', 'Bolero', todayLabel)
      .getByRole('button', { name: 'Cancel' })
      .click();
    const cancelBolero = page.getByRole('dialog');
    await cancelBolero.getByLabel('Reason').fill('E2E cleanup');
    await cancelBolero.getByRole('button', { name: 'Cancel entry' }).click();
    await expect(page.getByText('Vehicle log entry cancelled.').first()).toBeVisible();

    // Expected 409 Conflict responses from duplicate/mismatch checks in steps 2-4
    expect(errors.filter((e) => !e.includes('status of 409'))).toEqual([]);
  });

  test('T-E2E-24 & Settings cards: Paperwork jobs lifecycle and Other income against real API', async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    const isFirstProject = testInfo.project.name.includes('360');
    const widthSuffix = isFirstProject ? '36' : testInfo.project.name.includes('768') ? '76' : '12';
    const todayLabel = fmtDisplayDate(todayIst());
    const customerName = `Kiran Raj ${widthSuffix}`;

    const jobRow = (customer: string) =>
      page
        .locator('[aria-label="Paperwork jobs"]')
        .locator('tbody tr, [role="listitem"]')
        .filter({ hasText: customer });
    const currentStep = (dialog: Locator) => dialog.locator('li[aria-current="step"]');
    const figures = (dialog: Locator) => dialog.locator('dl');

    await signInLocal(page, '/b/pulikkal/login', 'staff.a@test');
    errors.length = 0;

    // Settings cards (P6-T19)
    await goInApp(page, '/b/pulikkal/settings');
    await expect(page.getByRole('heading', { name: 'Vehicles' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Paperwork kinds' })).toBeVisible();

    await goInApp(page, '/b/pulikkal/paperwork');
    await expect(page.getByRole('heading', { name: 'Paperwork', level: 1 })).toBeVisible();
    if (isFirstProject) {
      for (const amount of ['₹4,800', '₹2,800', '₹2,200']) {
        await expect(page.locator('#main-content').getByText(amount, { exact: true }).first()).toBeVisible();
      }
    }

    // Add job with ₹400 initial payment
    await page.getByRole('button', { name: 'Add job' }).click();
    const add = page.getByRole('dialog', { name: 'Add job' });
    await add.getByLabel('Customer name').fill(customerName);
    await add.getByLabel('Phone').fill(`98470007${widthSuffix}`);
    await add.getByLabel('Kind').selectOption({ label: 'RC work' });
    await expect(add.getByLabel('Agreed fee')).toHaveValue('1,000');
    await add.getByLabel('Amount').fill('400');
    await expect(add.getByText('Balance after this: ₹600')).toBeVisible();
    await add.getByRole('button', { name: 'Save job' }).click();
    await expect(page.getByText('Job saved. ₹400 received.').first()).toBeVisible();
    await expect(add).toHaveCount(0);

    const newRow = jobRow(customerName);
    await expect(newRow).toContainText('₹600');
    await expect(newRow).toContainText('Received');

    await newRow.getByText(customerName).click();
    const job = page.getByRole('dialog', { name: customerName });
    await expect(currentStep(job)).toContainText('Received');
    await job.getByRole('button', { name: 'Mark as submitted at RTO' }).click();
    await expect(page.getByText('Marked as Submitted at RTO.').first()).toBeVisible();
    await expect(currentStep(job)).toContainText('Submitted at RTO');
    await job.getByRole('button', { name: 'Mark as finished' }).click();
    await expect(page.getByText('Marked as Finished.').first()).toBeVisible();
    await expect(currentStep(job)).toContainText('Finished');

    await job.getByRole('button', { name: 'Take payment' }).click();
    const pay = page.getByRole('dialog', { name: 'Take payment' });
    await expect(pay.getByLabel('Amount')).toHaveValue('600');
    await pay.getByLabel('Amount').fill('700');
    await pay.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(pay.getByText('The amount is more than the balance of ₹600.')).toBeVisible();
    await pay.getByLabel('Amount').fill('600');
    await pay.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('₹600 received. Balance ₹0.').first()).toBeVisible();
    await expect(pay).toHaveCount(0);
    await expect(figures(job)).toContainText(/Paid\s*₹1,000/);
    await expect(figures(job)).toContainText(/Balance\s*₹0/);
    await expect(job.getByRole('button', { name: 'Take payment' })).toHaveCount(0);

    await job.getByRole('button', { name: 'Mark as delivered' }).click();
    await expect(page.getByText('Marked as Delivered.').first()).toBeVisible();
    await expect(currentStep(job)).toContainText('Delivered');
    await job.getByRole('button', { name: 'Close' }).click();
    await expect(job).toHaveCount(0);

    // Seed J02 cancel payment & J01 cancel job on first viewport (and check read-only cancelled job)
    if (isFirstProject) {
      await goInApp(page, '/b/pulikkal/paperwork?job=2');
      const beena = page.getByRole('dialog', { name: 'Beena Thomas' });
      await expect(beena.getByRole('heading', { name: 'Payments' })).toBeVisible();
      await beena.getByRole('button', { name: 'Cancel payment' }).click();
      const cpDialog = page.getByRole('dialog', { name: 'Cancel this payment of ₹500?' });
      await cpDialog.getByLabel('Reason').fill('Entered twice');
      await cpDialog.getByRole('button', { name: 'Cancel payment' }).click();
      await expect(page.getByText('Payment cancelled.').first()).toBeVisible();
      await expect(beena.getByText('Cancelled: Entered twice')).toBeVisible();
      await expect(figures(beena)).toContainText(/Paid\s*₹0/);
      await expect(figures(beena)).toContainText(/Balance\s*₹1,000/);
      await beena.getByRole('button', { name: 'Close' }).click();
      await expect(beena).toHaveCount(0);

      await jobRow('Anil Kumar').getByText('Anil Kumar').click();
      const anil = page.getByRole('dialog', { name: 'Anil Kumar' });
      await expect(anil.getByRole('button', { name: 'Cancel job' })).toBeVisible();
      await anil.getByRole('button', { name: 'Cancel job' }).click();
      const cjDialog = page.getByRole('dialog', { name: 'Cancel this job?' });
      await cjDialog.getByLabel('Reason').fill('Customer changed mind');
      await cjDialog.getByRole('button', { name: 'Cancel job' }).click();
      await expect(page.getByText('Job cancelled.').first()).toBeVisible();
      await expect(anil.getByLabel('Customer name')).toBeDisabled();
      await anil.getByRole('button', { name: 'Close' }).click();
      await expect(anil).toHaveCount(0);
    }

    // Other income shows Paperwork badge that navigates back to the job
    await openMoneyTab(page, 'income');
    const incomeRow = page
      .locator('tbody tr, [role="listitem"]')
      .filter({ hasText: todayLabel })
      .filter({ hasText: '₹400' })
      .first();
    await expect(incomeRow).toBeVisible();
    await incomeRow.getByRole('button', { name: 'Paperwork' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/paperwork\?job=\d+$/);
    await expect(page.getByRole('dialog', { name: customerName })).toBeVisible();

    // Instructor cannot open paperwork
    await switchUserReal(page, 'instructor.a@test');
    await goInApp(page, '/b/pulikkal/paperwork');
    await expect(page).toHaveURL(/\/b\/pulikkal\/my-students$/);

    expect(errors).toEqual([]);
  });

  test('T-E2E-10 & T-E2E-22 Super Admin overview, user toggle kicks live session, and Vehicle In-charge isolation', async ({
    page,
    browser,
  }, testInfo) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    const badUrls: string[] = [];
    page.on('response', (res) => {
      if (res.status() >= 400) badUrls.push(`${res.status()} ${res.url()}`);
    });
    const isFirstProject = testInfo.project.name.includes('360');
    const widthSuffix = isFirstProject ? '36' : testInfo.project.name.includes('768') ? '76' : '12';
    const isDesktop = testInfo.project.name.includes('1280');

    await signInLocal(page, '/b/pulikkal/login', 'owner@test');
    errors.length = 0;
    badUrls.length = 0;

    await goInApp(page, '/admin');
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    const feeTexts = await page.getByText('Fee income').locator('..').locator('p').allInnerTexts();
    expect(parseINR(feeTexts.find((t) => t.includes('₹')) ?? '0')).toBeGreaterThanOrEqual(0);

    await page.getByRole('button', { name: 'Open branch' }).nth(1).click();
    await expect(page).toHaveURL(/\/b\/branch2\/?$/);
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    await expect(page.getByText('Fee income').first()).toBeVisible();

    // Add Vehicle In-charge on first width + test switched-off live session revocation (T-E2E-10 real API)
    await goInApp(page, '/admin/users');
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();

    if (isFirstProject) {
      await page.getByRole('button', { name: 'Add user' }).click();
      const dialog = page.getByRole('dialog');
      const roles = ['Owner', 'Branch staff', 'Instructor', 'Vehicle In-charge'];
      const radios = dialog.getByRole('radio');
      if ((await radios.count()) > 0) {
        await expect(radios).toHaveText(roles);
        await dialog.getByRole('radio', { name: 'Vehicle In-charge' }).click();
      } else {
        await expect(dialog.getByLabel('Role').locator('option')).toHaveText(roles);
        await dialog.getByLabel('Role').selectOption('vehicle_incharge');
      }
      await dialog.getByLabel('Gmail address').fill('suresh.vi@test');
      await dialog.getByLabel('Name').fill('Suresh');
      await dialog.getByLabel('Staff record').selectOption({ label: 'Suresh' });
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByText('Suresh can now sign in with suresh.vi@test.').first()).toBeVisible();
    }

    const tempEmail = `new.staff.${widthSuffix}@test`;
    await page.getByRole('button', { name: 'Add user' }).click();
    const staffDlg = page.getByRole('dialog');
    await staffDlg.getByLabel(/Gmail address/i).fill(tempEmail);
    await staffDlg.getByLabel(/^Name/i).fill(`New Staff ${widthSuffix}`);
    await staffDlg.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(staffDlg).toBeHidden();
    await expect(page.getByText(`New Staff ${widthSuffix}`).first()).toBeVisible();

    const secondCtx = await browser.newContext({
      baseURL: new URL(page.url()).origin,
      viewport: page.viewportSize() ?? undefined,
    });
    const secondPage = await secondCtx.newPage();
    await secondPage.goto('/b/pulikkal/login');
    await switchUserReal(secondPage, tempEmail, '/b/pulikkal');
    await expect(secondPage).toHaveURL(/\/b\/pulikkal\/?$/);
    await expect(secondPage.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

    // Dismiss toasts and scroll switch above mobile bottom-nav before clicking
    for (const dismiss of await page.getByRole('button', { name: 'Dismiss' }).all()) {
      await dismiss.click({ timeout: 1000 }).catch(() => undefined);
    }
    const targetSwitch = page.getByRole('switch', { name: new RegExp(`Active New Staff ${widthSuffix}`) });
    await targetSwitch.evaluate((el) => {
      (el as HTMLElement).style.scrollMarginBottom = '96px';
      el.scrollIntoView({ block: 'center' });
    });
    await targetSwitch.click();
    const confirm = page.getByRole('alertdialog');
    await confirm.getByRole('button', { name: 'Switch off' }).click();
    await expect(targetSwitch).toHaveAttribute('aria-checked', 'false');

    // Switched-off user's next API navigation returns to login
    await secondPage.goto('/b/pulikkal/students');
    await expect(secondPage).toHaveURL(/\/(b\/pulikkal\/)?login/);
    await secondCtx.close();

    // Vehicle In-charge isolation checks at every width
    await switchUserReal(page, 'vehicle.a@test');
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
    await expect(page.getByRole('heading', { name: 'Vehicle log', level: 1 })).toBeVisible();
    if (isDesktop) {
      await expect(page.getByTestId('desktop-sidebar').locator('nav a')).toHaveText(['Vehicle log']);
    } else {
      await expect(page.getByTestId('bottom-nav').locator('button')).toHaveText(['Vehicle log', 'More']);
    }
    await expect(page.getByTestId('topbar-search-trigger')).toHaveCount(0);
    await expect(page.getByText('Alerts', { exact: true })).toHaveCount(0);
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    for (const restricted of [
      '/b/pulikkal/students',
      '/b/pulikkal/money',
      '/b/pulikkal/dues',
      '/b/pulikkal/paperwork',
      '/admin',
    ]) {
      await goInApp(page, restricted);
      await expect(page, `from ${restricted}`).toHaveURL(/\/b\/pulikkal\/?$/);
      await expect(page.getByRole('heading', { name: 'Vehicle log', level: 1 })).toBeVisible();
    }

    await expect(page.locator('[aria-label="My entries"]').first()).toBeVisible();
    for (const part of [page.locator('#main-content'), page.getByTestId('desktop-sidebar')]) {
      await expect(part).not.toContainText(/Suresh|Priya|Arun|Ananya|Rahul/);
    }

    expect({ errors, badUrls }).toEqual({ errors: [], badUrls: [] });
  });

  test('T-E2E-21: dashboard test lists, instructor redaction, and Test reminders settings (P6-T16, P2-T20)', async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    const widthSuffix = testInfo.project.name.replace(/[^a-z0-9]/gi, '-');
    const today = todayIst();
    const tomorrow = shiftIstDate(today, 1);
    const dayPlus3 = shiftIstDate(today, 3);
    const group = (name: string) => page.getByRole('region', { name, exact: true });

    await signInLocal(page, '/b/pulikkal/login', 'staff.a@test');
    errors.length = 0;

    const setupRes = await page.evaluate(
      async ({ todayDate, tomorrowDate, dayPlus3Date, suffix, randDigits }) => {
        const headers = (idemKey?: string): Record<string, string> => ({
          'Content-Type': 'application/json',
          'X-Requested-With': 'pulikkal',
          'X-Branch': 'pulikkal',
          ...(idemKey ? { 'Idempotency-Key': idemKey } : {}),
        });

        const r1 = await fetch('/api/students/learners-test-date', {
          method: 'POST',
          headers: headers(`e2e-21-lt-${suffix}-${Date.now()}`),
          body: JSON.stringify({ student_ids: [1], learners_test_date: tomorrowDate }),
        });
        if (!r1.ok) throw new Error(`r1 failed ${r1.status}: ${await r1.text()}`);

        const r2 = await fetch('/api/students', {
          method: 'POST',
          headers: headers(`e2e-21-stu-${suffix}-${Date.now()}`),
          body: JSON.stringify({
            name: `Test Zero Bal ${suffix}`,
            category: 'learning_licence',
            whatsapp: `98471${randDigits}`,
            gender: 'male',
            dob: '2001-05-10',
            enrol_date: todayDate,
            licence_class: 'LMV',
            licence_app_no: `PLK-APP-${randDigits}`,
            instructor_staff_id: 1,
          }),
        });
        if (!r2.ok) throw new Error(`r2 failed ${r2.status}: ${await r2.text()}`);
        const created = (await r2.json()) as {
          student: { id: number; money: { balance_paise: number } };
        };

        if (created.student.money.balance_paise > 0) {
          const rPay = await fetch(`/api/students/${created.student.id}/payments`, {
            method: 'POST',
            headers: headers(`e2e-21-pay-${suffix}-${Date.now()}`),
            body: JSON.stringify({
              amount_paise: created.student.money.balance_paise,
              method: 'cash',
              paid_on: todayDate,
            }),
          });
          if (!rPay.ok) throw new Error(`rPay failed ${rPay.status}: ${await rPay.text()}`);
        }

        const r3 = await fetch('/api/students/test-date', {
          method: 'POST',
          headers: headers(`e2e-21-td-${suffix}-${Date.now()}`),
          body: JSON.stringify({
            student_ids: [created.student.id],
            test_date: tomorrowDate,
            confirm: ['TEST_BEFORE_30_DAYS'],
          }),
        });
        if (!r3.ok) throw new Error(`r3 failed ${r3.status}: ${await r3.text()}`);

        const r4 = await fetch('/api/students/test-date', {
          method: 'POST',
          headers: headers(`e2e-21-d3-${suffix}-${Date.now()}`),
          body: JSON.stringify({
            student_ids: [3],
            test_date: dayPlus3Date,
            confirm: ['TEST_BEFORE_30_DAYS'],
          }),
        });
        if (!r4.ok) throw new Error(`r4 failed ${r4.status}: ${await r4.text()}`);

        return [r1.status, r2.status, r3.status, r4.status];
      },
      {
        todayDate: today,
        tomorrowDate: tomorrow,
        dayPlus3Date: dayPlus3,
        suffix: widthSuffix,
        randDigits: String(Math.floor(10000 + Math.random() * 89999)),
      },
    );
    expect(setupRes).toEqual([200, 200, 200, 200]);

    try {
      await page.reload();
      await expect(group("Learner's tests: Tomorrow").getByText('Rahul Kumar')).toBeVisible();
      await expect(group('Driving tests: Next 7 days').getByText('Devika S')).toBeVisible();

      // Paid-in-full student shows no ₹ balance and no Remind button; unpaid student shows ₹9,500 + Remind
      const paidItem = group('Driving tests: Tomorrow')
        .getByRole('listitem')
        .filter({ hasText: `Test Zero Bal ${widthSuffix}` });
      await expect(paidItem).toBeVisible();
      await expect(paidItem.getByText(/₹/)).toHaveCount(0);
      await expect(paidItem.getByRole('button')).toHaveCount(0);

      const dueItem = group('Driving tests: Next 7 days')
        .getByRole('listitem')
        .filter({ hasText: 'Devika S' });
      await expect(dueItem.getByText('₹9,500')).toBeVisible();
      await dueItem.getByRole('button', { name: 'Remind', exact: true }).click();
      await expect(
        page.getByText(/Reminder queued for Devika S\.|Devika S was already reminded today\./).first(),
      ).toBeVisible();

      // Instructor sees only Arun's students (Rahul Kumar & Test Zero Bal), never Devika S, and no money
      await switchUserReal(page, 'instructor.a@test');
      await expect(group("Learner's tests: Tomorrow").getByText('Rahul Kumar')).toBeVisible();
      await expect(group('Driving tests: Tomorrow').getByText(`Test Zero Bal ${widthSuffix}`)).toBeVisible();
      await expect(group('Driving tests: Next 7 days')).toHaveCount(0);
      for (const name of ["Learner's tests: Tomorrow", 'Driving tests: Tomorrow']) {
        await expect(group(name).getByText(/₹/)).toHaveCount(0);
        await expect(group(name).getByRole('button')).toHaveCount(0);
      }

      // Super Admin reads both Malayalam test reminder templates & updates Test reminders time
      await switchUserReal(page, 'owner@test');
      await goInApp(page, '/b/pulikkal/whatsapp/templates');
      for (const label of ["Learner's test reminder", 'Driving test reminder']) {
        await page.getByRole('button', { name: new RegExp(`^${label}`) }).first().click();
        await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible();
        await expect(page.getByText(/നമസ്കാരം[\s\S]*\d{2}-\d{2}-\d{4}/).first()).toBeVisible();
        const back = page.getByRole('button', { name: 'Back to messages' });
        if (await back.isVisible()) await back.click();
      }

      await goInApp(page, '/b/pulikkal/whatsapp/settings');
      const card = page
        .getByRole('heading', { name: 'Test reminders' })
        .locator('xpath=ancestor::div[.//button[normalize-space()="Save"]][1]');
      await card.getByLabel('Send at').fill('17:30');
      await card.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByText('Saved.').first()).toBeVisible();
      await goInApp(page, '/b/pulikkal/whatsapp/templates');
      await goInApp(page, '/b/pulikkal/whatsapp/settings');
      await expect(
        page
          .getByRole('heading', { name: 'Test reminders' })
          .locator('xpath=ancestor::div[.//button[normalize-space()="Save"]][1]')
          .getByLabel('Send at'),
      ).toHaveValue('17:30');
    } finally {
      // Restore default test_reminder time cleanly for next viewport
      await page.evaluate(async () => {
        await fetch('/api/settings/test_reminder', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'pulikkal', 'X-Branch': 'pulikkal' },
          body: JSON.stringify({ enabled: true, send_time: '18:00' }),
        }).catch(() => undefined);
      });
    }

    expect(errors).toEqual([]);
  });
});
