# Stage B14 Code Review (`P6-T28`, `P6-T29`, D-119)

- **Reviewer:** `code-reviewer`
- **Verdict:** **PASS** (0 Must Fix, 1 Should Fix — all 5 prior findings closed)

---

## Closure of Prior Findings

1. **Closed (`must fix` -> resolved):** `apps/api/test/push/push.test.ts:101-133` — `beforeEach` now resets both `DB_CENTRAL` and branch DB mutations across tests (`DB_BRANCH_PULIKKAL` `wa_outbox` rows `fail-t09`/`t10-exp-p` and `students` `1, 2, 3, 4, 6, 8`; `DB_BRANCH_BRANCH2` `wa_outbox` row `t10-exp-b2` and `students` `1, 5`; central `users` flags/branch/staff/active for `staff.a@test` and `staff.a2@test`), removing the state leak into `T-PSH-12` (`1036-1127`).
2. **Closed (`should fix` -> resolved):** `apps/api/test/push/push.test.ts:556-825` — `T-PSH-09` now triggers all 20 Stage B14 items in `docs/04` §13 plus `"While you were away"` (`expectedPairs` at `764-786`, 21 pairs total), checks `data.branch === undefined` on `Daily summary` (`790`), and runs `assertCleanMsg` (`746-762`) across both `allT09Msgs` (`760-762`) and `batchStub` (`822-824`, `[100, 6]` batching).
3. **Closed (`should fix` -> resolved):** `apps/api/src/modules/auth/routes.ts:31, 387, 435, 546, 613, 696, 761, 983, 1006, 1047` — Deleted the local `parseJsonBody` helper and replaced all 9 JSON body reads (including `EP-PUSH-01` and `EP-PUSH-02`) with shared `readJsonBody` from `../../lib/http`.
4. **Closed (`should fix` -> resolved):** `apps/api/src/modules/push/events.ts:132-140, 301-309` — Both `collectBranchEventPushes` and `collectCentralEventPushes` now return `{ pushes: [], nextCursorKv }` when `cursorRaw === undefined` instead of calling `setSystemKvValues` directly, allowing `scan.ts` (`85`, `121`) to commit all KV updates in one `centralD1.batch()`.
5. **Closed (`should fix` -> resolved):** `apps/api/src/modules/push/events.ts:102-118, 197-200, 226-249` — `STUDENT_EVENT_ACTIONS` (`student.create`, `student.update`, `student.stage`, `student.category_change`, `student.fee_change`, `student.classes_total_change`) inspects `after?.stage` and `after?.instructor_staff_id` independently so multi-field `EP-STU-04` edits do not mask instructor or stage pushes. Also adds `past`/archived student exclusion (`181-186`) for `student.extra_classes` / `payment.create` instructor lookups per `BR-STU-15` and `AGENTS.md` rule 3, covered by `T-PSH-BR` (`push.test.ts:1232-1353`).

---

## Findings (Re-check)

### 1. Matches the documents

