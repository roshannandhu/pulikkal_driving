# Stage B15 Code Review (`P6-T30`, `P2-T23`, `P2-T24`, D-120 Delete a Student)

- **Reviewer:** `code-reviewer` (read-only static inspection)
- **Verdict:** **CONDITIONAL PASS** — **0 `must fix`**, **4 `should fix`** (3 in test coverage, 1 minor `NOT_FOUND` `error.entity` string mismatch). No unasked features, no single-user abstractions, no PII leaks, no `Student` / `StudentRow` / `StudentLite` shape change, and exact contract match (**134** endpoint IDs in `PERMISSIONS`, **59** error codes in `ERRORS`).

---

## Findings

### 1. Matches the documents

1. **`should fix` — `apps/api/src/modules/students/delete.service.ts:42, 154`: `NOT_FOUND` passes `entity: 'student'` instead of the table name `'students'`.**
   - **What goes wrong:** `docs/05-api-reference.md` §2 (`line 48`) defines `NOT_FOUND` with "`error.entity` names the table", and `backend-prompt.md` Stage B15 (`line 2243`) specifies `NOT_FOUND (entity students)`. `deleteBranchStudent` throws `new AppError('NOT_FOUND', { entity: 'student' })` (singular) on both the initial lookup (`line 42`) and the concurrent-delete fallback (`line 154`).
   - **Why `should fix`:** Existing sibling endpoints in `apps/api/src/modules/students/service.ts` (`lines 181, 1305, 1429`) also pass `'student'`, and neither `apps/web/src/features/students/components/delete-student.dialog.tsx:50` nor `apps/web/src/lib/error-handler.ts:72` nor `apps/api/test/students/delete-student.test.ts` reads `error.entity` (they check `status === 404` / `error.code === 'NOT_FOUND'`).
   - **How to reproduce:** `DELETE /api/students/999999` as `staff.a@test` -> JSON response body contains `error.entity = "student"` rather than `"students"`.
   - **What to change:** Update `apps/api/src/modules/students/delete.service.ts:42` and `apps/api/src/modules/students/delete.service.ts:154` to `throw new AppError('NOT_FOUND', { entity: 'students' });` (and align `students/service.ts` in a cleanup if desired).

- **Verified exact document matches:**
  - `apps/api/migrations/branch/0007_d120_delete_student.sql:1-23` matches `docs/03-data-model.md` §§3.3–3.5 & §7 and `backend-prompt.md:2203-2225` verbatim; `apps/api/migrations/branch/0001_init.sql:53-99` and `0002_triggers.sql:1-96` were not modified.
  - `apps/api/src/db/branch.schema.ts:83` adds `deleting: integer('deleting').notNull().default(0)` mirroring SQL.
  - `EP-STU-22` (`apps/api/src/modules/students/routes.ts:396-409` and `delete.service.ts:24-156`) enforces `SA_ST` (`['super_admin', 'staff']`), branch isolation (`branchMiddleware`), strict body validation (`deleteStudentRequestSchema`), no `idempotencyMiddleware`, no `STUDENT_ARCHIVED` gate, trimmed case-insensitive code comparison (`req.code.trim().toLowerCase() !== existing.code.toLowerCase()`), unhanded-cash guard (`CASH_NOT_HANDED_OVER` 409), the exact 9-statement `d1.batch()` order from `docs/03` §3.3, `student.delete` audit row (`docs/12` §6.4), untouched `counters` / R2 files / other rows, and `204` empty body.
  - `CashHandover` (`apps/api/src/modules/payments/queries.ts:333-412`): both `findCashHandoverByUid` (`EP-PAY-11`) and `listCashHandovers` (`EP-PAY-12`) keep `cash_handovers.amount_paise` unchanged, compute `count` from remaining `cash_handover_items`, and compute `deleted_paise = Math.max(0, amount_paise - remaining_paise)`.
  - `AuditEntry` & "Recent activity": `apps/api/src/modules/audit/service.ts:54-112` (`EP-AUD-01`) and `apps/api/src/modules/dashboard/queries.ts:304-354` (`EP-DASH-01`) use `LEFT JOIN students` and return `student: null` when the student is deleted; `VISIBLE_ACTIVITY_ACTIONS` (`dashboard/queries.ts:9-29`) holds the exact 19 actions from `docs/12` §6.3 including `'student.delete'` (`line 12`); `EP-STU-14` (`students/service.ts:1303-1306`) answers `404 NOT_FOUND` for a deleted student.
  - `apps/api/src/modules/push/text.ts:142-147` and `apps/api/src/modules/push/events.ts:118, 287-291` implement `student_deleted` (`'Student deleted'`, `'{n} student(s). Open the app.'`, `channel: 'system'`, `path: '/(staff)/(tabs)/students'`) for active `super_admin` users excluding `row.actor_id`, honoring quiet hours (`21:00–07:00 IST`) and sending nothing from requests or to branch staff.
  - `apps/api/src/wa/gateway.routes.ts:172-183, 485-488` tolerates deleted outbox rows cleanly: `EP-GW-01` receipts run a 0-row `UPDATE` and `EP-GW-02` ack returns `200 { ok: true }` without updating sender counters.
  - **Contract counts & shape invariance:** `packages/shared/src/permissions.ts:21-189` contains **134** endpoint IDs (`EP-STU-22: SA_ST`); `packages/shared/src/errors.ts:10-248` contains **59** error codes (`CASH_NOT_HANDED_OVER: 409`); `studentSchema`, `studentLiteSchema`, and `studentRowSchema` (`packages/shared/src/schemas/students.ts:69-159`) plus `toStudent`, `toStudentRow`, `toStudentLite` (`apps/api/src/modules/students/mappers.ts:136-245`) are unchanged and never expose `deleting`.

