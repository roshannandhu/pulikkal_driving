# Stage B07 Code Review Report

**Stage:** B07 · Groups, Road Safety Class, reminders (`P5-T02..T23` buildable API, gateway puller, suites & E2E)
**Status:** `pass` locally (hardware/real-phone checks `P5-T02` V-1/V-7, `P5-T16`, `P5-T17` V-21, `P5-T19` V-22/V-23, and `P5-T21` wait for the owner before `P5-GATE` can close)

## Checks Verified

1. **Outbox & SQL Hygiene (`AGENTS.md` Rules 5, 6, 9, 10, `T-SEC-04`):**
   - Verified `wa_outbox` inserts happen exclusively inside `apps/api/src/wa/enqueue.ts` (`prepareEnqueueMessage`, `prepareEnqueueAnnouncement`, `prepareEnqueueCreateGroupJob`, `prepareEnqueueAddMemberJob`).
   - Replaced all dynamic SQL `IN (...)` / conditional clause string interpolation across `groups/placement.ts`, `groups/service.ts`, `payments/service.ts`, `safety/service.ts`, `students/service.ts`, `wa/announce.ts`, and `wa/scheduler.ts` with static SQL using `json_each(?n)` or `?n IS NULL OR ...`. `eslint .` passed with zero warnings/errors.
   - One `db.batch()` per state transition preserved across `groups/`, `safety/`, `students/`, `payments/` dues reminders, `wa/announce.ts`, `wa/gateway.routes.ts`, and `wa/scheduler.ts`.
2. **Contracts & Routing (`docs/05`, `packages/shared/src/permissions.ts`):**
   - `PERMISSIONS` covers 100% of registered API routes; `apps/api/test/matrix/roles.test.ts` and `isolation.test.ts` ran with `LATER_STAGE_ENDPOINTS = new Set([])`.
   - `EP-GRP-01..10`, `EP-SAF-01..10`, `EP-STU-07`, `EP-STU-20`, `EP-STU-21`, `EP-PAY-07..08`, `EP-WA-10`, `EP-WA-11`, `EP-GW-01`, `EP-GW-02` match `packages/shared` strict Zod schemas.
3. **Gateway Puller (`apps/wa-gateway/src/puller.ts`):**
   - `executeOneJob` handles `message`, `create_group`, and single-student `add_member` jobs with idempotency journal replay and `ProviderError` code forwarding (`ADD_REFUSED`, `NOT_GROUP_ADMIN`, `NOT_ON_WHATSAPP`, etc.).
4. **Findings:** 0 `must fix`, 0 `should fix`.
