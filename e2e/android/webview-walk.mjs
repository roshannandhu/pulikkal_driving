// Walk of the Android WebView shell (APK 0.2.0, D-127) against the TEST server. The screens are the web app, so every
// selector is a text or a role of the web page as uiautomator sees it (Button, View, EditText inside the WebView).
//
//   node e2e/android/world.mjs up                         once: the temporary users (creds file: PULIKKAL_ANDROID_CREDS)
//   node e2e/android/webview-walk.mjs --section=back,receipt,offline
//   node e2e/android/world.mjs down                       when done
//
// Sections: signin, back, receipt, keyboard, offline, push, exports, nav.  Pictures and results.json go to
// PULIKKAL_ANDROID_SHOTS. No password is printed. Android toasts last about 1.5 s, so they are caught with a burst of
// on-device screenshots (burst()). Everything here was written from what was seen on an Android 16 emulator; the
// result of each section is a row "STEP <id> PASS|FAIL <evidence>".
import path from 'node:path';
import {
  PKG, SHOTS, adb, airplane, appInFront, back, crashes, find, findAll, finish, focus, forceStop, has, hideKeyboard, imeTop, launch, logcatClear, sh,
  shot, sleep, step, swipe, tap, tapXY, typeInto, ui, visibleText, waitFor, waitForAny, wmDensity, wmSize,
} from './adb.mjs';
import { central, loadCreds } from './server.mjs';

const args = process.argv.slice(2);
const sections = (args.find((a) => a.startsWith('--section=')) ?? '').slice(10).split(',').filter(Boolean);
const want = (name) => sections.length === 0 || sections.includes(name);
const world = loadCreds();
if (!world) throw new Error('no temporary users: run node e2e/android/world.mjs up first');

// ---- helpers for the web UI -------------------------------------------------------------------------------
const bar = (name) => tap({ text: name, cls: 'Button' });
const texts = async () => visibleText(await ui()).filter((t) => !/^\d{1,2}:\d\d$/.test(t) && !/notification|signal|Battery|Wifi/i.test(t));
const where = () => focus().replace(/.*u0 /, '').replace(/}$/, '');
/** Device-side burst of screenshots (a toast lives about 1.5 s); returns the file names. */
function burst(prefix, n = 5, gapMs = 250) {
  sh(`for i in $(seq 1 ${n}); do screencap -p /sdcard/${prefix}$i.png; sleep ${gapMs / 1000}; done`);
  const out = [];
  for (let i = 1; i <= n; i += 1) {
    adb(['pull', `/sdcard/${prefix}${i}.png`, path.join(SHOTS, `${prefix}${i}.png`)]);
    sh(`rm /sdcard/${prefix}${i}.png`);
    out.push(`${prefix}${i}.png`);
  }
  return out;
}
/** Two Back presses with a gap, sent from the phone so the gap is exact. */
const backTwice = (gapMs) => sh(`input keyevent 4; sleep ${gapMs / 1000}; input keyevent 4`);
/** A clean app on the sign-in page (the WebView needs a few seconds on an emulator). */
async function fresh() {
  forceStop();
  sh(`pm clear ${PKG}`);
  await sleep(500);
  launch();
  if (!(await waitFor({ desc: 'Forgot password?' }, 90000))) throw new Error('the sign-in page did not appear');
  await sleep(2500);
}
async function signIn(roleName) {
  const c = world.users[roleName];
  const homes = [{ text: 'Not now', cls: 'Button' }, { any: 'DASHBOARD' }, { any: 'Choose your own password' }, { any: 'OVERVIEW' }, { any: 'VEHICLE LOG' }, { any: 'HELLO,' }];
  let landed = -1;
  // `input text` now and then drops a character on a busy emulator, so the form is filled again once if the server says "wrong"
  for (let attempt = 1; attempt <= 2 && landed < 0; attempt += 1) {
    await typeInto('Gmail or user ID', c.email);
    await hideKeyboard();
    await typeInto('Password', c.password);
    await hideKeyboard();
    await tap({ text: 'Sign in', cls: 'Button' });
    landed = await waitForAny(homes, attempt === 1 ? 20000 : 60000);
    if (landed < 0 && attempt === 1) note(`${roleName}: first sign-in attempt did not reach a home; the form is filled again`);
  }
  if (landed < 0) throw new Error(`signed in as ${roleName} but no home appeared`);
  if (await waitFor({ text: 'Not now', cls: 'Button' }, 6000)) {
    await tap({ text: 'Not now', cls: 'Button' });
    await sleep(800);
  }
}
async function signedIn(roleName) {
  await fresh();
  await signIn(roleName);
}
const note = (t) => console.log(`NOTE  ${t}`);