### 2. No more than asked

- **No findings.**
  - No extra endpoints, tables, settings, soft-delete flags, recycle bins, bulk delete, R2 deletions, or WhatsApp sends were added.
  - No single-use interfaces/factories or new npm dependencies were introduced.
  - `delete.service.ts` stays concise (`156` lines) without duplicating shared helpers (`canConfirmStudentDelete` and `studentDeleteText` in `packages/shared/src/student-rules.ts:214-235`; `deleteStudentRequestSchema` in `packages/shared/src/schemas/students.ts:326-331`; `epStu22` in `packages/shared/src/client.ts:926-935`).

### 3. Structure

- **No findings.**
  - Folder ownership matches `docs/agents/README.md` §2 (`migrations/branch/` & `src/db/`, `modules/students/`, `modules/payments/`, `modules/dashboard/`, `modules/audit/`, `modules/push/`, `wa/`, `test/`, `ops/`, `packages/shared/`, `packages/mock-api/`, `apps/web/`, `e2e/`).
  - Branch isolation preserved (`branchMiddleware` provides `c.var.d1!`; `delete.service.ts` never imports bindings or reads branch from body/query).
  - All deletes + `student.delete` audit row execute inside a single `d1.batch([...])` with `WHERE changes() = 1` on `audit_log` (`delete.service.ts:131`) preventing duplicate audit entries if a concurrent delete races.
  - Nightly reconcile (`apps/api/src/db/reconcile.ts:75-118`), dashboards/reports/overview (`dashboard/queries.ts`, `reports/queries.ts:551-645`, `admin/overview.service.ts:24-174`), alerts (`dashboard/alerts.service.ts:24-304`), and push scan (`push/events.ts:164-211`) handle missing deleted students cleanly without workarounds.

### 4. Correctness and care