1. **`should fix` — `apps/api/src/modules/push/daily.ts:74-88`: Shared `testsDue` query excludes past students from `tests_tomorrow_staff` as well as `instructor_test_tomorrow`.**
   - **What goes wrong:** `collectBranchDailyPushes` adds `NOT ((category IN ('learning_licence', 'licence_only') AND stage = 'licence_issued') OR (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes))` (`80-83`) to the `WHERE` clause of the `GROUP BY instructor_staff_id` query shared by both `tests_tomorrow_staff` and `instructor_test_tomorrow`. While `BR-STU-13`, `BR-STU-15`, and `AGENTS.md` rule 3 require excluding past students from instructor answers (`instructor_test_tomorrow`), `docs/04` §13 line `340` defines staff `Driving tests tomorrow` as `"Active students whose test_date is tomorrow"` (matching `BR-STU-15` line `35` and `apps/api/src/modules/dashboard/queries.ts:288`). (Note: keeping this filter aligns with `isolation-and-money-reviewer` Should-Fix #1 because already-licensed past students no longer have an upcoming driving test.)
   - **What to change (if `dashboard/queries.ts` parity is preferred later):** Compute `is_past` in `SELECT` (grouping by `instructor_staff_id, is_past`) so `totalCount` (`tests_tomorrow_staff`) includes all active students with `test_date = tomorrow` while `byInstructor` (`instructor_test_tomorrow`) skips rows where `is_past = 1`.

- **All other document checks pass:** `central/0004_push_tokens.sql`, `central.schema.ts`, `EP-PUSH-01/02`, `EP-AUTH-07` (`{ locked: true }`), `push/text.ts` (`1-175`), quiet hours (`21:00..07:00 IST`), cursors/KV keys, Expo batching/headers/error handling (`send.ts`), `countOverdueDues`, `EP-ADM-06` (`carriesOver`), `scheduler.ts` branch/push isolation, and `apps/wa-gateway/src/index.ts` session restoration match `docs/02`, `docs/03`, `docs/04`, `docs/05`, `docs/06`, `docs/12`, and `docs/13`.

### 2. No more than asked

- **No findings.** `parseJsonBody` duplication in `apps/api/src/modules/auth/routes.ts` is resolved; no extra dependencies, endpoints, migrations, settings, or Worker variables were added.

### 3. Structure

- **No findings.** First-run cursor initialization in `events.ts` now returns `nextCursorKv` cleanly to `scan.ts` (`85`, `121`); branch binding isolation and SQL parameter binding rules (`eslint.config.mjs`) remain satisfied.

### 4. Correctness and care

- **No findings.** Cross-test branch DB leakage (`push.test.ts:101-133`), full `T-PSH-09` coverage (`556-825`), multi-field `EP-STU-04` push detection (`events.ts:102-118, 226-249`), and `BR-STU-15` past-student filtering for instructor notifications (`events.ts:181-186`, `daily.ts:80-83`) are verified in the updated code (`T-PSH-BR` at `push.test.ts:1232-1353` covers deactivation, branch move, multi-field `EP-STU-04`, past-student exclusion, and central quiet-hours rollover).

### 5. Readability

- **No findings.**

---

## Scope Reviewed (Re-check + Stage B14 Baseline)

- **Re-checked after fixes:**
  - `apps/api/src/modules/auth/routes.ts` (all 1,112 lines inspected)
  - `apps/api/src/modules/push/events.ts` (all 358 lines inspected)
  - `apps/api/src/modules/push/daily.ts` (all 188 lines inspected)
  - `apps/api/test/push/push.test.ts` (updated `beforeEach` `95-160`, `T-PSH-09` `540-840`, `T-PSH-11..14` & `T-PSH-BR` `950-1354`)
  - Supporting verification in `apps/api/src/modules/students/service.ts` (`815-890`, `1560-1660`) and `apps/api/src/modules/dashboard/queries.ts` (`1-120`, `220-320`).
- **Baseline Stage B14 files reviewed prior:** `apps/api/migrations/central/0004_push_tokens.sql`, `apps/api/src/db/central.schema.ts`, `apps/api/src/modules/push/{kv,text,receivers,send,state,scan}.ts`, `apps/api/src/modules/payments/queries.ts`, `apps/api/src/modules/admin/service.ts`, `apps/api/src/wa/scheduler.ts`, `apps/wa-gateway/src/index.ts`, `apps/api/test/{matrix/roles,matrix/isolation,admin/vehicle-incharge,reminders/reminders-and-scheduler,db/migrations}.test.ts`, and `apps/wa-gateway/test/gateway.test.ts`.

## What Could Not Be Verified

1. **Command execution in this session:** Executed separately by orchestrator (`push.test.ts` 13/13, full `api` suite, `typecheck`, `eslint`).
2. **Real-device & external checks (per `backend-prompt.md` Stage B14):** Live Expo/Firebase push delivery (`V-29`), real Expo `DeviceNotRegistered` responses, and `apps/wa-gateway` Fix 3 against two real WhatsApp numbers on the VPS.
3. **Deep isolation/money audit & responsive checks:** Owned by `isolation-and-money-reviewer` and not applicable (no UI screens in B14), respectively.