// ---- sections ----------------------------------------------------------------------------------------------
async function sectionSignin() {
  await fresh();
  const google = Boolean(find(await ui(), { text: 'Sign in with Google', cls: 'Button' }));
  step('signin-google-button', google ? 'PASS' : 'FAIL', `sign-in page: "Sign in with Google" button ${google ? 'present (pressing it opens Google\'s own account flow; it cannot be completed without a Google account)' : 'MISSING'}`);
  await signIn('staff');
  const home = Boolean(find(await ui(), { text: 'DASHBOARD' })) || (await has({ any: 'DASHBOARD' }));
  step('signin-password', home ? 'PASS' : 'FAIL', `password form as staff: ${home ? 'the dashboard opens' : 'no dashboard'}`);
  forceStop();
  const t0 = Date.now();
  launch();
  const back0 = await waitFor({ any: 'DASHBOARD' }, 60000);
  step('signin-persist', back0 ? 'PASS' : 'FAIL', `force-stop and start: ${back0 ? `still signed in, dashboard after ${((Date.now() - t0) / 1000).toFixed(1)} s` : 'did not come back to the dashboard'}`);
}

async function sectionBack() {
  await signedIn('staff');
  const stays = () => appInFront();
  // drawer
  await bar('More');
  await sleep(1000);
  const drawer = await has({ any: 'Navigation menu' });
  back();
  await sleep(1100);
  const closed = !(await has({ any: 'Navigation menu' })) && stays();
  step('back-drawer', drawer && closed ? 'PASS' : 'FAIL', `drawer opened ${drawer}; Back closes it and the app stays: ${closed}`);
  // tab history
  await bar('Students');
  await sleep(1500);
  back();
  await sleep(1100);
  const home = await has({ any: 'DASHBOARD' });
  step('back-tab', home ? 'PASS' : 'FAIL', `Home, Students tab, Back: ${home ? 'Home' : 'not Home'}`);
  // search dialog: first Back closes the keyboard, the second closes the dialog
  await tap({ text: 'Search students', cls: 'Button' });
  await sleep(1800);
  await ui();
  const kb = imeTop() !== null;
  shot('wv-back-search-open');
  back();
  await sleep(1200);
  const stillOpen = await has({ cls: 'EditText' });
  if (stillOpen) {
    back();
    await sleep(1200);
  }
  const gone = !(await has({ cls: 'EditText' }));
  shot('wv-back-search-closed');
  step('back-dialog', gone && (kb ? stillOpen : true) ? 'PASS' : 'FAIL', `search dialog, keyboard ${kb ? 'open' : 'NOT open'}: Back 1 leaves the dialog ${stillOpen ? 'open (it closed the keyboard)' : 'closed'}; after the last Back it is gone: ${gone}`);
  // half-filled form
  await bar('Students');
  await sleep(1500);
  swipe(540, 500, 540, 1900, 400);
  await tap({ text: 'Add student', cls: 'Button' });
  await sleep(1800);
  await typeInto('Name', 'ZZ And Draft');
  await hideKeyboard();
  back();
  await sleep(1200);
  const discard = await has({ any: 'Discard changes?' });
  shot('wv-back-discard');
  if (discard) await tap({ text: 'Discard', cls: 'Button' });
  step('back-form', discard ? 'PASS' : 'FAIL', `half-filled Add student, Back: ${discard ? '"Discard changes?" with Discard / Go back' : 'no question'}`);
  await sleep(800);
  // Home: once, 2.8 s apart, 0.6 s apart
  await bar('Home');
  await sleep(1500);
  logcatClear();
  back();
  const files = burst('wvexit', 5, 250);
  const once = stays();
  await sleep(3000);
  backTwice(2800);
  await sleep(1000);
  const slow = stays();
  await sleep(3000);
  backTwice(600);
  await sleep(1500);
  const quick = !stays();
  step('back-home-exit', once && slow && quick ? 'PASS' : 'FAIL', `Home: one Back stays ${once} (toast pictures ${files.join(', ')}); two Backs 2.8 s apart stay ${slow}; two Backs 0.6 s apart close the app ${quick}`);
  const c = crashes();
  step('back-log', c.length === 0 ? 'PASS' : 'FAIL', c.length === 0 ? 'logcat: no crash line during the Back presses' : c.slice(0, 2).join(' | ').slice(0, 200));
  launch();
}

