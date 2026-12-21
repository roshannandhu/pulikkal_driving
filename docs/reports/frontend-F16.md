```text
Stage:            F16
Result:           partial (Waiting for the owner to look)
Tasks:            P7-T05 [ ] · P7-T06 [ ] · P7-T07 [ ] · P7-T08 [ ] · P7-T09 [ ] (awaiting owner phone check in Expo Go)
Built:            MOB-MY-STUDENTS, MOB-CLASS-TAP (with D-073 Collect, UPI QR & Add extra class), MOB-STUDENTS, MOB-STUDENT-PROFILE (with photo compression/upload), MOB-STUDENT-FORM (add/edit), MOB-PAYMENT-FORM (with UPI QR & M-payment-saved), MOB-RECEIPT (with PDF share, print & cancel), and MOB-DUES (Dues & Received segments with single & two-step bulk reminders)
Commands:         pnpm typecheck → clean · pnpm lint → clean · pnpm test → 103 files, 421 passed, 0 failed (including apps/mobile/src/lib: action-key 9, image 6, student-form 12, receipt 5) · expo export --platform android → pass (1,968 modules, 5 MB Hermes bundle)
Seen in browser:  Nothing was seen: this tool cannot see a phone.
Checker findings: must fix 0 (static checks) · should fix 0
Decisions:        D-078 to D-088 already recorded in docs/16-decisions-log.md
Not verified:     Runtime execution on a small (360 × 640) and large (412 × 915) Android phone in Expo Go at 100% and 130% font scale (device script steps 3 to 10; timing instructor open → student → +1 under 10 seconds; expo-image-picker, expo-image-manipulator, expo-print, and expo-sharing on device)
Needs from owner: Walk device script steps 3 to 10 on a phone in Expo Go using the checklist below
Look at:          pnpm --filter @pulikkal/mobile start (scan QR code in Expo Go)
```

## Commits in Stage F16

- `bf0e7f5` `P7-T05 to P7-T07: Android my students, class counter, students list, profile, form, and D-078 to D-088` (`F16-S01` to `F16-S05`)
- `3abd50e` `P7-T08: Android payment form and receipt` (`F16-S06`)
- `0a66efb` `P7-T09: Android dues and reminders` (`F16-S07`)

## Checks run (F16-S08)

| Check | Result |
|---|---|
| `pnpm typecheck` | Pass (`@pulikkal/shared`, `@pulikkal/mock-api`, `@pulikkal/web`, `@pulikkal/mobile`, `e2e`) |
| `pnpm lint` | Pass (0 errors, 0 warnings) |
| `pnpm test` | Pass — 103 files, 421 passed, 0 failed (`apps/mobile/src/lib`: `action-key.test.ts` 9, `image.test.ts` 6, `student-form.test.ts` 12, `receipt.test.ts` 5) |
| `EXPO_NO_TELEMETRY=1 pnpm --filter @pulikkal/mobile exec expo export --platform android` | Pass (`1,968` modules → `5 MB` Hermes bundle) |
| `git grep -n "'/api/" -- apps/mobile/src apps/mobile/app` | 1 allowed hit: `apps/mobile/src/api.ts:16` (`SKIP_UNAUTH_PREFIXES` for 401 guard) |
| `git grep -n "@pulikkal/mock-api" -- apps/mobile/src apps/mobile/app` | 2 allowed hits: `src/api.ts` (dynamic mock install), `src/screens/MoreScreen.tsx` (Mock controls) |
| `git grep -nE "#[0-9a-fA-F]{6}\b" -- apps/mobile/src apps/mobile/app` | 0 hits |
| `git grep -nE "_paise\s*[-+*/]\|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/mobile/src apps/mobile/app` | 0 hits |
| `git grep -nE "\.(skip\|only)\(" -- apps/mobile` | 0 hits |
| `git grep -nE "console\.log\|debugger" -- apps/mobile/src apps/mobile/app` | 0 hits |
| `git grep -nE "nativewind\|\bmoti\b\|@shopify/react-native-skia\|zustand\|redux\|formik" -- apps/mobile` | 0 hits |
| `git grep -n "google-signin" -- apps/mobile` | 0 hits |
| `git grep -nE "eas build\|expo login" -- apps/mobile package.json` | 0 hits |
| `git grep -in "pural" -- apps/mobile` | 0 hits |
| `git grep -nE "total_fee_paise\|paid_paise\|epPay0[1-8]\|epPay1[0-2]" -- "apps/mobile/app/(instructor)" apps/mobile/src/screens/ClassTapScreen.tsx` | 0 hits |
| `git grep -n "SecureStore" -- apps/mobile` | `src/session.ts` (`pm.session.token`, `pm.lastBranch`) and `src/motion/reduce.tsx` (`pm.reduceMotion`, allowed by `docs/10` §2); session token is read and written in `src/session.ts` only |

