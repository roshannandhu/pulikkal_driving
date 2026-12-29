// The Android device script (docs/13 section 9, steps 1 to 41) on an emulator or phone, against the TEST server.
//
//   node e2e/android/android-walk.mjs --steps=18,41      run some steps (default: all that are scripted)
//   scripted steps: 18 (Back), 39 (alerts), 39p (real pushes, waits for the server scan), 40 (archive, delete), 41 (forced password),
//   41b (the same at 360 x 640 dp and 130 % text), 41o (owner's More area)
//   node e2e/android/android-walk.mjs --cleanup          remove the temporary users and students and stop
//   --keep      leave the temporary users in place (the creds file stays; remove them with world.mjs down)
//
// The temporary users are made by e2e/android/server.mjs (one for each role). Google sign-in cannot be done
// on an emulator: every sign-in here uses the password form. Each step prints "STEP <n> PASS|FAIL|NOT POSSIBLE".
// Not scripted (done by hand, see docs/reports/android-device-walk.md): anything that needs a second phone,
// WhatsApp, the web app at the same moment, or Google's own screens.
import {
  PKG, adb, fieldByLabel, imeTop, airplane, appInFront, back, check, clearData, crashes, find, findAll, finish, focus, fontScale, forceStop, has, hideKeyboard,
  home, launch, logcatClear, note, scrollTo, shot, sh, sleep, step, tap, tapIfPresent, tapXY, typeInto, ui, version, visibleText, waitFor,
  swipe, waitForAny, waitGone, wmDensity, wmSize,
} from './adb.mjs';
import { randomBytes } from 'node:crypto';
import { BASE, addStudent, addUser, call, central, cleanup, loadCreds, provision, resetPassword, saveCreds } from './server.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const wanted = (args.find((a) => a.startsWith('--steps=')) ?? '').slice(8).split(',').filter(Boolean);
const shouldRun = (id) => wanted.length === 0 || wanted.includes(String(id));

// ---- helpers -----------------------------------------------------------------------------------------
let world = null;
const HOME_MARK = { staff: 'Home', super_admin: 'Both branches', instructor: 'My students', vehicle: 'Vehicle log' };

/** A clean app: no stored session, no stored "alerts" answer. Ends on the sign-in screen. */
async function fresh() {
  forceStop();
  clearData();
  await sleep(500);
  launch();
  if (!(await waitFor('Sign in', 25000))) throw new Error('the sign-in screen did not appear');
}
/** Types the password form for one of the temporary users and presses Sign in. Returns when the role's home shows. */
async function signInAs(name, { landing = HOME_MARK[name] } = {}) {
  const c = world.users[name];
  await typeInto('Gmail or user ID', c.email);
  await typeInto('Password', c.password);
  await hideKeyboard();
  await tap({ desc: 'Sign in', cls: 'Button' });
  // The one-time alerts question covers the home, so either one means the sign-in worked.
  const ok = (await waitForAny([{ any: landing }, 'Not now'], 25000)) >= 0;
  if (!ok) throw new Error(`after signing in as ${name}, "${landing}" did not show`);
}
/** Answers the one-time alerts question with "Not now", when it comes. */
async function notNow() {
  if (await waitFor('Not now', 5000)) await tap('Not now');
  await waitGone('Not now', 4000);
}
async function signedInFresh(name) {
  await fresh();
  await signInAs(name);
  await notNow();
}
const openLink = (url) => sh(`am start -a android.intent.action.VIEW -d ${url} ${PKG}`);
const exited = () => !appInFront();
const EXIT_TOAST = 'Press Back again to exit';
/** Two Back presses with `gapMs` between them, sent from the phone itself so the gap is exact. */
const backTwice = (gapMs) => sh(`input keyevent 4; sleep ${gapMs / 1000}; input keyevent 4`);

// ---- step 18: hardware Back, row by row (D-122) -------------------------------------------------------
async function homeBackRows(role, label) {
  // once: toast, app stays
  logcatClear();
  back();
  const t1 = await waitFor(EXIT_TOAST, 3000);
  shot(`s18-${role}-home-once`);
  const staysOnce = appInFront();
  step(`18-${role}-1`, t1 && staysOnce ? 'PASS' : 'FAIL', `${label} Home, one Back: toast "${EXIT_TOAST}" ${t1 ? 'shown' : 'NOT shown'}, app ${staysOnce ? 'still open' : 'LEFT'}`);
  await waitGone(EXIT_TOAST, 6000);
  // twice more than 2 s apart: toast again, no exit
  back();
  await sleep(2800);
  back();
  const t2 = await waitFor(EXIT_TOAST, 3000);
  shot(`s18-${role}-home-slow`);
  const stays = appInFront();
  step(`18-${role}-3`, t2 && stays ? 'PASS' : 'FAIL', `${label} Home, two Backs 2.8 s apart: toast ${t2 ? 'shown again' : 'NOT shown'}, app ${stays ? 'still open' : 'LEFT'}`);
  await waitGone(EXIT_TOAST, 6000);
  // twice within 2 s: closes
  backTwice(600);
  await sleep(1500);
  const gone = exited();
  step(`18-${role}-2`, gone ? 'PASS' : 'FAIL', `${label} Home, two Backs 0.6 s apart: app ${gone ? 'closed (launcher in front)' : 'STILL OPEN'}; focus: ${focus().slice(0, 90)}`);
  const c = crashes();
  step(`18-${role}-log`, c.length === 0 ? 'PASS' : 'FAIL', c.length === 0 ? 'logcat: no crash line while pressing Back' : `logcat: ${c.slice(0, 2).join(' | ').slice(0, 200)}`);
  launch();
  await sleep(2500);
}

