// Small adb helpers for the Android device walk (docs/13 section 9) on an emulator or a phone.
// Nothing here knows a password: callers pass text to type, and it is never echoed.
//
//   ANDROID_SERIAL           adb serial, default emulator-5554
//   ADB                      path of adb.exe, default <LOCALAPPDATA>\Android\Sdk\platform-tools\adb.exe
//   PULIKKAL_ANDROID_SHOTS   folder for pictures and results.json, default <tmp>\pulikkal-android-shots
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ADB = process.env.ADB ?? path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk', 'platform-tools', 'adb.exe');
export const SERIAL = process.env.ANDROID_SERIAL ?? 'emulator-5554';
export const PKG = 'in.pulikkalmotor.erp';
export const SHOTS = process.env.PULIKKAL_ANDROID_SHOTS ?? path.join(os.tmpdir(), 'pulikkal-android-shots');
mkdirSync(SHOTS, { recursive: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- results ---------------------------------------------------------------------------------------
let passed = 0;
let failed = 0;
export const results = [];
export const check = (name, ok, detail = '') => {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `   <- ${detail}`}`);
  return ok;
};
export const note = (text) => console.log(`NOTE  ${text}`);
/** One row of the 41-step table: status is PASS, FAIL or NOT POSSIBLE. */
export function step(id, status, evidence) {
  results.push({ id, status, evidence });
  console.log(`STEP ${String(id).padEnd(4)} ${status.padEnd(12)} ${evidence}`);
}
export function finish() {
  writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify(results, null, 2));
  console.log(`\n${passed} checks passed, ${failed} failed, ${results.length} step rows. Pictures: ${SHOTS}`);
  process.exitCode = failed === 0 ? 0 : 1;
}

// ---- adb -------------------------------------------------------------------------------------------
export function adb(args, { binary = false, timeout = 60000, tries = 3 } = {}) {
  let out;
  try {
    out = execFileSync(ADB, ['-s', SERIAL, ...args], { encoding: binary ? 'buffer' : 'utf8', maxBuffer: 64 * 1024 * 1024, timeout, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    // dumpsys can answer with a non-zero status and a huge text: keep the message short, hand back the text when there is one
    if (!binary && typeof err.stdout === 'string' && err.stdout.length > 0 && /dumpsys/.test(args.join(' '))) return err.stdout.trim();
    // any command fails now and then while the emulator is busy (status 1 or 255, seen on `input`, `am force-stop`, `logcat -d`): ask again
    if (tries > 1) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
      return adb(args, { binary, timeout, tries: tries - 1 });
    }
    throw new Error(`adb ${args.join(' ').slice(0, 90)} failed (status ${err.status})`);
  }
  return binary ? out : out.trim();
}
export const sh = (cmd, opts) => adb(['shell', cmd], opts);
export const tapXY = (x, y) => sh(`input tap ${Math.round(x)} ${Math.round(y)}`);
export const key = (code) => sh(`input keyevent ${code}`);
export const back = () => key(4);
export const home = () => key(3);
export const swipe = (x1, y1, x2, y2, ms = 300) => sh(`input swipe ${x1} ${y1} ${x2} ${y2} ${ms}`);
/** Types text. Spaces become %s; the whole string is single-quoted for the phone's shell. */
export const type = (text) => sh(`input text '${String(text).replace(/'/g, `'\\''`).replace(/ /g, '%s')}'`);
export const clearField = () => {
  try {
    sh('input keycombination 113 29'); // ctrl + A
  } catch {
    sh('input keyevent 123'); // move to the end; the Delete presses below remove what is there
  }
  for (let i = 0; i < 1; i += 1) key(67); // delete
};
export const screenSize = () => {
  const m = /(\d+)x(\d+)/.exec(sh('wm size').split('\n').pop());
  return { w: Number(m[1]), h: Number(m[2]) };
};

export function shot(name) {
  const file = path.join(SHOTS, `${name}.png`);
  writeFileSync(file, adb(['exec-out', 'screencap', '-p'], { binary: true }));
  return file;
}

