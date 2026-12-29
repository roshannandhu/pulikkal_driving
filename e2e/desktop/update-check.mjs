// Checks that the INSTALLED Windows app updates itself (docs/11 section 10, T-OPS-16, section 12 line 16).
//
//   node e2e/desktop/update-check.mjs prepare          BEFORE the new release exists: sign a temporary user in
//   node e2e/desktop/update-check.mjs verify 1.0.2     AFTER it is published: start the old app and watch it update
//
// "prepare" must run while the newest release is still the version that is installed; the app looks for
// an update every time it starts, so a start after publishing would update it before it was signed in.
// Same safety rules as desktop-check.mjs: empty profile folder, TEST server only, temporary user removed.
import path from 'node:path';
import {
  ADMIN, BASE, SHOTS, check, closeApp, connect, fail, finish, freshProfile, installedVersion, makeAdmin, note,
  removeProfile, running, signInInApp, sleep, startApp, tidyUsers,
} from './lib.mjs';

const [phase, wanted] = process.argv.slice(2);
if (phase !== 'prepare' && !(phase === 'verify' && /^\d+\.\d+\.\d+$/.test(wanted ?? ''))) {
  throw new Error('Usage: node e2e/desktop/update-check.mjs prepare | verify <version>');
}

let session = null;
try {
  if (phase === 'prepare') {
    const was = installedVersion();
    note(`installed version before: ${was}`);
    check('the temporary Super Admin exists on the test server', await makeAdmin(), 'sign-in answered no token');
    closeApp();
    freshProfile();
    startApp();
    session = await connect();
    const { page } = session;
    await sleep(2500);
    await signInInApp(page);
    check('the person is signed in inside the app', page.url().startsWith(BASE) && !/login/.test(page.url()), page.url());
    const me = await page.evaluate(async () => (await fetch('/api/me', { credentials: 'include' })).status);
    check('the session works (the /api/me call answers 200)', me === 200, String(me));
    note(`user agent: ${await page.evaluate(() => navigator.userAgent)}`);
    await session.browser.close();
    session = null;
    closeApp();
    check('the app is closed, the profile keeps the session', running() === 0);
    console.log(`\nThe profile (${path.basename(process.env.PULIKKAL_DESKTOP_PROFILE ?? 'pulikkal-desktop-check-profile')}) is kept for "verify".`);
  } else {
    const before = installedVersion();
    note(`installed version before: ${before}`);
    check(`the installed version is older than ${wanted}`, before !== wanted, before);
    startApp();
    // The app looks for an update at start, installs it quietly and starts again by itself.
    let now = before;
    for (let i = 0; i < 90 && now === before; i += 1) {
      await sleep(2000);
      now = installedVersion();
    }
    check(`Windows lists version ${wanted} after the app updated itself`, now === wanted, `still ${now}`);
    await sleep(8000);
    const came = running() > 0;
    if (!came) {
      note('the app did not start again by itself after the update; starting it by hand');
      startApp();
    }
    check('the app started again by itself after the update', came, 'it had to be started by hand');
    session = await connect(60);
    const { page } = session;
    await sleep(3000);
    const agent = await page.evaluate(() => navigator.userAgent);
    check(`the app reports itself as ${wanted}`, agent === `PulikkalDesktop/${wanted}`, agent);
    check('the person is still signed in after the update', page.url().startsWith(BASE) && !/login/.test(page.url()), page.url());
    const me = await page.evaluate(async () => (await fetch('/api/me', { credentials: 'include' })).status);
    check('the session still works (the /api/me call answers 200)', me === 200, String(me));
    await page.screenshot({ path: path.join(SHOTS, `updated-${wanted}.png`) });
    await session.browser.close();
    session = null;
    closeApp();
    removeProfile();
    console.log(`cleanup: temporary users left = ${tidyUsers()} (${ADMIN.email})`);
  }
} catch (err) {
  fail(String(err?.stack ?? err).slice(0, 800));
} finally {
  try {
    await session?.browser?.close();
  } catch {
    /* already closed */
  }
  finish();
}