1. **`should fix` — `apps/api/test/students/delete-student.test.ts:675-764`: `T-STU-45` omits deleting A12/A04 and asserting `EP-DASH-01`, `EP-REP-01` (`income-statement`), and `EP-ADM-07` totals.**
   - **What goes wrong:** `docs/13-testing-and-qa.md` §5.1 (`T-STU-45`, `line 254`) and `backend-prompt.md:2320, 2342` require recording before-totals for both branches, deleting A12 (payment 8,000, refund 2,000) and A04 (25 class entries), and verifying after-totals on `EP-DASH-01`, `EP-REP-01?kind=income-statement`, and `EP-ADM-07` (`pulikkal` drops by A12+A04 payments less A12 refund, outstanding drops by their balances, student count drops by 2, classes this month drops by A04's entries; `branch2` is unchanged; `combined` equals the sum of both; zero `reconcile.mismatch` rows and no `RECONCILE_MISMATCH` alert). The test at `delete-student.test.ts:675-764` runs `runDailyReconcileAndCleanup` and gateway tests only, never calling `EP-DASH-01`, `EP-REP-01`, or `EP-ADM-07`. (Static inspection of `dashboard/queries.ts`, `reports/queries.ts`, and `overview.service.ts` confirms those queries sum live rows, so production logic matches `docs/04`, while the automated test assertions for `T-STU-45` are missing.)
   - **How to reproduce:** Inspect `apps/api/test/students/delete-student.test.ts:675-764` — no fetch to `/api/dashboard`, `/api/reports/income-statement`, or `/api/admin/overview` exists in the file.
   - **What to change:** Add `T-STU-45` assertions in `apps/api/test/students/delete-student.test.ts` (prefer a fresh describe/before or isolated seeded state) checking `EP-DASH-01`, `EP-REP-01` (`income-statement`), and `EP-ADM-07` before and after deleting A12 and A04, plus asserting 0 `reconcile.mismatch` rows in `audit_log` and no `RECONCILE_MISMATCH` alert.

2. **`should fix` — `apps/api/test/students/delete-student.test.ts:689-695` & `apps/api/test/db/migrations.test.ts:471-540`: `T-STU-44` does not exercise the 9-statement batch against a student with unhanded cash, leaving the race-catch block at `delete.service.ts:145-151` untested.**
   - **What goes wrong:** `docs/13-testing-and-qa.md` line `253` (`T-STU-44`) requires executing "the nine statements for A02 while Arun holds cash from A02" to prove that statement 1 leaves `deleting = 0`, statement 2 or 3 aborts with `PAYMENT_IMMUTABLE`/`HANDOVER_IMMUTABLE`, and the batch rolls back whole. In the existing tests, `delete-student.test.ts:559-570` stops at the pre-batch query (`delete.service.ts:49-66`), so neither `migrations.test.ts:471-540` nor `delete-student.test.ts:689-695` tests the direct 9-statement batch on unhanded cash (nor tests `delete.service.ts:145-151` translating `PAYMENT_IMMUTABLE`/`HANDOVER_IMMUTABLE` from a concurrent cash-collection race into `409 CASH_NOT_HANDED_OVER`). Also, `migrations.test.ts:499-520` tests `DELETE FROM cash_handovers` and `DELETE FROM audit_log` standalone rather than appended inside a batch with `deleting = 1` (as `T-STU-44` specifies).
   - **How to reproduce:** Inspect `apps/api/test/db/migrations.test.ts:471-540` and `apps/api/test/students/delete-student.test.ts:559-570, 689-695`.
   - **What to change:** Add a `T-STU-44` case running the exact 9-statement batch against a student who has an unhanded instructor cash collection (asserting `PAYMENT_IMMUTABLE`, full rollback, and `deleting = 0`), plus appending `DELETE FROM cash_handovers` / `DELETE FROM audit_log` after `deleting = 1` in `migrations.test.ts` (and optionally a unit test hitting `deleteBranchStudent` / `delete.service.ts:145-151` on simulated trigger abort).

3. **`should fix` — `apps/api/test/students/delete-student.test.ts:290-330, 522-546`: Partial omissions in `T-STU-40` table-parity scope and `T-STU-42` validation cases.**
   - **What goes wrong:**
     - `T-STU-40` (`docs/13:249`): `delete-student.test.ts:293, 329` snapshots all 22 `BRANCH_TABLES` for `branch2`, whereas for `pulikkal` (`lines 319-329`) it checks `counters`, 1 `otherStudent`, `cash_handovers`, and the target student's 7 tables rather than full non-target table/student parity across `pulikkal` (`staff`, `groups`, `safety_classes`, `transactions`, `vehicle_logs`, `paperwork_jobs`, other students' payments/class entries).
     - `T-STU-42` (`docs/13:251`): `delete-student.test.ts:522-546` checks wrong suffix, 3-char reason, 201-char reason, and unknown field, omitting prefix mismatch (`PLK-0001`), empty `code`, missing `code`, `" abcd "` (4 chars with spaces), missing `reason`, and `"12345"` (5-char lower boundary).
   - **How to reproduce:** Inspect `apps/api/test/students/delete-student.test.ts:290-330, 522-546`.
   - **What to change:** Snapshot non-target `pulikkal` tables/counts before & after delete in `T-STU-40`, and add the remaining boundary inputs to the `T-STU-42` table in `delete-student.test.ts`.

