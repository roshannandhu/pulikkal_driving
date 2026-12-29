// Checks the INSTALLED Windows app (docs/11 section 12) on this PC against the test server.
//
//   node e2e/desktop/desktop-check.mjs            run every check
//   node e2e/desktop/desktop-check.mjs --keep     leave the app open and the test user in place
//
// The app is started with WebView2's debugging port and an empty profile folder (so a person's own
// signed-in profile is never touched), and Playwright drives that window. A temporary Super Admin and
// one temporary student are made on the TEST server with wrangler (apps/api/.env must hold the
// Cloudflare account settings; they are never printed) and are removed again at the end.
//
// Not checked here (a person must do these): Google sign-in, the paste-code fallback, printing,
// "Open in WhatsApp", Wi-Fi off, and a fresh PC. They are in docs/reports/owner-checklist.md.
import { spawn } from 'node:child_process';
import { readdirSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ADMIN, BASE, EXE, SHOTS, api, check, closeApp, connect, fail, finish, freshProfile, makeAdmin, note,
  otherBrowserWindows, removeProfile, removeTempStudents, running, signInInApp, sleep, startApp, tidyUsers, windowRect,
} from './lib.mjs';

const KEEP = process.argv.includes('--keep');
const DOWNLOADS = path.join(os.homedir(), 'Downloads');
const PHONE = '9000000016';

const downloadsNow = () => new Set(readdirSync(DOWNLOADS));
async function waitForNewFile(before, pattern, ms = 20000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const fresh = readdirSync(DOWNLOADS).filter((f) => !before.has(f) && pattern.test(f) && !f.endsWith('.crdownload'));
    if (fresh.length) return fresh[0];
    await sleep(500);
  }
  return null;
}

