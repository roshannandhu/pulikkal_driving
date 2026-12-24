# Stage B04 Code Review Findings (Final)

**Verdict: Pass** (0 open `must fix`, 0 open `should fix`)

Reviewed Stage B04 (Phase 3: Classes, Fees, Instructor Collection, Dashboards, Instructor Switches) against `docs/03-data-model.md`, `docs/04-business-rules.md`, `docs/05-api-reference.md`, `docs/12-security-and-permissions.md`, `docs/13-testing-and-qa.md`, `docs/14-build-plan.md`, and `backend-prompt.md` §5 and §6 B04.

---

## Closed Findings

### Must Fix (All Closed)
1. **`pulikkal/no-unsafe-sql-concat` in `payments/queries.ts` and `dashboard/queries.ts` — Closed.**
   - `apps/api/src/modules/payments/queries.ts` uses static parameterized SQL (`?1 IS NULL OR ...`) and Drizzle `inArray(...)` in `findPaymentsForHandover`.
   - `apps/api/src/modules/dashboard/queries.ts` uses static parameterized SQL and Drizzle `inArray(...)`.
2. **`EP-STU-18` `TEST_BEFORE_30_DAYS` when `learners_passed_on` is `null` — Closed.**
   - `apps/api/src/modules/students/service.ts:1364-1386` enforces `TEST_BEFORE_30_DAYS` (`409 CONFIRM_REQUIRED`) whenever `!effectivePassedOn || diffDays(effectivePassedOn, req.test_date) < 30`, covered in `apps/api/test/dashboard/dashboard.test.ts:169-174`.
3. **`listVisibleRecentActivity` action filter drift in `dashboard/queries.ts` — Closed.**
   - `apps/api/src/modules/dashboard/queries.ts:303-353` (with `db: BranchDb` passed from `dashboard/routes.ts:21` -> `dashboard/service.ts:27, 45`) queries via Drizzle `inArray(auditLog.action, [...VISIBLE_ACTIVITY_ACTIONS])`, keeping `VISIBLE_ACTIVITY_ACTIONS` (`dashboard/queries.ts:9-28`, exact match to `docs/12` §6.3) as the single source of truth and removing `RawAuditJoined`.

### Should Fix (All Closed)
1. **`EP-PAY-05` concurrent double-void race — Closed.** `apps/api/src/modules/payments/service.ts:391-396, 434-442` relies on `payments_guard_update` (`PAYMENT_IMMUTABLE` -> `409 ALREADY_VOIDED`), verified in `apps/api/test/payments/payments.test.ts:336-349`; `apps/api/src/lib/errors.ts:93-95` maps `cash_handover_items.payment_id` `UNIQUE` constraint errors to `409 WRONG_STATUS`.
2. **Phase 3 test coverage (`T-CLS-12`, `T-ROLE-06`, `T-FEE-12`, `T-ROLE-17`) — Closed.** Verified in `apps/api/test/classes/classes.test.ts:365-391, 429-447`, `apps/api/test/payments/payments.test.ts:351-382`, and `apps/api/test/dashboard/dashboard.test.ts:168-241`.
3. **Duplicated helpers in `students/service.ts` — Closed.** `apps/api/src/modules/students/service.ts:38-39` reuses `parseOffsetCursor` and `storeIdempotencySummary` from `apps/api/src/lib/http.ts`.

---

## Strict Checks Summary

1. **Branch binding isolation (`T-ISO-06`):** **Pass** — only `apps/api/src/middleware/branch.ts` and `apps/api/src/env.ts` reference `DB_BRANCH_*` or `FILES_*`.
2. **Single atomic `d1.batch()` / `db.batch()`, no direct counter writes:** **Pass** — all multi-row writes commit data, `audit_log`, and `idempotency_keys` atomically in one batch, and no code writes `students.paid_paise` or `students.completed_classes`.
3. **Ledger & audit immutability:** **Pass** — no `UPDATE`/`DELETE` on `class_log`, `cash_handovers`, `cash_handover_items`, or `audit_log`; `payments` has only the single void `UPDATE` (`payments/service.ts:391-396`).
4. **Docs compliance & stage scope (`B05`–`B08`):** **Pass** — all B04 endpoints (`EP-CLS-01..03`, `EP-PAY-01..06, 09..12`, `EP-DASH-01..02`, `EP-SET-01, 03`, `EP-STU-18, 19`, `EP-STF-04`, `EP-AUTH-04`) and `PaymentsTable.tsx` match schemas, roles, instructor restrictions, error/status codes, and stage boundaries (`roles.test.ts` confirms no B05–B08 routes registered).
5. **Workspace rules / lint:** **Pass** on static inspection (`pulikkal/no-unsafe-sql-concat`, `no-direct-branch-binding`, `no-dangerously-set-inner-html`).

---

## Scope & Verification Notes
- **Inspected:** `apps/api/src/{index,env}.ts`, `middleware/{branch,headers,idempotency}.ts`, `lib/{errors,http,time,r2}.ts`, `wa/enqueue.ts`, `modules/classes/*`, `modules/payments/*`, `modules/dashboard/*`, `modules/settings/*`, `modules/students/{queries,mappers,service,routes}.ts`, `modules/staff/{queries,mappers,service,routes}.ts`, `modules/auth/routes.ts`, `modules/files/service.ts`, `apps/api/test/{classes/classes,payments/payments,dashboard/dashboard,matrix/roles,matrix/isolation,seed}.ts`, `packages/shared/src/{errors,permissions,student-rules}.ts`, `packages/shared/src/schemas/{classes,payments,dashboard,settings,staff,students}.ts`, `apps/web/src/features/payments/components/{PaymentsTable,PaymentRecordedBy}.tsx`, and `eslint.config.mjs`.
- **Not verified directly by subagent (verified separately by orchestrator):** `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pulikkal/api test`, `pnpm e2e`, and live `curl` checks.
