# Frontend-first track · Summary and hand-over (`F19-S01`)

Date: `2026-12-21` · Role: `orchestrator` · Track reference: `docs/14-build-plan.md` §16, `docs/17-frontend-first.md`.

> **Honesty notice:** Every web screen, Android screen, and end-to-end flow in this track was proved on `@pulikkal/mock-api`, not on the real backend. Web screens were verified by Playwright scripted checks and Vitest component tests (only selected PNGs were visually inspected). All 18 Android screens compile, lint, and export a Hermes Android bundle cleanly, and 5 pure-logic mobile test suites pass in Vitest, **but no Android screen has been opened on a physical phone or emulator yet**. Therefore, no mock-only task is marked `[x]`, and `P7-T01`–`P7-T13` and `P7-T15` remain `[ ]` in `docs/14-build-plan.md` until the owner runs Expo Go on two phones and completes `docs/reports/frontend-F18-qa-tester.md`.

---

## 1. What exists (all stages, F01 to F19)

| Stage | Scope | Result | Date | Report |
|---|---|---|---|---|
| F01 | Workspace, ESLint rules (`T-ISO-06`), `@pulikkal/shared` (errors, money/phone/dates, tokens, permissions, client, template defaults), web skeleton | `done` | 2026-12-20 | `frontend-F01.md` |
| F02 | `@pulikkal/mock-api` core, `seed`/`demo`/`empty` sets, controls, web mock mode (`pnpm dev:mock`), `T-MOCK-01..04` | `done` | 2026-12-20 | `frontend-F02.md` |
| F03 | Tailwind 4 tokens/fonts, shadcn set-up, `motion` primitives, 3 free React Bits components, `/dev/motion` | `done` | 2026-12-20 | `frontend-F03.md` |
| F04 | Design system part 1 (buttons, fields, badges, cards) and `/dev/components` | `done` | 2026-12-20 | `frontend-F04.md` |
| F05 | Design system part 2 (dialogs/bottom sheets, tables/cards, tabs, ring, gauge, toasts, QR, `print.css`) | `done` | 2026-12-20 | `frontend-F05.md` |
| F06 | Signature moments (`M-class-tick` with Counter, `M-payment-saved`, `M-course-complete`) and dashboard motion | `done` | 2026-12-20 | `frontend-F06.md` |
| F07 | Login page (`SCR-LOGIN`), app shell (`SCR-SHELL`), guards, `SCR-NOT-FOUND`, `SCR-ERROR`, `/dev/mock`, Playwright screen check | `done` | 2026-12-21 | `frontend-F07.md` |
| F08 | Students list/form/profile/bulk import (`.csv`/`.xlsx`), `CMP-CommandMenu`, branch settings (`SCR-SETTINGS`) | `done` | 2026-12-21 | `frontend-F08.md` |
| F09 | Instructor screens (`+1`/`−1`), payments list/form/receipt/dues, dashboard v1 | `done` | 2026-12-21 | `frontend-F09.md` |
| F10 | WhatsApp admin (`SCR-ADMIN-WA`), Malayalam templates (`SCR-WA-TEMPLATES`), message log (`SCR-WA-LOG`), profile Messages tab | `done` | 2026-12-21 | `frontend-F10.md` |
| F11 | Groups, Road Safety Class + attendance, balance reminders, WhatsApp settings, announcements | `done` | 2026-12-21 | `frontend-F11.md` |
| F12 | Money/petrol, staff & salary, full dashboard (Recharts + alerts drawer), 11 reports + CSV/print | `done` | 2026-12-21 | `frontend-F12.md` |
| F13 | Owner area (`SCR-ADMIN-OVERVIEW`, `SCR-ADMIN-BRANCHES`, `SCR-ADMIN-USERS`, `SCR-ADMIN-AUDIT`, `SCR-AUDIT`) | `done` | 2026-12-21 | `frontend-F13.md` |
| F14 | Whole web app QA: 34 screens × 5 widths, `T-E2E-01..14`, wording/isolation/code reviews, all fixes, first-load JS budget | `done` | 2026-12-21 | `frontend-F14.md` |
| F14B | `D-073` instructor fee collection, cash hand-overs, extra classes, branch UPI QR (contracts, mock, web, `T-E2E-15`) | `done` | 2026-12-21 | `frontend-F14B.md` |
| F15 | Android Expo SDK 58 mock-mode setup, UI/motion kits, `MOB-LOGIN`, SecureStore session, offline monitor, navigation, `MOB-HOME`, `MOB-MORE` | `partial` (awaiting owner phone check) | 2026-12-21 | `frontend-F15.md` |
| F16 | Android `MOB-MY-STUDENTS`, `MOB-CLASS-TAP` (`D-073` Collect/QR/Extra), `MOB-STUDENTS`, `MOB-STUDENT-PROFILE`, `MOB-STUDENT-FORM`, `MOB-PAYMENT-FORM`, `MOB-RECEIPT`, `MOB-DUES` | `partial` (awaiting owner phone check) | 2026-12-21 | `frontend-F16.md` |
| F17 | Android `MOB-MONEY`, `MOB-TXN-FORM`, `MOB-STAFF`, `MOB-GROUPS`, `MOB-SAFETY`, `MOB-WA-STATUS`, `MOB-ADMIN-OVERVIEW` (18/18 Android screens built) | `partial` (awaiting owner phone check) | 2026-12-21 | `frontend-F17.md` |
| F18 | Android 36-row owner device script sheet, isolation & code reviews, `online.test.ts`, static review fixes (`F18-M-01`, `F18-M-02`) | `partial` (awaiting owner's sheet) | 2026-12-21 | `frontend-F18.md` |
| F19 | Summary and hand-over report (this document) | `done` | 2026-12-21 | `frontend-summary.md` |

---

## 2. What was checked

### Automated check counts (latest runs)

| Suite / Command | Result | Details |
|---|---|---|
| `pnpm typecheck` | Pass | 0 errors across `@pulikkal/shared`, `@pulikkal/mock-api`, `@pulikkal/web`, `@pulikkal/mobile`, `e2e` |
| `pnpm lint` | Pass | 0 errors, 0 warnings (including custom `T-ISO-06` and `dangerouslySetInnerHTML` rules) |
| `pnpm test -- --maxWorkers=4` (Vitest) | **104 files, 424 passed, 0 failed** | `@pulikkal/shared`: 27 files / 126 tests · `@pulikkal/mock-api`: 14 files / 52 tests · `@pulikkal/web`: 57 files / 207 tests · `@pulikkal/mobile` (`src/lib`): 5 files / 35 tests (`action-key` 9, `online` 3, `image` 6, `student-form` 12, `receipt` 5) · `ops`: 1 file / 4 tests *(default uncapped Vitest workers on Windows can trigger jsdom `waitFor` timeouts; `--maxWorkers=4` avoids CPU contention)* |
| `pnpm e2e:mock` (Playwright, last run at Stage F14B) | **495 passed, 0 failed, 3 skipped** | Screen check: **450 / 450** passed (90 entries × 5 widths: 360, 768, 1024, 1280, 1920 px covering all 34 `SCR-*` screens + 3 `/dev` pages). End-to-end flows (`T-E2E-01` to `T-E2E-15` × 3 widths: 360, 768, 1280 px): **45 passed**, **3 skipped** (`T-E2E-10 (real API)` `test.fixme` — single-tab mock cannot hold a second signed-in user session) |
| `pnpm --filter @pulikkal/web build` | Pass | Initial JS first load = `239.6 kB` gzip-9 (`index` 236.1 kB + `login.page` 3.5 kB, ≤ 250 kB limit per `D-076`); Recharts (`125.7 kB` gzip-9), `read-excel-file` (`20.3 kB`), `qrcode` (`10.1 kB`), and Malayalam font are separate lazy chunks; `T-MOCK-03` = 0 matches for `__PULIKKAL_MOCK_API__` or `/api/test/session` in `apps/web/dist` |
| `EXPO_NO_TELEMETRY=1 pnpm --filter @pulikkal/mobile exec expo export --platform android` | Pass | `1,972` modules bundled → `5.2 MB` Hermes Android bundle (`entry-c7fd89aa5b985ca5e28d62f0a8223e47.hbc`) |
| Static safety greps (`apps/web`, `apps/mobile`, `packages/`) | Pass | 0 raw hex colours in mobile screens/UI, 0 inline `_paise` arithmetic, 0 `Pural` in code, 0 `\bexam\b` in code, 0 banned animation/RN libraries, 0 `google-signin` in `apps/mobile`, 0 hardcoded Malayalam in `apps/mobile`, `SecureStore` token strictly in `apps/mobile/src/session.ts`, 0 web-only endpoints called in `apps/mobile` |

### Web coverage table (34 screens × roles × 5 widths)

All **60 of 60** screen × role pairs of `docs/09` §5 passed the Playwright scripted check (`T-UI-01` overflow, `T-UI-02` frame layout, `T-UI-03` 44 px phone touch targets, `T-UI-16` initial-render axe scan) at **360, 768, 1024, 1280 and 1920 px** (`docs/reports/frontend-F14-responsive-checker.md` + Stage F14B re-run):

| Screen | Roles checked | Widths | States checked |
|---|---|---|---|
| `SCR-LOGIN` | public | 360, 768, 1024, 1280, 1920 | admin, branch, desktop, desktop-bad-address |
| `SCR-SHELL` | owner, staff, instructor | 360, 768, 1024, 1280, 1920 | owner, staff, instructor |
| `SCR-ADMIN-OVERVIEW` | owner | 360, 768, 1024, 1280, 1920 | owner |
| `SCR-ADMIN-BRANCHES` | owner | 360, 768, 1024, 1280, 1920 | owner |
| `SCR-ADMIN-USERS` | owner | 360, 768, 1024, 1280, 1920 | owner |
| `SCR-ADMIN-WA` | owner | 360, 768, 1024, 1280, 1920 | owner, empty |
| `SCR-ADMIN-AUDIT` | owner | 360, 768, 1024, 1280, 1920 | owner |
| `SCR-DASH` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff, empty |
| `SCR-DASH-INSTRUCTOR` | instructor | 360, 768, 1024, 1280, 1920 | instructor, empty |
| `SCR-MY-STUDENTS` | instructor | 360, 768, 1024, 1280, 1920 | instructor, empty (incl. D-073) |
| `SCR-STUDENTS` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff, empty |
| `SCR-STUDENT-FORM` | owner, staff | 360, 768, 1024, 1280, 1920 | new (staff), owner |
| `SCR-BULK-IMPORT` | owner, staff | 360, 768, 1024, 1280, 1920 | staff, owner |
| `SCR-STUDENT-PROFILE` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff, classes, messages, documents, history |
| `SCR-PAYMENTS` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff (demo w/ Cash with instructors), empty |
| `SCR-PAYMENT-FORM` | owner, staff | 360, 768, 1024, 1280, 1920 | staff, owner |
| `SCR-RECEIPT` | owner, staff | 360, 768, 1024, 1280, 1920 | staff, owner |
| `SCR-DUES` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff, empty |
| `SCR-GROUPS` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff, empty |
| `SCR-GROUP-DETAIL` | owner, staff | 360, 768, 1024, 1280, 1920 | staff, owner |
| `SCR-SAFETY` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff, empty |
| `SCR-SAFETY-DETAIL` | owner, staff | 360, 768, 1024, 1280, 1920 | class 1, class 2 (staff), owner |
| `SCR-MONEY` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff, empty, petrol, income |
| `SCR-TXN-FORM` | owner, staff | 360, 768, 1024, 1280, 1920 | new (staff), owner |
| `SCR-STAFF` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff, empty |
| `SCR-STAFF-DETAIL` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff (demo w/ Cash handed in) |
| `SCR-WA-TEMPLATES` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff |
| `SCR-WA-LOG` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff, empty |
| `SCR-WA-SETTINGS` | owner | 360, 768, 1024, 1280, 1920 | owner |
| `SCR-REPORTS` | owner, staff | 360, 768, 1024, 1280, 1920 | grid (owner, staff), collections, income-statement |
| `SCR-SETTINGS` | owner, staff | 360, 768, 1024, 1280, 1920 | owner, staff (demo w/ UPI QR) |
| `SCR-AUDIT` | owner | 360, 768, 1024, 1280, 1920 | owner |
| `SCR-NOT-FOUND` | owner, staff, instructor, signed out | 360, 768, 1024, 1280, 1920 | all roles + signed-out |
| `SCR-ERROR` | owner, staff, instructor | 360, 768, 1024, 1280, 1920 | SERVICE_LIMIT (each role), offline (staff) |

### Android coverage table (18 screens × 2 sizes × 2 font scales)

All **18 of 18** screens exist at their exact `docs/10` §3 routes and bundle cleanly (`expo export --platform android`). Physical-phone testing awaits the owner's filled sheet (`docs/reports/frontend-F18-qa-tester.md`):

| Screen | Roles | Small 360 × 640 (100% / 130%) | Large 412 × 915 (100% / 130%) |
|---|---|---|---|
| `MOB-LOGIN` | public | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-HOME` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-ADMIN-OVERVIEW` | owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-MY-STUDENTS` | instructor | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-CLASS-TAP` | instructor, staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-STUDENTS` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-STUDENT-PROFILE` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-STUDENT-FORM` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-PAYMENT-FORM` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-RECEIPT` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-DUES` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-MONEY` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-TXN-FORM` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-STAFF` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-GROUPS` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-SAFETY` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-WA-STATUS` | staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |
| `MOB-MORE` | instructor, staff, owner | Not tested yet / Not tested yet | Not tested yet / Not tested yet |

---

## 3. Marks in `docs/14-build-plan.md`

### Marked `[x]` (acceptance met without requiring the live API)

- **Phase 0:** `P0-T01` (2026-12-20; `wrangler.jsonc` with `P0-T09`), `P0-T02` (2026-12-20), `P0-T04` (2026-12-20), `P0-T05` (2026-12-20), `P0-T06` (2026-12-20), `P0-T07` (2026-12-20), `P0-T08` (2026-12-20), `P0-T11` (2026-12-20), `P0-T12` (2026-12-20), `P0-T13` (2026-12-20).
- **Phase 1:** `P1-T09` (2026-12-20), `P1-T10` (2026-12-20), `P1-T11` (2026-12-20), `P1-T18` (2026-12-21), `P1-T20` (2026-12-20).
- **Phase 2:** `P2-T01` (2026-12-21), `P2-T06` (2026-12-21).
- **Phase 3:** `P3-T01` (2026-12-21), `P3-T08` (2026-12-20), `P3-T17` (2026-12-21).
- **Phase 4:** `P4-T01` (2026-12-21), `P4-T02` (2026-12-21).
- **Phase 5:** `P5-T01` (2026-12-21).
- **Phase 6:** `P6-T01` (2026-12-21), `P6-T14` (2026-12-20).

*(Total `[x]`: **25 tasks**.)*

### Marked `[m]` (proved on mock API only — acceptance lines that must pass on the real API to become `[x]`)

| ID | Mark | Acceptance line from `docs/14-build-plan.md` required on the real API |
|---|---|---|
| `P0-T10` | `[m]` 2026-12-20 | `pnpm dev` shows a page that displays the answer of `/api/health`; `pnpm --filter web build` succeeds |
| `P1-T05` | `[m]` 2026-12-21 (page only) | T-AUTH-01 to 04, 08, 09 · T-E2E-01 · a real Google sign-in works on a local run (API half still open) |
| `P1-T16` | `[m]` 2026-12-21 | T-E2E-12 · T-UI-02 · each role sees only its own navigation items · the `SERVICE_LIMIT` page of T-OPS-07 |
| `P1-T17` | `[m]` 2026-12-21 | The user part of T-E2E-10 |
| `P1-T19` | `[m]` 2026-12-21 | Each control changes what the next request does, seen in the shell and on the login page; none of it is in a production build (T-MOCK-03) |
| `P2-T09` | `[m]` 2026-12-21 | Component tests for filters and the three list states; T-UI-01 to 07 for this screen at 360 and 1280 px; T-SEC-01 |
| `P2-T10` | `[m]` 2026-12-21 | T-E2E-02 without its Messages-tab check; a component test of the confirm flow |
| `P2-T11` | `[m]` 2026-12-21 | T-STU-18 through the screen · T-FILE-03 |
| `P2-T12` | `[m]` 2026-12-21 | T-E2E-06 |
| `P2-T13` | `[m]` 2026-12-21 | The staff part of T-E2E-14 |
| `P3-T09` | `[m]` 2026-12-21 | T-E2E-05 · T-OPS-13 |
| `P3-T10` | `[m]` 2026-12-21 | Component tests for the reason rules and the disabled states at 0 and at the total |
| `P3-T11` | `[m]` 2026-12-21 | The payment part of T-E2E-03 · T-E2E-04 |
| `P3-T12` | `[m]` 2026-12-21 | Component tests for filters, totals and the cancelled row (amount struck through) |
| `P3-T13` | `[m]` 2026-12-21 | The receipt part of T-E2E-03; the print view of a cancelled receipt shows CANCELLED |
| `P3-T14` | `[m]` 2026-12-21 | The order and flags of T-FEE-14 appear on the screen |
| `P3-T15` | `[m]` 2026-12-21 | Figures equal `EP-DASH-01`; numbers count up once per load and not on refetch |
| `P3-T21` | `[m]` 2026-12-21 | The instructor half of T-E2E-15 · T-E2E-05 |
| `P3-T22` | `[m]` 2026-12-21 | The office half of T-E2E-15 |
| `P4-T15` | `[m]` 2026-12-21 | The link part of T-E2E-11 · T-WA-LIM-12 |
| `P4-T16` | `[m]` 2026-12-21 | The owner part of T-E2E-14 |
| `P4-T17` | `[m]` 2026-12-21 | The log part of T-E2E-11; the Messages-tab check of T-E2E-02 |
| `P5-T10` | `[m]` 2026-12-21 | Component tests for the status badges, the overlap error and the invite dialog with its estimate |
| `P5-T11` | `[m]` 2026-12-21 | T-E2E-07 |
| `P5-T12` | `[m]` 2026-12-21 | T-E2E-08 |
| `P5-T13` | `[m]` 2026-12-21 | The bulk dialog shows the count, the skipped students and the estimate before sending; settings save by key with the right roles |
| `P5-T14` | `[m]` 2026-12-21 | A dry run is shown before a send; the group-chat option is offered only for a `ready` group |
| `P6-T09` | `[m]` 2026-12-21 | The expense part of T-E2E-09 · T-FILE-03 |
| `P6-T10` | `[m]` 2026-12-21 | The salary part of T-E2E-09 |
| `P6-T11` | `[m]` 2026-12-21 | Figures equal `EP-DASH-01`; each alert of T-DSH-07 shows in the drawer with its link |
| `P6-T12` | `[m]` 2026-12-21 | T-E2E-10 |
| `P6-T13` | `[m]` 2026-12-21 | T-E2E-13 |
| `P8-T02` | `[m]` 2026-12-21 (web half, on the mock) | T-UI-01 to 17 run for every screen and role at 360, 768, 1280 and 1920 px; every failure listed |
| `P8-T03` | `[m]` 2026-12-21 (web half, on the mock) | The re-check of each finding passes |
| `P8-T04` | `[m]` 2026-12-21 (web half, on the mock) | T-OPS-10 to 14 |

*(Total `[m]`: **35 tasks**.)*

### Built on mock mode, kept `[ ]` awaiting owner phone check in Expo Go

- `P7-T01` to `P7-T13`, `P7-T15` (14 Android tasks): all code, tests, static reviews, and Hermes Android bundle export are complete, and the owner's 36-row sheet is ready in `docs/reports/frontend-F18-qa-tester.md`. None is marked `[m]` until the owner confirms seeing the screens on physical phones (`F15-S07`–`F18-S03` rule).

---

## 4. Not verified (consolidated across F01 to F18)

1. **Physical Android phone / emulator runs (Stages F15–F18):** All 18 device script steps × 2 phone sizes (360 × 640 and 412 × 915 dp) × 2 font scales (100% and 130%), aeroplane mode (`docs/10` §14 point 5), Android Back button on every screen, portrait lock, haptics, animations, `< 10 s` instructor flow timing, `expo-image-picker` / `expo-image-manipulator` / `expo-print` / `expo-sharing` runtime in Expo Go (`V-17`, `docs/10` §14 point 6), system Malayalam font rendering (`docs/10` §14 point 3), and `EP-FILE-02` `<Image>` bearer header (`docs/10` §14 point 7).
2. **Android release bundle mock-stripping (`T-MOCK-03`, `V-16`):** Only verified on `apps/web/dist`. Metro/Hermes release-profile bundling without `EXPO_PUBLIC_API_MODE=mock` waits for `P7-T14`.
3. **Human visual inspection of all 450 web screenshots and non-scripted web UI checks (`T-UI-04`–`T-UI-15`):** Keyboard Tab order across all 34 screens, 200% browser zoom, 360 × 420 keyboard-open dialog/sheet scroll across all forms, and axe scans on opened dialogs/drawers/menus.
4. **Slow-network and CPU performance traces:** Throttled 4G speed checks `T-OPS-11` and `T-OPS-13`, and 4× CPU-throttled animation traces (F03, F06, F09, F14).
5. **Physical print & spreadsheet opening:** A5 receipt print (`SCR-RECEIPT`), A4 landscape report print (`SCR-REPORTS`), opening exported `.csv` in Excel/LibreOffice, and reading a real `.xlsx` saved from Microsoft Excel in the built web app (`V-4`, F08).
6. **Real camera photo compression in a mobile browser** (F08 web unit test covers PDF passthrough only).
7. **Real API, real Google OAuth, real Tauri `.exe`, real WhatsApp gateway & VPS:** `T-E2E-10` second signed-in user revocation (3 skipped `test.fixme` cases), real `EP-AUTH-01` Google Identity Services script and Android Google Sign-In (`docs/10` §14 point 2), Tauri IPC (`window.__TAURI__`, `V-6`), D1 triggers/constraints/concurrency, R2 file storage, Baileys QR/code linking, WhatsApp sending/safety limits/scheduler, and nightly reconcile job (`RECONCILE_MISMATCH`).
8. **Malayalam wording quality:** The 10 Malayalam templates (`9` original + `extra_classes` from `D-073`) await the owner's reading before go-live (`P4-T18`, `P4-T21`, `P8-T08`).
9. **Midnight IST test-clock sensitivity (observed during Stage F18):** `apps/web/src/features/payments/pages/dues.page.test.tsx:45` and `apps/web/src/features/groups/pages/group-detail.page.test.tsx:16` use live wall-clock time; during the 2-minute window `23:58:00–23:59:59` IST, `mockEstimate` spills into the next calendar day (`"Finishes on …"`) and fails the `/Takes about|Sending is paused/i` assertion. Both tests pass outside that 2-minute window (confirmed at `00:00:33` IST: 104/104 files, 424/424 tests).

---

## 5. Open findings (`should fix` only — 0 open `must fix`)

| ID / Stage | Location | Finding | Reason kept open |
|---|---|---|---|
| `F01` | `packages/shared/src/tokens.ts:74,79` | `typeScale.bottomNavLabel` (`weight: 500`) and `malayalam` (`weight: 400`) do not encode secondary active/bold weight variants | Minor metadata note; all rendered components apply bold weights explicitly |
| `F03` | `apps/web/src/styles/tokens.css` | CSS keyword notes (`transparent`/`current`) | Non-blocking styling note |
| `F07`–`F14` | `apps/web/src/**/*.test.tsx` | React Router 7 prints `No HydrateFallback element provided` to stderr in jsdom tests | Harmless test-harness warning; does not affect runtime or assertions |
| `F12`–`F13` | `apps/web` (`SCR-MONEY`, `SCR-DASH`, `SCR-ADMIN-OVERVIEW`) | Minor 360 px visual polish notes (narrow Month select truncation, `Other inco…` truncation, `-` wrapping above Net figure) | Non-blocking; passed automated T-UI-01/03/16; owner may adjust if spotted visually |
| `F15-S02` / `F18-S-01` | `apps/mobile/src/ui/fonts.ts` | Android uses system sans/condensed fallback until Barlow Condensed and Inter `.ttf` files are placed in `apps/mobile/assets/fonts/` (`@fontsource` only ships `.woff`/`.woff2`) | Font `.ttf` assets can be added before `P7-T14` APK build |
| `F18-S-02` | `apps/mobile/app.config.ts` | Add `['expo-image-picker', { cameraPermission: 'To photograph bills and documents' }]` config plugin entry for native Android prebuild | Applies only at EAS/native APK build time (`P7-T14`), not Expo Go |
| `F18` test observation | `apps/web/src/features/payments/pages/dues.page.test.tsx:45`, `group-detail.page.test.tsx:16` | Live-clock estimate assertion fails strictly during `23:58–23:59` IST when `spills_to_next_day` is true | Minor test-clock edge case; fixable in Phase 3/5 suites by pinning mock clock |

---

## 6. What the mock does that the real API will do differently (`docs/17` §2.3)

1. **Business rules vs "fail next" (`D-075`):** The mock does not enforce business-rule refusals (overpayment, class count bounds, backdate note requirement, already voided, last Super Admin, `ODOMETER_LOWER`, `SALARY_EXCEEDS_PAYABLE`, `STAFF_INACTIVE`, `DUPLICATE_PHONE`, `TEST_BEFORE_30_DAYS`, `GENDER_MISMATCH`, `GROUP_PERIOD_OVERLAP`, `ATTENDANCE_TOO_EARLY`). Those reach screens in mock mode only through `"fail next"`. Only store/schema integrity checks (sign-in look-ups, key uniqueness, `NOT_A_LEARNING_STUDENT`, `WA_NO_SENDER` on `EP-WA-12`) run in the mock.
2. **Writes and derived totals:** The mock updates in-memory arrays and recomputes `paid_paise` and `completed_classes` in JS. The real API enforces immutability and updates caches atomically inside D1 `db.batch()` triggers.
3. **No background automation:** The mock has no cron scheduler, no real WhatsApp sending, no lease expiry, and no nightly reconciliation check. Two short timers (`8 s` sender link → `connected`; `5 s` group creation → `ready`; `10 s` Spare number timeout) simulate async state changes.
4. **Estimates (`EP-WA-12` and dry runs):** The mock always calculates `20 seconds × count` from the current clock and ignores real hourly/daily caps, random gaps, sending hours, and cross-branch queues.
5. **Files:** On web, uploaded files stay in browser memory; on Android, `EP-FILE-01` returns a mock key without persisting real bytes, and `EP-FILE-02` returns a built-in placeholder image.
6. **Persistence and sessions:** Data resets to the chosen dataset (`demo`/`seed`/`empty`) on reload. Auth runs solely via the local-only `POST /api/test/session` route; no real Google OAuth ID token is verified, and single-tab browser mock cannot emulate simultaneous multi-user session revocation (`T-E2E-10`).
7. **Idempotency replay:** The mock accepts `Idempotency-Key` headers without persisting a 48-hour `idempotency_keys` table or returning `409 IDEMPOTENCY_CONFLICT` / `Idempotent-Replay: true` (tested via `"fail next"` and unit tests).

---

## 7. Needed from the owner before the backend track (`docs/14` §14, `docs/15` §1)

### Before Phase 1 starts

1. **Cloudflare account** (free plan) for Workers, D1 databases, and R2 buckets.
2. **Google Cloud project** (for the Web and Android OAuth clients behind "Sign in with Google").
3. **Private GitHub repository** (source code, CI, and weekly backup workflow).
4. **Web address** (`<APP_DOMAIN>`): either a custom domain added to Cloudflare (recommended) or the free `workers.dev` address.
5. **Name of the second branch** (replaces the placeholder `branch2` and prefix `PM2`).
6. **Owner's Google (Gmail) address** (for the first Super Admin account).

### Needed alongside closing the frontend track

7. **Android Expo Go phone test:** Run `pnpm --filter @pulikkal/mobile start`, walk the 36-row sheet in `docs/reports/frontend-F18-qa-tester.md` on a small (`~360 dp`) and large (`~412 dp`) Android phone at 100% and 130% font scale, and report any failed rows.
8. **Web `.xlsx` test (`V-4`):** Try uploading a real `.xlsx` file saved from Microsoft Excel on `/b/pulikkal/students/import` in mock mode.
9. **Confirm open `D-078`–`D-088` decisions** and review the Malayalam template drafts in `/b/pulikkal/whatsapp/templates` before Phase 4/go-live.

---

## 8. Next: the backend track (turning `[m]` into `[x]`, `docs/17` §6)

Once the owner completes the Expo Go phone check and the `architect` records the settled points below and closes §16, the `orchestrator` returns to rule 1 of `docs/14-build-plan.md` §1 and runs the remaining tasks in phase order:

1. **Phase 0 remaining:** `P0-T03` (CI + pre-commit secret check), `P0-T09` (Hono API skeleton + `wrangler.jsonc` + Workers-pool Vitest), `P0-GATE`.
2. **Phase 1 backend & staging:** `P1-T01` (Cloudflare & Google resources), `P1-T02` & `P1-T03` (central & branch D1 migrations/triggers/seeds), `P1-T04`, `P1-T05` (API Google sign-in), `P1-T06`–`P1-T08` (role, branch, idempotency middleware), `P1-T13` (central admin API), `P1-T14` (isolation/role matrix suites), `P1-T15` (staging deploy), `P1-T12` (minimal Windows `.exe` sign-in proof, settles `V-6`), `P1-GATE`. Re-run `P0-T10`, `P1-T05`, `P1-T16`, `P1-T17`, `P1-T19` against the real API → `[x]`.
3. **Phase 2 backend:** `P2-T02`–`P2-T05`, `P2-T07` (settles `V-2`), `P2-T08`, `P2-T14` (`pnpm e2e` on real API), `P2-GATE`. Turn `P2-T09`–`P2-T13` `[m]` → `[x]`.
4. **Phase 3 backend (incl. `D-073`):** `P3-T02`–`P3-T07`, `P3-T18`–`P3-T20`, `P3-T16`, `P3-GATE`. Turn `P3-T09`–`P3-T15`, `P3-T21`, `P3-T22` `[m]` → `[x]`.
5. **Phase 4 WhatsApp core & VPS:** `P4-T03`–`P4-T14`, `P4-T18`–`P4-T21` (including real-phone staging tests & `V-8`), `P4-GATE`. Turn `P4-T15`–`P4-T17` `[m]` → `[x]`.
6. **Phase 5 groups, Road Safety & reminders:** `P5-T02` (settles `V-1`, `V-7`)–`P5-T09`, `P5-T15`, `P5-T16`, `P5-GATE`. Turn `P5-T10`–`P5-T14` `[m]` → `[x]`.
7. **Phase 6 money, salary, dashboards & reports:** `P6-T02`–`P6-T08`, `P6-T15`, `P6-GATE`. Turn `P6-T09`–`P6-T13` `[m]` → `[x]`.
8. **Phase 7 Android release & real-API check:** Add `@react-native-google-signin/google-signin` (settles `docs/10` §14 point 2), add `.ttf` fonts + `expo-image-picker` config plugin, run `P7-T14` (EAS APK + OTA update, verifies `T-MOCK-03` on release bundle), repeat `P7-T15` on staging API, turn `P7-T01`–`P7-T13`, `P7-T15` → `[x]`, `P7-GATE`.
9. **Phase 8 Windows `.exe`, backups, migration & go-live:** `P8-T01`, repeat `P8-T02`–`P8-T04` on real API (`T-OPS-11..14`, turning `[m]` → `[x]`), `P8-T05`–`P8-T13`, `P8-GATE`, `P8-T14`.

---

## For the architect

Per `F19-S01`, none of `docs/00-index.md`, `docs/10-mobile-app.md`, or `docs/16-decisions-log.md` was edited in this step. The `architect` should record the settled points below and close `docs/14-build-plan.md` §16 once the owner confirms the Android phone checks:

### Verify-at-build-time points (`docs/00-index.md` §7)

- **`V-3` (Expo SDK version):** Observed in `F15`: `expo ~58.1.4` (SDK 58), `react 19.3.0`, `react-native 0.88.2`, `expo-router ~58.1.1`; New Architecture is enabled by default. Record in `docs/10` §2 & §14.
- **`V-4` (`read-excel-file` in Vite build):** `read-excel-file/browser` compiles cleanly into a lazy `20.3 kB` gzip chunk in `apps/web/dist` (F08, F14). Owner still needs to confirm reading a real `.xlsx` file saved from Excel.
- **`V-10` (Interface library details):** Settled in F03–F04 (`motion 12.43.0`, `lucide-react 0.475.0` with all 39 icons present, `tailwindcss 4.3.5`, `@fontsource/*`, Radix UI primitives via `D-066`–`D-068`, `@hookform/resolvers` via `D-072`).
- **`V-14` (Contrast ratios):** Re-verified mathematically in F04 — all allowed text pairs ≥ 4.5:1; `Select` placeholder upgraded to `textMuted` (`D-071`).
- **`V-15` (pnpm install layout for Expo):** `nodeLinker: hoisted` was set in `pnpm-workspace.yaml` in F01 (no `.npmrc` file needed in pnpm 10); in F15, `expo export --platform android` bundled `@pulikkal/shared` and `@pulikkal/mock-api` cleanly with no custom `metro.config.js`.
- **`V-16` (Mock stripping in production build):** Verified for web (`T-MOCK-03`: 0 matches in `apps/web/dist` without needing a Vite alias, via `@pulikkal/shared/test-session` subpath split). Still open for Android release bundle (`P7-T14`).
- **`V-17` (Expo Go compatibility of Android packages):** All `docs/10` §2 packages except `google-signin` installed via `expo install` for SDK 58 and bundle cleanly in `expo export`; physical Expo Go runtime verification awaits the owner.
- **`V-18` (`.env.development` loaded by Expo):** Confirmed in F15 — Expo CLI logged `env: load .env.development` and `env: export EXPO_PUBLIC_API_MODE`.
- **`V-19` (`adb` resize/font commands):** Not tested (no connected `adb` device); fallback of two physical phones and the phone's own font setting is prepared in `docs/reports/frontend-F18-qa-tester.md`.
- **`V-20` (`pnpm --filter web`):** Confirmed in F01 (`pnpm --filter web` selects `@pulikkal/web`; full scoped name `@pulikkal/web` also works everywhere).

### Android build-time points (`docs/10-mobile-app.md` §14)

1. **Point 1 (`V-3`):** Expo SDK 58 (`~58.1.4`), New Architecture on by default (ready to record).
2. **Point 2 (Google sign-in plugin & `signIn()` shape):** Deferred to backend track (`P7-T02`/`P7-T14` development build).
3. **Point 3 (Malayalam system font on Android):** Awaits owner check on `MOB-WA-STATUS` in Expo Go.
4. **Point 4 (Reanimated reduced-motion hook):** Confirmed in F15 — `useReducedMotion` exported directly from `react-native-reanimated@4.7.1` (ready to record).
5. **Point 5 (Offline mutations never queue silently):** Configured in `app/_layout.tsx` (`retry: 0`, `networkMode: 'always'`); aeroplane-mode runtime confirmation awaits owner check `E1`.
6. **Point 6 (`expo-print` receipt HTML fonts):** Awaits owner check on `MOB-RECEIPT` Share/Print in Expo Go.
7. **Point 7 (React Native `Image` bearer header for `EP-FILE-02`):** Implemented in `MOB-MONEY` (`BillPreview`) for live mode (and blob data URI in mock mode / `MOB-STUDENT-PROFILE`); awaits live API verification.
8. **Point 8 (Minimum Android version of SDK 58):** Confirm exact `minSdkVersion` from Expo SDK 58 prebuild during `P7-T14`.

### Decisions & blocked questions from the track

- **Settled during F01–F16:** `D-062`–`D-077` (all recorded and closed in `docs/16-decisions-log.md`, including `F14-Q-01`..`Q-03`, `F14-FIX-09`, and content-writer questions A–C).
- **Accepted by `architect`, awaiting owner confirmation (`docs/16-decisions-log.md`):** `D-078` (zero-comparison & `money.ts` helper rule), `D-079` (Vitest for `apps/mobile/src/lib`), `D-080` (44 dp SVG Call/WhatsApp icons), `D-081` (extra class fee source on `MOB-CLASS-TAP`), `D-082` (per-body idempotency keys), `D-083` (client-side amount-above-balance check — default, owner may drop), `D-084` (key retention across 5xx/408/409-conflict & sheet reopen; open wording for user guidance after a save with no answer), `D-085` (Android Expo packages approval), `D-086` (no idempotency key on `EP-FILE-01`/`EP-STU-12`; 5 MB = 5,242,880 bytes), `D-087` (`EP-CLS-03` `total_fee_paise` for staff only), `D-088` (`DUPLICATE_PHONE` student list shape & `"Test on —"` stage label — check whether web profile wants `"Test on —"` too).

### Needs

The `architect` records the settled `V-` and `docs/10` §14 points into `docs/00-index.md`, `docs/10-mobile-app.md`, and `docs/16-decisions-log.md`, gathers owner confirmation on `D-078`–`D-088` and the Expo Go phone sheet (`docs/reports/frontend-F18-qa-tester.md`), and closes the frontend-first track in `docs/14-build-plan.md` §16.