async function sectionReceipt() {
  await signedIn('staff');
  await bar('Payments');
  await sleep(2500);
  await tap({ text: 'Receipt', cls: 'Button' });
  await sleep(3000);
  for (const label of ['Download PDF', 'Share']) {
    logcatClear();
    await tap({ text: label, cls: 'Button' });
    let name = '';
    for (let i = 0; i < 20 && !where().includes('intentresolver'); i += 1) await sleep(1500);
    if (where().includes('intentresolver')) name = (await texts()).find((t) => /\.pdf$/i.test(t)) ?? '';
    shot(`wv-receipt-${label.replace(' ', '-')}`);
    step(`receipt-${label.toLowerCase().replace(' ', '-')}`, /^Receipt-.*\.pdf$/.test(name) ? 'PASS' : 'FAIL', `"${label}": share sheet ${name ? `shows "${name}"` : 'did not open'}`);
    if (where().includes('intentresolver')) {
      back();
      await sleep(1500);
    }
  }
  logcatClear();
  await tap({ text: 'Print', cls: 'Button' });
  await sleep(12000);
  const alive = appInFront() || where().includes('printspooler');
  const fatal = crashes();
  shot('wv-receipt-print');
  step('receipt-print', alive && fatal.length === 0 ? 'PASS' : 'FAIL', `"Print": ${where().includes('printspooler') ? 'the print dialog opened' : `focus is ${where().slice(0, 40)}`}; fatal lines in logcat: ${fatal.length}${fatal.length ? ` (${fatal[0].slice(0, 120)})` : ''}`);
  if (!alive) launch();
}

async function sectionKeyboard() {
  await fresh();
  wmSize('720x1280');
  wmDensity('320');
  try {
    // the resize reloads the page: wait for the sign-in page again, then scroll the form into view
    await waitFor({ desc: 'Forgot password?' }, 45000);
    await sleep(2500);
    swipe(360, 1000, 360, 300, 500);
    await sleep(1200);
    const count = findAll(await ui(), { cls: 'EditText' }).length;
    const rows = [];
    for (let i = 0; i < count; i += 1) {
      // the page moves when a field is focused, so each field is looked up again
      const f = findAll(await ui(), { cls: 'EditText' })[i];
      if (!f) {
        rows.push('not on screen');
        continue;
      }
      tapXY(f.cx, f.cy);
      await sleep(2200);
      const nodes = await ui();
      const top = imeTop();
      const focused = findAll(nodes, { cls: 'EditText' }).find((n) => n.focused);
      const hidden = focused && top !== null ? Math.max(0, focused.y2 - top) : null;
      rows.push(hidden === null ? 'unknown' : hidden === 0 ? 'above the keyboard' : `${hidden} of ${focused.y2 - focused.y1} px of the field is UNDER the keyboard`);
      shot(`wv-small-field-${rows.length}`);
      back();
      await sleep(2500);
    }
    step('keyboard-small-signin', rows.length > 0 && rows.every((r) => r === 'above the keyboard') ? 'PASS' : 'FAIL', `360 x 640 dp: sign-in fields ${rows.map((r, i) => `#${i + 1} ${r}`).join('; ')}`);
  } finally {
    wmSize();
    wmDensity();
  }
}

async function sectionOffline() {
  await signedIn('staff');
  airplane(true);
  await sleep(2500);
  let banner = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 15000 && !banner) banner = (await texts()).some((t) => /No internet\. Changes cannot be saved/.test(t));
  step('offline-inapp-banner', banner ? 'PASS' : 'FAIL', `airplane mode with a page open: web banner "No internet. Changes cannot be saved." ${banner ? `after ${((Date.now() - t0) / 1000).toFixed(0)} s` : 'NOT shown'}`);
  forceStop();
  launch();
  const brand = await waitFor({ text: 'Try again' }, 40000);
  shot('wv-offline-cold');
  step('offline-branded-screen', brand ? 'PASS' : 'FAIL', `cold start offline: ${brand ? 'branded screen with "Try again" and the version' : 'no branded screen'}`);
  airplane(false);
  await sleep(14000);
  if (brand) await tap({ text: 'Try again' });
  const ok = await waitFor({ any: 'DASHBOARD' }, 60000);
  step('offline-try-again', ok ? 'PASS' : 'FAIL', `network back, "Try again": ${ok ? 'dashboard, still signed in' : 'did not recover'}`);
}

