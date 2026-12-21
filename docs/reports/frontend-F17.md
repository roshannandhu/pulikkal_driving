```text
Stage:            F17
Result:           partial (Waiting for the owner to look)
Tasks:            P7-T10 [ ] · P7-T11 [ ] · P7-T12 [ ] · P7-T13 [ ] (awaiting owner phone check in Expo Go)
Built:            MOB-MONEY (month stepper, totals, filter chips, detail sheet with bill image and cancel reason), MOB-TXN-FORM (Expense/Other income, category chips excluding Salary, petrol fields with known vehicle chips and ODOMETER_LOWER confirm, camera/gallery compression and Retry/Save-without-photo upload failure flow), MOB-STAFF (monthly overview, yearly detail, Pay sheet with Salary/Advance/Bonus and soft-rule confirm), MOB-GROUPS (unplaced link to filtered MOB-STUDENTS, batch periods, 15 s polling while creating, dry-run Send invites, Share link, Try again), MOB-SAFETY (upcoming-first list, 44 × 88 Present/Absent attendance marking sending only changed rows, Mark all present, fixed Save attendance), MOB-WA-STATUS (sender card, queue counts, segments, Malayalam body from API and status-gated actions), and MOB-ADMIN-OVERVIEW (combined & per-branch cards from EP-ADM-07, sender usage, cancelled payments, branch switch). All 18 Android screens now exist.
Commands:         pnpm typecheck → clean · pnpm lint → clean · pnpm test → 103 files, 421 passed, 0 failed · expo export --platform android → pass (1,972 modules, 5.2 MB Hermes bundle) · all static greps clean (0 hits for raw hex, _paise arithmetic, banned libs, google-signin, pural, exam, hardcoded Malayalam)
Seen in browser:  Nothing was seen: this tool cannot see a phone.
Checker findings: must fix 0 (static checks) · should fix 0
Decisions:        none
Not verified:     Runtime execution on a small (360 × 640) and large (412 × 915) Android phone in Expo Go at 100% and 130% font scale (device script steps 11 to 16; bill image bearer header docs/10 §14 point 7; system Malayalam font rendering docs/10 §14 point 3; real camera photo upload on the real API)
Needs from owner: Walk device script steps 11 to 16 on a phone in Expo Go using the checklist below
Look at:          pnpm --filter @pulikkal/mobile start (scan QR code in Expo Go)
```

## Commits in Stage F17

- `4fdea32` `P7-T10: Android money list` (`F17-S01`)
- `c1a3c4b` `P7-T10: Android expense form with photo` (`F17-S02`)
- `cf67ac5` `P7-T11: Android staff and salary` (`F17-S03`)
- `93dfa91` `P7-T12: Android groups` (`F17-S04`)
- `225b604` `P7-T12: Android Road Safety Class attendance` (`F17-S05`)
- `97e51e2` `P7-T13: Android WhatsApp status` (`F17-S06`)
- `6192c7b` `P7-T13: Android owner overview` (`F17-S07`)

## Checks run (F17-S08)