async function step18() {
  // --- staff: inner screen, sheet, half-filled form, main tab, Home ---
  await signedInFresh('staff');
  // a tab with history: Home -> Students -> Back = Home
  await tapXY(324, 2314);
  await waitFor('Search students');
  back();
  const homeAgain = await waitFor({ text: 'Alerts (5)' }, 4000).catch(() => null);
  const onHome = Boolean(await waitFor({ any: 'FEE INCOME' }, 4000)) && !(await has('Search students'));
  step('18-tab-history', onHome ? 'PASS' : 'FAIL', `Home, then the Students tab, then Back: ${onHome ? 'Home' : 'not Home'}`);
  void homeAgain;
  // inner screen
  await tapXY(324, 2314);
  await waitFor('Search students');
  const row = await waitFor({ descHas: 'ZZ And Walk' });
  tapXY(row.cx, row.cy);
  const prof = await waitFor({ any: 'Payment' }, 10000);
  shot('s18-inner-profile');
  back();
  const list = await waitFor('Search students', 6000);
  step('18-inner', prof && list ? 'PASS' : 'FAIL', `Students > a student > Back: ${list ? 'back on the Students list' : 'NOT on the list'}; focus ${appInFront() ? 'app' : 'LEFT'}`);
  // half-filled form
  await tap('Add student');
  await typeInto('Name', 'ZZ And Draft');
  await hideKeyboard();
  back();
  const ask = await waitFor('Discard changes?', 4000);
  shot('s18-discard');
  let goBackWorks = false;
  if (ask) {
    await tap('GO BACK'); // Android draws the buttons of a native dialog in capitals
    goBackWorks = Boolean(await waitFor('Save student', 3000));
    back();
    if (await waitFor('Discard changes?', 3000)) await tap('DISCARD');
  }
  const afterDiscard = await waitFor('Search students', 5000);
  step('18-form', ask && goBackWorks && afterDiscard ? 'PASS' : 'FAIL', `half-filled Add student, Back: question ${ask ? 'asked' : 'NOT asked'}, "Go back" ${goBackWorks ? 'kept the form' : 'did not keep it'}, "Discard" ${afterDiscard ? 'went to the list' : 'did not leave'}`);
  // sheet: Home > View all > Back
  await tapXY(108, 2314);
  await waitFor({ any: 'FEE INCOME' });
  await tap('View all');
  await sleep(800);
  const sheetShot = shot('s18-sheet-open');
  void sheetShot;
  const before = visibleText(await ui()).join('|');
  back();
  await sleep(800);
  const afterNodes = await ui();
  const homeStill = Boolean(find(afterNodes, { any: 'FEE INCOME' }));
  const sheetGone = before !== visibleText(afterNodes).join('|');
  step('18-sheet', homeStill && sheetGone && appInFront() ? 'PASS' : 'FAIL', `View all sheet open, Back: sheet ${sheetGone ? 'closed' : 'still there'}, Home ${homeStill ? 'stays' : 'gone'}, app ${appInFront() ? 'open' : 'LEFT'}`);
  // A notification tap or link on a cold start: the app should open the tab, not the sign-in screen.
  forceStop();
  openLink('pulikkal://students');
  const coldOpened = await waitForAny(['Search students', 'Sign in with Google'], 20000);
  const coldOnLogin = coldOpened === 1;
  shot('s18-cold-deeplink');
  step('18-deeplink-cold', coldOpened === 0 ? 'PASS' : 'FAIL', `signed in, app closed, link pulikkal://students: ${coldOnLogin ? 'the SIGN-IN screen shows although the session is stored' : coldOpened === 0 ? 'Students opened' : 'nothing recognisable'}`);
  // The same link while the app runs: Students opens, and Back returns to Home (tab history).
  launch();
  await waitFor({ any: 'FEE INCOME' }, 15000).catch(() => null);
  openLink('pulikkal://students');
  const warm = await waitFor('Search students', 8000);
  back();
  const warmHome = await waitFor({ any: 'FEE INCOME' }, 5000);
  step('18-deeplink-warm', warm && warmHome ? 'PASS' : 'FAIL', `link while running: ${warm ? 'Students opened' : 'Students NOT opened'}, Back: ${warmHome ? 'Home' : 'not Home'}`);
  await homeBackRows('staff', 'staff');
  // --- instructor ---
  await signedInFresh('instructor');
  await homeBackRows('instructor', 'instructor');
  // --- vehicle in-charge ---
  await signedInFresh('vehicle');
  await homeBackRows('vehicle', 'vehicle in-charge');
  // --- owner: Home of an opened branch -> Both branches -> toast ---
  await signedInFresh('admin');
  await tapIfPresent({ descHas: 'Open Pulikkal' });
  await tap({ descHas: 'Open Pulikkal' }).catch(() => {});
  const inBranch = await waitFor({ any: 'FEE INCOME' }, 10000);
  shot('s18-admin-branch-home');
  back();
  const overview = await waitFor('Both branches', 6000);
  shot('s18-admin-after-back');
  const chip = Boolean(find(await ui(), { descHas: 'Tap to switch branch' }));
  step('18-admin-branch', inBranch && overview && !chip ? 'PASS' : 'FAIL', `owner on Home of an opened branch, Back: ${overview ? '"Both branches"' : 'NOT "Both branches"'}, branch chip ${chip ? 'still shown' : 'gone'}; app ${appInFront() ? 'open' : 'LEFT'}`);
  await homeBackRows('admin', 'owner overview');
  // --- login screen ---
  await fresh();
  logcatClear();
  back();
  const l1 = await waitFor(EXIT_TOAST, 3000);
  const l1stay = appInFront();
  await waitGone(EXIT_TOAST, 6000);
  backTwice(600);
  await sleep(1500);
  const l2 = exited();
  step('18-login', l1 && l1stay && l2 ? 'PASS' : 'FAIL', `login screen: one Back ${l1 ? 'toast' : 'NO toast'} and ${l1stay ? 'stays' : 'LEFT'}; two Backs 0.6 s apart ${l2 ? 'close the app' : 'do not close it'}`);
  launch();
  await sleep(2000);
}

