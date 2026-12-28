# Stage B13 Code Review (`P6-T27`, D-116)

- **Reviewer:** `code-reviewer` subagent (`9a8bd152-7f7c-42c9-9cd8-bfae261b5725`)
- **Verdict:** **PASS** (0 Must Fix, 3 Should Fix — all 3 closed)

## Verified Checks

1. **Three alerts (`TEST_FAILED`, `TEST_PASSED`, `LICENCE_ISSUED_RECENT`) — PASS**
   - Computed in the existing `FROM students` query inside `apps/api/src/modules/dashboard/alerts.service.ts` (no extra round trip).
   - Uses IST dates `today = todayBusinessDate()` and `weekBack = addDays(today, -6)` (`licence_issued_on >= ?3 AND licence_issued_on <= ?1`), never UTC or SQLite `date('now')`.
   - Exact levels, singular/plural messages, links, and ordering after `NO_INSTRUCTOR` and before `RECONCILE_MISMATCH`.
   - `EP-ADM-07` (`overview.service.ts`) reuses `computeBranchAlerts` with no second copy.

2. **`student.stage` audit summaries in `EP-STU-04` and `EP-STU-18` — PASS**
   - `apps/api/src/modules/students/service.ts` imports `STAGE_LABELS` from `@pulikkal/shared/licence-steps`.
   - Both `EP-STU-04` (`updateBranchStudent`, when `auditAction === 'student.stage'`) and `EP-STU-18` (`setInstructorStudentStage`) write `<actor> set the stage of <name> (<code>) to <STAGE_LABELS[stage]>`, never the stored enum.

3. **No second copy of stage labels in `apps/api` — PASS**
   - Deleted stale `apps/api/src/modules/reports/stage-label.ts` (which had been missing `test_failed`).
   - Updated `apps/api/src/modules/reports/queries.ts` to use `STAGE_LABELS` from `@pulikkal/shared/licence-steps`.

4. **Nothing unasked added — PASS**
   - Added only `"./licence-steps": "./src/licence-steps.ts"` to `packages/shared/package.json` as explicitly prescribed by `backend-prompt.md` Stage B13 when the root `@pulikkal/shared` import pulled DOM `client.ts` into `apps/api` `tsc --noEmit`.
   - No new endpoint, table, column, migration, error code, permission row, 7-day setting, undo flag, or dependency.

## Findings

### Must Fix
- None.

### Should Fix (all closed)
1. **Closed:** `e2e/real/phase-2.spec.ts` hardcoded `'2026-12-27'` for learner's test date on a freshly created student (which fails after 2026-12-27). Replaced with `addDays(todayIST(), 7)`.
2. **Closed:** `e2e/real/phase-2.spec.ts` now also checks the `LICENCE_ISSUED_RECENT` alert in the Alerts drawer and verifies clicking it opens `/b/pulikkal/past-students`.
3. **Closed:** `apps/api/test/dashboard/d116.test.ts` now asserts `200` on all three `PATCH` calls in `T-DSH-07` and asserts plural wording for both `TEST_PASSED` (2 students) and `LICENCE_ISSUED_RECENT` (2 licences) in `T-DSH-17`.
