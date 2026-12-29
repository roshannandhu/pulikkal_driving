# Android app 0.2.1: the start-up cover, Print crash and keyboard (prompt for Antigravity)

Owner's request, 2026-12-29: "the app is not even opening, it is stuck on loading". Same split as `android-fix-prompt.md`: Antigravity works in `apps/mobile` only (and the report file named below); Claude Code works in `apps/web`, `apps/api`, `packages/`, `docs/`.

**How to use this file.** Paste the grey block into Antigravity. Read the report it ends with before building anything on top of it.

**Why this exists.** The device walk of APK 0.2.0 (`docs/reports/android-device-walk-0.2.0.md`) found three defects that live in the app and not in the website, and the owner now reports a start that never ends. Measured on 2026-12-29: the website and the server were made faster the same day (D-130), but the native start-up cover has no time limit and waits for every last image and font, so a weak connection leaves it on "Loading…" for ever.

---

### A04 · APK 0.2.1

**You will see:** a start-up cover that ends by itself, Print that no longer crashes the app, and bottom sheets that stay above the keyboard.

```text
STAGE A04 · Android 0.2.1: start-up cover, Print crash, keyboard

Repository: this folder. Follow AGENTS.md and backend-prompt.md section 5 (the standing rules and the
report format). Work ONLY in apps/mobile, plus your report file docs/reports/android-0.2.1-report.md.
Do not touch apps/web, apps/api or docs (report anything you need from them). No new dependency (rule 8).
Read first: docs/16-decisions-log.md D-127, D-122, D-130; docs/10-mobile-app.md; docs/reports/android-device-walk-0.2.0.md.

1. THE START-UP COVER (apps/mobile/App.tsx, phase 'booting' | 'loading' | 'ready' | 'error')
   Today the cover ("PULIKKAL MOTOR / Loading...") is taken away only in onLoadEnd, which waits for every
   image and font of the page, and nothing ends it when a load stalls. Make both changes:
   a) The website now posts { type: 'web_ready' } (no id, no payload; fire-and-forget, the same envelope
      as 'session_state') two animation frames after its first screen is drawn. Accept it in
      src/lib/bridge-protocol.ts (parser + tests) and take the cover away on it (phase -> 'ready').
      Keep onLoadEnd as the fallback that also takes the cover away.
   b) A watchdog: if the phase is still 'loading' 25 seconds after it began (a new load, or Try again),
      show the error cover with "This is taking too long. Check your connection and try again." and the
      existing "Try again" button. If the page does finish later (web_ready or onLoadEnd arrives after the
      watchdog fired) the cover goes away by itself. Put the timing rule in a small pure function with a
      unit test (fake timers are fine).
   Do NOT hide the cover earlier than web_ready by guessing from load progress.

2. W1 · RECEIPT "PRINT" CRASHES THE APP (src/lib/file-share-native.ts, printBase64Pdf)
   The file is deleted in `finally` as soon as Print.printAsync resolves, before Android's print adapter has
   read it: FileNotFoundException, then IllegalStateException "Already resumed", app closes. Do not delete
   the file there; the cache purge at boot and at sign-out (purgeShareCache) already removes old files.
   Test: the file still exists after printAsync resolves.

3. W4 · THE KEYBOARD COVERS THE SHEET AND THE FIELD BEING TYPED
   The app is edge-to-edge on Android 16 (targetSdk 36), so softwareKeyboardLayoutMode "resize" does not
   shrink the window. You already listen to keyboardDidShow/keyboardDidHide: use the keyboard height
   (event.endCoordinates.height) as the bottom inset of the WebView container, and remove it on hide, so
   the page's visual viewport is the visible part. Check at 360 x 640 and 1080 x 2400: the sign-in
   page, Add student (WhatsApp number field and Save student), Delete student (code field), Archive,
   the forced "Choose your own password" sheet. Keep the existing 'keyboard_visibility' event to the web.

BUILD
   Version 0.2.1 in app.config.ts and package.json (autoIncrement already raises the version code).
   Run npx vitest run apps/mobile, pnpm --filter @pulikkal/mobile typecheck, npx eslint apps/mobile,
   then ONE EAS preview build. Do not publish anything and do not push: the APK is published by the owner
   as a GitHub PRE-release only (never "latest": the Windows updater reads releases/latest).

REPORT (docs/reports/android-0.2.1-report.md)
   What was changed, with file and line; the exact test numbers; the EAS build link and its version code;
   what you could and could not see on a device or emulator (say so plainly, never write "works" for
   something you did not run). The walker e2e/android/webview-walk.mjs has the checks "receipt-print" and
   "keyboard-small-signin" that failed on 0.2.0: run them if an emulator is available.
```
