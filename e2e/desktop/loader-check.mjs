// Checks the loader page of the Windows app (apps/desktop/loader/index.html, docs/11 section 4) in a
// plain browser, against a small local server. It needs no installed app and no network.
//   node e2e/desktop/loader-check.mjs
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('@playwright/test');
const LOADER = pathToFileURL(path.join(ROOT, 'apps/desktop/loader/index.html')).href;

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `   <- ${detail}`}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let healthCalls = 0;
const server = http.createServer((req, res) => {
  if (req.url === '/api/health') healthCalls += 1;
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(req.url === '/' ? '<title>site</title>the site' : '{"ok":true}');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const status = (page) => page.locator('#status').textContent();
const shown = (page) => page.locator('#status').evaluate((el) => Number(getComputedStyle(el).opacity) > 0.5);

// Edge is the engine of the app's own window (WebView2) and is on every Windows PC.
const browser = await chromium.launch({ channel: 'msedge' });
try {
  // 1. The server is asked at once, beside the update check (D-130), and the page waits for the shell.
  let page = await browser.newPage();
  await page.goto(`${LOADER}?app=${encodeURIComponent(origin)}`);
  await sleep(600);
  check('the server is asked while the update check still runs', healthCalls === 1, `health calls: ${healthCalls}`);
  check('the page still says "Checking for updates…"', (await status(page)) === 'Checking for updates…', await status(page));
  check('the site is not opened before the shell reports', page.url().startsWith('file:'), page.url());
  check('a normal start shows the logo only: the words are not visible in the first seconds (D-135)', !(await shown(page)));

  // 2. "No update" (phase 2) opens the site with the answer already there: no second ask.
  await page.evaluate(() => window.__pulikkalUpdatePhase(2));
  await page.waitForURL(`${origin}/`, { timeout: 5000 }).catch(() => {});
  check('phase 2 opens the site', page.url() === `${origin}/`, page.url());
  check('the first answer is used, the server is not asked twice', healthCalls === 1, `health calls: ${healthCalls}`);
  await page.close();

  // 3. During an install the site is never opened.
  page = await browser.newPage();
  await page.goto(`${LOADER}?app=${encodeURIComponent(origin)}`);
  await page.evaluate(() => window.__pulikkalUpdatePhase(1));
  await sleep(800);
  check('phase 1 says "Installing update…"', (await status(page)) === 'Installing update…', await status(page));
  check('the site is not opened during an install', page.url().startsWith('file:'), page.url());
  check('"Installing update…" is visible at once', await shown(page));
  await page.close();

  // 4. No server: "No internet connection" with Retry, and Retry asks again.
  page = await browser.newPage();
  await page.goto(`${LOADER}?app=${encodeURIComponent('http://127.0.0.1:1')}`);
  await page.evaluate(() => window.__pulikkalUpdatePhase(2));
  await page.getByRole('button', { name: 'Retry' }).waitFor({ timeout: 8000 }).catch(() => {});
  check('no server: "No internet connection"', (await status(page)) === 'No internet connection', await status(page));
  check('no server: Retry is shown', await page.getByRole('button', { name: 'Retry' }).isVisible());
  check('"No internet connection" is visible at once', await shown(page));
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByRole('button', { name: 'Retry' }).waitFor({ timeout: 8000 }).catch(() => {});
  check('Retry asks again and stays on the loader', page.url().startsWith('file:') && (await status(page)) === 'No internet connection', await status(page));
  await page.close();
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${failed === 0 ? 'All passed' : `${failed} failed`}.`);
process.exitCode = failed === 0 ? 0 : 1;