| Check | Result |
|---|---|
| `pnpm typecheck` | Pass (`@pulikkal/shared`, `@pulikkal/mock-api`, `@pulikkal/web`, `@pulikkal/mobile`, `e2e`) |
| `pnpm lint` | Pass (0 errors, 0 warnings) |
| `pnpm test` | Pass — **103 files, 421 passed, 0 failed** |
| `EXPO_NO_TELEMETRY=1 pnpm --filter @pulikkal/mobile exec expo export --platform android` | Pass (`1,972` modules → `5.2 MB` Hermes bundle) |
| `git grep -n "'/api/" -- apps/mobile/src apps/mobile/app` | 1 allowed hit: `apps/mobile/src/api.ts:16` (`SKIP_UNAUTH_PREFIXES`) |
| `git grep -n "@pulikkal/mock-api" -- apps/mobile/src apps/mobile/app` | 2 allowed hits: `src/api.ts`, `src/screens/MoreScreen.tsx` |
| `git grep -nE "#[0-9a-fA-F]{6}\b" -- apps/mobile/src apps/mobile/app` | 0 hits |
| `git grep -nE "_paise\s*[-+*/]\|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/mobile/src apps/mobile/app` | 0 hits |
| `git grep -nE "\.(skip\|only)\(" -- apps/mobile` | 0 hits |
| `git grep -nE "console\.log\|debugger" -- apps/mobile/src apps/mobile/app` | 0 hits |
| `git grep -nE "nativewind\|\bmoti\b\|@shopify/react-native-skia\|zustand\|redux\|formik" -- apps/mobile` | 0 hits |
| `git grep -n "google-signin" -- apps/mobile` | 0 hits |
| `git grep -nE "eas build\|expo login" -- apps/mobile package.json` | 0 hits |
| `git grep -in "pural" -- apps/mobile` | 0 hits |
| `git grep -inE "\bexam\b" -- apps/mobile/src apps/mobile/app` | 0 hits |
| Malayalam Unicode `[\u0D00-\u0D7F]` in `apps/mobile/app` and `apps/mobile/src` | 0 hits (all Malayalam renders from API responses only) |
| `git grep -n "SecureStore" -- apps/mobile` | `src/session.ts` (`pm.session.token`, `pm.lastBranch`) and `src/motion/reduce.tsx` (`pm.reduceMotion`, approved in `docs/10` §2) |

## Extra check: all 18 Android screens (`docs/10` §3 and §6)

All **18 of 18** `### MOB-…` screens exist at their exact documented routes. **Missing: 0.**

| # | Screen ID (`docs/10` §6) | Route file(s) (`docs/10` §3) | Status |
|---|---|---|---|
| 1 | `MOB-LOGIN` | `apps/mobile/app/login.tsx` | Present |
| 2 | `MOB-HOME` | `apps/mobile/app/(staff)/(tabs)/index.tsx` | Present |
| 3 | `MOB-ADMIN-OVERVIEW` | `apps/mobile/app/(admin)/overview.tsx` | Present |
| 4 | `MOB-MY-STUDENTS` | `apps/mobile/app/(instructor)/(tabs)/index.tsx` | Present |
| 5 | `MOB-CLASS-TAP` | `apps/mobile/app/(instructor)/students/[id].tsx`, `apps/mobile/app/(staff)/students/[id]/classes.tsx` (`src/screens/ClassTapScreen.tsx`) | Present |
| 6 | `MOB-STUDENTS` | `apps/mobile/app/(staff)/(tabs)/students.tsx` | Present |
| 7 | `MOB-STUDENT-PROFILE` | `apps/mobile/app/(staff)/students/[id]/index.tsx` | Present |
| 8 | `MOB-STUDENT-FORM` | `apps/mobile/app/(staff)/students/new.tsx`, `apps/mobile/app/(staff)/students/[id]/edit.tsx` (`src/screens/StudentFormScreen.tsx`) | Present |
| 9 | `MOB-PAYMENT-FORM` | `apps/mobile/app/(staff)/students/[id]/pay.tsx` | Present |
| 10 | `MOB-RECEIPT` | `apps/mobile/app/(staff)/payments/[id].tsx` | Present |
| 11 | `MOB-DUES` | `apps/mobile/app/(staff)/(tabs)/payments.tsx` | Present |
| 12 | `MOB-MONEY` | `apps/mobile/app/(staff)/(tabs)/money.tsx` | Present |
| 13 | `MOB-TXN-FORM` | `apps/mobile/app/(staff)/money/new.tsx` | Present |
| 14 | `MOB-STAFF` | `apps/mobile/app/(staff)/staff/index.tsx`, `apps/mobile/app/(staff)/staff/[id].tsx` | Present |
| 15 | `MOB-GROUPS` | `apps/mobile/app/(staff)/groups/index.tsx`, `apps/mobile/app/(staff)/groups/[id].tsx` | Present |
| 16 | `MOB-SAFETY` | `apps/mobile/app/(staff)/safety/index.tsx`, `apps/mobile/app/(staff)/safety/[id].tsx` | Present |
| 17 | `MOB-WA-STATUS` | `apps/mobile/app/(staff)/whatsapp.tsx` | Present |
| 18 | `MOB-MORE` | `apps/mobile/app/(staff)/(tabs)/more.tsx`, `apps/mobile/app/(instructor)/(tabs)/more.tsx` (`src/screens/MoreScreen.tsx`) | Present |

