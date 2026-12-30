// Shared helpers of the desktop checks (docs/11 section 12): the installed Windows app, driven through
// WebView2's debugging port on an empty profile folder, and a temporary Super Admin on the TEST server.
// Nothing here may point at the live server, and no secret is printed.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID, webcrypto } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const BASE = process.env.PULIKKAL_TEST_ORIGIN ?? 'https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev';
export const EXE = process.env.PULIKKAL_DESKTOP_EXE ?? path.join(process.env.LOCALAPPDATA ?? '', 'Pulikkal Motor', 'pulikkal-motor-desktop.exe');
export const PORT = 9222;
export const PROFILE = process.env.PULIKKAL_DESKTOP_PROFILE ?? path.join(os.tmpdir(), 'pulikkal-desktop-check-profile');
export const SHOTS = path.join(os.tmpdir(), 'pulikkal-desktop-check-shots');

if (!/staging/.test(BASE)) throw new Error(`Refusing to run against ${BASE}: these checks are for the test server only.`);
if (!existsSync(EXE)) throw new Error(`The app is not installed at ${EXE}`);
mkdirSync(SHOTS, { recursive: true });

const requireRoot = createRequire(path.join(ROOT, 'package.json'));
export const { chromium } = requireRoot('@playwright/test');
const wranglerJs = createRequire(path.join(ROOT, 'apps/api/package.json')).resolve('wrangler/bin/wrangler.js');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- results --------------------------------------------------------------------------------------
let passed = 0;
let failed = 0;
export const check = (name, ok, detail = '') => {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `   <- ${detail}`}`);
};
export const note = (text) => console.log(`NOTE  ${text}`);
export const fail = (text) => {
  failed += 1;
  console.log(`ERROR: ${text}`);
};
export function finish() {
  console.log(`\n${passed} passed, ${failed} failed. Pictures: ${SHOTS}`);
  process.exitCode = failed === 0 ? 0 : 1;
}

// ---- the test server (wrangler) -------------------------------------------------------------------
export function sql(database, statement) {
  // wrangler sometimes dies on Windows with a libuv assertion ("UV_HANDLE_CLOSING") before it prints anything; a retry works.
  let last;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const out = execFileSync(
        process.execPath,
        [wranglerJs, 'd1', 'execute', database, '--env', 'staging', '--remote', '--json', '--command', statement],
        { cwd: path.join(ROOT, 'apps/api'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
      return JSON.parse(out.slice(out.indexOf('[')))[0].results ?? [];
    } catch (err) {
      last = err;
    }
  }
  throw last;
}
export const central = (s) => sql('pulikkal-central-staging', s);
/**
 * The branch the temporary users and students go into. Default "branch2": it has no WhatsApp number, so a
 * temporary student's welcome or receipt can never reach a real phone. A branch with a connected number is
 * refused unless PULIKKAL_ALLOW_WHATSAPP=1 (assertNoWhatsAppSender).
 */
export const TEST_BRANCH = process.env.PULIKKAL_TEST_BRANCH ?? 'branch2';
if (!/^[a-z0-9-]{1,30}$/.test(TEST_BRANCH)) throw new Error(`Bad PULIKKAL_TEST_BRANCH ${TEST_BRANCH}`);
export const branch = (s) => sql(`pulikkal-branch-${TEST_BRANCH}-staging`, s);

/** Throws when the test branch has a WhatsApp number linked: messages to temporary students would really be sent. */
export function assertNoWhatsAppSender() {
  if (process.env.PULIKKAL_ALLOW_WHATSAPP === '1') return;
  const rows = central(
    `select s.status from branches b join wa_senders s on s.id = b.wa_sender_id where b.slug = '${TEST_BRANCH}'`,
  );
  if (rows.length > 0) {
    throw new Error(
      `The test branch "${TEST_BRANCH}" has a WhatsApp number (${rows[0].status}). Temporary students there would get real ` +
        'messages. Use PULIKKAL_TEST_BRANCH=<a branch with no number>, or set PULIKKAL_ALLOW_WHATSAPP=1 on purpose.',
    );
  }
}

async function pbkdf2Hash(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256));
  const b64 = (u8) => Buffer.from(u8).toString('base64');
  return `pbkdf2$100000$${b64(salt)}$${b64(bits)}`;
}

export const ADMIN = { email: 'zz-desk-admin@example.invalid', password: `Adm-${randomBytes(9).toString('base64url')}` };
let token = null;

export async function api(method, pathname, { body, write = false, slug = TEST_BRANCH } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(slug ? { 'x-branch': slug } : {}),
      ...(write ? { 'idempotency-key': randomUUID() } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json, code: json?.error?.code };
}

/** Removes every temporary user of these checks (their sessions and reset links first). Returns how many are left. */
export function tidyUsers() {
  const where = `select id from users where email like 'zz-desk-%'`;
  central(`delete from sessions where user_id in (${where})`);
  central(`delete from password_resets where user_id in (${where})`);
  central(`delete from users where email like 'zz-desk-%'`);
  return central(`select count(*) as n from users where email like 'zz-desk-%'`)[0]?.n;
}

/** Makes the temporary Super Admin and signs it in for api(). Returns true when the server accepted it. */
export async function makeAdmin() {
  tidyUsers();
  const hash = await pbkdf2Hash(ADMIN.password);
  central(
    `insert into users (email, name, role, branch_id, staff_id, active, created_at, password_hash, password_set_at) values ('${ADMIN.email}','Desktop Check Admin','super_admin',NULL,NULL,1,strftime('%Y-%m-%dT%H:%M:%SZ','now'),'${hash}',strftime('%Y-%m-%dT%H:%M:%SZ','now'))`,
  );
  const sign = await api('POST', '/api/auth/password', { slug: null, body: { login: ADMIN.email, password: ADMIN.password, login_slug: 'admin', client: 'android' } });
  token = sign.json?.token ?? null;
  return sign.status === 200 && Boolean(token);
}

/** Temporary students left by a run that stopped half-way go through the server's own delete (D-120). */
export async function removeTempStudents() {
  for (const old of branch(`select id, code from students where name like 'ZZ Desk Check%'`)) {
    await api('DELETE', `/api/students/${old.id}`, { body: { reason: 'Desktop check cleanup', code: old.code } });
  }
}

// ---- the app (PowerShell for process and window handling) ----------------------------------------
export const ps = (script) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' }).trim();
export const running = () => Number(ps(`@(Get-Process -Name 'pulikkal-motor-desktop' -ErrorAction SilentlyContinue).Count`));
export const otherBrowserWindows = () => Number(ps(`@(Get-Process -Name msedge,chrome,firefox -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle }).Count`));

/** The installed version, as Windows' own list of programs shows it. */
export const installedVersion = () =>
  ps(`(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -eq 'Pulikkal Motor' } | Select-Object -First 1).DisplayVersion`);

export function closeApp() {
  ps(`$p = Get-Process -Name 'pulikkal-motor-desktop' -ErrorAction SilentlyContinue; if ($p) { $p | ForEach-Object { [void]$_.CloseMainWindow() }; Start-Sleep -Seconds 4; Get-Process -Name 'pulikkal-motor-desktop' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue }; exit 0`);
}

/** Starts the installed app on the checks' profile folder, with the debugging port open. */
export function startApp() {
  const child = spawn(EXE, [], {
    detached: true,
    stdio: 'ignore',
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`, WEBVIEW2_USER_DATA_FOLDER: PROFILE },
  });
  child.unref();
}

