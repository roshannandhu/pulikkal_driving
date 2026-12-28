# Stage B13 Isolation & Money Review (`P6-T27`, D-116)

- **Reviewer:** `isolation-and-money-reviewer` subagent (`08548990-e049-4634-84cd-44d8bef4e394`)
- **Verdict:** **PASS** (0 Must Fix, 2 Should Fix — both closed)

## Verified Checks

1. **Branch isolation of alert counts — SOUND**
   - All three new counts (`test_failed`, `test_passed`, `licence_issued_recent`) run inside the existing `SELECT ... FROM students` query on the injected `branchD1` (`c.var.d1!` on `EP-DASH-03`, per-branch `openBranchD1ByBinding` inside `EP-ADM-07`).
   - Verified in `apps/api/test/dashboard/d116.test.ts` (`T-DSH-17`) with distinct counts in `pulikkal` `(1, 1, 1)` vs `branch2` `(2, 0, 0)` on both `EP-DASH-03` and `EP-ADM-07`, and IST midnight boundary `2026-12-20T19:00:00Z`.

2. **Role enforcement — SOUND**
   - `EP-DASH-03` remains `SA_ST` (`super_admin`, `staff`); `EP-ADM-07` remains `SA`; `RECONCILE_MISMATCH` remains `super_admin` only.
   - `instructor.a@test` and `vehicle.a@test` receive `403 FORBIDDEN` on `EP-DASH-03` (verified in `d116.test.ts` and `roles.test.ts`).
   - `EP-STU-18` still returns `StudentLite` only and returns `403 FORBIDDEN` once `licence_issued` makes the student past.

3. **No money rows, cache columns, or `wa_outbox` rows written — SOUND**
   - `alerts.service.ts` and `reports/queries.ts` are strictly read-only.
   - `EP-STU-04`, `EP-STU-07`, `EP-STU-08`, `EP-STU-18`, and `EP-STU-21` write no money, class, cache-column (`paid_paise`, `completed_classes`), or `wa_outbox` rows on stage changes or Undo.

4. **Branch binding isolation (`T-ISO-06`) — SOUND**
   - Zero references to `DB_BRANCH_*` or `FILES_*` outside `apps/api/src/middleware/branch.ts` and `apps/api/src/env.ts`; enforced by `eslint apps/api`.

## Findings

### Must Fix
- None.

### Should Fix (all closed)
1. **Closed:** `apps/api/test/dashboard/d116.test.ts` now asserts `error.code === 'FORBIDDEN'` on `EP-DASH-03` for `instructor.a@test` and `vehicle.a@test`, and asserts `ovBranch2` omits `LICENCE_ISSUED_RECENT`.
2. **Closed:** `T-STU-38` and `T-STU-39` in `apps/api/test/dashboard/d116.test.ts` now assert `payments`, `class_log`, `SUM(paid_paise)`, `SUM(completed_classes)`, and `wa_outbox` remain completely unchanged across every forward and back stage call.
