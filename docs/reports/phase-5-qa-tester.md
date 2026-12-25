# Phase 5 QA Report

**Stage:** B07 (`P5-T15`, `P5-T16`, `P5-T21`)
**Local Automated Status:** `pass` (`P5-T15` closed; `P5-T16` & `P5-T21` wait for owner hardware/phones)

## Automated Suites Run (2026-12-25)

1. `pnpm --filter @pulikkal/api test test/groups test/safety test/reminders test/matrix` — **5 files, 13 tests passed, 0 failed**:
   - `test/groups/groups-and-placement.test.ts`: `T-GRP-01..31` (batch period overlap, D-102 no 120-day limit, male/female placement, `BR-GRP-04` wait / staff / invite / `add_member` / `limit_reached`, `EP-GRP-07..10`, `EP-WA-11`, `T-DSH-12` `GROUP_TO_ADD` / `GROUP_FAILED` / `PASSED_NO_GROUP`, `EP-STU-07`, `EP-STU-20`, `EP-STU-18`, `EP-GW-01/02` `create_group` & `add_member` acks).
   - `test/safety/safety-and-test-dates.test.ts`: `T-SAF-01..13`, `T-STU-31..35`, `T-DSH-15` (Road Safety CRUD, candidate exclusions, `change_stamp` & changed/cancelled notices, scheduler step 4, attendance & `done` reopening, copy, cancel, D-105/D-106 `dob`/`app_no`/`EP-STU-21`).
   - `test/reminders/reminders-and-scheduler.test.ts`: `T-FEE-15..17`, `T-WA-25`, `T-WA-28`, `T-WA-33..35`, `T-ISO-09` (manual/bulk fee reminders + dry run, announcements + group chat post, full scheduler steps 1–5 including `ltest:`/`dtest:` test reminders & `09:00 IST` expiry, cross-branch scheduler isolation).
   - `test/matrix/isolation.test.ts` & `roles.test.ts`: 100% `PERMISSIONS` endpoint coverage (`LATER_STAGE_ENDPOINTS` empty).
2. `pnpm --filter @pulikkal/wa-gateway test` — **2 files, 7 tests passed, 0 failed**:
   - Includes `T-GW-09` (`create_group` puller job) and `T-WA-27` (`add_member` single-student puller job) against fake provider.
3. `pnpm e2e -- e2e/real/phase-5.spec.ts` — **3 passed, 0 failed (`55.5s`)** across `real-360`, `real-768`, `real-1280`.

## Real-Phone Tests (`P5-T16` & `P5-T21` — Waits for Owner)

Not run in sandbox (no VPS, WhatsApp SIM, spare number, or test phones):
- `T-WA-DEV-06`: Batch group creation (`V-1`, `V-7`) -> record timestamp & result here when run.
- `T-WA-DEV-07`: Learner's test pass & group link message -> record timestamp & result here.
- `T-WA-DEV-08`: Road Safety reminder + balance reminder on real phone -> record timestamp & result here.
- `T-WA-DEV-15`: Manual announcement post to real WhatsApp group -> record timestamp & result here.
- `T-WA-DEV-17`: Direct add on **spare number only** (`adds_per_day = 20`) to open test phone & "My contacts" test phone (`V-22`, `V-23`). If WhatsApp refuses or does not distinguish refusal, record fallback taken and keep all senders at `adds_per_day = 0`.
- `T-WA-DEV-18` (`P5-T21`): Start Date: `<YYYY-MM-DD — waits for owner>` (7-day spare-number direct-add monitoring).
