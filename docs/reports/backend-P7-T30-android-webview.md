# Task Report — `P7-T30` · Android Expo WebView Shell (D-127)

- **Date:** 2026-12-29
- **Result:** `done` (all code, tests, reviews, staging deploy, and EAS `preview` APK build verified; physical-phone walk remains open for the owner under `P7-GATE`)
- **Commit:** `9c0b22f` (`P7-T30: Android Expo WebView shell for 1:1 web parity (D-127)`) — local only, not pushed to GitHub.
- **Decisions:** `D-127` (recorded in `docs/16-decisions-log.md`, reflected in `docs/02-architecture.md`, `docs/09-web-app-screens.md`, `docs/10-mobile-app.md`, `docs/14-build-plan.md`).

## Built

- **Expo React Native WebView shell (`apps/mobile`, `v0.2.0`, `versionCode 6`):**
  - Replaced the separate duplicate React Native screen set with `react-native-webview` (`14.0.1`) inside native safe-area framing (`#111318` top status bar inset, `#FFFFFF` bottom navigation bar inset, `softwareKeyboardLayoutMode: "resize"`), dropping 236 unused packages and ~25,000 lines of duplicate UI code.
  - Strict origin lock (`resolveAppOrigin`, `classifyNavigationRequest`, `isAllowedBridgeOrigin`, `enforceOriginFailsafe` with `chrome-error://` / error-phase guard, explicit WebSettings lockdown).
  - Zero tokens in injected JS: `apps/web` fetches `{ token, version, pushConfigured, updatesEnabled }` over an origin-checked `get_bootstrap` RPC; token lives only in `expo-secure-store` (native) and closure memory (web).
  - Native capabilities preserved: 1-tap Google Sign-In (`@react-native-google-signin/google-signin`), Expo/FCM push notifications (D-119) with tap-to-web-route mapping (`push-web-path.ts`), EAS OTA updates (D-118), native share sheet & Android print spooler (`file-share-native.ts`, MIME allowlist + cache purge on boot/logout), native keyboard visibility signalling, and D-122 double-Back exit toast with 1500 ms dead-bridge fallback.
- **Web app Android bridge (`apps/web` — zero visual/behavioural changes on desktop browsers or Windows `.exe`):**
  - Unified `/app/login` route supporting 1-tap native Google Sign-In and Gmail/User ID + Password (`EP-AUTH-07`, `login_slug: 'app'`, `client: 'android'`), with `?next=` role validation.
  - Lazy-loaded Android modules (`android-shell.ts`, `AndroidPushPrompt.tsx`, `AndroidProfileMenuItems.tsx`) so desktop initial JS stays under the 250 KB gzipped budget.
  - D-122 hardware Back handling (`decideAndroidWebBack`, `Sidebar` drawer overlay handler, Radix popper dismissal, forced-password blocking, Super Admin branch Home → `/admin`).
  - Android-only **Notifications** (D-119) and **App version / Check for update / Restart** (D-118) controls inside `ProfileMenu` for all 4 roles (`super_admin`, `staff`, `instructor`, `vehicle_incharge`).
  - Native share/print routing for Receipts (PDF), Reports (CSV/Excel/self-contained HTML print), Past students (Excel), Group contacts (vCard), Bulk import templates/skipped rows (CSV), and R2 bill images.
  - Zero changes to `apps/api` or `packages/shared`.

## Verification Commands & Numbers