const createdFiles = [];
let session = null;
let student = null;
try {
  console.log(`App: ${EXE}\nServer: ${BASE}\n`);
  check('the temporary Super Admin exists on the test server', await makeAdmin(), 'sign-in answered no token');
  await removeTempStudents();

  // A student with one payment, made through the server, to look at inside the app.
  const settings = await api('GET', '/api/settings');
  const classes = (settings.json?.licence_classes ?? []).filter((c) => c.active !== false).map((c) => c.code);
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  for (const code of classes) {
    for (const category of ['licence_only', 'learning_licence', 'learning']) {
      const res = await api('POST', '/api/students', {
        write: true,
        body: { category, name: 'ZZ Desk Check', whatsapp: PHONE, gender: 'male', dob: '2000-01-01', licence_class: code, enrol_date: today, confirm: ['DUPLICATE_PHONE'] },
      });
      if (res.status === 200 || res.status === 201) {
        student = res.json?.student ?? res.json;
        break;
      }
    }
    if (student) break;
  }
  check('a temporary student is added on the test server', Boolean(student?.id));
  let paymentId = null;
  if (student?.id) {
    const paid = await api('POST', `/api/students/${student.id}/payments`, { write: true, body: { amount_paise: 10000, method: 'upi' } });
    paymentId = paid.json?.payment?.id ?? paid.json?.id ?? null;
    check('one payment of 100 rupees is recorded for that student', (paid.status === 200 || paid.status === 201) && paymentId !== null, `${paid.status} ${paid.code}`);
  }

  // ---- start the app on an empty profile ---------------------------------------------------------
  closeApp();
  freshProfile();
  startApp();
  session = await connect();
  let { page } = session;
  await page.waitForLoadState('domcontentloaded');
  await page.waitForURL(/login/, { timeout: 15000 }).catch(() => {});
  await sleep(1000);

  check('the window shows the test server and reaches its sign-in page', page.url().startsWith(BASE) && /login/.test(page.url()), page.url());
  check(
    'the web page finds the shell (window.__TAURI__) and the origin the shell was built for',
    (await page.evaluate(() => typeof window.__TAURI__ === 'object' && window.__PULIKKAL_APP_ORIGIN__ === location.origin)) === true,
  );
  note(`user agent is "${await page.evaluate(() => navigator.userAgent)}" (V-32)`);
  check('the window is wide enough for the desktop layout', (await page.evaluate(() => innerWidth)) >= 1000);

  // ---- line 12: the password form inside the app, no browser opens -------------------------------
  const browsersBefore = otherBrowserWindows();
  await signInInApp(page);
  check('the password form inside the app signs the person in', !/login/.test(page.url()), page.url());
  await sleep(1500);
  check('no other browser window opened for it', otherBrowserWindows() <= browsersBefore, `${browsersBefore} -> ${otherBrowserWindows()}`);
  const me = await page.evaluate(async () => (await fetch('/api/me', { credentials: 'include' })).status);
  check('the app holds a working session (the /api/me call answers 200)', me === 200, String(me));
  await page.screenshot({ path: path.join(SHOTS, 'signed-in.png') });

  // ---- the student and the receipt inside the app ------------------------------------------------
  if (student?.id) {
    await page.goto(`${BASE}/b/pulikkal/students/${student.id}`);
    await page.getByText('ZZ Desk Check').first().waitFor({ timeout: 20000 }).catch(() => {});
    check('the temporary student opens inside the app', (await page.getByText('ZZ Desk Check').count()) > 0);
  }
  if (paymentId) {
    await page.goto(`${BASE}/b/pulikkal/payments/${paymentId}/receipt`);
    await page.getByRole('button', { name: 'Print' }).waitFor({ timeout: 20000 }).catch(() => {});
    check('the receipt opens inside the app with its Print button', (await page.getByRole('button', { name: 'Print' }).count()) > 0);
    await page.screenshot({ path: path.join(SHOTS, 'receipt.png') });
  }

  // ---- line 6: a CSV and an Excel file are saved to Downloads ------------------------------------
  // Playwright takes over downloads of a window it is attached to; give them back to the app, and note
  // what the page asked for, so a missing file can be told apart from a page that never asked.
  const asked = [];
  page.on('download', (d) => asked.push(d.suggestedFilename()));
  try {
    const browserSession = await session.browser.newBrowserCDPSession();
    await browserSession.send('Browser.setDownloadBehavior', { behavior: 'default' });
  } catch (err) {
    note(`could not hand downloads back to the app: ${String(err.message).slice(0, 120)}`);
  }
  await page.goto(`${BASE}/b/pulikkal/reports`);
  await sleep(2500);
  const reportLink = page.locator('#main-content a[href*="/reports/"]').first();
  const csvName = '"Export CSV" saves a file in Downloads';
  if ((await reportLink.count()) > 0) {
    await reportLink.click();
    const csvButton = page.getByRole('button', { name: 'Export CSV' });
    await csvButton.waitFor({ timeout: 20000 }).catch(() => {});
    await sleep(2500);
    const before = downloadsNow();
    if (await csvButton.isEnabled().catch(() => false)) {
      await csvButton.click();
      const file = await waitForNewFile(before, /\.csv$/i);
      check(csvName, Boolean(file), `no new .csv file appeared (the page asked for: ${asked.join(', ') || 'nothing'})`);
      if (file) createdFiles.push(path.join(DOWNLOADS, file));
    } else {
      check(csvName, false, 'the button stayed disabled');
    }
  } else {
    check(csvName, false, 'no report link on the reports page');
  }

  await page.goto(`${BASE}/b/pulikkal/money`);
  const excel = page.getByRole('button', { name: 'Download Excel' }).first();
  await excel.waitFor({ timeout: 20000 }).catch(() => {});
  const beforeX = downloadsNow();
  const excelName = '"Download Excel" (whole year) saves a file in Downloads';
  if ((await excel.count()) > 0) {
    await excel.click();
    const whole = page.getByRole('radio', { name: 'Whole year' });
    if (await whole.count()) await whole.click();
    const go = page.getByRole('button', { name: 'Download', exact: true });
    if (await go.count()) await go.click();
    const file = await waitForNewFile(beforeX, /\.xlsx$/i, 40000);
    check(excelName, Boolean(file), `no new .xlsx file appeared (the page asked for: ${asked.join(', ') || 'nothing'})`);
    if (file) {
      createdFiles.push(path.join(DOWNLOADS, file));
      check('that Excel file is not empty', statSync(path.join(DOWNLOADS, file)).size > 1000);
    }
  } else {
    check(excelName, false, 'no Download Excel button on Money');
  }

  // ---- line 11: another website never loads inside the window ------------------------------------
  const here = page.url();
  await page.evaluate(() => window.location.assign('https://example.org/')).catch(() => {});
  await sleep(4000);
  check('a link to another website does not load inside the app window', page.url().startsWith(BASE), page.url());
  if (!page.url().startsWith(BASE)) await page.goto(here).catch(() => {});

  // ---- line 9: a second start focuses the first window -------------------------------------------
  spawn(EXE, [], { detached: true, stdio: 'ignore', env: { ...process.env } }).unref();
  await sleep(6000);
  check('starting the app a second time does not make a second app', running() === 1, `${running()} copies are running`);

  // ---- line 10: closing and reopening keeps the person signed in, same size and place ------------
  const rectBefore = windowRect();
  await session.browser.close();
  session = null;
  closeApp();
  check('the app closes', running() === 0);
  startApp();
  session = await connect();
  page = session.page;
  await sleep(4000);
  check('after closing and reopening, the person is still signed in', !/login/.test(page.url()) && page.url().startsWith(BASE), page.url());
  const rectAfter = windowRect();
  check('the window comes back at the same size and place', rectBefore === rectAfter, `${rectBefore} -> ${rectAfter}`);
  await page.screenshot({ path: path.join(SHOTS, 'reopened.png') });
} catch (err) {
  fail(String(err?.stack ?? err).slice(0, 800));
  try {
    await session?.page?.screenshot({ path: path.join(SHOTS, 'failure.png') });
  } catch {
    /* no window to photograph */
  }
} finally {
  try {
    await session?.browser?.close();
  } catch {
    /* already closed */
  }
  if (!KEEP) {
    closeApp();
    for (const file of createdFiles) rmSync(file, { force: true });
    try {
      // The temporary student (and its payment) goes through the server's own delete (D-120).
      if (student?.id) {
        const gone = await api('DELETE', `/api/students/${student.id}`, { body: { reason: 'Desktop check cleanup', code: student.code } });
        console.log(`cleanup: temporary student delete answered ${gone.status}`);
      }
      console.log(`cleanup: temporary users left = ${tidyUsers()} (${ADMIN.email})`);
    } catch (err) {
      console.log(`cleanup FAILED: ${String(err.message).slice(0, 200)}; remove users like zz-desk-% by hand`);
    }
    removeProfile();
  }
  finish();
}