## Checker section: `responsive-checker` (static audit)

- **Touch targets (`docs/10` §11):**
  - `MOB-SAFETY` attendance `Present` and `Absent` buttons set `minHeight: 44, minWidth: 88` dp (`docs/10` §6), with invitee row `minHeight: 60` dp and `flexWrap: 'wrap'` so long student names never clip buttons on 360 dp phones. `"Save attendance"` sits in a fixed bottom footer outside the `FlatList`.
  - `MOB-MONEY` FAB is `56 × 56` dp with list bottom padding clearing it; month/year stepper chevrons are `44 × 44` dp; all filter chips and choice buttons have `minHeight: 44` dp.
  - `MOB-TXN-FORM` `"Save"` sits in a fixed footer inside `KeyboardAvoidingView`; Petrol fields render inside a card only when the Petrol category is chosen.
- **Text scaling:** Every `<Text>` and `<TextInput>` sets `maxFontSizeMultiplier={1.3}` across all new Stage F17 screens.
- **Motion & reduced motion:** `CountUpText`, `ListStagger` (first 8 rows on first load only), `PressScale`, `SuccessCheck`, and `Sheet` honour `useReduceMotion()`.
- **Not verified:** Actual phone rendering, wrapping at 130% font scale on 360 × 640 and 412 × 915, keyboard clearance on `MOB-TXN-FORM` and `MOB-STAFF` pay sheet, and Malayalam glyph rendering via Android system font (no connected phone/emulator).

## Checker section: `code-reviewer`

- **Matches `docs/10` §6 and `docs/05`:**
  - `MOB-MONEY`: month stepper, `Expenses` and `Other income` totals from `EP-TXN-01`, `All`/`Expenses`/`Income`/`Petrol` chips, bill clip icon, detail sheet with `EP-FILE-02` bill image (mock blob data URI in mock mode; bearer header on `<Image>` in live mode, noting `docs/10` §14 point 7), and `"Cancel entry"` with 5-character reason (`EP-TXN-04`).
  - `MOB-TXN-FORM`: Salary category filtered out (`BR-TXN-03`), Petrol fields normalized uppercase without spaces (`BR-TXN-02`, `litres_milli`), camera permission requested only on first `"Take photo"`, compression through `src/lib/image.ts`, upload failure sheet with `Retry` and `"Save without photo"` (nothing saved until user chooses), `ODOMETER_LOWER` confirm sheet, and idempotency key via `sendWithActionKey()` (`D-082`/`D-084`).
  - `MOB-STAFF`: month stepper + `EP-STF-08` totals + `"Add staff on the web app"` empty state; yearly detail (`EP-STF-05`) + Pay sheet (`EP-STF-07`) with `Salary`/`Advance`/`Bonus`, pending default via `formatINR(..., { showSymbol: false })` (zero inline `_paise` math), and `SALARY_EXCEEDS_PAYABLE`/`STAFF_INACTIVE` confirm sheet.
  - `MOB-GROUPS`: `"Passed, no group: N"` opens `MOB-STUDENTS` filtered `group_id=none`; batch periods (`EP-GRP-02`), 15 s polling while `wa_status === 'creating'`, two-step dry-run `"Send invites"` reading `dryRun.estimate.count` before `dry_run: false`, `"Share link"`, and `"Try again"` (`EP-GRP-07`).
  - `MOB-SAFETY`: upcoming-first sorting (`EP-SAF-01`), reminder totals `"Reminders: {sent} sent, {failed} failed"`, local attendance draft sending only changed rows (`EP-SAF-08`), `"Discard changes?"` guard, `"Attendance opens on the class date"` before `class_date`, read-only when cancelled, zero occurrences of `"exam"`.
  - `MOB-WA-STATUS`: `"No WhatsApp number is linked for this branch. The owner links it on the web app."` when `sender === null`, usage & sending hours, queue counts, segments (`Waiting`, `Failed`, `Expired`, `Sent`), full Malayalam text from API response only, and status-gated actions matching `docs/10` §6 & `BR-WA-18`.
  - `MOB-ADMIN-OVERVIEW`: calls `EP-ADM-07` with `{ branch: null }` (no branch header), renders `data.combined` directly without summing branches in the app, switches branch by clearing `['b']` queries and opening staff tabs.
