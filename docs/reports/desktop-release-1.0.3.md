Stage:            Windows `.exe` 1.0.3 and the first-screen speed fix (D-130 points 5 and 6)
Result:           done. The app on this PC updated itself from 1.0.2 to 1.0.3 and passes the desktop check. The first screen of a signed-in Super Admin is faster on the server side; what is left is the internet line itself (see "Measured").
Tasks:            none in `docs/14` (D-130 is a decision, not a build-plan task); P8-T15, P8-T01 and P1-T12 stay [ ] as before (clean PC, Google sign-in)
Built:            - Release `desktop-v1.0.3` (GitHub Release, latest): `Pulikkal-Motor_1.0.3_x64-setup.exe` (3,732,217 bytes), its `.sig` and `latest.json`. Built by `.github/workflows/desktop-release.yml` in 5m24s from commit `d6e72db`.
                  - Loader page (`apps/desktop/loader/index.html`): the `EP-AUTH-06` check starts when the page opens, beside the update check, not after it (`docs/11` section 4). The site still opens only after the update check has ended, and never during an install.
                  - Server (`apps/api`, on the test server as version `44a60e5c`): `EP-ADM-07` reads the branches side by side and beside the sender list (`modules/admin/overview.service.ts`); `getBranchNowStats` and the two test lists of `EP-DASH-01` send their queries together (`modules/dashboard/queries.ts`). No answer changes.
                  - `e2e/desktop/loader-check.mjs` (new): the loader page in Edge against a small local server.
Commands:         - `node e2e/desktop/loader-check.mjs` -> 10 passed, 0 failed
                  - `cd apps/api && npx vitest run test/dashboard test/matrix` -> 5 files, 17 tests passed (in the main folder); `test/dashboard` again in the clean copy of the commit -> 10 passed
                  - `pnpm --filter @pulikkal/api typecheck`, `npx eslint` on the changed files -> clean
                  - `node e2e/desktop/update-check.mjs verify 1.0.3` -> the FIRST start after publishing did not update (2 passed, 4 failed: still 1.0.2); the next start did: "Installing update…" at 2.0 s, Windows listed 1.0.3 at 5.3 s, the app started again by itself
                  - `node e2e/desktop/desktop-check.mjs` on 1.0.3 -> 26 passed, 0 failed (user agent `PulikkalDesktop/1.0.3`)
Verified live:    Seen on this PC (Windows 11, WebView2) against the test server, 2026-12-29, with scripts that time the installed app on an empty profile folder:
                  - Measured, signed-out, click to sign-in form: 1.0.2 first-ever start 5.8 s, later starts 1.9 s; 1.0.3 first-ever start 3.7 s, later starts 2.2 to 3.7 s.
                  - Measured, signed-in Super Admin, click to the last figure of the overview: before 5.5 and 5.6 s; after 4.1 to 5.9 s over six starts. The single call `EP-ADM-07` went from 2.6 to 2.8 s down to 0.5 to 1.4 s (from Node, four calls each: 1.0 to 1.7 s before, 0.5 to 0.6 s after); `EP-DASH-01` from 0.6 to 1.8 s down to 0.47 to 0.7 s.
                  - Every file under `/assets/` came from the disk cache on a later start (2 to 23 ms each), so the cache rule of D-130 point 2 is live.
Not verified:     - Why the first start after publishing did not update. The release files were there (downloaded by hand in 1.1 s and 1.4 s) and the next start updated; a failed or late answer from GitHub within the 8-second limit is the likely cause, not proven.
                  - The session being kept across this update (the check had no prepared session this time; it was seen for 1.0.1 to 1.0.2).
                  - No unit test proves that the queries run side by side; the proof is the measured time and the unchanged answers of the existing tests.
                  - Smart Placement has not moved the Worker: every answer still says `Cf-Placement: local-...` (SIN, sometimes CDG or MRS in Europe).
                  - Everything in the "Not verified" list of `desktop-release-1.0.2.md` (Google sign-in, printing, Wi-Fi off, a clean PC).
Needs from owner: - Close the app and open it again once or twice: it installs 1.0.3 by itself ("Installing update…").
                  - The Android app is a separate build: paste `android-0.2.1-prompt.md` into Antigravity for APK 0.2.1 (the start-up cover that never ends is in the app, not on the server).
Look at:          apps/desktop/loader/index.html · apps/api/src/modules/admin/overview.service.ts · apps/api/src/modules/dashboard/queries.ts · docs/16-decisions-log.md D-130

## Notes

- **Where the remaining seconds are.** A start is a chain of requests that cannot run together: update check (GitHub), server check, the page, `EP-AUTH-04`, then the home screen's data. On this internet line each request to Cloudflare takes 0.2 to 0.7 s and varies a lot from one minute to the next, and some are answered from Europe. That, not the app, is most of what is left.
- **Next steps if it must be faster still:** (1) one fewer database wait on every staff request, by reading the branch row together with the session in `middleware/session.ts` (a change in the security path: it needs the isolation suite); (2) splitting the 834 kB start script of the website (253 kB on the wire), which only matters on the first start after each website update; (3) a fixed placement of the Worker next to the databases, if Smart Placement stays "local".