## Checker section: `responsive-checker` (static audit)

- **Touch targets (`docs/10` §11):**
  - `+1 class done` (and completed-state `Add extra class`) uses `Button` `size="xl"` (`minHeight: 64` dp, full width).
  - `Save ₹…` on `MOB-PAYMENT-FORM` has `minHeight: 56` dp, full width, fixed in the bottom footer inside `KeyboardAvoidingView`.
  - `Save student` / `Save changes` on `MOB-STUDENT-FORM` sits in a fixed bottom footer inside `KeyboardAvoidingView` (`minHeight: 48` dp), with field focus auto-scrolling via `measureLayout`.
  - Call and WhatsApp buttons on `MOB-CLASS-TAP` and `MOB-STUDENT-PROFILE` use `ActionIconButton` (`44 × 44` dp, SVG glyphs per D-080, with `accessibilityLabel`).
  - All interactive chips, segment tabs, FAB (`56 × 56` dp), and list rows (`minHeight: 72` dp) meet or exceed `44 × 44` dp.
- **Text scaling:** Every `<Text>` and `<TextInput>` sets `maxFontSizeMultiplier={1.3}` (ring center labels keep `1.3` with `adjustsFontSizeToFit` and `minimumFontScale={0.55}`).
- **Motion & reduced motion:** `ClassTick`, `CourseComplete`, `PaymentSaved`, `SuccessCheck`, `CountUpText`, `ListStagger` (first 8 rows on initial load only), and `Sheet` all honour `useReduceMotion()`.
- **Not verified:** Visual layout, wrapping, keyboard clearance, and one-thumb reachability at 360 × 640 and 412 × 915 at 100% and 130% font scale (no connected phone/emulator).

## Checker section: `isolation-and-money-reviewer`

- **Instructor isolation (`D-073`, `BR-STU-13`, `BR-FEE-15`, `BR-CLS-11`):**
  - `git grep -nE "total_fee_paise|paid_paise|epPay0[1-8]|epPay1[0-2]" -- "apps/mobile/app/(instructor)" apps/mobile/src/screens/ClassTapScreen.tsx` returns **0 hits**.
  - Running the card's broader pre-D-073 grep (`_paise|formatINR|₹`) on `apps/mobile/app/(instructor)` and `ClassTapScreen.tsx` returns only D-073-sanctioned references: `student.balance_paise` on `MOB-MY-STUDENTS` (only when `> 0`), `Collect` sheet (`EP-PAY-09` with `amount_paise`, `balance_paise`, and UPI QR from `EP-SET-03`), and `Add extra class` sheet (`EP-CLS-03` using `extraClassesSummary` from `@pulikkal/shared` with `extra_class_fee_paise`). `ClassTapScreen.tsx` also guards `Collect` behind `isInstructor` and hides it when `balance === 0`.
  - `FORBIDDEN` on `MOB-CLASS-TAP` navigates back to the instructor's list with `"This student is no longer assigned to you"`.
- **Money arithmetic (`D-078`, `D-083`):** Zero `_paise` inline arithmetic anywhere in `apps/mobile`. `MOB-PAYMENT-FORM` uses `toPaise`, `balanceAfter`, `exceedsPaise`, and `formatINR` from `@pulikkal/shared`; `MOB-CLASS-TAP` uses `extraClassesSummary`, `toPaise`, and `formatINR`; `MOB-STUDENT-FORM` uses `toPaise`, `exceedsPaise`, `balanceAfterNotBelowZero`, and `formatINR`.
- **Idempotency (`D-082`, `D-084`):** `EP-CLS-02`, `EP-CLS-03`, `EP-PAY-09`, `EP-STU-02`, `EP-STU-07`, `EP-STU-08`, `EP-PAY-02`, `EP-PAY-07`, and `EP-PAY-08` (`dry_run: false`) all go through `sendWithActionKey()` in `src/lib/action-key.ts` (9 passing unit tests), with `inFlight` ref + disabled button state preventing double taps and zero silent offline retries.
- **Session security:** `SecureStore` grep confirms `pm.session.token` is read, written, and deleted strictly inside `apps/mobile/src/session.ts`.

## Checker section: `code-reviewer`