- **Web-only items excluded (`docs/10` §1):** editing entries, expense categories, adding/editing staff, editing payable, pasting group link/renaming/editing dates/archiving/member edits, creating/editing/cancelling/copying Road Safety Classes, WhatsApp announcements/templates/linking/limits, and admin users/branches/settings/audit are all omitted from Android.
- **Dependencies:** Zero new dependencies added in Stage F17.

## For the owner, on the phone (device script steps 11 to 16)

Test on both a **small phone (360 × 640)** and a **large phone (412 × 915)**, at font size **100%** and **130%**:

- [ ] **Step 11 (`MOB-MONEY`, `MOB-TXN-FORM`):** Open Money tab as **Priya** (`staff.a@test`). Check month stepper, `Expenses` and `Other income` totals, filter chips (`All`, `Expenses`, `Income`, `Petrol`), tap a row to view details and `"Cancel entry"`. Tap `"+"`, pick **Petrol** (verify Salary is NOT listed), check known vehicle chips and petrol fields fit without clipping, tap `"Take photo"` (camera permission on first press; mock shows placeholder picture), save, and verify no amount is cut. (Verify `docs/10` §14 point 7 bill image bearer header on real API later.)
- [ ] **Step 12 (`MOB-STAFF`):** Open **More → Staff and salary**. Check month totals (`Payable`, `Paid`, `Pending`) with no cut amounts; open a staff member, pay an **Advance**, and confirm `Pending` drops to match.
- [ ] **Step 13 (`MOB-GROUPS`):** Open **More → Groups**. Check `"Passed, no group"` link opens Students filtered; test `"New batch period"` (status changes from `Creating` to `Ready` on poll); open a group, tap `"Send invites"` and confirm count, time estimate, and left-out members appear before sending; test `"Share link"`.
- [ ] **Step 14 (`MOB-SAFETY`):** Open **More → Road Safety Class**. Verify upcoming classes appear first; open a class on today's date, confirm `Present` and `Absent` buttons are ≥ 44 × 44 dp and easy to tap, `"Save attendance"` stays fixed at the bottom, and leaving with unsaved marks prompts `"Discard changes?"`. Open a future class and confirm `"Attendance opens on the class date"`.
- [ ] **Step 15 (`MOB-WA-STATUS`):** Open **More → WhatsApp**. Confirm status card, usage lines, sending hours, queue counts, and segments (`Waiting`, `Failed`, `Expired`, `Sent`) match `SCR-WA-LOG`; open a message row and confirm Malayalam text renders cleanly with the phone's system font (`docs/10` §14 point 3) and actions match the row's status.
- [ ] **Step 16 (`MOB-ADMIN-OVERVIEW`):** Sign in as **Owner** (`owner@test`). Verify combined totals and per-branch cards match the web overview, no amount is cut, WhatsApp numbers and `"Cancelled payments this month"` render cleanly, and tapping a branch switches into its 5 staff tabs.

`P7-T10` to `P7-T13` remain `[ ]` in `docs/14-build-plan.md` until the owner confirms seeing these screens on a phone.
