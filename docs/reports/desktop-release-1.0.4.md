Stage:            D-135, one intro and no loading screen: Windows `.exe` 1.0.4, Android APK 0.2.2, website
Result:           done for the website and the Windows app (seen on this PC). The APK is built and published but was NOT run on a phone or emulator.
Tasks:            none in `docs/14` (D-135 is a decision, not a build-plan task)
Built:            - Website (on the test server, version `d284aea9`): `apps/web/index.html` draws the intro (112 px round logo alone on `#111318`) before any script; `AppStartLoader` is the same picture and its ring waits 3 s; the scripts of the other pages are fetched in the background after the first screen (`lib/preload-routes.ts`); page placeholders wait 400 ms (150 ms before).
                  - Windows 1.0.4 (GitHub Release, latest, commit `a35152c`): the loader shows the logo alone at the same place and size; "Checking for updates…" and "Opening Pulikkal Motor…" only after 3 s; "Installing update…" and "No internet connection" at once.
                  - Android 0.2.2, build 10 (pre-release `android-v0.2.2-10-staging`, test server): the cover is the logo alone, spinner and "Loading…" only after 3 s; pinch zoom works again (0.2.1 had switched the built-in zoom off). The 25-second watchdog and the error cover are unchanged.
Commands:         - `node e2e/desktop/loader-check.mjs` -> 13 passed, 0 failed
                  - `npx vitest run apps/mobile` -> 9 files, 69 tests passed; `pnpm --filter @pulikkal/mobile typecheck` clean
                  - `apps/web`: `npx vitest run src/components/ui src/components/motion` -> 45 passed; `src/lib/preload-routes.test.ts` -> 1 passed; `src/features/auth src/lib/query-persist.test.ts` -> 21 passed
                  - `node e2e/desktop/desktop-check.mjs` on 1.0.4 -> 26 passed, 0 failed
                  - The first APK build from the clean copy failed in "Configure expo-updates": the copy lacked the root `google-services.json` that the fingerprint hashes. With the file copied in, the build passed.
Verified live:    Seen on this PC (Windows 11, WebView2), test server, 2026-12-30:
                  - The installed 1.0.3 updated itself to 1.0.4 on the first start ("Installing update…", Windows listed 1.0.4 after 9.5 s).
                  - Three signed-in starts of 1.0.4, looked at every 40 ms: logo intro from 0.5 s, the home screen with its figures at 2.0, 2.6 and 2.8 s. No words, no spinner and no placeholders were on screen at any sample. The window is blank for about 0.1 s before the loader paints.
                  - The website's intro and the loader put the logo at the same pixel box (584, 344, 112 x 112 at 1280 x 800); pictures compared by eye.
                  - Page clicks in the app before the 400 ms change: a page opened 50 to 80 ms after the click; on a first visit placeholders showed from about 250 ms to about 450 ms (Students, Payments, Dues), on a second visit none. 32 page scripts had been fetched in the background.
Not verified:     - Anything on a phone: the cover, pinch zoom, the hand-over from the cover to the page. No phone and no phone emulator is on this PC.
                  - Page clicks AFTER the 400 ms change were not measured again; a load slower than 400 ms still shows placeholders.
                  - A first start after sign-in (no kept copy yet) still shows the app-start intro until `EP-AUTH-04` answers; its ring appears after 3 s.
                  - The whole test suite was not run (other work was in progress in the same folder).
Needs from owner: - Install `pulikkal-motor-v0.2.2-preview.apk` from the pre-release page over the old app and say what the start looks like.
                  - Close and reopen the Windows app once: it installs 1.0.4 by itself.
Look at:          apps/web/index.html · apps/desktop/loader/index.html · apps/mobile/App.tsx · apps/web/src/lib/preload-routes.ts · docs/16-decisions-log.md D-135
