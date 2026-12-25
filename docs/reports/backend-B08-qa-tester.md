# Stage B08 QA Test Report

**Agent:** `qa-tester` (executed per `backend-prompt.md` §5 rule 2 after `docs/agents/qa-tester.md`)
**Scope:** Stage B08 test suites (`P6-T15` and Phase 6 checks across `@pulikkal/api`, `@pulikkal/web`, and `e2e/real/phase-6.spec.ts`)

---

## 1. Stage B08 Failures
None (`0` failed in `@pulikkal/api`, `0` failed in `xlsx-export` / `ExportExcelButton`, `0` failed in `e2e/real/phase-6.spec.ts`, `0` failed in `e2e/real/responsive-phase-6.spec.ts`).

---

## 2. Suite Counts (Latest Observed Runs)

- **`pnpm --filter @pulikkal/api test` (Workers pool + real D1 migrations/triggers):** `23 files passed (23), 77 tests passed (77), 0 failed`
  - `test/money/transactions.test.ts`: `2 passed` (`T-TXN-01..10`)
  - `test/money/salary.test.ts`: `1 passed` (`T-SAL-01..07`)
  - `test/vehicle-log/vehicle-log.test.ts`: `2 passed` (`T-VEH-02..08`, `T-ROLE-19`, `T-ROLE-21`, `T-ISO-11`)
  - `test/jobs/jobs.test.ts`: `2 passed` (`T-JOB-02..08`)
  - `test/dashboard/dashboard.test.ts`: `3 passed` (`T-DSH-01..07`, `T-DSH-11`, `T-DSH-13..15`, `T-ISO-08`)
  - `test/reports/reports.test.ts`: `1 passed` (`T-DSH-09`, `T-REP-01..07`)
  - `test/students/settings.test.ts`: `2 passed` (`T-DSH-10`, `T-VEH-01`, `T-JOB-01`)
  - `test/students/staff.test.ts`: `1 passed` (`T-SAL-08`, `T-ROLE-03`, `T-ROLE-11`)
  - `test/db/migrations.test.ts`: `4 passed` (`T-OPS-01`, `T-VEH-04`, `T-VAL-05`, `T-FEE-11`, `T-CLS-11`)
  - `test/matrix/isolation.test.ts`: `3 passed` (`T-ISO-01..03`, `T-ISO-10`)
  - `test/matrix/roles.test.ts`: `4 passed` (`T-ROLE-01`, `T-ROLE-02`, `T-ROLE-09`, `T-ROLE-12`, `T-ROLE-18`)
  - `test/admin/vehicle-incharge.test.ts`: `3 passed` (`T-ROLE-20`)
- **`pnpm --filter @pulikkal/web test src/lib/xlsx-export.test.ts src/components/export/ExportExcelButton.test.tsx`:** `2 files passed (2), 24 tests passed (24), 0 failed`
  - `src/lib/xlsx-export.test.ts`: `9 passed` (`T-XLS-01..07`)
  - `src/components/export/ExportExcelButton.test.tsx`: `15 passed` (`T-XLS-08`, `T-XLS-09`)
- **`pnpm test -- --maxWorkers=1` (full workspace):** `161 files passed, 1 failed (162 total); 958 tests passed, 1 failed (959 total)`
  - The single failure was pre-existing `apps/web/src/components/shell/shell-and-login.test.tsx:255` (`waitFor` 1000ms timeout while lazy-loading `LoginPage` during full 162-file run); standalone `pnpm --filter @pulikkal/web test src/components/shell/shell-and-login.test.tsx` passed `21/21` in `4255 ms`.
- **`npx playwright test -c e2e/playwright.config.ts e2e/real/phase-6.spec.ts`:** `15 passed (15), 0 failed` across `360`, `768`, and `1280` px (`T-E2E-09`, `T-FILE-03`, `T-E2E-10`, `T-E2E-13`, `T-E2E-22..25`).
- **`npx playwright test -c e2e/playwright.config.ts e2e/real/responsive-phase-6.spec.ts`:** `3 passed (3), 0 failed` across `360`, `768`, `1280`, and `1920` px.
- **`pnpm e2e` (all real-API specs together):** `45 passed, 3 failed (48 total)`
  - Stage B08 specs (`phase-6.spec.ts` 15/15 and `responsive-phase-6.spec.ts` 3/3) passed `18/18`.
  - Pre-existing unrelated failures: `phase-4.spec.ts` at `[real-768]` and `[real-1280]` failed line 174 (gateway `sentMessages` check on later widths, leaving `Number of classes` un-restored before `[real-1280] phase-2.spec.ts:54` failed expecting `0 / 25`).
- **`pnpm --filter @pulikkal/web build` (`T-OPS-10` bundle budget):** Initial `index-CHnbTtla.js` is `240.61 kB` gzipped (`<= 250 kB`), `login.page-CJdR6BRs.js` `4.20 kB`, and `write-excel-file` is lazy-loaded in separate `browser-*.js` chunks (`7.94 kB`–`16.72 kB` gzipped).

---

## 3. Not Tested / Waiting for Later Stages
- **`P6-T07` (Nightly check & clean-up, daily scheduler step, `T-OPS-07` cleanup):** Skipped per owner instruction (`Depends on P5-GATE`, waits for B07).
- **`P6-T16` & `T-E2E-21` (Dashboard test lists `"Remind"` action & test reminder templates):** Skipped per owner instruction (`Depends on P5-T22`, waits for B07).
- **Staging deploy & live R2 checks:** Omitted per owner instruction (R2 postponed).
