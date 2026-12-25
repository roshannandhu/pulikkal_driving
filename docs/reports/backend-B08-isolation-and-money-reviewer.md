# Stage B08 Isolation, Role, Money, and Privacy Review

**Reviewer agent:** `isolation-and-money-reviewer` (executed per `backend-prompt.md` §5 rule 2 after `docs/agents/isolation-and-money-reviewer.md`)
**Scope:** Stage B08 (`P6-T02..P6-T06`, `P6-T08`, `P6-T18..P6-T21`, `P6-T24` across `apps/api/migrations/branch/0005_vehicle_log_and_jobs.sql`, `apps/api/src/db/branch.schema.ts`, `apps/api/src/lib/errors.ts`, `apps/api/src/middleware/branch.ts`, `apps/api/src/modules/{transactions,staff/salary.service.ts,vehicle-log,jobs,dashboard,admin/overview.service.ts,audit,reports,settings}`, `apps/api/test/matrix/{isolation,roles}.test.ts`)
**Note:** `P6-T07` (`Depends on P5-GATE`) and `P6-T16` (`Depends on P6-T04, P5-T22`) were explicitly skipped by the owner until B07; `P6-GATE` remains `[ ]` for them.
**Verdict:** **PASS with 0 `must fix` findings** (`0` open `should fix`).

---

## Findings

### `must fix`
None.

### `should fix`
None.

---

## Checked and Sound

1. **Branch separation (`AGENTS.md` rule 2, `docs/02 §4`, `docs/12 §1`):**
   - `Get-ChildItem -Recurse -File apps/api/src -Include *.ts | Select-String -Pattern "DB_BRANCH_|FILES_|c\.env\."` confirmed only `apps/api/src/middleware/branch.ts` and `apps/api/src/env.ts` reference `DB_BRANCH_*` or `FILES_*`.
   - `apps/api/src/modules/dashboard/routes.ts:50` reads `c.env.DB_CENTRAL` (central sender status only) for `EP-DASH-03` alerts, while all branch queries run strictly through `c.var.db` / `c.var.d1`.
   - `EP-ADM-07` (`apps/api/src/modules/admin/overview.service.ts:67`) uses `openBranchD1ByBinding` from `middleware/branch.ts` read-only across active branches, restricted to `super_admin` (`packages/shared/src/permissions.ts`), performing zero cross-branch writes (`T-ISO-08` passes in `apps/api/test/dashboard/dashboard.test.ts`).
   - `apps/api/test/matrix/isolation.test.ts` (`T-ISO-01`, `T-ISO-02`, `T-ISO-03`, `T-ISO-10`) tests every route in `permissions.ts`, including all Stage B08 endpoints (`EP-TXN-*`, `EP-STF-05..08`, `EP-VEH-*`, `EP-JOB-*`, `EP-DASH-03`, `EP-ADM-07`, `EP-AUD-01`, `EP-REP-01`).

2. **Roles & `vehicle_incharge` isolation (`AGENTS.md` rule 3, `D-109`):**
   - No server or client permission check uses `!== 'instructor'` to grant staff privileges (verified by repository-wide regex search; the only match is query-param key filtering `k !== 'instructor'` in `past-students.page.tsx:94`).
   - `vehicle_incharge` reaches only `EP-AUTH-03`, `EP-AUTH-04`, and `EP-VEH-01..03` (`T-ROLE-18` generated across all endpoints in `roles.test.ts`). `EP-VEH-02` scopes `listVehicleLogs` to `actor.staff_id` and `isOffice = false` omits `"By vehicle"` and `"Driver expense"` breakdowns (`T-ROLE-21`). `EP-VEH-03` binds `driver_staff_id` strictly from `actor.staff_id`, rejecting client body/query impersonation (`T-ISO-11`).
   - `instructor` is blocked (`403 FORBIDDEN`) from transactions, salary, vehicle logs, paperwork jobs, reports, branch audit, alerts, and admin overview (`roles.test.ts`).
   - Switched-off users have all sessions revoked in `db.batch()` (`admin/service.ts:522`) and fail immediately on the next request (`T-E2E-10`).

