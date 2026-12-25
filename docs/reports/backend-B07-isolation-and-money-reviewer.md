# Stage B07 Isolation and Money Review Report

**Stage:** B07 · Groups, Road Safety Class, reminders
**Status:** `pass` locally (owner real-phone tests remain open for `P5-GATE`)

## Checks Verified

1. **Branch Isolation (`T-ISO-01`, `T-ISO-06`, `T-ISO-09`):**
   - Matrix isolation suite (`apps/api/test/matrix/isolation.test.ts`) ran across every registered Phase 5 endpoint with zero entries skipped in `LATER_STAGE_ENDPOINTS`: all cross-branch `X-Branch` headers returned `403 BRANCH_FORBIDDEN`.
   - Verified `scheduler.ts` processes each branch's D1 database independently using its own `branchSlug` and `branchId`, never reading or writing another branch's students, groups, safety classes, or outbox rows (`T-ISO-09` in `test/reminders/reminders-and-scheduler.test.ts`).
2. **Instructor Redaction & Group Safety (`D-073`, `D-094`, `D-103`, `BR-GRP-12`):**
   - Verified `EP-STU-20` returns only `suggested_group` (no group list, no fee totals, no other branch data) to an instructor (`T-GRP-05`).
   - Verified instructor cannot access group member lists, fee reminder endpoints (`EP-PAY-07`, `EP-PAY-08`), Road Safety write endpoints (`EP-SAF-*`), or announcements (`EP-WA-10`, `EP-WA-11`) in `test/matrix/roles.test.ts`.
3. **WhatsApp Direct-Add Safety (`D-103`, `BR-WA-30`, `BR-WA-52`, `S19`):**
   - Verified `adds_per_day` defaults to `0` so school numbers queue invite links rather than direct adds until `P5-T21` passes on the spare number.
   - Verified `wa_send_counts.adds` enforces daily `adds_per_day` ceiling (`T-GRP-25`, `step === 'limit_reached'` + `GROUP_TO_ADD` alert) and `baileys-provider.ts` `addToGroup` adds at most one phone per `add_member` job (`T-WA-27`).
   - Verified `ADD_REFUSED` / `NOT_GROUP_ADMIN` does NOT increment `consecutive_failures` and falls back cleanly to invite link (`T-GRP-26`).
4. **Money & Trigger Integrity (`AGENTS.md` Rule 4):**
   - Zero `UPDATE students` touching `paid_paise` or `completed_classes` in any Stage B07 module; dues reminders read live `total_fee_paise - paid_paise`.
5. **Findings:** 0 `must fix`, 0 `should fix`.