// ---- shared flows -------------------------------------------------------------------------------------
const tab = (name) => tap({ desc: name, cls: 'View' });
/** More tab, then Sign out and its confirm sheet. Ends on the sign-in screen. */
async function signOutViaMore() {
  await tab('More');
  const out = await scrollTo({ desc: 'Sign out' });
  if (!out) throw new Error('no "Sign out" on More');
  tapXY(out.cx, out.cy);
  await sleep(700);
  // the confirm sheet has its own "Sign out" button: it is the last one on screen
  const all = findAll(await ui(), { desc: 'Sign out' });
  const last = all[all.length - 1];
  tapXY(last.cx, last.cy);
  if (!(await waitFor('Sign in', 15000))) throw new Error('sign-out did not reach the sign-in screen');
}
const newOwnPassword = () => `Own-${randomBytes(6).toString('base64url')}`;

// ---- step 41: "Choose your own password" (D-121) ---------------------------------------------------------
async function step41() {
  await resetPassword(world, 'force'); // a known starting password, and the flag set again
  saveCreds(world);
  const person = world.users.force;
  await fresh();
  await typeInto('Gmail or user ID', person.email);
  await typeInto('Password', person.password);
  await hideKeyboard();
  await tap({ desc: 'Sign in', cls: 'Button' });
  const sheet = await waitFor('Choose your own password', 25000);
  shot('s41-sheet');
  const nodes = await ui();
  const covers = Boolean(sheet) && Boolean(find(nodes, 'Your password was set by the office. Choose a new one that only you know.')) && !find(nodes, 'Not now');
  step('41-shows', covers ? 'PASS' : 'FAIL', `after signing in with a starting password: sheet "Choose your own password" ${sheet ? 'shows at once' : 'does NOT show'}; alerts question ${find(nodes, 'Not now') ? 'ALSO shown' : 'not shown'}`);
  // tap outside (the dark area above the sheet) and Back
  tapXY(540, 250);
  await sleep(700);
  const afterTap = Boolean(find(await ui(), 'Choose your own password'));
  back();
  await sleep(900);
  const afterBack = Boolean(find(await ui(), 'Choose your own password')) && appInFront();
  step('41-no-dismiss', afterTap && afterBack ? 'PASS' : 'FAIL', `tap outside the sheet: ${afterTap ? 'stays' : 'GONE'}; hardware Back: ${afterBack ? 'stays, app still open' : 'sheet gone or app left'}`);
  // two that differ, a short one, then a good one
  await typeInto('New password', 'Aaaa-1234');
  await typeInto('Repeat new password', 'Bbbb-1234');
  await hideKeyboard();
  await tap('Save password');
  const mismatch = await waitFor('The two passwords are not the same.', 4000);
  await typeInto('New password', 'Ab1');
  await typeInto('Repeat new password', 'Ab1');
  await hideKeyboard();
  await tap('Save password');
  const shortMsg = await waitFor('Use at least 8 characters.', 4000);
  shot('s41-short');
  step('41-validation', mismatch && shortMsg ? 'PASS' : 'FAIL', `two different: ${mismatch ? '"The two passwords are not the same."' : 'no message'}; too short: ${shortMsg ? '"Use at least 8 characters."' : 'no message'}`);
  const own = newOwnPassword();
  await typeInto('New password', own);
  await typeInto('Repeat new password', own);
  await hideKeyboard();
  logcatClear();
  await tap('Save password');
  // What comes first: the success toast, or the one-time alerts question (a sheet, which covers the toast)?
  const first = await waitForAny(['Password saved.', 'Not now', { any: 'FEE INCOME' }], 10000);
  shot('s41-saved');
  const gone = await waitGone('Choose your own password', 6000);
  const hidden = first === 1;
  if (hidden) await notNow();
  const works = Boolean(await waitFor({ any: 'FEE INCOME' }, 8000));
  step('41-save', first >= 0 && gone && works ? 'PASS' : 'FAIL', `good password twice, "Save password": sheet ${gone ? 'gone' : 'still there'}, Home ${works ? 'works' : 'not shown'}; toast "Password saved.": ${first === 0 ? 'seen' : hidden ? 'NOT visible, the alerts question sheet opened over it at once' : 'not seen'}`);
  world.users.force.password = own;
  saveCreds(world);
  // sign out, sign in with the new password: no sheet
  await signOutViaMore();
  await typeInto('Gmail or user ID', person.email);
  await typeInto('Password', own);
  await hideKeyboard();
  await tap({ desc: 'Sign in', cls: 'Button' });
  const landed = await waitForAny([{ any: 'FEE INCOME' }, 'Not now', 'Choose your own password'], 25000);
  step('41-new-signin', landed === 0 || landed === 1 ? 'PASS' : 'FAIL', `signed out, signed in with the new password: ${['Home, no sheet', 'Home (alerts question), no password sheet', 'the password sheet AGAIN'][landed] ?? 'nothing recognisable'}`);
  // a second starting-password person presses "Sign out" on the sheet
  if (landed === 1) await notNow();
  await signOutViaMore();
  const two = await addUser(world, 'force2');
  saveCreds(world);
  await typeInto('Gmail or user ID', two.email);
  await typeInto('Password', two.password);
  await hideKeyboard();
  await tap({ desc: 'Sign in', cls: 'Button' });
  await waitFor('Choose your own password', 25000);
  await tap('Sign out');
  const atLogin = await waitFor('Sign in with Google', 15000);
  step('41-sheet-signout', atLogin ? 'PASS' : 'FAIL', `"Sign out" on the sheet: ${atLogin ? 'back on the sign-in screen' : 'did not reach the sign-in screen'}`);
  // a third person is signed in; the owner resets their password on the web
  const three = await addUser(world, 'third');
  saveCreds(world);
  await typeInto('Gmail or user ID', three.email);
  await typeInto('Password', three.password);
  await hideKeyboard();
  await tap({ desc: 'Sign in', cls: 'Button' });
  await waitFor('Choose your own password', 25000);
  const mine = newOwnPassword();
  await typeInto('New password', mine);
  await typeInto('Repeat new password', mine);
  await hideKeyboard();
  await tap('Save password');
  const toastSeen = await waitFor('Password saved.', 8000);
  shot('s41-third-saved');
  await waitGone('Choose your own password', 6000);
  step('41-toast', toastSeen ? 'PASS' : 'FAIL', `second sign-in on the phone (alerts question already answered), saved a password: toast ${toastSeen ? '"Password saved." seen' : 'NOT seen'}`);
  const startPw = await resetPassword(world, 'third');
  saveCreds(world);
  // the person goes on using the app: open another tab, which makes a request
  await tab('Students');
  const kickedOut = await waitFor('Sign in with Google', 15000);
  const said = Boolean(find(await ui(), { any: 'Please sign in again' }));
  shot('s41-third-kicked');
  step('41-reset-while-signed-in', kickedOut ? 'PASS' : 'FAIL', `owner reset the password on the web, the person opened Students: ${kickedOut ? 'sent to the sign-in screen' : 'still inside the app'}; text "Please sign in again" ${said ? 'shown' : 'NOT shown'}`);
  if (kickedOut) {
    await typeInto('Gmail or user ID', three.email);
    await typeInto('Password', startPw);
    await hideKeyboard();
    await tap({ desc: 'Sign in', cls: 'Button' });
    const again = await waitFor('Choose your own password', 25000);
    step('41-reset-sheet-again', again ? 'PASS' : 'FAIL', `signing in with the new starting password: sheet ${again ? 'shows' : 'does NOT show'}`);
  }
}