3. **Money & ledger permanence (`AGENTS.md` rules 4–5, `D-108`, `D-110`):**
   - `0005_vehicle_log_and_jobs.sql` adds `vehicle_logs_guard_update`, `vehicle_logs_no_delete`, `paperwork_jobs_no_delete`, `transactions_no_delete`, `transactions_linked_guard`, `transactions_job_guard`, and `paperwork_jobs_guard_fee`.
   - Direct edits/voids on linked `transactions` rows (`vehicle_log_id IS NOT NULL` or `job_id IS NOT NULL`) are refused by both `transactions/service.ts` (`409 LINKED_ENTRY`) and `transactions_linked_guard` (`T-TXN-06`, `T-TXN-09`).
   - Cancelling a `vehicle_logs` row (`EP-VEH-04`) voids the log and all its linked `transactions` rows in a single `d1.batch()` with `audit_log` (`vehicle-log/service.ts:307-337`); cancelling a `paperwork_jobs` payment (`EP-JOB-06`) or job (`EP-JOB-04`) commits with `audit_log` in one `d1.batch()` (`jobs/service.ts:319`, `503`).
   - Zero code in `apps/api/src/modules` writes `students.paid_paise` or `students.completed_classes`; integer paise arithmetic and IST `todayBusinessDate()` are used throughout.

---

## `docs/12` Section 12 Checklist (Questions 1–13)

1. **Only `middleware/branch.ts` reads branch bindings?** **Yes** (`branch.ts` & type definitions in `env.ts` only; enforced by ESLint).
2. **Every branch endpoint has passing `T-ISO` and `T-ROLE` tests?** **Yes** (`isolation.test.ts` and `roles.test.ts` dynamically cover every `permissions.ts` entry; Stage B08 endpoints removed from `LATER_STAGE_ENDPOINTS`).
3. **Can an instructor obtain restricted student/fee/note/message fields?** **No** (`instructor` receives 403 on all B08 endpoints and no B08 route alters `StudentLite`).
4. **Any disallowed `UPDATE`/`DELETE` on immutable tables or linked transactions?** **No** (`vehicle_logs_no_delete`, `transactions_no_delete`, `paperwork_jobs_no_delete`, `transactions_linked_guard`, plus application `LINKED_ENTRY` checks verified).
5. **Any code writes `students.paid_paise` or `students.completed_classes`?** **No** (`Select-String` returned zero writes in `apps/api/src/modules`).
6. **Can a business action fail because WhatsApp is unavailable?** **No** (no B08 endpoint writes to WhatsApp or blocks on gateway).
7–8. **WhatsApp duplicate/cap concurrency?** **N/A for B08 scope** (no WA send/enqueue changes in B08; B05 suites still run in `pnpm --filter @pulikkal/api test`).
9. **Any secret in repo or client bundle?** **No** (`pnpm lint` runs static secret check `T-SEC-04` cleanly).
10. **Month totals equal sum of rows & Super Admin combined totals equal sum of branches?** **Yes** (verified in `T-TXN-06`, `T-DSH-01/05`, `T-ISO-08`, `T-VEH-07`, `T-JOB-07`, `T-REP-01..07`, and `e2e/real/phase-6.spec.ts`).
11. **Instructor `D-073`/`D-093`/`D-094` limits intact?** **Yes** (unchanged since B04; B04 checks still pass).
12. **Vehicle In-charge (`D-109`) strictly limited to `EP-AUTH-03/04` and `EP-VEH-01..03` & no `"!== 'instructor'"` checks?** **Yes** (verified by `T-ROLE-18..21`, `T-ISO-11`, `T-E2E-22`, and repo grep).
13. **Vehicle log & paperwork money counted once in `transactions` and removed on cancel (`D-108`, `D-110`)?** **Yes** (verified in `T-TXN-09`, `T-VEH-05/07`, `T-JOB-05/07`, and `T-E2E-23/24` against real local D1).

---

## Not Checked
- `P6-T07` nightly reconcile / cleanup (`T-OPS-07` daily WA clean-up) and `P6-T16` test lists/reminders (`T-E2E-21`) were skipped per owner instruction (wait for B07).
- Staging deployment & real Cloudflare R2 bucket isolation (R2 postponed by owner; local Miniflare R2 simulated).
