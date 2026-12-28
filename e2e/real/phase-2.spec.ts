import { createRequire } from 'node:module';
import path from 'node:path';
import { addDays, todayIST } from '@pulikkal/shared/dates';
import { expect, type Page, test } from '@playwright/test';
import { goInApp, tickRow, watchErrors } from '../support';

const webRequire = createRequire(path.resolve(process.cwd(), 'apps/web/package.json'));
const writeXlsxFile = webRequire('write-excel-file/node') as (
  rows: Array<Array<{ value: string; fontWeight?: 'bold' }>>,
) => { toBuffer: () => Promise<Buffer> };

async function dismissToasts(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const btn of document.querySelectorAll<HTMLButtonElement>('button[aria-label="Dismiss"]')) {
      btn.click();
    }
  });
  await page
    .locator('button[aria-label="Dismiss"]')
    .first()
    .waitFor({ state: 'detached', timeout: 1000 })
    .catch(() => {});
}

async function signInLocal(page: Page, loginPath: string, email: string): Promise<void> {
  await page.goto(loginPath);
  const panel = page.getByTestId('local-sign-in-panel');
  await expect(panel).toBeVisible();
  await panel.getByLabel('Sign in as').selectOption(email);
  await panel.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
}

test.describe('Phase 2 real API checks (P2-T09..T13, T17, T18, T20)', () => {
  test('T-E2E-02 (without Messages tab), T-E2E-16 (discount + past students) & D-105/106 dates/DOB against real API', async ({
    page,
  }, testInfo) => {
    const errors = watchErrors(page);
    const widthSuffix = testInfo.project.name.includes('360')
      ? '36'
      : testInfo.project.name.includes('768')
        ? '76'
        : '12';

    await signInLocal(page, '/b/pulikkal/login', 'staff.a@test');

    // 1. Add student with initial payment (T-E2E-02) & check profile (D-101: no Documents tab)
    await goInApp(page, '/b/pulikkal/students?new=1');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'Learning + Licence' })).toBeChecked();
    await expect(dialog.getByTestId('standard-fee')).toContainText('₹9,500');

    // Attempt save without DOB -> blocked cleanly (T-E2E-20 step 1)
    await dialog.getByLabel(/^Name/i).fill(`E2E Student ${widthSuffix}`);
    await dialog.getByLabel(/WhatsApp number/i).fill(`98478${widthSuffix}001`);
    await dialog.getByRole('radio', { name: 'Male', exact: true }).click();
    await dialog.getByRole('button', { name: 'Save student' }).click();
    await expect(dialog.getByText('Enter the date of birth.')).toBeVisible();

    await dialog.getByLabel(/Date of birth/).fill('2004-05-14');
    await dialog.getByLabel(/^Amount/i).fill('3000');
    await dialog.getByRole('button', { name: 'Save student' }).click();

    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
    await expect(page.getByRole('heading', { name: `E2E Student ${widthSuffix}` })).toBeVisible();
    await expect(page.getByText(/PLK-\d+/).first()).toBeVisible();
    await expect(page.getByText(/0\s*\/\s*25/).first()).toBeVisible();
    await expect(page.getByText('₹3,000').first()).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Documents' })).toHaveCount(0);

    // 2. Add student with discount, issue licence, find under Past students (T-E2E-16)
    await dismissToasts(page);
    const pastPhone = `98478${widthSuffix}016`;
    const pastLicNo = `KL10 2026 ${widthSuffix}16`;
    const pastName = `Flow Sixteen ${widthSuffix}`;
    await goInApp(page, '/b/pulikkal/students?new=1');
    const discDialog = page.getByRole('dialog');
    await expect(discDialog).toBeVisible();
    await discDialog.getByLabel(/^Name/i).fill(pastName);
    await discDialog.getByLabel(/WhatsApp number/i).fill(pastPhone);
    await discDialog.getByRole('radio', { name: 'Male', exact: true }).click();
    await discDialog.getByLabel(/Date of birth/).fill('2004-05-14');
    await discDialog.getByLabel(/Licence application number/).fill(`KL102026${widthSuffix}016`);
    await discDialog.getByLabel('Discount', { exact: true }).fill('500');
    await discDialog.getByLabel(/Reason for the discount/).fill('Family discount');
    await expect(discDialog.getByTestId('fee-to-pay')).toContainText('₹9,000');
    await discDialog.getByLabel('Instructor').selectOption({ label: 'Arun' });
    await dismissToasts(page);
    await discDialog.getByRole('button', { name: 'Save student' }).click();

    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
    await expect(page.getByRole('heading', { name: pastName })).toBeVisible();
    await expect(page.getByText(/Family discount/).first()).toBeVisible();
    await dismissToasts(page);

    await page.locator('#main-content').getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Change step by hand' }).click();
    const stepDialog = page.getByRole('dialog', { name: 'Change step by hand' });
    await expect(stepDialog).toBeVisible();
    await stepDialog.getByLabel('Stage').selectOption('licence_issued');
    await stepDialog.getByRole('button', { name: 'Save step', exact: true }).click();
    const licDialog = page.getByRole('dialog', { name: 'Licence issued' });
    await expect(licDialog).toBeVisible();
    await licDialog.getByLabel('Licence number').fill(pastLicNo);
    await licDialog.getByRole('button', { name: 'Save step', exact: true }).click();
    await expect(licDialog).toBeHidden();
    await expect(page.getByText('Past', { exact: true }).first()).toBeVisible();

    // Hidden from default Students list, visible under Past students by licence no & Arun folder
    await goInApp(page, `/b/pulikkal/students?q=${encodeURIComponent(pastName)}`);
    await expect(page.getByText('No students match these filters.')).toBeVisible();

    await goInApp(page, '/b/pulikkal/past-students');
    await page.getByPlaceholder(/licence number/i).fill(pastLicNo);
    await expect(page.getByText(pastName).first()).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Folders' })
      .getByRole('button', { name: /^Arun/ })
      .click();
    await expect(page.getByText(pastName).first()).toBeVisible();

    // 3. Learner's test date bulk action skips student 2 (no app no) & updates student 1 (D-106)
    await page.goto('/b/pulikkal/students');
    await tickRow(page, 1);
    await tickRow(page, 2);
    const bar = page.getByRole('region', { name: 'Selection actions' });
    await bar.getByRole('button', { name: "Set learner's test date" }).click();
    const dateDialog = page.getByRole('dialog', { name: "Set learner's test date" });
    await dateDialog.getByLabel("Learner's test date", { exact: true }).fill(addDays(todayIST(), 7));
    await dateDialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText(/skipped: 1 with no application number/i).first()).toBeVisible();

    const unexpectedErrors = errors.filter(
      (e) => !e.includes('status of 401') && !e.includes('status of 404'),
    );
    expect(unexpectedErrors).toEqual([]);
  });

  test('T-E2E-06 real .csv and .xlsx bulk import and T-E2E-14 (staff part) class defaults against real API', async ({
    page,
  }, testInfo) => {
    const errors = watchErrors(page);
    const widthSuffix = testInfo.project.name.includes('360')
      ? '36'
      : testInfo.project.name.includes('768')
        ? '76'
        : '12';

    await signInLocal(page, '/b/pulikkal/login', 'staff.a@test');

    // 1. Real .csv import (8 valid, 1 invalid, 1 duplicate)
    await goInApp(page, '/b/pulikkal/students/import');
    await expect(page.getByRole('heading', { name: /Import/i })).toBeVisible();

    const csvPrefix = widthSuffix === '36' ? '98471' : widthSuffix === '76' ? '98472' : '98473';
    const csvLines = [
      'Name,Mobile,Gender',
      `CSV One ${widthSuffix},${csvPrefix}00001,male`,
      `CSV Two ${widthSuffix},${csvPrefix}00002,female`,
      `CSV Three ${widthSuffix},${csvPrefix}00003,male`,
      `CSV Four ${widthSuffix},${csvPrefix}00004,female`,
      `CSV Five ${widthSuffix},${csvPrefix}00005,male`,
      `CSV Six ${widthSuffix},${csvPrefix}00006,female`,
      `CSV Seven ${widthSuffix},${csvPrefix}00007,male`,
      `CSV Eight ${widthSuffix},${csvPrefix}00008,female`,
      `Bad Phone,984712345,male`,
      `Dup One,${csvPrefix}00001,male`,
    ];

    await page.locator('input[type="file"]').setInputFiles({
      name: `ten-${widthSuffix}.csv`,
      mimeType: 'text/csv',
      buffer: Buffer.from(csvLines.join('\n'), 'utf8'),
    });
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
    await page.getByRole('button', { name: 'Next' }).click();

    await expect(page.getByText('Check rows')).toBeVisible();
    await expect(
      page.getByText('Valid', { exact: true }).locator('..').getByText('8', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Invalid', { exact: true }).locator('..').getByText('1', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Duplicates', { exact: true }).locator('..').getByText('1', { exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: /^Import/i }).click();
    await expect(
      page.getByText('Imported', { exact: true }).locator('..').getByText('8', { exact: true }),
    ).toBeVisible();

    // 2. Real .xlsx import
    const xlsxPrefix = widthSuffix === '36' ? '98474' : widthSuffix === '76' ? '98475' : '98476';
    const xlsxBuffer = await writeXlsxFile([
      [
        { value: 'Name', fontWeight: 'bold' },
        { value: 'Mobile', fontWeight: 'bold' },
        { value: 'Gender', fontWeight: 'bold' },
      ],
      [{ value: `XLSX One ${widthSuffix}` }, { value: `${xlsxPrefix}00001` }, { value: 'male' }],
      [{ value: `XLSX Two ${widthSuffix}` }, { value: `${xlsxPrefix}00002` }, { value: 'female' }],
    ]).toBuffer();

    await page.getByRole('button', { name: 'Import another file' }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: `real-${widthSuffix}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsxBuffer,
    });
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(
      page.getByText('Valid', { exact: true }).locator('..').getByText('2', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: /^Import/i }).click();
    await expect(
      page.getByText('Imported', { exact: true }).locator('..').getByText('2', { exact: true }),
    ).toBeVisible();

    // Verify XLSX student actually persisted in real database
    await goInApp(page, `/b/pulikkal/students?q=${encodeURIComponent(`XLSX One ${widthSuffix}`)}`);
    await expect(page.getByText(`XLSX One ${widthSuffix}`).first()).toBeVisible();

    // 3. T-E2E-14 (staff part): change class_defaults to 30, create student -> 0 / 30, restore 25
    await goInApp(page, '/b/pulikkal/settings');
    await page.getByLabel('Number of classes').fill('30');
    await page
      .getByRole('heading', { name: 'Classes for new students who take classes' })
      .locator('xpath=ancestor::div[.//button[normalize-space()="Save"]][1]')
      .getByRole('button', { name: 'Save', exact: true })
      .click();
    await expect(page.getByText(/Saved/i).first()).toBeVisible();

    await dismissToasts(page);
    await goInApp(page, '/b/pulikkal/students?new=1');
    const sDialog = page.getByRole('dialog');
    await sDialog.getByLabel(/^Name/).fill(`Flow Fourteen ${widthSuffix}`);
    await sDialog.getByLabel(/WhatsApp number/i).fill(`98477${widthSuffix}777`);
    await sDialog.getByRole('radio', { name: 'Male' }).first().click();
    await sDialog.getByLabel(/Date of birth/).fill('2004-05-14');
    await dismissToasts(page);
    await sDialog.getByRole('button', { name: 'Save student' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
    await expect(page.getByText(/\b0\s*\/\s*30\b/).first()).toBeVisible();

    // Restore class_defaults back to 25
    await goInApp(page, '/b/pulikkal/settings');
    await page.getByLabel('Number of classes').fill('25');
    await page
      .getByRole('heading', { name: 'Classes for new students who take classes' })
      .locator('xpath=ancestor::div[.//button[normalize-space()="Save"]][1]')
      .getByRole('button', { name: 'Save', exact: true })
      .click();
    await expect(page.getByText(/Saved/i).first()).toBeVisible();

    const unexpectedErrors = errors.filter(
      (e) => !e.includes('status of 401') && !e.includes('status of 404'),
    );
    expect(unexpectedErrors).toEqual([]);
  });

  test('T-E2E-27, T-E2E-28, T-E2E-29: D-116 licence steps, Undo, three alerts and activity labels against real API', async ({
    page,
  }, testInfo) => {
    const errors = watchErrors(page);
    const widthSuffix = testInfo.project.name.includes('360')
      ? '36'
      : testInfo.project.name.includes('768')
        ? '76'
        : '12';
    const studentName = `D116 Flow ${widthSuffix}`;
    const studentPhone = `98479${widthSuffix}116`;

    await signInLocal(page, '/b/pulikkal/login', 'staff.a@test');

    // Create a dedicated student with app no & Arun as instructor
    await goInApp(page, '/b/pulikkal/students?new=1');
    const addDialog = page.getByRole('dialog');
    await addDialog.getByLabel(/^Name/i).fill(studentName);
    await addDialog.getByLabel(/WhatsApp number/i).fill(studentPhone);
    await addDialog.getByRole('radio', { name: 'Male', exact: true }).click();
    await addDialog.getByLabel(/Date of birth/).fill('2003-04-10');
    await addDialog.getByLabel(/Licence application number/).fill(`KL10D116${widthSuffix}`);
    await addDialog.getByLabel('Instructor').selectOption({ label: 'Arun' });
    await dismissToasts(page);
    await addDialog.getByRole('button', { name: 'Save student' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
    const profileUrl = new URL(page.url()).pathname;

    // Three cards present, old Change stage absent
    const main = page.locator('#main-content');
    await expect(main.getByTestId('card-classes')).toBeVisible();
    await expect(main.getByTestId('card-payment')).toBeVisible();
    const licenceCard = main.getByTestId('card-licence');
    await expect(licenceCard).toBeVisible();
    await expect(main.getByLabel('Change stage')).toHaveCount(0);

    // Step 1: Learner's test applied -> save -> Undo -> verify undone
    await licenceCard.getByRole('button', { name: "Learner's test applied" }).click();
    const appDialog = page.getByRole('dialog', { name: "Learner's test applied" });
    await appDialog.getByLabel("Learner's test date").fill(addDays(todayIST(), 7));
    await dismissToasts(page);
    await appDialog.getByRole('button', { name: 'Save step' }).click();
    await expect(page.getByText(`Learner's test applied saved for ${studentName}.`)).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await expect(page.getByText('Undone.').first()).toBeVisible();
    await expect(licenceCard.getByRole('button', { name: "Learner's test applied" })).toBeVisible();

    // Advance via Change step by hand to Test scheduled, then mark Test failed (T-E2E-27 & T-E2E-29)
    await dismissToasts(page);
    await main.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Change step by hand' }).click();
    const handDialog = page.getByRole('dialog', { name: 'Change step by hand' });
    await handDialog.getByLabel('Stage').selectOption('test_scheduled');
    await dismissToasts(page);
    await handDialog.getByRole('button', { name: 'Save step', exact: true }).click();
    await expect(licenceCard.getByRole('button', { name: 'Test failed' })).toBeVisible();

    await licenceCard.getByRole('button', { name: 'Test failed' }).click();
    await expect(licenceCard.getByRole('button', { name: 'Set new test date' })).toBeVisible();

    // Open alerts bell -> TEST_FAILED appears with link to ?stage=test_failed
    await page.reload();
    await page.locator('button:visible', { hasText: 'Alerts' }).click();
    const alertsDrawer = page.getByRole('dialog', { name: 'Alerts' });
    const failedAlert = alertsDrawer.getByRole('button', { name: /failed the driving test/i });
    await expect(failedAlert).toBeVisible();
    await failedAlert.click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\?stage=test_failed/);
    await expect(page.getByText(studentName).first()).toBeVisible();

    // Check dashboard Recent activity names stage in words (T-DSH-18)
    await goInApp(page, '/b/pulikkal');
    await expect(page.getByText(new RegExp(`Priya set the stage of ${studentName}.*to Test failed`)).first()).toBeVisible();

    // Return to student -> Go back one step -> Move back -> Test passed -> check TEST_PASSED alert -> Licence issued -> Undo
    await goInApp(page, profileUrl);
    await dismissToasts(page);
    await main.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Go back one step' }).click();
    const backConfirm = page.getByRole('alertdialog');
    await expect(backConfirm).toBeVisible();
    await backConfirm.getByRole('button', { name: 'Move back' }).click();
    await expect(licenceCard.getByRole('button', { name: 'Test passed' })).toBeVisible();

    await licenceCard.getByRole('button', { name: 'Test passed' }).click();
    await expect(licenceCard.getByRole('button', { name: 'Licence issued' })).toBeVisible();

    await page.reload();

    await page.locator('button:visible', { hasText: 'Alerts' }).click();
    await expect(
      page.getByRole('dialog', { name: 'Alerts' }).getByRole('button', { name: /passed the driving test/i }),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    await licenceCard.getByRole('button', { name: 'Licence issued' }).click();
    const licDlg = page.getByRole('dialog', { name: 'Licence issued' });
    await dismissToasts(page);
    await licDlg.getByRole('button', { name: 'Save step', exact: true }).click();
    await expect(page.getByText(`Licence issued saved for ${studentName}.`)).toBeVisible();

    // Undo Licence issued -> returns to Test passed (current student again)
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await expect(page.getByText('Undone.').first()).toBeVisible();
    await expect(licenceCard.getByRole('button', { name: 'Licence issued' })).toBeVisible();

    // Verify LICENCE_ISSUED_RECENT alert (from Flow Sixteen's recent licence) opens /past-students
    await page.reload();
    await page.locator('button:visible', { hasText: 'Alerts' }).click();
    const licAlert = page
      .getByRole('dialog', { name: 'Alerts' })
      .getByRole('button', { name: /issued in the last 7 days/i });
    await expect(licAlert).toBeVisible();
    await licAlert.click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/past-students/);

    // Check blocked card on student 2 (Ananya Krishnan, no application number in E2E seed)
    await goInApp(page, '/b/pulikkal/students/2');
    await expect(page.getByTestId('card-licence').getByText('Needs the application number.')).toBeVisible();
    await expect(
      page.getByTestId('card-licence').getByRole('button', { name: 'Add application number' }),
    ).toBeVisible();

    // Sign out -> sign in as instructor Arun (T-E2E-28 & T-E2E-29 instructor has no bell)
    await page.request.post('/api/auth/logout', { headers: { 'X-Requested-With': 'pulikkal' } });
    await page.context().clearCookies();
    await page.goto('/b/pulikkal/login');
    const panel = page.getByTestId('local-sign-in-panel');
    await expect(panel).toBeVisible();
    await panel.getByLabel('Sign in as').selectOption('instructor.a@test');
    await panel.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);

    // Instructor has no Alerts bell in top bar
    await expect(page.locator('button:visible', { hasText: 'Alerts' })).toHaveCount(0);

    // Open D116 Flow student drawer -> Test passed -> Licence issued asks confirmation -> Go back cancels
    await goInApp(page, '/b/pulikkal/my-students');
    await page.getByRole('button', { name: new RegExp(`${studentName} — open class history`) }).click();
    const drawer = page.getByRole('dialog', { name: new RegExp(studentName) });
    await expect(drawer.getByTestId('card-licence')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await drawer.getByTestId('card-licence').getByRole('button', { name: 'Licence issued' }).dispatchEvent('click');
    const instLicDlg = page.getByRole('dialog', { name: 'Licence issued' });
    await dismissToasts(page);
    await instLicDlg.getByRole('button', { name: 'Save step', exact: true }).click();
    const confirmIssued = page.getByRole('alertdialog');
    await expect(confirmIssued).toContainText(/This cannot be undone here/i);
    await confirmIssued.getByRole('button', { name: 'Go back' }).click();
    await expect(confirmIssued).toBeHidden();

    const unexpectedErrors = errors.filter(
      (e) => !e.includes('status of 401') && !e.includes('status of 404'),
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