// ---- step 41, small phone: the sheet at 360 x 640 dp and 130 % text, and the owner's More area -----------------
/** Makes the emulator a 360 x 640 dp phone (720 x 1280 px at 320 dpi); undo() puts it back. */
const smallPhone = () => {
  wmSize('720x1280');
  wmDensity('320');
  fontScale('1.3');
};
const bigPhone = () => {
  wmSize();
  wmDensity();
  fontScale('1.0');
};
async function step41b() {
  await resetPassword(world, 'force');
  saveCreds(world);
  const person = world.users.force;
  smallPhone();
  try {
    await fresh();
    const t1 = await typeInto('Gmail or user ID', person.email);
    shot('s41b-small-login-email');
    await hideKeyboard();
    const t2 = await typeInto('Password', person.password);
    shot('s41b-small-login-password');
    await hideKeyboard();
    step('login-small-keyboard', !t1.hidden && !t2.hidden ? 'PASS' : 'FAIL', `sign-in screen at 360 x 640 dp, 130 % text: the keyboard ${t1.hidden ? 'HIDES the "Gmail or user ID" field' : 'leaves "Gmail or user ID" visible'}; ${t2.hidden ? 'HIDES the "Password" field' : 'leaves "Password" visible'}`);
    await tap({ desc: 'Sign in', cls: 'Button' });
    await waitFor('Choose your own password', 25000);
    shot('s41b-small-sheet');
    // focus each field: is the field, and the "Save password" button, above the keyboard?
    const rows = [];
    for (const label of ['New password', 'Repeat new password']) {
      const f = await fieldByLabel(label);
      tapXY(f.cx, f.cy);
      await sleep(900);
      const nodes = await ui();
      const top = imeTop();
      const field = findAll(nodes, { cls: 'EditText' }).find((n) => n.focused || n.desc === label);
      const save = find(nodes, { desc: 'Save password', cls: 'Button' });
      shot(`s41b-small-${label.split(' ')[0].toLowerCase()}`);
      rows.push({ label, top, fieldBottom: field?.y2 ?? null, fieldTop: field?.y1 ?? null, saveBottom: save?.y2 ?? null, saveTop: save?.y1 ?? null });
    }
    const fieldsOk = rows.every((r) => r.top !== null && r.fieldBottom !== null && r.fieldBottom <= r.top);
    const saveOk = rows.every((r) => r.top !== null && r.saveBottom !== null && r.saveBottom <= r.top);
    step('41-small-fields', fieldsOk ? 'PASS' : 'FAIL', `360 x 640 dp at 130 % text, keyboard open: ${rows.map((r) => (r.fieldBottom === null ? `${r.label}: field NOT visible (keyboard top ${r.top})` : `${r.label}: field ${r.fieldTop}-${r.fieldBottom}, keyboard top ${r.top}`)).join('; ')}`);
    step('41-small-save-button', saveOk ? 'PASS' : 'FAIL', `"Save password" ${rows.map((r) => (r.saveBottom === null ? 'not on screen' : `ends at ${r.saveBottom} (keyboard top ${r.top})`)).join('; ')}`);
  } finally {
    bigPhone();
  }
}