- **PII & security checks verified clean:**
  - `delete.service.ts:80-91` writes no `whatsapp`, `alt_phone`, `address`, or `dob` into `summary`, `before_json`, or `after_json`.
  - `push/text.ts:142-147` sends count only (`1 student. Open the app.` / `2 students. Open the app.`), with no student name, code, phone number, or reason.
  - `ops/lint-rules.test.ts:103-141` enforces statically that `\bdeleting\b` in non-test `apps/api/src/*.ts` appears only in `apps/api/src/db/branch.schema.ts` and `apps/api/src/modules/students/delete.service.ts`.
  - `P2-T23` (`packages/mock-api/src/routes/students.ts:661-742`, `d120.test.ts:1-125`), `P2-T24` (`apps/web/src/features/students/components/{StaffStudentActions.tsx:382-388,delete-student.dialog.tsx:1-125}`, `apps/web/src/features/students/api.ts:117-150`, `apps/web/src/features/staff/pages/staff-detail.page.tsx:319-323`), and `T-E2E-30` (`e2e/real/phase-2.spec.ts:450-666`) match the spec cleanly, including `CASH_NOT_HANDED_OVER` dialog handling and `"Deleted students: ₹500"` after cash handover.

### 5. Readability

- **No findings.** `delete.service.ts`, `payments/queries.ts`, `push/text.ts`, `push/events.ts`, `delete-student.dialog.tsx`, and `delete-student.test.ts` are cleanly split, well named, and carry accurate "why" comments where non-obvious.

---

## Scope Reviewed

- **Tasks:** `P6-T30`, `P2-T23`, `P2-T24` (note: all three plus `P7-T26` remain `[ ]` in `docs/14-build-plan.md:118-119, 254, 290` pending gate/commit completion).
- **Files inspected directly (`read_file`):**
  - **Migrations & DB:** `apps/api/migrations/branch/0007_d120_delete_student.sql` (`1–23`), `0001_init.sql` (`1–200`), `0002_triggers.sql` (`1–96`), `apps/api/src/db/branch.schema.ts` (`50–100` + schema review), `apps/api/src/db/reconcile.ts` (`1–120`).
  - **API modules & gateway:** `apps/api/src/modules/students/{delete.service.ts (1–156), routes.ts (310–409), mappers.ts (130–250), queries.ts (470–550), service.ts (170–200, 301–700, 1270–1330, 1410–1510, 1820–1950)}`, `apps/api/src/modules/payments/queries.ts` (`330–470`), `apps/api/src/modules/dashboard/{queries.ts (1–150, 300–360), alerts.service.ts (1–304)}`, `apps/api/src/modules/reports/{routes.ts (1–24), service.ts (1–107), queries.ts (1–450, 540–859)}`, `apps/api/src/modules/admin/{routes.ts (1–122), service.ts (1–150, 550–658), overview.service.ts (1–174)}`, `apps/api/src/modules/audit/service.ts` (`50–112`), `apps/api/src/modules/push/{text.ts (125–170), events.ts (1–305), scan.ts (1–120)}`, `apps/api/src/wa/{gateway.routes.ts (160–200, 475–510), scheduler.ts (1–426)}`, `apps/api/src/lib/errors.ts` (`1–105`).
  - **Shared & mock:** `packages/shared/src/{permissions.ts (1–221), errors.ts (1–262), student-rules.ts (160–235), student-rules.test.ts (1–247), client.ts (801–1250)}`, `packages/shared/src/schemas/{students.ts (65–165, 240–613), payments.ts (200–285)}`, `packages/mock-api/src/routes/{students.ts (1–150, 550–755, 1300–1453), payments.ts (300–450, 630–865), d120.test.ts (1–125)}`.
  - **Web (`P2-T24`):** `apps/web/src/features/students/{api.ts (1–150), pages/student-profile.page.tsx (1–150), components/StaffStudentActions.tsx (1–150, 350–562), components/delete-student.dialog.tsx (1–125)}`, `apps/web/src/features/payments/{api.ts (100–174), pages/payments.page.tsx (1–150, 250–379)}`, `apps/web/src/features/staff/pages/staff-detail.page.tsx` (`1–150, 280–671`), `apps/web/src/lib/{error-handler.ts (1–109), query-keys.ts (1–80)}`.
  - **Tests & lint guards:** `apps/api/test/db/migrations.test.ts` (`1–120, 365–541`), `apps/api/test/students/delete-student.test.ts` (`1–936`), `apps/api/test/matrix/{roles.test.ts (1–191), isolation.test.ts (1–146)}`, `apps/api/test/payments/payments.test.ts` (`1–150, 250–380, 450–617`), `apps/api/test/classes/classes.test.ts` (`1–120, 250–539`), `apps/api/test/reports/reports.test.ts` (`1–150`), `ops/lint-rules.test.ts` (`100–142`), `e2e/real/phase-2.spec.ts` (`400–666`).