async function sectionPush() {
  await signedIn('staff');
  await bar('More');
  await sleep(1200);
  const rows = await texts();
  note(`drawer: ${rows.slice(0, 6).join(' | ')}`);
  const tokenRows = central(`select count(*) as n from push_tokens pt join users u on u.id = pt.user_id where u.email = '${world.users.staff.email}'`)[0]?.n;
  step('push-token', tokenRows >= 1 ? 'PASS' : 'FAIL', `push token rows of the staff user on the test server: ${tokenRows} (turn the alerts on first: the prompt "Get alerts about tests, payments and problems?" then Android's permission dialog)`);
}

async function sectionExports() {
  await signedIn('staff');
  const press = async (label, pred) => {
    logcatClear();
    await tap(pred);
    for (let i = 0; i < 20 && !/intentresolver|printspooler|nexuslauncher/.test(where()); i += 1) await sleep(1500);
    const name = (await texts()).find((t) => /\.(csv|xlsx|pdf|vcf)$/i.test(t)) ?? '';
    const fatal = crashes().length;
    shot(`wv-export-${label.replace(/\W+/g, '-')}`);
    step(`export-${label.replace(/\W+/g, '-').toLowerCase()}`, fatal === 0 && (name || where().includes('printspooler')) ? 'PASS' : 'FAIL', `${label}: ${where().slice(0, 36)} ${name ? `"${name}"` : ''} fatal lines ${fatal}`);
    if (/nexuslauncher/.test(where())) {
      launch();
      await sleep(9000);
    } else {
      back();
      await sleep(2000);
    }
  };
  await bar('More');
  await sleep(1200);
  swipe(360, 1800, 360, 500, 500);
  await sleep(800);
  const reports = find(await ui(), { text: 'Reports', cls: 'View' }) ?? find(await ui(), 'Reports');
  tapXY(reports.cx, reports.cy);
  await sleep(3000);
  const dues = find(await ui(), { textHas: 'Dues Students who still owe money' }) ?? find(await ui(), { descHas: 'Dues' });
  tapXY(dues.cx, dues.cy);
  await sleep(4000);
  await press('Dues report Export CSV', { text: 'Export CSV', cls: 'Button' });
  await press('Dues report Download Excel', { text: 'Download Excel', cls: 'Button' });
  await press('Dues report Print', { text: 'Print', cls: 'Button' });
}

async function sectionNav() {
  await signedIn('staff');
  const modes = [['three-button', 'com.android.internal.systemui.navbar.threebutton'], ['gestural', 'com.android.internal.systemui.navbar.gestural']];
  try {
    for (const [name, overlay] of modes) {
      sh(`cmd overlay enable ${overlay}`);
      await sleep(4000);
      const nodes = await ui();
      const navBar = find(nodes, 'Bottom navigation');
      const sys = findAll(nodes, { cls: 'ImageView' }).filter((n) => ['Back', 'Recents'].includes(n.desc));
      const overlap = navBar && sys.length ? sys.some((s) => s.y1 < navBar.y2) : false;
      shot(`wv-nav-${name}`);
      step(`nav-${name}`, navBar && !overlap ? 'PASS' : 'FAIL', `${name}: tab bar ${navBar ? `${navBar.y1}-${navBar.y2}` : 'not found'}${sys.length ? `, system buttons start at ${Math.min(...sys.map((s) => s.y1))}` : ''}`);
    }
  } finally {
    sh('cmd overlay disable com.android.internal.systemui.navbar.threebutton');
    sh('cmd overlay enable com.android.internal.systemui.navbar.gestural');
  }
}

const SECTIONS = { signin: sectionSignin, back: sectionBack, receipt: sectionReceipt, keyboard: sectionKeyboard, offline: sectionOffline, push: sectionPush, exports: sectionExports, nav: sectionNav };
try {
  console.log(`Phone build: ${sh(`dumpsys package ${PKG}`).split('\n').filter((l) => /versionName|versionCode/.test(l)).map((l) => l.trim()).join(' ')}\n`);
  for (const [name, fn] of Object.entries(SECTIONS)) {
    if (!want(name)) continue;
    try {
      await fn();
    } catch (err) {
      step(`${name}-error`, 'FAIL', String(err?.message ?? err).slice(0, 240));
      try {
        shot(`wv-failure-${name}`);
      } catch {
        /* no picture */
      }
    }
  }
} finally {
  finish();
}
