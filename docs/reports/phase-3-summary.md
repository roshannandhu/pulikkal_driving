# Phase 3 Summary · Classes, Fees, Instructor Collection, and First Dashboard (Stage B04)

**Status:** Complete (Phase 3 Gate **Pass**, `0` open `must fix`)
**Date:** `2026-12-24`

## What Was Built and Checked
- **API Endpoints (`apps/api/src/modules/`):**
  - **Classes (`classes/`):** `EP-CLS-01` (`GET /api/students/:id/classes`), `EP-CLS-02` (`POST /api/students/:id/classes` with idempotency, instructor today/yesterday + own-student guards, `enrol_date` bound, `SAME_DAY_CLASS` soft rule, `course_completed` audit), `EP-CLS-03` (`POST /api/students/:id/extra-classes` with `StudentLite`-safe response omitting `total_fee_paise` for instructors, `can_add_extra_classes` check, and atomic increment).
  - **Payments, Receipts, Dues & Instructor Collection (`payments/`):** `EP-PAY-01` (`GET /api/payments` with `collected_by_staff_id` & `handed_over_on` joins and full filtered totals), `EP-PAY-02` (`POST /api/students/:id/payments` with receipt counter, `BACKDATE_NOTE_REQUIRED`, single `d1.batch()` + triggers), `EP-PAY-03` (`POST /api/students/:id/refunds`), `EP-PAY-04` (`GET /api/payments/:id`), `EP-PAY-05` (`POST /api/payments/:id/void` atomic void with trigger concurrency safety -> `409 ALREADY_VOIDED`), `EP-PAY-06` (`GET /api/dues`), `EP-PAY-09` (`POST /api/students/:id/collect`), `EP-PAY-10` (`GET /api/cash-with-instructors`), `EP-PAY-11` (`POST /api/cash-handovers` with `UNIQUE(payment_id)` -> `409 WRONG_STATUS`), and `EP-PAY-12` (`GET /api/cash-handovers`).
  - **Dashboards (`dashboard/`):** `EP-DASH-01` (`GET /api/dashboard` with fee income, previous month, student counts, outstanding/collection ratio, `tests: { learners, driving }`, `docs/12 §6.3` filtered `activity`, 6-month `trend`, and `expense_breakdown`), `EP-DASH-02` (`GET /api/dashboard/instructor` using `toStudentLite` with `balance_paise` & `extra_class_fee_paise`).
  - **Branch Payment QR & Instructor Switches (`settings/`, `students/`, `staff/`):** `EP-SET-03` (`GET /api/settings/payment-qr`), `EP-STU-18` (`POST /api/students/:id/stage` with `TEST_BEFORE_30_DAYS` enforced when `learners_passed_on` is null and `placement: null, unplaced: null` until B07), `EP-STU-19` (`POST /api/students/enrol`).
- **Database Confirmation (`P3-T18`):** Confirmed `0001_init.sql`, `0002_triggers.sql`, and `0003_seed.sql` already contain `payments.collected_by_staff_id`, `cash_handovers`, `cash_handover_items`, triggers, `extra_classes` template kind, and setting defaults from `P1-T03`.
- **Web Recheck & Fixes (`apps/web/src/features/`):**
  - Re-checked `P3-T09`–`P3-T15`, `P3-T21`, `P3-T22`, `P3-T24` against the real API via Playwright (`e2e/real/phase-3.spec.ts`, `e2e/real/responsive-phase-3.spec.ts` across `360`, `768`, `1024`, `1280`, `1920` px).
  - Closed responsive/contrast findings in `PaymentsTable.tsx` (voided-row contrast `4.83:1` and responsive `hideBelow` columns so `Receipt`/`Cancel` actions fit unclipped at `768`, `1024`, `1280`, and `1920` px), `dash-instructor.page.tsx` (`xl:grid-cols-4`), and `dash.page.tsx` (unclipped `"December"` selector).

## Gate Results & Reports
- `pnpm lint` → clean (`0` errors)
- `pnpm typecheck` → clean (`0` errors)
- `pnpm test -- --maxWorkers=2` → `154` files, `939` passed, `0` failed
- `pnpm --filter @pulikkal/api test` → `16` files, `61` passed, `0` failed (includes `T-CLS-01`–`15`, `T-FEE-01`–`08`, `10`–`14`, `18`–`28`, `T-DSH-02`–`04`, `13`–`15`, `T-STU-29`–`31`, `T-VAL-06`, `T-ROLE-04`–`06`, `10`, `13`–`18`, `T-ISO-01`–`03`, `06`)
- `pnpm --filter @pulikkal/web build` → succeeded (`11.29s`)
- `pnpm e2e` → `27` passed, `0` failed (across `360`, `768`, `1280` px)
- Checker reports: `docs/reports/backend-B04-code-reviewer.md` (**Pass**), `docs/reports/backend-B04-isolation-and-money-reviewer.md` (**Pass**), `docs/reports/backend-B04-responsive-checker.md` (**Pass**).

## Deferred / Excluded per Stage Scope
- `T-FEE-09` (WhatsApp outbox enqueueing -> Stage B05 `P4-T05`).
- `T-FEE-15`–`17` (balance reminders -> Stage B07) and `EP-STU-20` / `EP-STU-07` group placement (Stage B07).
- Staging R2 buckets and staging deploy of Stage B04 (R2 postponed by owner).
