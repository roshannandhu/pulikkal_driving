```text
Stage:            F15
Result:           partial
Tasks:            P7-T01 [ ] · P7-T02 [ ] · P7-T03 [ ] · P7-T04 [ ] (awaiting owner phone check in Expo Go)
Built:            Expo SDK 58 Android app in mock mode with plain and animated UI kits, motion patterns, MOB-LOGIN, SecureStore session, offline monitor, role navigation (owner/staff/instructor), MOB-HOME and MOB-MORE with mock controls
Commands:         pnpm typecheck → clean (shared, mock-api, web, mobile, e2e) · pnpm lint → clean · expo export --platform android → pass (1,932 modules, 4.8 MB Hermes bundle) · shared 27/116 · mock-api 14/50 · google-signin grep → 0 · _paise math grep → 0 · Pural grep → 0
Seen in browser:  Not applicable (native Android app; no connected adb device)
Checker findings: must fix 0 (static checks) · should fix 1 (custom .ttf font files pending)
Decisions:        none (points V-3, V-15, V-17, V-18 and Reanimated hook recorded below for architect)
Not verified:     Runtime execution on a physical Android phone in Expo Go (device script steps 1, 2 and 17; font scale 100% and 130%; motion and haptics; offline banner in Expo Go)
Needs from owner: Open the app in Expo Go using the checklist below; optionally add Barlow Condensed & Inter .ttf files into apps/mobile/assets/fonts/
Look at:          pnpm --filter @pulikkal/mobile start (scan QR code in Expo Go)
```

## Commits in Stage F15

- `5643830` `P7-T01: Expo project in mock mode` (`F15-S01`)
- `38d621f` `P7-T03: Android component kit, part 1` (`F15-S02`)
- `f3333fc` `P7-T03: Android component kit, part 2, and motion patterns` (`F15-S03`)
- `89b536e` `P7-T02: Android sign-in, session and no-internet banner` (`F15-S04`)
- `aedaa4a` `P7-T04: Android navigation by role` (`F15-S05`)
- `0373ddb` `P7-T04: Android home and more screens` (`F15-S06`)

## Checks run (F15-S07)

| Check | Result |
|---|---|
| `pnpm typecheck` | Pass (`@pulikkal/shared`, `@pulikkal/mock-api`, `@pulikkal/web`, `@pulikkal/mobile`, `e2e`) |
| `pnpm lint` | Pass (0 errors, 0 warnings) |
| `EXPO_NO_TELEMETRY=1 pnpm --filter @pulikkal/mobile exec expo export --platform android` | Pass (`1932` modules → `4.8MB` Hermes bundle `entry-38eb8b0d70b9efe9407a54ad53e6955f.hbc`) |
| `git grep -n "google-signin" -- apps/mobile` | 0 hits (exit 1) |
| `git grep -nE "_paise\s*[-+*/]\|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/mobile/src apps/mobile/app` | 0 hits (exit 1) |
| `git grep -in "pural" -- apps/mobile` | 0 hits (exit 1) |
| `@pulikkal/shared` tests | 27 files, 116 passed, 0 failed |
| `@pulikkal/mock-api` tests | 14 files, 50 passed, 0 failed |

## Points for `architect`

- **`V-3` (Expo SDK version):** `expo ~58.1.4` (SDK 58), `react 19.3.0`, `react-native 0.88.2`, `expo-router ~58.1.1`. New Architecture is enabled by default in this SDK.
- **`V-15` (pnpm workspace bundling):** Both `@pulikkal/shared` and `@pulikkal/mock-api` bundled cleanly with `expo export --platform android` under pnpm's default install layout — **no `node-linker=hoisted` and no custom `metro.config.js` were needed**.
- **`V-17` (Expo Go compatibility of installed packages):** Installed via `expo install` for SDK 58: `expo-router ~58.1.1`, `react-native-safe-area-context ~5.11.1`, `react-native-screens ~4.31.0`, `expo-linking ~58.0.17`, `expo-constants ~58.0.16`, `expo-secure-store ~58.0.4`, `expo-crypto ~58.0.9`, `expo-font ~58.0.12`, `@react-native-community/datetimepicker 9.2.1`, `react-native-reanimated 4.7.1`, `react-native-worklets 0.13.3`, `react-native-svg 15.16.0`, `expo-haptics ~58.0.8`, `react-native-gesture-handler ~3.3.0`. Physical Expo Go runtime verification is still needed from the owner.
- **`V-18` (Env file loaded by Expo):** Expo CLI printed `env: load .env.development` and `env: export EXPO_PUBLIC_API_MODE`.
- **`docs/10` §14 point 4 (Reanimated reduced-motion hook):** Confirmed `react-native-reanimated@4.7.1` exports `useReducedMotion` directly from the package root. No `babel.config.js` was needed for Metro/Hermes export.
- **Should fix (`F15-S02` fonts):** `node_modules/@fontsource` ships `.woff`/`.woff2` files only (no `.ttf`). `apps/mobile/src/ui/fonts.ts` uses Android system sans / condensed fonts until Barlow Condensed and Inter `.ttf` files are placed in `apps/mobile/assets/fonts/`.

