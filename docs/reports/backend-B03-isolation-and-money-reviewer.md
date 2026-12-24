# Stage B03 / Phase 2 Isolation, Role, Money, and Privacy Review

**Reviewer agent:** `isolation-and-money-reviewer` (`caea41d7`)
**Scope:** `apps/api/src/modules/{students,settings,staff,files}/*`, `apps/api/src/{index,env}.ts`, `apps/api/src/middleware/*`, `apps/api/src/lib/*`, `apps/api/migrations/branch/*`, `packages/shared/src/{permissions,student-rules,money}.ts`, `packages/shared/src/schemas/*`, `eslint.config.mjs`, `apps/api/test/{matrix,students,db,auth,admin}/*`
**Verdict:** **0 `[must fix]` findings**

---

## Findings

### `[must fix]`
None.

### `[should fix]` (both resolved before Stage B03 close)

1. `EP-STU-17` (`apps/api/src/modules/students/service.ts`): `setBranchStudentDiscount` originally passed `{ pending: true }` into `buildIdempotencyInsertQuery`, creating a race window where concurrent retries could receive `200 { pending: true }`. **Fixed:** `summary_json` is now inserted as `null` inside `db.batch()` until `storeIdempotencySummary` writes `{ student }`, matching `EP-STU-02`.
2. `PUT /api/settings/vehicles` & `PUT /api/settings/paperwork_kinds` (`apps/api/src/modules/settings/queries.ts`): Queried Phase 6 tables (`vehicle_logs`, `paperwork_jobs`) before `P6-T18`. **Fixed:** Added `tableExists(d1, ...)` guards so both keys save safely without 500 errors in Stage B03.

### `[note]`
- `EP-STU-08` and `EP-STU-21` `student_ids` deduplication: **Closed** in `students/service.ts` (`Array.from(new Set(req.student_ids))`).
- `payment_qr.file_key` schema prefix check: **Closed** in `settings/service.ts` using `isValidBranchFileKey`.
- `assertAllRoutesHaveEndpointId`: skips `route.path.includes('*')`; `EP-FILE-02` (`/api/files/*`) explicitly calls `registerRouteMetadata('EP-FILE-02', ...)` and is covered by `roles.test.ts` and `isolation.test.ts`.
- `buildSearchCondition` for instructors allows matching `licence_app_no` / `licence_no` per `docs/05 EP-DASH-04`, while `toStudentLite` / `toSearchResultItem` omit all sensitive fields.
- `PATCH /api/students/:id` `isCategoryOffered` check when `category` changes without `licence_class`: **Closed** in `students/service.ts`.
- `T-ISO-11` (`vehicle_incharge` cross-branch loop in `isolation.test.ts`) belongs to `P6-T20`; `branchMiddleware` already enforces `BRANCH_FORBIDDEN` for all non-`super_admin` roles, and `roles.test.ts` tests `T-ROLE-18` across all 4 roles including `vehicle_incharge`.

---

## Five Isolation & Money Guarantees Verified

1. **Middleware ordering & branch isolation:** All 22 branch-scoped routes (`students/routes.ts`, `settings/routes.ts`, `staff/routes.ts`, `files/routes.ts`) execute `sessionMiddleware -> branchMiddleware -> requireRole(...)`. `middleware/branch.ts` is the sole reader of `DB_BRANCH_*` and `FILES_*` (enforced by `pulikkal/no-direct-branch-binding`). Non-`super_admin` cross-branch `X-Branch` attempts log `branch.forbidden_attempt` into central `admin_audit_log` and fail with `403 BRANCH_FORBIDDEN`.
2. **Instructor `StudentLite` & privacy boundaries:** `EP-STU-01`, `EP-STU-03`, and `EP-DASH-04` restrict instructors strictly to own active non-past learning students and project through `toStudentLite` / `toSearchResultItem` — zero notes, discounts, `total_fee_paise`, `paid_paise`, `dob`, `licence_app_no`, `licence_no`, past students, safety, or group data. `EP-SET-01` exposes only `profile`, `class_defaults`, `payment_qr`, and gated `enrol_options`. `EP-STF-01..04` reject instructors and `vehicle_incharge`.
3. **Files (`EP-FILE-01`, `EP-FILE-02`):** Read/write strictly via `c.var.files`, enforce 5 MiB limit, reject 0-byte payloads, sniff magic bytes (`JPEG`, `PNG`, `WEBP`, `PDF`), reject `PDF` for `payment_qr`, store under IST `<purpose>/<yyyy>/<mm>/<uuid>.<ext>`, and download with `isValidBranchFileKey`, `nosniff`, and sanitized `Content-Disposition`.
4. **Settings roles & fee/discount invariants:** `SETTINGS_KEY_ROLES` enforced per key (`fee_reminder`, `test_reminder`, `safety_class`, `welcome`, `groups` = `super_admin` only; remaining 6 = `SA_ST`). Server computes `total_fee_paise = standardFeePaise - discount_paise`, enforces `FEE_BELOW_PAID` on `EP-STU-04`/`EP-STU-17`, and validates `initial_payment <= balance` before batch execution.
5. **SQL safety & permanent rows:** Zero SQL string concatenation (`T-SEC-04`), zero direct writes to `students.paid_paise` or `students.completed_classes`, zero updates/deletes on `payments`, `class_log`, or `audit_log`.
