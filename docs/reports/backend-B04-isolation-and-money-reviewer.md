# Stage B04 / Phase 3 Isolation, Role, Money, and Privacy Review

**Reviewer agent:** `isolation-and-money-reviewer`
**Scope:** Stage B04 / Phase 3 (`classes`, `payments`, `dashboard`, `students`, `settings`, `staff`, `middleware/*`, `lib/errors.ts`, `migrations/branch/*`, `packages/shared/src/{permissions.ts,student-rules.ts,schemas/*}`, `test/matrix/*`, `test/{payments,classes,dashboard}/*`)
**Verdict:** **PASS with 0 `[must fix]` findings** (the 5 `[should fix]` concurrency/validation edge cases raised in the initial review were subsequently closed and verified by `code-reviewer`, `pnpm lint`, `pnpm --filter @pulikkal/api test`, and `pnpm test -- --maxWorkers=2`).

---

## Initial Review Findings (Subsequently Addressed)

### `[must fix]`

None.

### `[should fix]` (Closed after initial review)

1. **Concurrent double-void on `EP-PAY-05`** (`payments/service.ts`): `AND voided_at IS NULL` dropped so `payments_guard_update` aborts atomically (`PAYMENT_IMMUTABLE` -> `409 ALREADY_VOIDED`), verified in `payments.test.ts`.
2. **Concurrent cash handover race on `EP-PAY-11`** (`lib/errors.ts`): `UNIQUE constraint failed: cash_handover_items.payment_id` mapped to `409 WRONG_STATUS`.
3. **Concurrent `EP-CLS-03` (`addExtraStudentClasses`) lost update** (`classes/service.ts`): switched to atomic relative increment (`total_classes = total_classes + ?1, total_fee_paise = total_fee_paise + ?2`) and post-batch re-read.
4. **Instructor `EP-CLS-02` `enrol_date` bound** (`classes/service.ts`): enforced `classDate < existing.enrol_date` for all roles including instructors, verified in `classes.test.ts`.
5. **Instructor `EP-STU-18` `TEST_BEFORE_30_DAYS` when `learners_passed_on` is `null`** (`students/service.ts`): enforced `409 CONFIRM_REQUIRED` (`TEST_BEFORE_30_DAYS`) when `learners_passed_on` is null, verified in `dashboard.test.ts`.

---

## Checked and Sound

1. **Branch separation (`AGENTS.md` rule 2, `docs/02 §4`, `docs/12 §1`):**
   - `apps/api/src/middleware/branch.ts` and `apps/api/src/env.ts` are the only files referencing `DB_BRANCH_*` or `FILES_*` (`pulikkal/no-direct-branch-binding`).
   - All Phase 3 routes run `sessionMiddleware -> branchMiddleware -> requireRole(...)` and use only `c.var.db`, `c.var.d1`, `c.var.files`, and `c.var.branch`.
   - `EP-SET-03` (`settings/routes.ts`, `settings/service.ts`) reads `settings.payment_qr` from `c.var.db!` and fetches bytes from the caller's branch bucket `c.var.files!` after `isValidBranchFileKey(qr.file_key)`.
   - `apps/api/test/matrix/isolation.test.ts` (`T-ISO-01`, `T-ISO-02`) verifies every registered branch-scoped route returns `403 BRANCH_FORBIDDEN`, leaves both branch DBs untouched, and logs `branch.forbidden_attempt` in `admin_audit_log`.

2. **Instructor isolation, D-073, D-093, D-094:**
   - `EP-DASH-02`, `EP-STU-01`, `EP-STU-03`, `EP-DASH-04`, `EP-CLS-01..03`, `EP-PAY-09`, and `EP-STU-18` enforce `actor.staff_id !== null && existing.instructor_staff_id === actor.staff_id`, active status, and non-past status (`403 FORBIDDEN` otherwise).
   - `toStudentLite` projects strictly allowed instructor fields (`balance_paise`, `extra_class_fee_paise`, `learners_passed_on`, no `total_fee_paise`/`paid_paise`/`discount_paise`/`notes`/`licence_no`/`wa_blocked`); `EP-CLS-03` omits `total_fee_paise` and rejects `fee_per_class_paise` for instructors; `EP-PAY-09` allows only `cash`/`upi` with `paid_on = today`; `EP-STU-19` applies standard fee with `discount_paise = 0`; `EP-STF-04` permission switches are Super Admin only.

3. **Money & class permanence, triggers, and ledger invariants (`AGENTS.md` rules 4–5):**
   - Zero `UPDATE`/`DELETE` on `class_log`, `cash_handovers`, `cash_handover_items`, or `audit_log`; only the single void `UPDATE` exists on `payments`.
   - Triggers in `0002_triggers.sql` exclusively maintain `students.paid_paise` and `students.completed_classes`.
   - All multi-row writes (`EP-PAY-02`, `EP-PAY-03`, `EP-PAY-05`, `EP-PAY-09`, `EP-PAY-11`, `EP-CLS-02`, `EP-CLS-03`, `EP-STU-18`, `EP-STU-19`) commit in one `d1.batch()`.

4. **Vehicle In-charge (`D-109`) & explicit role checks (`AGENTS.md` rule 3):**
   - `vehicle_incharge` is blocked (`403 FORBIDDEN`) on all Phase 3 routes (`T-ROLE-18`). No "not an instructor" exclusion checks exist.