- All 8 screens of Stage F16 match their routes in `docs/10` §3 and specifications in `docs/10` §6:
  - `app/(instructor)/(tabs)/index.tsx` (`MOB-MY-STUDENTS`)
  - `src/screens/ClassTapScreen.tsx` used by `app/(instructor)/students/[id].tsx` & `app/(staff)/students/[id]/classes.tsx` (`MOB-CLASS-TAP`)
  - `app/(staff)/(tabs)/students.tsx` (`MOB-STUDENTS`)
  - `app/(staff)/students/[id]/index.tsx` (`MOB-STUDENT-PROFILE`)
  - `src/screens/StudentFormScreen.tsx` used by `app/(staff)/students/new.tsx` & `app/(staff)/students/[id]/edit.tsx` (`MOB-STUDENT-FORM`)
  - `app/(staff)/students/[id]/pay.tsx` (`MOB-PAYMENT-FORM`)
  - `app/(staff)/payments/[id].tsx` (`MOB-RECEIPT`)
  - `app/(staff)/(tabs)/payments.tsx` (`MOB-DUES`)
- Web-only features of `docs/10` §1 (archive/restore, fee/class-total/category edits, Do not message, refunds, class correction, typed extra-class fee, PDF document viewer, document delete, Messages/History tabs) are excluded; PDF documents display `"Open on the web app"`.
- Installed packages (`expo-image-picker ~58.0.10`, `expo-image-manipulator ~58.0.16`, `expo-print ~58.0.9`, `expo-sharing ~58.0.24`) match `docs/10` §2 and D-085; `expo-sharing` plugin added to `app.config.ts`.
- Pure unit tests under `apps/mobile/src/lib/` (`action-key.test.ts`, `image.test.ts`, `student-form.test.ts`, `receipt.test.ts`) all pass via Vitest (`D-079`).

## For the owner, on the phone (device script steps 3 to 10)

Test on both a **small phone (360 × 640)** and a **large phone (412 × 915)**, at font size **100%** and **130%**:

- [ ] **Step 3 (`MOB-STUDENTS`):** Sign in as **Priya** (`staff.a@test`). Search by name, code, and phone; toggle All / Licence Only / Learning / Balance due chips; confirm L-plate / licence badge, small rings on Learning rows, warning dot on invalid WhatsApp, balance in red or `"Paid"`, and results match the web app.
- [ ] **Step 4 (`MOB-STUDENT-FORM`):** Tap `"+"`, add a Learning student with an initial payment; verify keyboard never covers the active field and Save stays above the keyboard; trigger `DUPLICATE_PHONE` confirm sheet; edit basic details from profile and confirm `"Discard changes?"` on Back when dirty.
- [ ] **Step 5 (`MOB-STUDENT-PROFILE`):** Open the new student; verify fee summary, ring, stage, details, and Payments / Classes / Documents tabs match the web app; test `"Add document"` (camera permission reason `"To photograph bills and documents"`, gallery fallback if refused; mock returns placeholder picture).
- [ ] **Step 6 (`MOB-PAYMENT-FORM`):** Tap `"Record payment"`; verify balance in large type, `"Full balance"` and `"Half"` chips, UPI QR (`240` wide, `"Scan to pay"` on `demo` Pulikkal, hidden on `seed`), `"Balance after this payment"` preview, and double-tapping `"Save ₹…"` records only one payment while button stays disabled.
- [ ] **Step 7 (`MOB-RECEIPT`):** Verify receipt card, `"Share"` offers a PDF to share, `"Print"` opens print dialog, and `"Cancel payment"` with a 5-character reason shows the red `CANCELLED` band and updates the student balance.
- [ ] **Step 8 (`MOB-DUES`):** Open Payments tab; check Dues test badges (`Test in … days` / `Test date passed`), tap `"Remind"` twice on one student (second tap says already reminded today), tap `"Remind all"` and verify count, time estimate, and left-out reasons appear before confirming; switch to `"Received"` segment and open a receipt.
- [ ] **Step 9 (`MOB-MY-STUDENTS`):** Sign out and sign in as **Arun** (`instructor.a@test`); verify only Arun's own students appear and the only amount shown is each student's balance line (D-073).
- [ ] **Step 10 (`MOB-CLASS-TAP`):** Tap a student; verify `+1 class done` is ≥ 64 dp high and reachable with one thumb; tap `+1` (vibration + ring animates), tap `"Reduce by 1"` with a 5-char reason, collect ₹500 in cash (verify UPI QR on UPI), and add 1 extra class; time **open app → find student → +1 saved** three times (target: under 10 seconds).

`P7-T05` to `P7-T09` remain `[ ]` in `docs/14-build-plan.md` until the owner confirms seeing these screens on a phone.
