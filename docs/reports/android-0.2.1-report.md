Stage:            Android 0.2.1 (A04 of android-0.2.1-prompt.md, D-130): start-up cover, Print crash, keyboard, faster first paint
Result:           code done and checked by tests, typecheck, lint and an Android bundle export. NOT built as an APK and NOT run on any phone or emulator.
Tasks:            P7-T31
Built:            - `apps/mobile/src/lib/start-cover.ts` (new, pure): the cover rules. `web_ready` or `onLoadEnd` takes the cover away; a 25 s watchdog (`START_WATCHDOG_MS`) turns a stalled load into the error cover "This is taking too long. Check your connection and try again." with "Try again"; a page that finishes later removes the cover by itself; a real load error stays until "Try again".
                  - `src/lib/bridge-protocol.ts`: `{ type: 'web_ready' }` is accepted (no id, no payload), as `session_state` is.
                  - `App.tsx`: cover state through `nextCover`; the watchdog effect; `web_ready` handled after the origin check; `purgeShareCache` and the first update check moved out of start-up to the first time the page is ready (before, `purgeShareCache` ran before the token read); WebView props `androidLayerType="hardware"`, `setBuiltInZoomControls={false}`, `setDisplayZoomControls={false}` (all exist in react-native-webview 14.0.1, checked in `lib/WebViewTypes.d.ts`; `cacheEnabled` and `cacheMode` are already on by default, so not set).
                  - W1: `src/lib/file-share-native.ts` `printBase64Pdf` no longer deletes the file after `printAsync` resolves (the cache purge at start and sign-out removes it).
                  - W4: the keyboard height from `keyboardDidShow` (`endCoordinates.height`) becomes the bottom space under the page (`Math.max(insets.bottom, keyboardHeight)`), removed on `keyboardDidHide`; the `keyboard_visibility` event to the web is kept.
                  - Version 0.2.1 in `app.config.ts`, `package.json` and the fallback in `App.tsx`.
Commands:         - `npx vitest run apps/mobile` -> 9 files, 69 tests passed (new: `start-cover.test.ts` 5, `file-share-native.test.ts` 1 (the file still exists when `printAsync` has resolved, with expo modules replaced by in-memory stand-ins), `web_ready` case in `bridge-protocol.test.ts`)
                  - `pnpm --filter @pulikkal/mobile typecheck` -> clean
                  - `npx eslint apps/mobile` -> clean
                  - `EXPO_PUBLIC_API_MODE=mock npx expo export --platform android` (output in the scratchpad) -> bundle written (1.8 MB Hermes)
Verified live:    Nothing. No emulator or phone was used and no APK was built.
Not verified:     - That the cover now goes away at the first screen, that the 25 s watchdog shows on a real stalled load, and how long a start takes on a phone (needs the APK).
                  - That W1 (Print) no longer crashes and that W4 (keyboard) keeps the field and "Save student" in view at 360 x 640 and 1080 x 2400. The walker checks `receipt-print` and `keyboard-small-signin` in `e2e/android/webview-walk.mjs` are the ones to run on the new build.
                  - Whether the extra bottom space equals the keyboard exactly on Android 16 (`endCoordinates.height` may include the navigation bar; if a gap shows, subtract `insets.bottom`).
                  - That `androidLayerType="hardware"` makes any difference; it is the default on most devices.
Needs from owner: - The APK is not built. One EAS preview build is needed (`eas build -p android --profile preview` for the test server), then it is published as a GitHub PRE-release only (never "latest": the Windows updater reads `releases/latest`). See `app-release-publishing` notes.
Look at:          apps/mobile/src/lib/start-cover.ts · apps/mobile/App.tsx · apps/mobile/src/lib/file-share-native.ts

## Notes

- The WebView still mounts only after the stored token has been read (a few milliseconds), because the first address differs (`/app/login` or `/`). Starting always on `/` would save that wait but adds a redirect for a signed-out person; not done.
- The website part of the same speed-up (instant splash, cached first screens) is live on the test server and is what the cover waits for through `web_ready`.
