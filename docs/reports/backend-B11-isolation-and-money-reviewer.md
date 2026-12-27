# Stage B11 (D-113) — Isolation and Money Review

**Reviewer:** `isolation-and-money-reviewer` subagent (read-only audit) + orchestrator closure verification
**Verdict:** Pass after fixes (`4` `must fix` found & closed · `2` `should fix` found & closed)

**Scope:** Stage B11 (D-113) changes across `0006_d113_groups_at_enrolment.sql`, `modules/groups/`, `modules/students/`, `modules/dashboard/alerts.service.ts`, `wa/`, and `apps/wa-gateway/src/`.

---

## 1. Findings & Resolution

### [MUST FIX — CLOSED] `EP-GRP-02` (`createBatchGroupPeriod`) split one write across three `d1.batch()` calls
- **File:** `apps/api/src/modules/groups/service.ts`
- **What went wrong:** Committed `groups`, `audit_log`, and `idempotency_keys` before placing unplaced students and queueing invites/direct adds in two subsequent batches.
- **Closure:** Added `GROUP_ID_TOKEN` / `relatedUid` support in `apps/api/src/wa/enqueue.ts` and nullable `group.id` + `group.uid` support in `apps/api/src/modules/groups/placement.ts` so `createBatchGroupPeriod` executes `groups`, `group_members`, `wa_outbox` / `group_members` status updates, `audit_log` (`group.batch_create`), and `idempotency_keys` in **one single `d1.batch()`**.

### [MUST FIX — CLOSED] `BaileysWaProvider.addToGroup` mapped group-resolution errors (`403`/`404`/`410`) to `REJECTED`/`UNKNOWN` instead of `NOT_GROUP_ADMIN`
- **File:** `apps/wa-gateway/src/baileys-provider.ts`
- **What went wrong:** `resolveGroupMetadata` ran under `mapOperationError(err)` rather than `mapGroupAccessError(err)`, so revoked/unknown invite links or removed-sender errors returned `REJECTED`/`UNKNOWN` instead of `NOT_GROUP_ADMIN` (`BR-WA-46`, `BR-WA-54`).
- **Closure:** Wrapped `resolveGroupMetadata` inside `try/catch` calling `this.mapGroupAccessError(err)` and added a regression test in `apps/wa-gateway/test/baileys-provider.test.ts` (`BADLINK` -> `NOT_GROUP_ADMIN`).

### [MUST FIX — CLOSED] `GatewayPuller.executeOneJob` called `provider.numberExists()` outside `try/catch`
- **File:** `apps/wa-gateway/src/puller.ts`
- **What went wrong:** A `ProviderError` (`DISCONNECTED`/`TIMEOUT`) from `provider.numberExists()` in `add_member` or `message` escaped `executeOneJob`, leaving the job leased and aborting the remaining pull batch.
- **Closure:** Moved `numberExists` inside each job's `try/catch` block so failures log and send `POST /api/gateway/ack` cleanly, and added regression coverage in `apps/wa-gateway/test/gateway.test.ts` for both `add_member` and `message`.

### [MUST FIX — CLOSED] `group_members.add_queued_at` was not cleared when pending `add_member` jobs expired or were cancelled
- **Files:** `apps/api/src/wa/scheduler.ts`, `apps/api/src/wa/gateway.routes.ts`, `apps/api/src/modules/students/service.ts`
- **What went wrong:** Pending `add_member` expiry (scheduler step 2 and `EP-GW-01` pull) and pending outbox cancellation (`wa_blocked` in `EP-STU-04`, archive in `EP-STU-05`) updated `wa_outbox.status` without clearing `group_members.add_queued_at` (and `add_error = 'failed'` on expiry per `BR-WA-54`).
- **Closure:** Added batched `UPDATE group_members SET add_queued_at = NULL, add_error = 'failed'` before expiring `wa_outbox` rows in both `scheduler.ts` and `gateway.routes.ts`, added `db.update(groupMembers).set({ add_queued_at: null })` inside the `EP-STU-04` and `EP-STU-05` batches, and added expiry regression assertions in `apps/api/test/groups/groups-and-placement.test.ts`.