- `pnpm lint` (`eslint .`) → **exit 0** (clean repo-wide)
- `pnpm typecheck` (`shared`, `mock-api`, `api`, `wa-gateway`, `web`, `mobile`, `e2e`) → **exit 0** (clean)
- `pnpm --filter @pulikkal/web build` + `node ops/check-web-build.mjs` → **Initial JS gzipped: 247.15 KB (limit 250.00 KB); `T-MOCK-03` and `T-OPS-10` passed**
- `pnpm --filter @pulikkal/api test` → **32/32 files, 138/138 tests passed**
- `npx vitest run apps/mobile packages ops apps/wa-gateway --maxWorkers=2` → **69/69 files, 517/517 tests passed**
- `npx vitest run apps/web --maxWorkers=2` → **80/80 files, 435/435 tests passed**
- Post-final-polish targeted Vitest (`apps/mobile` + 11 touched web suites) → **18/18 files, 152/152 tests passed**
- `pnpm e2e:mock -- e2e/flows/android-shell.spec.ts e2e/flows/back-navigation.spec.ts e2e/flows/t-e2e-32.spec.ts` → **24 passed, 6 skipped (`flows-768`/`flows-1280` for phone-only `android-shell`), 0 failed**
- `EXPO_PUBLIC_API_MODE=mock npx expo export --platform android` → **exit 0, 744 modules, 1.8 MB Hermes bundle**

## Reviewer Sign-Off

- `isolation-and-money-reviewer`: **PASS** — `must fix`: 4 (closed 4) · `should fix`: 7 (closed 7) · `nice to have`: 2 (closed 2) → **0 open**
- `code-reviewer`: **PASS** — `must fix`: 12 (closed 12) · `should fix`: 14 (closed 14) · `nice to have`: 6 (closed 6) → **0 open**

## Live Staging & EAS Preview APK

- **Staging URL:** `https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev`
  - Worker Version ID: `9a186606-20b9-4637-a7c6-b419cc02144a`
  - `GET /api/health` → `200 {"ok":true,"time":"2026-12-29T09:59:58.725Z"}`
  - `GET /app/login` → `200`, byte-for-byte match to local `apps/web/dist/index.html` (`/assets/index-BrTSNldC.js`)
  - `GET /assets/index-BrTSNldC.js` → `200` (`text/javascript`, `833,038` bytes; contains `get_bootstrap` and `AndroidPushPrompt`)
  - `GET /assets/login.page-BxSlGSiO.js` → `200` (`15,577` bytes; contains staging `GOOGLE_WEB_CLIENT_ID`)
- **EAS `preview` APK (`v0.2.0`, `versionCode 6`, SDK `58.0.0`):**
  - Build ID: `8e9e5781-49f3-42c7-a52e-80068f00be42` (commit `9c0b22f`, `GOOGLE_SERVICES_JSON` sensitive env variable present in `preview`)
  - Install / build page: `https://expo.dev/accounts/pulikkalmotors/projects/pulikkal-motor/builds/8e9e5781-49f3-42c7-a52e-80068f00be42`
  - Direct APK download: `https://expo.dev/artifacts/eas/6f_mT_8ixcEZrgNwqs0WWpB4A9kXsBAgvjXsCCz-zik.apk`

## Not Verified (Requires Physical Android Phone)

No Android device or emulator was connected via `adb` on this workstation. The owner should verify the following on a real Android phone after installing the `preview` APK:
1. Bottom navigation taskbar sits cleanly above the Android system navigation bar (gesture & 3-button modes) and hides cleanly when the keyboard opens without popping back up.
2. 1-tap native Google Sign-In (`pulikkalmotors@gmail.com`) and Gmail/User ID + Password sign-in on `/app/login`, plus persistence across cold app restart.
3. Hardware Back behaviour across dialogs/drawers, inner pages, tabs, Super Admin branch Home → `/admin`, and double-Back `"Press Back again to exit"`.
4. Android 13+ notification permission dialog, `ProfileMenu` Notifications row (On/Off/Android settings), and live push arrival + tap-to-route on staging.
5. Receipt PDF Download/Share/Print, Past students Excel share, Report CSV/Excel/Print, Group vCard share, and R2 bill photo share/view.
6. `ProfileMenu` App version (`v0.2.0`) and Check for update (D-118).
7. Branded offline screen when airplane mode is on and clean recovery on "Try again".
