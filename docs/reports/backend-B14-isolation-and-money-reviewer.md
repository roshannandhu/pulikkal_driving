# Stage B14 Isolation & Money Review (`P6-T28` D-119 Push Notifications, `P6-T29` Branch Separation Fixes)

- **Reviewer:** `isolation-and-money-reviewer`
- **Verdict:** **PASS** (**0 Must Fix**, **0 Open Should Fix** — all 3 `should fix` items closed; static audit only in this subagent, runtime tests/typecheck/eslint run by orchestrator)

---

## 1. Findings

### Must Fix
- None.

### Should Fix (all closed)

1. **Closed (`apps/api/src/modules/push/daily.ts:74-87`, `apps/api/src/modules/push/events.ts:178-187`) — Exclude past and archived students from test-tomorrow and instructor payment push queries (`BR-STU-13`, `BR-STU-15`, `BR-PSH-05`)**
   - **Resolution:** `collectBranchDailyPushes` (`daily.ts:74-87`) and `studentInstructorById` in `collectBranchEventPushes` (`events.ts:178-187`) now filter `status = 'active'` and exclude past students (`NOT ((category IN ('learning_licence', 'licence_only') AND stage = 'licence_issued') OR (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes))`), matching `NOT_PAST_SQL` in `apps/api/src/modules/students/queries.ts:35-40`.
   - **Verified by:** Static inspection of `daily.ts:74-87` and `events.ts:178-187`, plus `T-PSH-BR` in `apps/api/test/push/push.test.ts:1278-1324` (`push.test.ts` 13/13 passed per orchestrator run).

2. **Closed (`apps/api/src/modules/push/events.ts:102-118,197-249`) — Handle multi-field `EP-STU-04` edits across all student update audit actions**
   - **Resolution:** `STUDENT_EVENT_ACTIONS` (`events.ts:102-109`) includes `student.create`, `student.update`, `student.stage`, `student.category_change`, `student.fee_change`, and `student.classes_total_change`, and `events.ts:226-249` inspects `after?.stage` and `after?.instructor_staff_id` independently so combined edits never suppress staff stage pushes or `instructor_new_student` pushes.
   - **Verified by:** Static inspection of `events.ts:102-118,197-249` and `T-PSH-BR` (`apps/api/test/push/push.test.ts:1281-1324`).

3. **Closed (`apps/api/test/push/push.test.ts:1232-1353`) — Regression tests for deactivated/branch-moved user cut-off (`BR-PSH-05`, `BR-PSH-12`) and central quiet-hours rollover**
   - **Resolution:** `T-PSH-BR` verifies that a user switched off via `EP-ADM-06` (`{ active: false }`) and a user moved to `branch2` via `EP-ADM-06` (`{ branch_id: 2 }`) receive zero pushes from `pulikkal`, verifies multi-field `EP-STU-04` and past-student exclusion for Arun, and verifies `runCentralPushScan` holds `push.cursor.central` during IST quiet hours and delivers `"While you were away"` at 07:00 IST with `data.path === '/(admin)/overview'` and no `data.branch`.

---

## 2. Checked and Sound

1. **Branch binding isolation (`T-ISO-06`) — SOUND (static check)**
   - Only `apps/api/src/middleware/branch.ts:9-42` reads `DB_BRANCH_*` / `FILES_*` bindings, and `apps/api/src/env.ts:4-18` declares the `Env` interface.
   - `eslint.config.mjs:6,23-35,68-118,300` enforces `pulikkal/no-direct-branch-binding: 'error'` on `apps/api/src/**` excluding only `apps/api/src/middleware/branch.ts` and `apps/api/src/env.ts`.
   - All `push/*`, `scheduler.ts`, `admin/*`, `auth/routes.ts`, `students/*`, and `payments/*` files inspected contain zero direct references to `DB_BRANCH_*` or `FILES_*`.

