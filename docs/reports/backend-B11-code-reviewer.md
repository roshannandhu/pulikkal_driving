# Code Review — Stage B11 (D-113: `P5-T24`, `P5-T25`)

**Reviewer:** `code-reviewer` subagent (read-only audit) + orchestrator closure verification
**Verdict:** Pass after fixes (`2` `must fix` found & closed · `3` `should fix`: `2` closed, `1` documented)

Reviewed Stage B11 changes for D-113 (groups at enrolment, link-only batch creation, `check_members` gateway job) against `AGENTS.md`, `docs/02-architecture.md` §§2, 3, 5, `docs/03-data-model.md`, `docs/04-business-rules.md`, `docs/05-api-reference.md`, `docs/06-whatsapp-automation.md`, `docs/12-security-and-permissions.md`, `docs/14-build-plan.md`, and `docs/16-decisions-log.md` (`D-113`).

---

## Findings & Resolution

### 1. Matches the documents

1. **`must fix` (CLOSED) — `apps/api/src/modules/groups/service.ts` (`group.batch_created` and other group audit action names)**
   - **Finding:** `createBatchGroupPeriod` (`EP-GRP-02`) wrote `action = 'group.batch_created'` instead of `'group.batch_create'` (`docs/12` §§6.1, 6.3), preventing batch creation from appearing in `BR-DSH-03` Recent Activity (`VISIBLE_ACTIVITY_ACTIONS`). Other group actions also drifted (`'group.updated'`, `'group.members_added'`, `'group.member_removed'`, `'group.invites_queued'`).
   - **Closure:** Updated all five to `'group.batch_create'`, `'group.update'`, `'group.member_add'` / `'group.member_move'`, `'group.member_remove'`, and `'group.invites_sent'`, and added assertion for `'group.batch_create'` in `apps/api/test/groups/groups-and-placement.test.ts`.

2. **`should fix` (CLOSED) — `apps/api/src/modules/groups/service.ts` (`EP-GRP-04` `invite_link: null` and `BR-GRP-02`)**
   - **Finding:** `updateBranchGroup` previously transitioned a `manual` group back to `wa_status = 'pending'` when `{ invite_link: null }` was sent, contradicting `BR-GRP-02` (*"`pending`, `creating`, `ready` and `failed` belong to groups made before D-113: they are never set again"*), while D1 `CHECK (wa_status NOT IN ('ready','manual') OR invite_link IS NOT NULL)` prohibits `invite_link IS NULL` on `manual` groups.
   - **Closure:** `updateBranchGroup` now returns `400 VALIDATION` if `req.invite_link === null` (verified in `apps/api/test/groups/groups-and-placement.test.ts`). `epGrp04RequestSchema` keeps `.nullable().optional()` only because F25 schema/mock tests explicitly exercise it and no web/mobile screen sends `null`.

3. **`should fix` (OPEN, non-blocking) — `packages/shared/src/errors.ts:104-107` (`GROUP_NAME_LOCKED`)**
   - **Finding:** `GROUP_NAME_LOCKED` is absent from all active API/gateway code, while `ERRORS.GROUP_NAME_LOCKED` remains defined matching the retained "Removed (D-113)" note in `docs/05` §2. Kept until `architect` clears legacy error keys.

### 2. No more than asked

No unasked features, dependencies, or single-use abstractions observed in the reviewed Stage B11 files.

### 3. Structure

1. **`must fix` (CLOSED) — `apps/api/src/modules/groups/service.ts` and `placement.ts` (multi-batch commits and per-student `wa_outbox` queries in loops)**
   - **Finding:** `EP-GRP-02`, `EP-GRP-04`, and `EP-GRP-05` split group/member creation and `prepareBringMemberIntoGroup` across multiple `d1.batch()` calls, and `prepareBringMemberIntoGroup` / `EP-GRP-10` issued per-student `SELECT ... wa_outbox` queries inside loops (plus a dynamic `import('../../wa/enqueue')` in `EP-GRP-10`).
   - **Closure:**
     - Extended `prepareEnqueue` (`relatedUid`, `GROUP_ID_TOKEN`) and `prepareEnqueueAddMemberJob` (`groupUid`) in `apps/api/src/wa/enqueue.ts` so `EP-GRP-02` inserts `groups`, `group_members`, `wa_outbox`, `audit_log`, and `idempotency_keys` in **one `d1.batch()`**.
     - Refactored `EP-GRP-04` (`prepareBringWaitingMembersStatements`) and `EP-GRP-05` (`addMembersToBranchGroup`) to execute in **one `d1.batch()`** each.
     - Added `loadExistingAddOutboxStatusMap` (`json_each` batch query) in `placement.ts` used by `EP-GRP-04`, `EP-GRP-05`, and `EP-GRP-10`, and replaced the dynamic import in `EP-GRP-10` with a static import.

### 4. Correctness and care

1. **`should fix` (CLOSED) — `apps/api/src/wa/gateway.routes.ts` (`check_members` ack pending `add_member` cleanup)**
   - **Finding:** When `EP-GW-02` processed `check_members` `sent` and found a member already in the WhatsApp group (`wa_added_at` NULL -> now), it cleared `add_queued_at` without cancelling any still-`pending` `add_member` row in `wa_outbox`.
   - **Closure:** Added `UPDATE wa_outbox SET status = 'cancelled'` for matching pending `add_member` rows inside `sentStmts` of `EP-GW-02`.

---

## Checked and found sound

- Migration & schema (`0006_d113_groups_at_enrolment.sql`, `branch.schema.ts`): `members_checked_at`, `'enrolment'` member source, `wa_outbox.job` (`'message' | 'add_member' | 'check_members'`), `$.first_member_phone` removal.
- Removed endpoints & legacy tokens: `EP-STU-20`, `EP-GRP-07`, `create_group`/`createGroup`, `PASSED_NO_GROUP`, `GROUP_FAILED`, `first_member_phone` absent from active code.
- Enrolment placement across all three categories (`learning_licence`, `learning`, `licence_only`) in `EP-STU-02` and `EP-STU-19`, plus removal of placement from `EP-STU-07` / `EP-STU-18` and member deletion on category change in `EP-STU-04`.
- `EP-GRP-11` (`check-members`), `EP-GW-01`, `EP-GW-02`, and `apps/wa-gateway/src/` (`groupMembers`, `check_members` pull/ack, `NOT_GROUP_ADMIN`, journal replay, `BR-WA-54`/`55` `WRONG_STATUS` guards).