## Checker section: `responsive-checker` (static audit)

- Portrait orientation locked in `apps/mobile/app.config.ts` (`orientation: 'portrait'`).
- Every text element in `src/ui/`, `src/motion/`, `src/screens/`, and `app/` sets `maxFontSizeMultiplier={1.3}` (or `1.2` inside small `Ring` centers and header branch chip).
- Touch targets: `Button` sizes `sm=44`, `md=48`, `lg=52`, `xl=64` dp; `DateField` and `Field` `minHeight: 48` dp; interactive `Badge` chip `minHeight: 44` / `minWidth: 44` dp; tab bar `height: 64` dp with `11` dp labels and `22` dp SVG icons.
- Reduced motion: `useReduceMotion()` combines Reanimated's `useReducedMotion()` with the persisted in-app `"Reduce animations"` switch (`pm.reduceMotion` in `expo-secure-store`).
- **Not verified:** Actual visual rendering on a 360 × 640 small phone and 412 × 915 large phone at font scale 100% and 130% (no adb device was connected).

## Checker section: `code-reviewer`

- Reuses `@pulikkal/shared` (`createApiClient`, Zod schemas, `formatINR`, `formatDate`, `monthOf`, `todayIST`, `ERRORS`, `ApiError`), `@pulikkal/shared/tokens` (`colors`, `space`, `radius`, `typeScale`, `duration`, `ease`), `@pulikkal/shared/test-session`, and `@pulikkal/mock-api` without copying any shared file.
- `apps/mobile/src/api.ts` sets `X-Client: android`, reads bearer token from `expo-secure-store` only (`src/session.ts`), clears token on `401 UNAUTHENTICATED`, handles `503 SERVICE_LIMIT`, polls `EP-AUTH-06` every 10 s while offline and on foreground return, and configures mutations with `retry: 0` and `networkMode: 'always'`.
- `apps/mobile/src/lib/action-key.ts` uses `expo-crypto` `randomUUID()` and follows the `docs/05` §1 idempotency key rule (reuse only on network error; retry up to 3× on `IDEMPOTENCY_CONFLICT`). Superseded by D-084 (`docs/16`). Current rule: a key is kept for one request body until a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it, and a 5xx, a 408, a time-out, no answer or a 409 `IDEMPOTENCY_CONFLICT` keeps it, while a changed body gets a new key (D-082).
- Zero `google-signin` references anywhere in `apps/mobile`. Zero NativeWind, Moti, Skia, state library, or form library added.
- Zero raw hex colours outside `app.config.ts` (`#111318` adaptive icon background). Zero inline `_paise` arithmetic.
- Cold-start mock initialization is verified in both `bootstrapSession()` and `login.tsx` (`observedFetch`).

## Owner Expo Go checklist (not yet seen on a phone)

1. In your own terminal, run: `pnpm --filter @pulikkal/mobile start` and scan the QR code with **Expo Go** on an Android phone on the same Wi-Fi.
2. **Device script step 1 (`MOB-LOGIN`):** Verify the black login screen, round logo, disabled Google button, `"Mock data"` badge, and sample user list. Sign in as:
   - **Priya** (`staff.a@test`) → lands on `MOB-HOME` with 5 tabs (Home, Students, Payments, Money, More).
   - **Arun** (`instructor.a@test`) → lands on My students with 2 tabs (My students, More).
   - **Owner** (`owner@test`) → lands on Both branches; tap **Pulikkal** → 5 tabs with a tappable branch chip in the header returning to Both branches.
3. **Device script step 2 (`MOB-HOME`):** Confirm figures (`Fee income`, `Expenses`, `Net`, `Outstanding`), collection gauge, alerts strip, `"Test soon, balance due"`, `"Recent activity"`, and pull-to-refresh match the web dashboard on `demo` data.
4. **Device script step 17 (`MOB-MORE`):** Open **More**, toggle **Reduce animations** on, open **Component kit** (`/dev-kit`) and verify animations jump straight to final state and sheets/toasts work; toggle **Offline** on in **Mock controls** and confirm the red `"No internet connection"` banner appears under the top edge; tap **Sign out** → confirm sheet → returns to `MOB-LOGIN`.
5. Set Android system font size to **130%** and check `MOB-LOGIN`, `MOB-HOME`, `MOB-MORE`, and `/dev-kit` for any clipped text.

`P7-T01` to `P7-T04` remain `[ ]` in `docs/14-build-plan.md` until you confirm the phone check above.
