```text
Stage:            F18
Result:           partial (Waiting for the owner's sheet)
Tasks:            P7-T15 [ ] (awaiting the owner's filled device script sheet in docs/reports/frontend-F18-qa-tester.md)
Built:            36-row Android device script sheet for the owner (18 steps × 2 phone sizes + 3 extra checks); full Android isolation/money review and code review; apps/mobile/src/lib/online.test.ts (D-079); fixes F18-M-01 (Idempotency-Key on EP-PAY-08 & EP-GRP-08 dry runs) and F18-M-02 (MOB-HOME NO_INSTRUCTOR & WA_INVALID_NUMBERS alert filters forwarded to MOB-STUDENTS)
Commands:         pnpm typecheck → clean · pnpm lint → clean · pnpm test → 104 files, 424 passed, 0 failed (shared 27/126, mock-api 14/52, web 57/207, mobile 5/35, ops 1/4) · expo export --platform android → pass (1,972 modules, 5.2 MB Hermes bundle)
Seen in browser:  Nothing was seen on a real phone: this tool cannot see a phone and no adb device is connected.
Checker findings: must fix 2 (closed 2: F18-M-01, F18-M-02) · should fix 2 (open 2: custom .ttf font files F18-S-01; expo-image-picker config plugin F18-S-02 for P7-T14)
Decisions:        none (D-079 and D-082 verified)
Not verified:     All 18 device script steps × 2 phone sizes (360 × 640 and 412 × 915) × 2 font scales (100% and 130%), plus aeroplane mode, system Back button, portrait lock, native camera/gallery/print/share sheets, and system Malayalam font rendering on physical phones
Needs from owner: Walk docs/reports/frontend-F18-qa-tester.md on a small and a large Android phone in Expo Go and record pass/fail in the 36 rows and 3 extra checks
Look at:          pnpm --filter @pulikkal/mobile start (scan QR code in Expo Go) and docs/reports/frontend-F18-qa-tester.md
```

## Linked Stage F18 reports

- [frontend-F18-qa-tester.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F18-qa-tester.md) — 36-row device script sheet (18 steps × small/large phone, 100%/130% font) + 3 extra checks, ready for the owner.
- [frontend-F18-isolation-and-money-reviewer.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F18-isolation-and-money-reviewer.md) — full Android isolation, instructor D-073 scope, SecureStore, money arithmetic, idempotency, and `docs/12` §12 checklist (`F18-M-01` found and closed).
- [frontend-F18-code-reviewer.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F18-code-reviewer.md) — full `apps/mobile` audit against `docs/10` (`F18-M-02` found and closed; `F18-S-01` and `F18-S-02` logged).
- [frontend-F18-fixes.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F18-fixes.md) — closed fixes from the static reviews (`F18-M-01`, `F18-M-02`, `F18-TEST-01`).

## Coverage table (screen × phone size × font size × role)

Copied from the owner's sheet (`docs/reports/frontend-F18-qa-tester.md`). **Seen on a real phone: none yet** (every cell stays `Not tested yet` until the owner runs Expo Go on both phone sizes).

| # | Screen | Roles | Small 360 × 640 (100%) | Small 360 × 640 (130%) | Large 412 × 915 (100%) | Large 412 × 915 (130%) |
|---|---|---|---|---|---|---|
| 1 | `MOB-LOGIN` | public (staff, instructor, owner) | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 2 | `MOB-HOME` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 3 | `MOB-ADMIN-OVERVIEW` | owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 4 | `MOB-MY-STUDENTS` | instructor | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 5 | `MOB-CLASS-TAP` | instructor, staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 6 | `MOB-STUDENTS` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 7 | `MOB-STUDENT-PROFILE` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 8 | `MOB-STUDENT-FORM` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 9 | `MOB-PAYMENT-FORM` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 10 | `MOB-RECEIPT` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 11 | `MOB-DUES` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 12 | `MOB-MONEY` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 13 | `MOB-TXN-FORM` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 14 | `MOB-STAFF` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 15 | `MOB-GROUPS` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 16 | `MOB-SAFETY` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 17 | `MOB-WA-STATUS` | staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |
| 18 | `MOB-MORE` | instructor, staff, owner | Not tested yet | Not tested yet | Not tested yet | Not tested yet |

Extra device checks (aeroplane mode, Android Back button, portrait lock): **Not tested yet** on both phone sizes.

## What was verified vs not verified

- **Verified by automated commands and code review:** TypeScript strict compilation across all packages (`pnpm typecheck`), ESLint clean (`pnpm lint`), Android Hermes bundle export (`1,972` modules, `5.2 MB`), **104 test files / 424 tests passing** (including all 5 mobile pure-logic suites: `action-key.test.ts` 9, `online.test.ts` 3, `image.test.ts` 6, `student-form.test.ts` 12, `receipt.test.ts` 5), all static isolation/money/SecureStore/banned-lib/web-only checks, and closure of both `must fix` findings (`F18-M-01`, `F18-M-02`).
- **Not verified (awaiting owner phone check & real API):** Physical device layout, touch targets, keyboard clearance, haptics, animations, aeroplane-mode behaviour, Back-button navigation, portrait lock, native camera/gallery/print/share flows, and system Malayalam rendering.

`P7-T15` remains `[ ]` in `docs/14-build-plan.md`, and steps `F18-S02` and `F18-S03` remain unticked in `docs/reports/frontend-steps.md` until the owner's filled device script sheet is returned and any failed rows are fixed and re-checked.