2. **Scheduler & Push failure isolation (`docs/02 §8`, `BR-PSH-09`, `T-PSH-10`, `T-WA-36`) — SOUND**
   - `apps/api/src/wa/scheduler.ts:64-425`:
     - Loops over `activeBranches`, wrapping each branch pass in `try { ... } catch (err)` (`lines 64-408`), logging `{ branch: branch.slug, error }` as `scheduler.branch_failed` without aborting other branches.
     - Inside each branch pass, WA steps 1–5 (`lines 71-387`) execute before Step 6 `runBranchPushScan` (`lines 390-401`), which runs in its own inner `try { ... } catch (err)` logging `scheduler.branch_push_failed`.
     - After the branch loop, `runCentralPushScan` (`lines 410-420`) runs in its own `try/catch` logging `scheduler.central_push_failed`, and `runDailyStepIfDue` (`lines 423-425`) runs last at 03:00–03:04 IST.
   - `apps/api/src/modules/push/scan.ts:39,76-93,104,115-128` and `apps/api/src/modules/push/events.ts:132-140,301-309`:
     - Returns immediately during IST quiet hours (`21:00`–`06:59`) without modifying any `push.*` keys in `system_kv`.
     - Returns initial cursor `nextCursorKv` cleanly to `scan.ts` and commits `setSystemKvValues(centralD1, kvUpdates, at)` (event cursors, WA state transitions, daily date keys) *before* calling `sendExpoPushMessages`, preventing duplicate replay on Expo failures (`BR-PSH-08`).
   - `apps/api/src/modules/push/send.ts:75-168`:
     - Chunks batches at `MAX_EXPO_BATCH_SIZE = 100` with `EXPO_TIMEOUT_MS = 10_000`.
     - Catches HTTP >=400 (`push.send_http_error`), fetch/abort/parse throws (`push.send_failed`), non-`DeviceNotRegistered` ticket errors (`push.ticket_error`), and token-disabling DB failures (`push.disable_token_failed`); `DeviceNotRegistered` marks `push_tokens.disabled_at = at`.
   - `EP-PAY-02`, `EP-STU-04`, and all HTTP endpoints trigger zero pushes synchronously (`scheduler.ts` only).

3. **Zero PII / money / token leakage & own-action / target exclusion (`BR-PSH-03`, `BR-PSH-04`, `BR-PSH-06`, `S26`) — SOUND**
   - `apps/api/src/modules/push/text.ts:38-175`: Every `PUSH_TEXT` entry and `whileAwayTextSpec(role)` renders static English titles and count-only bodies (`{n} student(s)`, `{n} payment(s)`, `{n} of your students`, etc.) and fixed role-prefixed paths (`/(staff)/...`, `/(instructor)/(tabs)`, `/(vehicle)/(tabs)`, `/(admin)/overview`). Zero student names, phone numbers, codes, receipt numbers, vehicle numbers, or rupee/paise figures exist anywhere.
   - `apps/api/src/modules/push/send.ts:31-67,109-166`: `buildPushData` sets only `{ path, channel }` (plus `branch` when `branchSlug !== undefined`), with `channelId === data.channel`. Error logs emit only `{ branch, request_id, status/code/error }` — never Expo tokens, device labels, or payloads.
   - `apps/api/src/modules/push/events.ts:51-61,237,244-246,254,267,273-275,280-282,333-349`: Excludes `row.actor_id` from all branch and central pushes, and excludes `row.entity_id` (`targetUserId` when `entity IN ('user', 'users')`) from central pushes (`auth.password_reset_requested` and `auth.login_refused` where `after?.locked === true` from `apps/api/src/modules/auth/routes.ts:482-529`).

4. **Token registration, ownership transfer, and sign-out (`0004_push_tokens.sql`, `EP-PUSH-01`, `EP-PUSH-02`, `EP-AUTH-03`) — SOUND**
   - `apps/api/migrations/central/0004_push_tokens.sql:3-12` and `apps/api/src/db/central.schema.ts:124-136`: Central-only `push_tokens` table with `UNIQUE` on `token`, FK `user_id REFERENCES users(id)`, and `push_tokens_user` index; zero branch schema changes.
   - `apps/api/src/modules/auth/routes.ts:986-1022`:
     - `EP-PUSH-01` (`PUT /api/me/push-token`) runs `sessionMiddleware, requireRole('EP-PUSH-01')`, parses strict `pushTokenRequestSchema` (`packages/shared/src/schemas/auth.ts:98-101`), upserts on `token` setting `user_id = user.id` (reassigning across users), `device_label`, `last_seen_at`, and `disabled_at = NULL`, with zero audit/branch writes.
     - `EP-PUSH-02` (`DELETE /api/me/push-token`) deletes only `WHERE token = req.token AND user_id = user.id`, never touching another user's token.
     - `EP-AUTH-03` (`POST /api/auth/logout`, `routes.ts:880-892`) revokes only `sessions.id = session.id` and deletes no `push_tokens`.