// ---- the screen as a list of nodes -----------------------------------------------------------------
const unxml = (s) => s.replace(/&#10;/g, '\n').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
export let lastWindows = [];
export function parseDump(xml) {
  const nodes = [];
  lastWindows = [];
  for (const m of xml.matchAll(/<(window|node)\b([^>]*?)\/?>/g)) {
    if (m[1] === 'window') {
      const t = /type="([^"]*)"/.exec(m[2])?.[1] ?? '';
      const wb = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(m[2]);
      if (wb) lastWindows.push({ type: t, y1: Number(wb[2]), y2: Number(wb[4]) });
      continue;
    }
    const a = {};
    for (const p of m[2].matchAll(/([\w-]+)="([^"]*)"/g)) a[p[1]] = unxml(p[2]);
    const b = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(a.bounds ?? '');
    if (!b) continue;
    const [x1, y1, x2, y2] = b.slice(1).map(Number);
    nodes.push({
      text: a.text ?? '', desc: a['content-desc'] ?? '', id: a['resource-id'] ?? '', cls: a.class ?? '', pkg: a.package ?? '',
      x1, y1, x2, y2, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2,
      clickable: a.clickable === 'true', enabled: a.enabled !== 'false', focused: a.focused === 'true', checked: a.checked === 'true', password: a.password === 'true',
    });
  }
  return nodes;
}
/** A fresh dump of the screen. uiautomator sometimes fails while something animates, so it retries. */
export async function ui() {
  let last = '';
  for (let i = 0; i < 6; i += 1) {
    try {
      sh('uiautomator dump --windows /sdcard/ui.xml');
      const xml = adb(['exec-out', 'cat', '/sdcard/ui.xml']);
      if (xml.includes('<hierarchy')) return parseDump(xml);
    } catch (err) {
      last = String(err.message).slice(0, 120);
    }
    await sleep(600);
  }
  throw new Error(`could not read the screen: ${last}`);
}

/** q: a string (exact text or accessibility label), or { text, desc, textHas, descHas, cls, below }. */
export function matcher(q) {
  if (typeof q === 'string') return (n) => n.text === q || n.desc === q;
  return (n) =>
    (q.text === undefined || n.text === q.text) &&
    (q.desc === undefined || n.desc === q.desc) &&
    (q.textHas === undefined || n.text.includes(q.textHas)) &&
    (q.descHas === undefined || n.desc.includes(q.descHas)) &&
    (q.any === undefined || n.text.includes(q.any) || n.desc.includes(q.any)) &&
    (q.cls === undefined || n.cls.endsWith(q.cls)) &&
    (q.below === undefined || n.y1 >= q.below);
}
export const find = (nodes, q) => nodes.find((n) => matcher(q)(n) && n.x2 > n.x1 && n.y2 > n.y1);
export const findAll = (nodes, q) => nodes.filter((n) => matcher(q)(n) && n.x2 > n.x1 && n.y2 > n.y1);
export const visibleText = (nodes) => nodes.filter((n) => n.text || n.desc).map((n) => n.text || n.desc);

export async function has(q) {
  return Boolean(find(await ui(), q));
}
export async function waitFor(q, ms = 10000) {
  const until = Date.now() + ms;
  do {
    const n = find(await ui(), q);
    if (n) return n;
    await sleep(400);
  } while (Date.now() < until);
  return null;
}
/** Waits until one of the queries matches; returns its index, or -1. */
export async function waitForAny(list, ms = 10000) {
  const until = Date.now() + ms;
  do {
    const nodes = await ui();
    const i = list.findIndex((q) => find(nodes, q));
    if (i >= 0) return i;
    await sleep(400);
  } while (Date.now() < until);
  return -1;
}
export async function waitGone(q, ms = 10000) {
  const until = Date.now() + ms;
  do {
    if (!find(await ui(), q)) return true;
    await sleep(400);
  } while (Date.now() < until);
  return false;
}
export async function tap(q, ms = 8000) {
  const n = await waitFor(q, ms);
  if (!n) throw new Error(`nothing on screen matches ${JSON.stringify(q)}`);
  tapXY(n.cx, n.cy);
  return n;
}
export async function tapIfPresent(q) {
  const n = find(await ui(), q);
  if (n) tapXY(n.cx, n.cy);
  return Boolean(n);
}

/** Finds an input by its label: an EditText whose accessibility label matches, else the first one under the label text. */
export async function fieldByLabel(label, ms = 8000) {
  const until = Date.now() + ms;
  do {
    const nodes = await ui();
    const edits = nodes.filter((n) => n.cls.endsWith('EditText'));
    const direct = edits.find((e) => e.desc === label || e.text === label); // a placeholder shows as the text
    if (direct) return direct;
    const labelNode = nodes.find((n) => n.text === label && !n.cls.endsWith('EditText'));
    if (labelNode) {
      const under = edits.filter((e) => e.y1 >= labelNode.y1).sort((a, b) => a.y1 - b.y1)[0];
      if (under) return under;
    }
    if (imeTop() !== null) {
      // a field behind the keyboard is not in the dump: close the keyboard and look again
      await hideKeyboard();
      continue;
    }
    // not on screen yet (a small phone): scroll the form down a little and look again
    const { w, h } = screenSize();
    swipe(w / 2, h * 0.7, w / 2, h * 0.4, 350);
    await sleep(500);
  } while (Date.now() < until);
  throw new Error(`no field labelled "${label}"`);
}
/**
 * Taps the field of that label (on the part of it that the keyboard does not cover), checks that it is the
 * one focused, then types. A field that sits wholly behind the keyboard is a defect the caller should note.
 */
