# Stage B08 Code Review Report

**Reviewer agent:** `code-reviewer` (executed per `backend-prompt.md` §5 rule 2 after `docs/agents/code-reviewer.md`)
**Scope:** Stage B08 (`P6-T02..P6-T06`, `P6-T08`, `P6-T18..P6-T21`, `P6-T24` across `apps/api/migrations/branch/0005_vehicle_log_and_jobs.sql`, `apps/api/src/db/branch.schema.ts`, `apps/api/src/index.ts`, `apps/api/src/lib/errors.ts`, `apps/api/src/modules/{transactions,staff,vehicle-log,jobs,dashboard,admin,audit,reports,settings}`, `apps/api/test/seed.ts`, `apps/api/scripts/seed-e2e-local.mjs`, `e2e/real/phase-6.spec.ts`). `P6-T07` and `P6-T16` skipped per owner (wait for B07).
**Verdict:** **`pass`** (`0` `must fix`, `0` `should fix`, `1` non-blocking note)

---

## Findings by Heading

### 1. Matches the documents
- `0` issues.
- Schema & triggers in `0005_vehicle_log_and_jobs.sql` and `apps/api/src/db/branch.schema.ts` match `docs/03 §3.8, §3.11, §3.12`: `vehicle_logs`, `paperwork_jobs`, expanded `transactions` (`vehicle_log_id`, `job_id`, `CHECK` constraints, 6 indexes, `transactions_linked_guard`, `transactions_job_guard`), expanded `expense_categories` (`'vehicle'`, `'paperwork'`), and settings defaults (`vehicles`, `paperwork_kinds`).
- `apps/api/src/lib/errors.ts` maps `LINKED_ENTRY` (`409`) and `FEE_BELOW_PAID` (`409`).
- Endpoint contracts (`EP-TXN-01..08`, `EP-STF-05..08`, `EP-VEH-01..04`, `EP-JOB-01..06`, `EP-DASH-01/03`, `EP-ADM-07`, `EP-AUD-01`, `EP-REP-01` across all 15 kinds), permission entries, error codes, and IST bounds match `docs/04`, `docs/05`, and `docs/12`.
- Re-check of `SCR-ADMIN-OVERVIEW` -> `"Open branch"` against the real API surfaced a test timing detail: navigating away from `/b/branch2` before `useDashboard`/`useAlerts` queries run caused `getBranchSlugFromPathname(window.location.pathname)` to return `null` on those two un-awaited requests. Waiting for branch content load in `e2e/real/phase-6.spec.ts` confirmed real navigation has zero errors.

### 2. No more than asked
- `0` issues. No unasked endpoints, tables, dependencies, or premature `P6-T07`/`P6-T16` code added (`EP-DASH-01` test lists were already present from B03/B04 and left untouched).

### 3. Structure
- `0` issues.
- Static parameterized SQL throughout `vehicle-log/queries.ts`, `jobs/queries.ts`, `transactions/queries.ts`, `audit/service.ts`, and `reports/` (`escapeLike` + `ESCAPE '\\'`; `jobs/queries.ts` restricts phone-digit normalized search strictly to numeric-like queries `/^[\d\s+]+$/`).
- Every write commits its rows, `audit_log` entry, and `idempotency_keys` (where applicable) inside a single `d1.batch()` (`transactions/service.ts`, `staff/salary.service.ts`, `vehicle-log/service.ts`, `jobs/service.ts`, `settings/service.ts`).
- Note on `apps/api/src/modules/admin/overview.service.ts`: imports `openBranchD1ByBinding` from `middleware/branch.ts` rather than accessing branch bindings directly.

### 4. Correctness and care
- `0` issues. All API inputs validated at boundary via `parseWithSchema` and shared Zod schemas (`packages/shared/src/schemas/*`). Business dates computed via `todayBusinessDate()` / IST bounds (`audit/service.ts:8-14`). `EP-REP-01` has no range cap or pagination (`T-REP-06`).

### 5. Readability
- `0` issues.

---

## Scope & Omissions
- **Reviewed:** All Stage B08 API modules, migration `0005`, Drizzle schema, shared schema alignment, local E2E seed (`seed-e2e-local.mjs`), and `e2e/real/phase-6.spec.ts`.
- **Not reviewed (out of Stage B08 scope):** `P6-T07` nightly reconcile / clean-up and `P6-T16` dashboard test-reminder lists (skipped until B07).