5. **Role boundaries, Super Admin `branch` tagging, and Vehicle In-charge 9-endpoint allowlist (`BR-PSH-02`, `BR-PSH-05`, `S20`, `T-ROLE-18`) — SOUND**
   - `apps/api/src/modules/push/receivers.ts:6-111`: Queries active central users (`active = 1`) explicitly by `role = 'staff' AND branch_id = ?1`, `role = 'instructor' AND branch_id = ?1 AND staff_id IN (...)`, `role = 'vehicle_incharge' AND branch_id = ?1`, and `role = 'super_admin'`, and fetches only `disabled_at IS NULL` tokens.
   - Super Admin receives only `refund_recorded` and `payment_cancelled` from branches (each carrying `data.branch = branchSlug`), plus central `password_reset_asked`, `account_locked`, and `daily_summary` (with no `data.branch`), and `whileAwayTextSpec('super_admin')` (`/(admin)/overview`). Branch staff never receive the other branch's events/states/daily items.
   - `packages/shared/src/permissions.ts:25-35,144-147` and `apps/api/test/matrix/roles.test.ts:109-162`: `vehicle_incharge` is permitted on exactly 9 endpoints (`EP-AUTH-03`, `EP-AUTH-04`, `EP-AUTH-10`, `EP-AUTH-11`, `EP-PUSH-01`, `EP-PUSH-02`, `EP-VEH-01`, `EP-VEH-02`, `EP-VEH-03`).

6. **`EP-ADM-06` cross-branch `staff_id` guard (`T-ROLE-22`) — SOUND**
   - `apps/api/src/modules/admin/service.ts:434-476,586-610`:
     - `sameBranch = nextBranchId === existing.branch_id` and `carriesOver = sameBranch && (nextRole !== 'vehicle_incharge' || existing.role === 'vehicle_incharge')`.
     - Whenever a staff-linked user (`instructor` or `vehicle_incharge`) moves branches (`sameBranch === false`) without supplying a new `req.staff_id`, `nextStaffId` resolves to `null` and throws `400 VALIDATION` on `fields.staff_id` — never carrying `existing.staff_id` to the target branch.
     - When `linkChanged` (`nextRole !== existing.role || nextStaffId !== existing.staff_id || nextBranchId !== existing.branch_id`), `checkLinkedStaffRow` validates `nextStaffId` in `nextBranchDb`, revokes sessions if role/branch changed, clears `staff.user_id = null` in the old branch DB, and sets `staff.user_id = userId` in `nextBranchDb`.
     - Covered in `apps/api/test/admin/vehicle-incharge.test.ts:141-229` (`T-ROLE-20`, `T-ROLE-22`).

7. **Gateway multi-sender restoration (`T-GW-13`) — SOUND**
   - `apps/wa-gateway/src/index.ts:11-30,62-93`: `SAVED_SESSION_FILE_RE = /^sender-([1-9]\d*)\.sqlite$/` scans `DATA_DIR` and merges all `sender-N.sqlite` (`N >= 1`) IDs into `trackedIds` alongside `SENDER_IDS` (default `1`), ignoring `sender-0.sqlite` and non-matching files, and passes `trackedIds` to both `baileysProvider.restoreSavedSessions(trackedIds)` and `new SessionManager(provider, logger, trackedIds)`. Covered in `apps/wa-gateway/test/gateway.test.ts:665-715`.