export async function typeInto(label, value, { clear = true } = {}) {
  let hidden = false;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const f = await fieldByLabel(label);
    const top = imeTop();
    const edits = (await ui()).filter((n) => n.cls.endsWith('EditText')).sort((x, y) => x.y1 - y.y1);
    const want = edits.findIndex((n) => n.y1 === f.y1);
    const ty = top !== null && f.cy > top - 20 ? Math.round((f.y1 + Math.min(f.y2, top)) / 2) : f.cy;
    tapXY(f.cx, ty);
    await sleep(700);
    const after = (await ui()).filter((n) => n.cls.endsWith('EditText')).sort((x, y) => x.y1 - y.y1);
    // The field vanished from the dump after the tap: the keyboard covers it. Typing still goes into it.
    if (imeTop() !== null && after.length < edits.length) hidden = true;
    if (hidden || after.findIndex((n) => n.focused) === want || attempt === 3) break;
  }
  if (clear) clearField();
  if (value !== '') type(value);
  await sleep(200);
  return { hidden };
}
/** Top edge of the on-screen keyboard in the last dump, or null when none is shown. */
export const imeTop = () => lastWindows.find((w) => w.type === 'TYPE_INPUT_METHOD')?.y1 ?? null;
export const imeShown = () => /mInputShown=true/.test(sh('dumpsys input_method'));
export async function hideKeyboard() {
  if (imeShown()) {
    back();
    await sleep(500);
  }
}

/** Scrolls down (swipe up) until q is on screen. */
export async function scrollTo(q, tries = 8) {
  const { w, h } = screenSize();
  for (let i = 0; i < tries; i += 1) {
    const n = find(await ui(), q);
    if (n && n.cy < h - 110) return n;
    swipe(w / 2, h * 0.75, w / 2, h * 0.35, 350);
    await sleep(500);
  }
  return null;
}

// ---- the app and the phone --------------------------------------------------------------------------
export const launch = () => sh(`am start -n ${PKG}/.MainActivity`);
export const forceStop = () => sh(`am force-stop ${PKG}`);
export const clearData = () => sh(`pm clear ${PKG}`);
export const pid = () => sh(`pidof ${PKG}`).trim();
export const appRunning = () => /^\d+/.test(pid());
export const focus = () => (sh('dumpsys window').split('\n').find((l) => l.includes('mCurrentFocus')) ?? '').trim();
export const appInFront = () => focus().includes(PKG);
export const version = () => {
  const d = sh(`dumpsys package ${PKG}`);
  return { name: /versionName=(\S+)/.exec(d)?.[1], code: /versionCode=(\d+)/.exec(d)?.[1] };
};
export const logcatClear = () => adb(['logcat', '-c']);
export const logcat = () => adb(['logcat', '-d', '-v', 'time']);
/** Crash lines of this app since the last logcatClear (a crash looks like an exit). */
export const crashes = () =>
  logcat()
    .split('\n')
    .filter((l) => /FATAL EXCEPTION|ANR in in\.pulikkalmotor|Process: in\.pulikkalmotor/.test(l));
export const airplane = (on) => sh(`cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`);
export const fontScale = (v) => sh(`settings put system font_scale ${v}`);
export const wmSize = (s) => sh(s ? `wm size ${s}` : 'wm size reset');
export const wmDensity = (d) => sh(d ? `wm density ${d}` : 'wm density reset');
export const lock = () => key(26);
export const wake = () => {
  key(224);
  sh('wm dismiss-keyguard');
};

/** The Android date dialog is open: choose a year and a day of the month shown, then OK. */
export async function pickYearDay(year, day) {
  // the year at the top of the dialog opens the list of years
  const head = (await ui()).find((x) => /^20\d\d$/.test(x.text) && x.clickable);
  if (head) tapXY(head.cx, head.cy);
  await sleep(500);
  let n = null;
  for (let i = 0; i < 40 && !n; i += 1) {
    const nodes = await ui();
    n = find(nodes, { text: String(year) });
    if (n) break;
    const seen = nodes.filter((x) => /^(19|20)dd$/.test(x.text) && !x.clickable).map((x) => Number(x.text));
    const towardsLater = seen.length > 0 && Math.max(...seen) < year;
    // a slow, short drag so the list does not fling past the year
    if (towardsLater) swipe(540, 1500, 540, 1000, 900);
    else swipe(540, 1000, 540, 1500, 900);
    await sleep(500);
  }
  if (!n) throw new Error(`year ${year} not found in the date dialog`);
  tapXY(n.cx, n.cy);
  await sleep(700);
  const d = findAll(await ui(), { text: String(day), cls: 'View' })[0];
  if (!d) throw new Error(`day ${day} not found in the date dialog`);
  tapXY(d.cx, d.cy);
  await tap({ text: 'OK' });
  await sleep(500);
}