## What Could Not Be Verified

1. **Test, lint, typecheck, and E2E command execution:** This read-only `code-reviewer` environment has no shell tool, so `pnpm --filter shared test`, `pnpm --filter mock-api test`, `pnpm --filter api test` (including `T-STU-40..45`, `T-PSH-15`, `T-FEE-11/12/26`, `T-CLS-11/12`, `T-ROLE-01/02/09/18`, `T-ISO-01/02`), `pnpm lint`, `pnpm typecheck`, and `pnpm e2e` (`T-E2E-30`) were not executed here.
2. **Staging/production D1 migrations:** Applying `0007_d120_delete_student.sql` to live staging and production branch databases occurs at deploy time (`backend-prompt.md:2347-2348`).
3. **Real device & external systems:** Live Expo `"Student deleted"` push delivery on an Android phone (`V-29`), manual removal of a deleted student from an actual WhatsApp group, and `P7-T26` (`apps/mobile/` device script step 40) were outside the files reviewed and cannot be verified locally.

---

## Orchestrator Follow-up Resolution (2026-12-28)

All 4 `should fix` items identified above were addressed after the review:
1. **`delete.service.ts:42, 154`:** Updated `AppError('NOT_FOUND', { entity: 'students' })` to use `'students'`.
2. **`T-STU-45` (`delete-student.test.ts`):** Added dedicated `T-STU-45` verification of `EP-DASH-01`, `EP-REP-01` (`income-statement`), `EP-ADM-07` (`pulikkal`, unchanged `branch2`, exact `combined` sum), `runDailyReconcileAndCleanup`, zero `reconcile.mismatch` audit rows, and zero `RECONCILE_MISMATCH` alert.
3. **`T-STU-44` (`delete-student.test.ts`, `migrations.test.ts`):** Added the 9-statement batch trigger test against unhanded cash, concurrent trigger catch verification (`PAYMENT_IMMUTABLE` -> `409 CASH_NOT_HANDED_OVER`, `deleting = 0`), and 10-statement `deleting = 1` + `DELETE FROM cash_handovers` / `audit_log` abort checks.
4. **`T-STU-40` & `T-STU-42` (`delete-student.test.ts`):** Added non-target `pulikkal` table/row count parity assertions and the remaining code/reason boundary inputs (prefix mismatch, empty/missing code, 4-char trimmed reason, missing reason, and 5-char lower boundary `'12345'`).