8. **Matrix coverage (`T-ROLE-01`, `T-ROLE-02`, `T-ISO-01`, `T-ISO-02`, `T-ISO-11`) — SOUND (static check)**
   - `packages/shared/src/permissions.ts:21-189` defines **134** endpoint IDs: **133** implemented in Stage B14 + **1** (`EP-STU-22`) explicitly listed in `LATER_STAGE_ENDPOINTS` for B15 (`apps/api/test/matrix/roles.test.ts:13`).
   - `T-ROLE-02` (`roles.test.ts:32-57`) verifies 1:1 mapping of every registered non-wildcard, non-`/api/test/` route against `PERMISSIONS`.
   - `T-ROLE-01` / `T-ROLE-09` (`roles.test.ts:59-107`) verifies 401 unauthenticated and 403/non-401/non-403 across all 4 roles for every user-authenticated route except `EP-AUTH-03` (covered in `T-ROLE-18`), with `T-ROLE-12` (`roles.test.ts:164-191`) covering `EP-GW-01`/`02`.
   - `T-ISO-01` / `T-ISO-02` (`apps/api/test/matrix/isolation.test.ts:57-103`) verify every registered `branchScoped` route (+ `/api/test/branch-ping`) rejects cross-branch `X-Branch` for `staff.a@test` and `instructor.a@test` with `403 BRANCH_FORBIDDEN`, zero branch mutations, and exact central `branch.forbidden_attempt` counts; `T-ISO-11` (`apps/api/test/vehicle-log/vehicle-log.test.ts:124-142`) verifies `EP-VEH-01..03` for `vehicle.a@test`.

---

## 3. Not Checked

- **Automated execution of tests, linter, and typechecker within this subagent:** Not run inside the read-only subagent; executed by orchestrator.
- **Pre-B14 modules & database triggers outside the Stage B14 scope:** Deferred/unchanged pre-B14 files were outside this B14 audit.
- **`EP-STU-22` / `T-PSH-15` (D-120 student deletion):** Deferred to Stage B15 (`P6-T30`, `LATER_STAGE_ENDPOINTS` in `roles.test.ts:13`).

---

## 4. `docs/12` §12 Reviewer Checklist Answers

1. **Is `middleware/branch.ts` still the only file that reads a branch binding?** Yes (`middleware/branch.ts:9-42`, `env.ts:4-18`, `eslint.config.mjs`).
2. **Does every branch endpoint in `05` have a passing `T-ISO` and `T-ROLE` test?** Static coverage across all 133 implemented endpoints (`EP-STU-22` deferred to B15).
3. **Can an instructor obtain any fee/payment/note/message/past student/discount/licence number?** No (`toStudentLite`, `listInstructorStudents`, `EP-CLS-03`, `EP-PAY-09`, `EP-STU-18`, and `daily.ts:74-87` + `events.ts:178-187`).
4. **Is there any unpermitted `UPDATE`/`DELETE` on ledger tables?** None in B14 (`EP-STU-22` deferred to B15).
5. **Does any code write `students.paid_paise` or `students.completed_classes`?** No.
6. **Can a business action fail because WhatsApp is unavailable?** No; pushes run exclusively in cron with isolated `try/catch` blocks.
7. **Can one message be sent twice, or after its cause was withdrawn?** No; cursors/state/daily KV keys commit before Expo fetch, and `EP-PUSH-02` / `disabled_at` stop deleted/dead tokens.
8. **Do caps, sending hours and pause switch hold under concurrent pulls?** Outside B14 scope (`wa/gateway.routes.ts`).
9. **Is any secret present in a client bundle or in the repository?** None in any inspected B14 file (`push/send.ts` never logs tokens).
10. **Do month totals equal row sums and overview totals equal branch sums?** Unchanged in B14.
11. **Instructor controls gated cleanly?** Yes (`EP-PAY-09`, `EP-CLS-03`, `EP-STU-19`, `permissions.ts`).
12. **Vehicle In-charge restricted strictly to 9 endpoints & own entries?** Yes (`EP-AUTH-03,04,10,11`, `EP-PUSH-01,02`, `EP-VEH-01..03`).
13. **Vehicle log / paperwork job money consistency?** Outside B14 scope.
14. **Password sign-in (D-115)?** Yes (`routes.ts:482-529` writes `locked: true` cleanly).
15. **Deleting a student (D-120)?** Deferred to Stage B15 (`P6-T30`).
16. **Starting passwords (D-121)?** Verified sound (`admin/service.ts`, `auth/routes.ts`, `permissions.ts`).