### [SHOULD FIX — CLOSED] Role checks by exclusion in `students/service.ts`
- **File:** `apps/api/src/modules/students/service.ts`
- **What went wrong:** `searchBranchStudents`, `listBranchStudents`, and `getBranchStudentDetail` checked `if (actor.role === 'instructor')` and fell through unconditionally to the staff query instead of naming allowed roles (`AGENTS.md` Rule 3).
- **Closure:** Added explicit `if (actor.role !== 'super_admin' && actor.role !== 'staff') throw new AppError('FORBIDDEN');` guards to all three functions.

### [SHOULD FIX — CLOSED] `EP-GRP-04` and `EP-GRP-05` ran member bring-in in a second `d1.batch()`
- **File:** `apps/api/src/modules/groups/service.ts`
- **What went wrong:** Primary updates + `audit_log` committed before `bringWaitingMembersIntoGroup` / `prepareBringMemberIntoGroup` ran.
- **Closure:** Refactored both `updateBranchGroup` (`prepareBringWaitingMembersStatements`) and `addMembersToBranchGroup` to execute all primary writes, `group_members`/`wa_outbox` bring-in statements, `audit_log`, and `idempotency_keys` in **one single `d1.batch()`**.

---

## 2. Checked and Sound

- **Branch isolation:** Only `apps/api/src/env.ts` and `apps/api/src/middleware/branch.ts` reference `DB_BRANCH_*` / `FILES_*` bindings (also enforced by `eslint` rule `T-ISO-06`). All audited group/student/dashboard/WA routes apply `sessionMiddleware`, `branchMiddleware`, and `requireRole(...)`. `EP-GW-01/02` isolate pulls/acks to bound active sender branches and reject stale `lease_token`s.
- **Role separation & instructor redaction:** `permissions.ts` keeps `EP-STU-19` (`IN_ONLY`), `EP-GRP-01..06, 08..11` (`SA_ST`), removes `EP-STU-20` and `EP-GRP-07`, and keeps `vehicle_incharge` limited to `EP-AUTH-03..04` and `EP-VEH-01..03`. `EP-STU-19` checks `can_add_*` and standard fee / 0 discount / today-only / cash-or-UPI server-side. Instructor reads redact money, discounts, notes, messages, licence numbers, and past students.
- **Money & row permanence / single-batch writes:** `0006_d113_groups_at_enrolment.sql` leaves `payments`, `class_log`, `cash_handovers`, `cash_handover_items`, `transactions`, `vehicle_logs`, and `audit_log` permanence intact and filters `create_group` during rebuild. Application code never writes `paid_paise` or `completed_classes`. All Stage B11 multi-row writes (`EP-STU-02`, `EP-STU-19`, `EP-GRP-02`, `EP-GRP-04`, `EP-GRP-05`, `EP-GRP-11`, `EP-GW-02`) use a single `d1.batch()`.
- **WhatsApp safety:** Only `apps/api/src/wa/enqueue.ts` inserts into `wa_outbox` with unique `dedupe_key`s. `check_members` does not increment `wa_send_counts`, and `NOT_GROUP_ADMIN` does not increment `consecutive_failures`. `EP-WA-07..09` reject non-`message` jobs (`WRONG_STATUS`). Gateway logs mask phone numbers and exclude message bodies.

## 3. Not Checked / Open Outside Local Suite

- Live real-phone WhatsApp / two-phone Android hardware verification (`P5-T02`, `P5-T16`, `P5-T17`, `P5-T19`, `P5-T21`, `P7-T20` on-device) and staging `0006` migration deploy wait for the owner (`docs/reports/owner-checklist.md`).