export const freshProfile = () => {
  rmSync(PROFILE, { recursive: true, force: true });
  mkdirSync(PROFILE, { recursive: true });
};
export const removeProfile = () => rmSync(PROFILE, { recursive: true, force: true });

const WINDOW_RECT = `Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class W{[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);public struct R{public int L,T,Rt,B;}}';
$best = ''; $area = -1;
# A second copy that is still closing can have a tiny window of its own, so the biggest window is the app's.
Get-Process -Name 'pulikkal-motor-desktop' | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object {
  $r = New-Object W+R; [void][W]::GetWindowRect($_.MainWindowHandle, [ref]$r);
  $a = ($r.Rt - $r.L) * ($r.B - $r.T);
  if ($a -gt $area) { $area = $a; $best = "$($r.L),$($r.T),$($r.Rt),$($r.B)" }
};
$best`;
export const windowRect = () => ps(WINDOW_RECT);

export async function connect(seconds = 30) {
  for (let i = 0; i < (seconds * 1000) / 750; i += 1) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
      const page = browser.contexts()[0]?.pages()[0];
      if (page) return { browser, page };
      await browser.close();
    } catch {
      /* the app is still starting */
    }
    await sleep(750);
  }
  throw new Error(`The app window did not open a debugging port in ${seconds} seconds.`);
}

/** Types the temporary admin into the password form of the sign-in page that is open. */
export async function signInInApp(page) {
  const form = page.getByTestId('password-sign-in-form');
  await form.getByLabel('Gmail or user ID').fill(ADMIN.email);
  await form.getByLabel('Password').fill(ADMIN.password);
  await form.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => !u.pathname.includes('login'), { timeout: 20000 }).catch(() => {});
}