async function step41owner() {
  await signedInFresh('admin');
  shot('s41o-overview');
  const found = {};
  for (const name of ['Password', 'User ID', 'Notifications', 'Check for update', 'Sign out']) {
    const n = await scrollTo({ any: name }, 10);
    found[name] = Boolean(n);
  }
  const version = Boolean(find(await ui(), { textHas: 'Version ' }));
  shot('s41o-more-area');
  const missing = Object.entries(found).filter(([, v]) => !v).map(([k]) => k);
  step('41-owner-more', missing.length === 0 && version ? 'PASS' : 'FAIL', `owner overview, scrolled down: ${Object.keys(found).join(', ')}, version card: ${missing.length === 0 && version ? 'all present' : `missing: ${[...missing, ...(version ? [] : ['Version card'])].join(', ')}`}`);
}

// ---- step 39: alerts (D-119) ----------------------------------------------------------------------------
/** Notifications this app has posted, read from the phone: [{ title, text, channel }]. */
function postedNotifications() {
  let out = '';
  try {
    out = adb(['shell', 'dumpsys notification --noredact']);
  } catch {
    return []; // the phone was busy; the caller asks again in a few seconds
  }
  const records = out.split(/\n\s*NotificationRecord\(/).slice(1).filter((r) => r.includes(`pkg=${PKG}`));
  return records.map((r) => ({
    title: /android\.title=([^\n]*?)(?: \(java|\n|$)/.exec(r)?.[1] ?? '',
    text: /android\.text=([^\n]*?)(?: \(java|\n|$)/.exec(r)?.[1] ?? '',
    channel: /channel=([A-Za-z_]+)/.exec(r)?.[1] ?? '',
  }));
}
/** Marks the temporary student as test failed or passed through the server, as a second user would. */
async function stageEvent(stage) {
  const t = world.users.admin.token;
  const id = world.student.id;
  await call(t, 'PATCH', `/api/students/${id}`, { body: { licence_app_no: 'ZZAND0001' }, write: true });
  const r = await call(t, 'PATCH', `/api/students/${id}`, { body: { stage }, write: true });
  return r.status;
}
/** Waits up to ms for a posted notification whose title matches; returns it or null. */
async function waitNotification(title, ms) {
  const until = Date.now() + ms;
  do {
    const hit = postedNotifications().find((n) => n.title.includes(title));
    if (hit) return hit;
    await sleep(4000);
  } while (Date.now() < until);
  return null;
}
const clearNotifications = () => sh(`cmd notification cancel_all 2>/dev/null; service call notification 1 >/dev/null 2>&1; true`);
async function tapNotificationAndExpect(title, expectText) {
  sh('cmd statusbar expand-notifications');
  await sleep(1200);
  const n = await waitFor({ textHas: title }, 6000);
  shot(`s39-shade-${title.replace(/\W+/g, '-')}`);
  if (!n) return { opened: false, why: 'the notification is not in the shade' };
  tapXY(n.cx, n.cy);
  const ok = await waitFor(expectText, 12000);
  return { opened: Boolean(ok), why: ok ? '' : 'the expected screen did not open' };
}

async function step39() {
  await fresh();
  await signInAs('staff');
  // the question
  const askTitle = await waitFor('Get alerts about tests, payments and problems?', 8000);
  const askBody = Boolean(find(await ui(), 'You can turn each kind off in Android settings.'));
  shot('s39-question');
  step('39-question', askTitle && askBody ? 'PASS' : 'FAIL', `first sign-in on the phone: the question ${askTitle ? '"Get alerts about tests, payments and problems?"' : 'NOT shown'}; text ${askBody ? '"You can turn each kind off in Android settings."' : 'wrong or missing'}; buttons ${find(await ui(), 'Turn on') && find(await ui(), 'Not now') ? '"Turn on" and "Not now"' : 'missing'}`);

  // a failure: no network when "Turn on" is pressed -> the error must show INSIDE the sheet
  airplane(true);
  await sleep(2500);
  await tap('Turn on');
  const allow = await waitFor('Allow', 8000);
  if (allow) tapXY(allow.cx, allow.cy);
  const failure = await waitFor({ any: 'Could not turn alerts on' }, 20000);
  shot('s39-failure-in-sheet');
  const nodesF = await ui();
  const inSheet = Boolean(failure) && Boolean(find(nodesF, 'OK')) && !find(nodesF, 'Turn on');
  step('39-failure-in-sheet', inSheet ? 'PASS' : 'FAIL', `"Turn on" with the network off: ${failure ? `text "${failure.text || failure.desc}" is shown` : 'NO error text is shown'}; the sheet ${find(nodesF, 'OK') ? 'has an "OK" button' : 'has no OK button'}; visible texts: ${visibleText(nodesF).slice(0, 8).join(' | ')}`);
  airplane(false);
  await sleep(4000);
  if (await has('OK')) await tap('OK');
  await sleep(800);
  forceStop();
  launch();
  await waitFor({ any: 'FEE INCOME' }, 20000).catch(() => null);
  const again = Boolean(find(await ui(), 'Get alerts about tests, payments and problems?'));
  step('39-not-asked-again', !again ? 'PASS' : 'FAIL', `after the failure, closing and reopening the app: the question ${again ? 'IS ASKED AGAIN' : 'is not asked again'}`);

  // More -> Notifications
  await tab('More');
  const row = await scrollTo({ descHas: 'Notifications' }, 6);
  const label0 = row?.desc ?? 'no row';
  shot('s39-more-off');
  step('39-more-row-off', row && /Off/.test(label0) ? 'PASS' : 'FAIL', `More: the row reads "${label0}"`);
  if (row) {
    tapXY(row.cx, row.cy);
    await sleep(5000);
    const row2 = await scrollTo({ descHas: 'Notifications' }, 3);
    shot('s39-more-after-turnon');
    step('39-more-turn-on', row2 && /On/.test(row2.desc) ? 'PASS' : 'FAIL', `tap on the Off row (permission already given, network back): the row now reads "${row2?.desc ?? 'no row'}"`);
    const tokenRow = central(`select count(*) as n from push_tokens pt join users u on u.id = pt.user_id where u.email = '${world.users.staff.email}'`)[0]?.n;
    step('39-token-on-server', tokenRow >= 1 ? 'PASS' : 'FAIL', `push token rows of the staff user on the test server: ${tokenRow}`);
    // a tap while On opens the Android settings of the app
    const row3 = await scrollTo({ descHas: 'Notifications' }, 3);
    tapXY(row3.cx, row3.cy);
    await sleep(2500);
    // Android opens the app's page ("App info"); the four kinds are under Notifications > Show unused categories
    const onAppInfo = focus().includes('settings') || (await has('Force stop'));
    shot('s39-android-settings');
    await tapIfPresent({ any: 'Notifications' });
    await sleep(1500);
    await tapIfPresent('Show unused categories');
    await sleep(1200);
    const settingsText = visibleText(await ui()).join(' | ');
    shot('s39-android-categories');
    const channels = ['Students', 'Money', 'System', 'Daily summary'].filter((c) => settingsText.includes(c));
    step('39-android-settings', onAppInfo && channels.length === 4 ? 'PASS' : 'FAIL', `tap on the On row: the app's Android settings ${onAppInfo ? 'opened' : 'did NOT open'}; categories listed: ${channels.join(', ') || 'none'}`);
    back();
    await sleep(1000);
    back();
    await sleep(1500);
    if (!appInFront()) launch();
  }

  await step39push();
}

/** Real pushes in three states of the app, with the staff user already signed in and Notifications On. The server scan runs every 5 minutes. */
async function step39push() {
  for (const round of [
    { name: 'open', stage: 'test_failed', title: 'Test failed', prepare: async () => { await tab('More'); } },
    { name: 'background', stage: 'test_passed', title: 'Test passed', prepare: async () => { home(); await sleep(1500); } },
    { name: 'closed', stage: 'test_failed', title: 'Test failed', prepare: async () => { home(); await sleep(1000); sh(`am kill ${PKG}`); await sleep(1500); } },
  ]) {
    clearNotifications();
    await round.prepare();
    const code = await stageEvent(round.stage);
    note(`push round "${round.name}": the stage event answered ${code}; waiting for the scan (up to 6 minutes)`);
    const got = await waitNotification(round.title, 6 * 60 * 1000);
    shot(`s39-arrived-${round.name}`);
    if (!got) {
      step(`39-push-${round.name}`, 'FAIL', `no "${round.title}" notification within 6 minutes with the app ${round.name}; server stage event answered ${code}`);
      continue;
    }
    const exact = got.text === '1 student. Open the app.';
    const tapped = await tapNotificationAndExpect(round.title, 'Search students');
    shot(`s39-tapped-${round.name}`);
    step(`39-push-${round.name}`, exact && tapped.opened ? 'PASS' : 'FAIL', `app ${round.name}: notification "${got.title}" / "${got.text}" on channel ${got.channel} arrived; text ${exact ? 'exact' : 'DIFFERS from "1 student. Open the app."'}; tap ${tapped.opened ? 'opened the Students tab' : `did not open Students (${tapped.why})`}`);
  }
}

// ---- step 40: archive, restore, delete (D-120) ---------------------------------------------------------
async function openStudent(name) {
  await tab('Students');
  await typeInto('Search students', name);
  await hideKeyboard();
  const row = await waitFor({ descHas: name }, 10000);
  if (!row) throw new Error(`no student row "${name}"`);
  tapXY(row.cx, row.cy);
  await waitFor({ any: 'Payment' }, 10000);
}
async function openPastStudent(name) {
  await tab('More');
  await tap({ desc: 'Past students', cls: 'Button' });
  const row = await waitFor({ descHas: name }, 10000);
  if (!row) throw new Error(`no past student row "${name}"`);
  tapXY(row.cx, row.cy);
  await waitFor({ any: 'Licence number' }, 10000);
}
/** The "More" button of a profile, scrolled to and pressed; the sheet's own list is then ready. */
async function openMoreSheet() {
  const b = await scrollTo({ desc: 'More', cls: 'Button' }, 8);
  if (!b) throw new Error('no More button on the profile');
  tapXY(b.cx, b.cy);
  await waitFor({ desc: 'Close sheet' }, 5000);
}
async function sheetButton(label) {
  const b = await scrollTo({ desc: label, cls: 'Button' }, 6);
  if (!b) throw new Error(`no "${label}" in the sheet`);
  tapXY(b.cx, b.cy);
}
const sheetButtons = async () => findAll(await ui(), { cls: 'Button' }).map((n) => n.desc).filter(Boolean);

async function step40() {
  await signedInFresh('staff');
  const del = await addStudent(world, 'ZZ And Delete');
  // --- archive and restore, at the normal size ---
  await openStudent('ZZ And Delete');
  await openMoreSheet();
  const list0 = await sheetButtons();
  const endsOk = list0.includes('Archive') && list0.includes('Delete student') && list0.indexOf('Archive') < list0.indexOf('Delete student');
  step('40-more-list', endsOk ? 'PASS' : 'FAIL', `More of an active student: ${list0.filter((x) => x !== 'Close sheet' && x !== 'Close').join(', ')}`);
  await sheetButton('Archive');
  await typeInto('Reason', 'ZZ walk archive test');
  await hideKeyboard();
  await tap({ desc: 'Archive', cls: 'Button' });
  const archived = await waitFor('Archived.', 5000);
  shot('s40-archived');
  await swipe(540, 700, 540, 2000, 300);
  await sleep(600);
  const banner = Boolean(find(await ui(), 'Archived'));
  const nodes1 = await ui();
  const enabledButtons = findAll(nodes1, { cls: 'Button' }).filter((n) => n.enabled && ['Take payment', 'Send reminder', '+1 class', 'Add extra classes', 'Add application number'].includes(n.desc)).map((n) => n.desc);
  step('40-archive', archived && banner ? 'PASS' : 'FAIL', `Archive with a reason: toast ${archived ? '"Archived."' : 'NOT seen'}, banner "Archived" ${banner ? 'shown' : 'NOT shown'}`);
  const disabledOnly = findAll(nodes1, { cls: 'Button' }).filter((n) => ['Take payment', 'Send reminder', '+1 class', 'Add extra classes', 'Add application number'].includes(n.desc)).map((n) => `${n.desc}${n.enabled ? ' (enabled)' : ' (disabled)'}`);
  step('40-archived-cards', disabledOnly.length === 0 ? 'PASS' : 'FAIL', `archived student: docs/10 says the cards keep no buttons; the screen still draws: ${disabledOnly.join(', ') || 'none'}; enabled among them: ${enabledButtons.join(', ') || 'none'}`);
  await openMoreSheet();
  const list1 = (await sheetButtons()).filter((x) => x !== 'Close sheet' && x !== 'Close');
  step('40-archived-more', list1.join('|') === 'Restore|Delete student' ? 'PASS' : 'FAIL', `More of an archived student: ${list1.join(', ')}`);
  await sheetButton('Restore');
  const restored = await waitFor('Restored.', 5000);
  await sleep(2500);
  const nodes2 = await ui();
  const buttonsBack = findAll(nodes2, { cls: 'Button' }).some((n) => n.desc === 'Take payment' && n.enabled) || Boolean(await scrollTo({ desc: 'Take payment', cls: 'Button' }, 3));
  step('40-restore', restored && buttonsBack ? 'PASS' : 'FAIL', `Restore: toast ${restored ? '"Restored."' : 'NOT seen'}, buttons back: ${buttonsBack}`);
  // --- delete: the button waits for a full reason and the right code ---
  await openMoreSheet();
  await sheetButton('Delete student');
  const title = await waitFor(`Delete ZZ And Delete?`, 5000);
  const delButton = () => find(awaitedNodes, { desc: 'Delete student', cls: 'Button' });
  let awaitedNodes = await ui();
  const startDisabled = delButton() && !delButton().enabled;
  await typeInto('Reason', 'abc');
  await typeInto(`Type ${del.code} to confirm`, del.code);
  awaitedNodes = await ui();
  const shortReason = delButton() && !delButton().enabled;
  await typeInto('Reason', 'ZZ walk delete reason');
  await typeInto(`Type ${del.code} to confirm`, 'PLK-99999');
  awaitedNodes = await ui();
  const wrongCode = delButton() && !delButton().enabled;
  await typeInto(`Type ${del.code} to confirm`, del.code.toLowerCase());
  awaitedNodes = await ui();
  const ready = delButton()?.enabled === true;
  shot('s40-delete-ready');
  step('40-delete-guard', title && startDisabled && shortReason && wrongCode && ready ? 'PASS' : 'FAIL', `sheet "Delete ZZ And Delete?": button disabled at the start ${startDisabled}, with a 3-letter reason ${shortReason}, with a wrong code ${wrongCode}; enabled with reason and the right code (typed in small letters) ${ready}`);
  await hideKeyboard();
  await tap({ desc: 'Delete student', cls: 'Button' });
  const deleted = await waitFor(`Deleted ZZ And Delete.`, 8000);
  const onList = Boolean(await waitFor('Search students', 5000));
  const gone = !find(await ui(), { descHas: 'ZZ And Delete' });
  back();
  await sleep(1200);
  const notProfile = !find(await ui(), { any: 'Licence' }) && Boolean(find(await ui(), { any: 'FEE INCOME' }));
  step('40-delete', deleted && onList && gone && notProfile ? 'PASS' : 'FAIL', `delete: toast ${deleted ? '"Deleted ZZ And Delete."' : 'NOT seen'}, Students list ${onList ? 'shown' : 'not shown'} without the student ${gone}; Back then goes to ${notProfile ? 'Home, not to the deleted profile' : 'something else'}`);

  // --- a past student, on a 360 x 640 dp phone at 130 % text, one tap on Delete with the keyboard up ---
  const past = world.extraStudents?.past ?? null;
  const pastStudent = past ?? (await addStudent(world, 'ZZ And Past', { phone: '9000000024', extra: { licence_app_no: 'ZZAND0002' } }));
  if (!past) {
    await call(world.users.admin.token, 'PATCH', `/api/students/${pastStudent.id}`, { body: { stage: 'licence_issued', licence_no: 'ZZ-AND-LIC-1', licence_issued_on: new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10) }, write: true });
  }
  smallPhone();
  try {
    await sleep(2500);
    await openPastStudent('ZZ And Past');
    await openMoreSheet();
    await sheetButton('Delete student');
    await waitFor('Delete ZZ And Past?', 5000);
    await typeInto('Reason', 'ZZ walk delete past');
    await typeInto(`Type ${pastStudent.code} to confirm`, pastStudent.code);
    shot('s40-small-before-tap');
    const kbUp = imeTop() !== null;
    const btn = find(await ui(), { desc: 'Delete student', cls: 'Button' });
    const above = btn && imeTop() !== null ? btn.y2 <= imeTop() : null;
    // ONE tap, with the keyboard still open
    await tap({ desc: 'Delete student', cls: 'Button' });
    const toastNow = await waitFor('Deleted ZZ And Past.', 6000);
    shot('s40-small-after-tap');
    let secondTapNeeded = false;
    if (!toastNow) {
      secondTapNeeded = true;
      await hideKeyboard();
      if (await has({ desc: 'Delete student', cls: 'Button' })) await tap({ desc: 'Delete student', cls: 'Button' });
      await waitFor('Deleted ZZ And Past.', 6000);
    }
    const onPast = Boolean(await waitFor('Past students', 6000)) && Boolean(find(await ui(), { any: 'Filters' }));
    step('40-small-delete', toastNow && onPast ? 'PASS' : 'FAIL', `360 x 640 dp at 130 % text, past student, keyboard ${kbUp ? 'up' : 'not up'}, button ${above === null ? 'position unknown' : above ? 'above the keyboard' : 'under the keyboard'}: one tap on "Delete student" ${toastNow ? 'deleted it' : 'did NOT delete it'}${secondTapNeeded ? ' (a second tap was needed)' : ''}; ends on ${onPast ? 'Past students' : 'another screen'}`);
  } finally {
    bigPhone();
  }
  // --- an instructor: More has no Archive and no Delete ---
  await sleep(2500);
  await signedInFreshInstructorStudentMore();
}

async function signedInFreshInstructorStudentMore() {
  await signedInFresh('instructor');
  const row = await waitFor({ descHas: 'ZZ And Walk' }, 15000);
  if (!row) {
    step('40-instructor', 'FAIL', 'the instructor does not see the temporary student that was given to them');
    return;
  }
  tapXY(row.cx, row.cy);
  await waitFor({ any: 'Classes' }, 10000);
  const hasMore = await scrollTo({ desc: 'More', cls: 'Button' }, 8);
  let list = [];
  if (hasMore) {
    tapXY(hasMore.cx, hasMore.cy);
    await sleep(1200);
    list = (await sheetButtons()).filter((x) => x !== 'Close sheet' && x !== 'Close');
  }
  shot('s40-instructor-more');
  step('40-instructor', !list.includes('Archive') && !list.includes('Delete student') ? 'PASS' : 'FAIL', `instructor, More of a student: ${list.join(', ') || '(no More button)'}`);
}

// ---- main --------------------------------------------------------------------------------------------
const STEPS = { 18: step18, 41: step41, '41b': step41b, '41o': step41owner, 39: step39, '39p': step39push, 40: step40 };
let own = false;
try {
  if (flag('cleanup')) {
    console.log('cleanup:', await cleanup());
  } else {
    console.log(`Server: ${BASE}\nPhone build: ${JSON.stringify(version())}\n`);
    world = loadCreds();
    if (!world) {
      own = true;
      world = await provision();
      saveCreds(world);
    }
    for (const [id, fn] of Object.entries(STEPS)) {
      if (!shouldRun(id)) continue;
      try {
        await fn();
      } catch (err) {
        check(`step ${id} ran to its end`, false, String(err?.stack ?? err).slice(0, 400));
        try {
          shot(`failure-step-${id}`);
        } catch {
          /* no picture */
        }
      }
    }
  }
} finally {
  if (!flag('cleanup') && (own || flag('final')) && !flag('keep')) {
    try {
      console.log('cleanup:', await cleanup());
    } catch (err) {
      console.log(`cleanup FAILED: ${String(err.message).slice(0, 200)}; run: node e2e/android/world.mjs down`);
    }
  }
  finish();
}
