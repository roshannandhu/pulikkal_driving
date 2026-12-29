# Phase 5 · D-129 · branch separation, roles, money and WhatsApp safety (`isolation-and-money-reviewer`)

```
Task:        P5-T33 (this reviewer's part)
Status:      done
Changed:     docs/reports/phase-5-d129-isolation-and-money-reviewer.md (this file; nothing else)
Tests:       14 test files run one at a time, 82 tests, all passed (table in section 4). The full `pnpm test`
             and the end-to-end flows were not run.
Verified:    the six points of the hand-off, in the code and by the tests of section 4
Not verified: section 5
Deviations:  none
Needs:       no `must fix`. Three `should fix`: SF-1 needs a ruling by `architect`; SF-2 is for `api-builder`
             (and `architect` for the wording of BR-WA-52) before V-22 switches direct adding on; SF-3 is for
             `contracts-builder`.
```

Reviewed: the uncommitted D-129 work on branch `frontend-f14-checkpoint` (tasks P5-T27 to P5-T31), from `git diff` and the untracked files, on 2026-12-29. Not reviewed: commits `d6e72db` and `5c0faf4` (D-130), `apps/mobile`, `apps/desktop`.

## 1. Findings

### `must fix`

None.

### `should fix`

**SF-1. "Bring in" pressed on several days while the number cannot send stacks up to three identical link messages for each member.**

- Where: `apps/api/src/modules/groups/service.ts:1756-1760` (the `already_today` rule), `apps/api/src/modules/groups/placement.ts:210-223` (`loadInviteKeysOfDay` reads the key of today only).
- What goes wrong: a member is skipped only when the invite key of *today* exists or `invite_sent_at` is today. An invite of an earlier business date that is still `pending` in `wa_outbox` is not looked at. A `group_invite` lives 72 hours (`06` section 5.1). So while the sender is disconnected, paused, or behind a long queue, each daily press queues one more invite for the same member, and when sending resumes the gateway is handed all of them (the pull has no rule against two rows for one student: `apps/api/src/wa/gateway.routes.ts:287-343`).
- Rule: BR-GRP-06 "a student gets at most one invite per business date"; BR-WA-46 "gives a student one link a day"; S13 in `12` section 5. The code does follow BR-GRP-16 as it is written ("sent the link again each day"), so this is a gap in the rule, not a slip in the code.
- Reproduce (read from the code, not run; the existing T-GRP-45 ends in this state for A01 and A02, with two `pending` invites each):
  1. `pulikkal`, sender 1 with `adds_per_day` = 0 and `status` = `disconnected`. A `manual` Boys group with one member, A01, To add.
  2. Day 1, as `staff.a@test`: `POST /api/groups/1/bring-in` `{ "dry_run": false }` → `links_queued` 1, row `invite:1:1:2026-12-20`, `pending`.
  3. Day 2 and day 3: the same call → `links_queued` 1 each day, rows `invite:1:1:2026-12-21` and `invite:1:1:2026-12-22`. The first row is still `pending`.
  4. The number connects again: `EP-GW-01` hands out all three, and A01 receives the same link three times. With 200 members it is 600 messages.
- What should happen: for the `architect` to decide. Two simple choices: skip a member whose earlier invite for this group is still `pending` or `leased`, or cancel that older row in the same batch. "Send link" (`EP-GRP-08`) has had the same property since D-096; D-129 makes it one press for up to 200 members and adds the 10:00 push that asks staff to press it every day. The hourly and daily caps and the gap still hold, which is why this is not `must fix`.

**SF-2. The day's count of direct adds is read before the batch and raised after it, so "Bring in" and "Place waiting students" can pass `adds_per_day` by a whole day's allowance, not "by a few".**

- Where: `apps/api/src/modules/groups/service.ts:1720` (the limit test), `:1833-1838` (batch, then `incrementSenderAddsToday`); the same in `placeWaitingStudents` at `:1630-1634`; the helpers at `apps/api/src/modules/groups/placement.ts:37-78`.
- What goes wrong: (a) two presses at the same moment on two groups (Boys and Girls, two staff) both read the same `added_today` and each queues up to the whole remaining allowance. The same members cannot be queued twice (the key `grpadd:{group}:{student}:{day}`), but different members can. (b) If the write to the central database fails after the branch batch was saved, the request answers 500, the jobs stay queued and the count stays short, so the next press may queue a second full allowance.
- Rule: BR-WA-52: "`adds_per_day` is the most adds queued for a sender in one IST day"; it accepts that "two saves at the same moment can pass the limit by a few". That sentence was written for single adds. With a button that queues up to 200, "a few" becomes up to `adds_per_day` more. S19 in `12` section 5.
- Reproduce (read from the code, not run): `adds_per_day` = 20, `wa_send_counts.adds` 0 today; the Boys group and the Girls group each with 20 members To add; `staff.a@test` and `owner@test` send `POST /api/groups/1/bring-in` and `POST /api/groups/2/bring-in`, `{ "dry_run": false }`, at the same moment. Both answer `adds_queued` 20: 40 `add_member` jobs on a limit of 20.
- Cannot occur today: every sender is at `adds_per_day` = 0 until V-22 is proved, and then the button only sends links. It is the pattern of `EP-GRP-10` (`service.ts:1404-1409`, D-103), reused. It should be settled before V-22 switches direct adding on.
- What should happen: raise the count first and queue after (a failure then leaves the count too high, which is the safe side), or have `architect` say in BR-WA-52 that an overshoot of this size is accepted.

**SF-3. In the mock, the office shape of a student, now with `group`, `state` and `wrong_gender`, goes to every role that is not `instructor`.**

- Where: `packages/mock-api/src/routes/students.ts:229-294` (`EP-STU-01`: `if (user?.role === 'instructor') { … }`, then the rows of `toStudentListRow` for anyone else) and `:416-421` (`EP-STU-03`: the same shape of check, then `return { student }`).
- What goes wrong: nothing today. `packages/mock-api/src/handle.ts:237` refuses a Vehicle In-charge before the route runs (`PERMISSIONS`), and I ran that. But the route itself names no role for the office shape, so a role added to these two rows of `permissions.ts` later would receive the group chip in the mock.
- Rule: `12` section 2, "No check by exclusion" (D-109), and item 12 of the checklist in `12` section 12. The server names the roles (`apps/api/src/modules/students/service.ts:168-170` and `:205-207`), and so does the mock's own settings route (`packages/mock-api/src/routes/settings.ts`, "No check by exclusion (D-109)").
- Reproduce: by reading only. Through the API it cannot be shown: `vehicle.a@test` gets `403 FORBIDDEN` on both.
- What should happen: the two mock routes throw `FORBIDDEN` unless the role is `super_admin` or `staff`, as the server does.

## 2. Checked and found sound

**1. An Instructor and a Vehicle In-charge never receive `group`, `state`, `wrong_gender` or `group_mismatch`, and get 403 on `EP-GRP-12` and `EP-GRP-13`.**

- `packages/shared/src/permissions.ts:122-123`: both new rows are `SA_ST`. `apps/api/src/modules/groups/routes.ts:262` and `:288`: `requireRole` runs after the session and the branch and before the idempotency store.
- The endpoints an instructor may call are `EP-AUTH-03/04/10/11`, `EP-PUSH-01/02`, `EP-SET-01/03`, `EP-DASH-02/04`, `EP-STU-01/03/18/19`, `EP-CLS-01/02/03` and `EP-PAY-09`. I followed each one that returns a student:
  - `EP-STU-01`: `students/service.ts:145-167` → `toStudentLite`. `EP-STU-03`: `:187-204` → `toStudentLite`. `EP-STU-18`: `:1612` → `toStudentLite`. `EP-DASH-02`: `dashboard/service.ts:103-112` → `toStudentLite`.
  - `toStudentLite` is its own mapper with no group (`students/mappers.ts:251-275`); the new `toStudentGroup` (`:148-159`) is called only by `toStudent` and `toStudentListRow`, and those are called only on paths that name `super_admin` and `staff`.
  - `EP-STU-19` answers `placement` with the group's `id`, `name` and the `step`, as before D-129 (`students/service.ts:1968-1986`, `12` section 2 row "A student placed in a group at enrolment"). No `state`, no `wrong_gender`.
  - `EP-DASH-04`, `EP-CLS-*`, `EP-PAY-09`: no group field anywhere in `modules/classes`, `modules/payments` or `modules/dashboard` (search for `group`: only the alert code).
  - `EP-SET-01` gives an instructor `profile`, `class_defaults`, `payment_qr` and `enrol_options` only (`settings/service.ts:149-184`), so not `groups.auto_check`.
- `group_mismatch` exists only in the answer of `EP-STU-04` (`students/service.ts:983-997`), which is `SA_ST`. The alerts (`EP-DASH-03`) and `EP-GRP-03` are `SA_ST` (`dashboard/routes.ts:46`, `groups/routes.ts:81`). The dashboard test lists stay `StudentRow` with no group (`dashboard/queries.ts:249`).
- A Vehicle In-charge: nine endpoints, none of them touched by D-129.
- Mock: the role gate is `handle.ts:237`; `EP-STU-01` and `EP-STU-03` give an instructor `toStudentLite` (`derive.ts`, an explicit mapper with no group); `EP-DASH-02` the same (`routes/dashboard.ts:378-380`); `EP-SET-01` the same three keys. See SF-3 for the one weakness.
- `groups.auto_check` is saved by the Super Admin only: `permissions.ts:211` (`groups: SA`), checked at `settings/service.ts:207-209`.

**2. Branch separation.**

- Both new routes use only `c.var.db`, `c.var.d1`, `c.var.branch` and `c.env.DB_CENTRAL` (`groups/routes.ts:266-276`, `:292-302`). The request body is `{ dry_run: boolean }`, strict (`packages/shared/src/schemas/groups.ts`), so no branch can come in a body; no query is read.
- A search of `apps/api/src` for `DB_BRANCH_` and `FILES_` finds them only in `middleware/branch.ts` and `env.ts`. D-129 adds no reader.
- The daily check opens the branch with `openBranchD1ByBinding` (`wa/scheduler.ts:124`), reads and writes only that database, and writes the marker `groups.auto_check.{slug}` in the central `system_kv` (`:60-64`, `:86-92`). The daily push counts with `countGroupToAdd(branchD1)` of the loop step (`modules/push/daily.ts:78`) and carries that branch's slug (`:82`); a Super Admin gets one push for each branch and the counts are never added.
- A failure in one branch does not stop the other: each branch is inside its own `try/catch` (`wa/scheduler.ts:121-122`, `:465-470`).
- Note, not a finding: a failure of the daily check also skips the push scan of that same branch in that run, because step 6 is inside the branch's one `try/catch`. P5-T29 asks for exactly this ("one `try/catch` for each branch as the other steps"), and the next run five minutes later tries again.

**3. "Bring in" (`EP-GRP-13`) and "Place waiting students" (`EP-GRP-12`).**

- Direct adds only under the limit: `service.ts:1720` (`adds_per_day > 0`, `addedToday < adds_per_day`, no `add_error`), one `add_member` job for each member, never a list. The count is the sender's count over all its branches (`wa/limits.ts:188-216`). See SF-2 for the two ways around it.
- The fall-back to the link is the order of BR-GRP-16: `:1711-1716` (1), `:1718-1752` (2), `:1755-1790` (3).
- Nobody blocked, not on WhatsApp or archived is messaged: `:1713`; `prepareEnqueue` and `prepareEnqueueAddMemberJob` refuse a blocked or invalid student again (`wa/enqueue.ts:97-102`, `:368-373`); and the pull checks the student a third time when the row is handed out (`wa/gateway.routes.ts:306-336`, BR-WA-16). "Place waiting" selects `status = 'active'` only and goes through `prepareBringMemberIntoGroup`, which answers `needs_staff` for the same three cases (`placement.ts:302-309`).
- No second link on one business date for a group: the key `invite:{group}:{student}:{IST date}` with `INSERT OR IGNORE` on a `UNIQUE` column, plus the test at `:1757`. The ack of a refused add uses the same key (`wa/gateway.routes.ts:772`), and so does "Send link" (`service.ts:1080`).
- The 200 cap: `:1694` (adds and links together; a skipped member is not counted) and `LIMIT ?2` at `:1532-1534`.
- One batch: member rows or updates, outbox rows, the audit row and the idempotency row go in a single `d1.batch()` (`:1630`, `:1833`). The only write after it is the central add count, which BR-WA-52 places outside the batch.
- `wa_outbox` is inserted into only by `apps/api/src/wa/enqueue.ts` (five `INSERT OR IGNORE` statements at `:138`, `:235`, `:277`, `:327`, `:387`); no other file has one.
- Idempotency: the key row is in the same batch; a replay answers the stored body; a second request with the same key that overlaps fails on `UNIQUE` and rolls its whole batch back (`middleware/idempotency.ts:93-103`).
- A dry run returns before any write: `:1539-1541` and `:1793-1806`. Up to that point the loop only prepares statements.
- Two presses at the same moment on the same group cannot send twice: both batches carry the same keys and the second insert is ignored (read, not run).

**4. The daily check (BR-WA-64).**

- Only when the setting is on: `wa/scheduler.ts:447`; a stored value without `auto_check` reads as false (`settings/service.ts:113-118`). Only for a branch with a sender: the step is inside `if (branch.wa_sender_id !== null)` (`:167`). From 09:00 to before 21:00 IST: `:57-58`. Once a day: the marker, `:60-64`.
- It messages nobody: the job has `job = 'check_members'`, `target = 'none'`, `student_id` NULL (`wa/enqueue.ts:306-349`). Its ack changes `group_members.wa_added_at`, `groups.members_checked_at` and `wa_error` and writes one audit row; it queues nothing (`wa/gateway.routes.ts:511-607`).
- If the marker write fails after the jobs were saved, the next run in the same hour queues nothing new (the key `grpcheck:{group}:{day-hour}`); in a later hour at most one more job for each group, and still nothing to a student.

**5. The push `groups_not_joined`.**

- Text: a title and a count (`modules/push/text.ts:101-107`). Data: path, branch slug, channel.
- Receivers: active users with role `staff` of that branch (`modules/push/receivers.ts:6-22`) and active Super Admins (`:73-84`); `modules/push/daily.ts:80`. Not instructors, not the Vehicle In-charge, not switched-off users.
- Quiet hours: `modules/push/scan.ts:39` and `daily.ts:31-33`. Once a day: the key `push.daily.groups_not_joined.{slug}` (`daily.ts:38-42`, `:77`), written before the send (`scan.ts:85`), also when the count is 0.

**6. Money.**

- The lines D-129 adds to `apps/api/src` write to `group_members` (insert, two updates), `wa_outbox` (through `enqueue.ts`, and the rename of an ended add job's key, moved unchanged from `EP-GRP-10`), `audit_log` (inserts only), `settings` and `system_kv`. No `UPDATE` or `DELETE` on `payments`, `class_log`, `cash_handovers`, `cash_handover_items`, `vehicle_logs`, `transactions` or `audit_log`. `completed_classes` appears in `WHERE` clauses only. `paid_paise` is not written.
- No migration, trigger or schema file is changed (`apps/api/migrations` and `apps/api/src/db` are clean in `git status`). `apps/api/src/middleware`, `apps/api/src/index.ts`, `apps/api/wrangler.jsonc` and `apps/wa-gateway` are unchanged too.
- `EP-STU-04`: D-129 only adds a read after the save (`students/service.ts:983-997`); the update statement is as it was.
- No new dependency: `packages/shared/package.json` gains one `exports` line and nothing else. No secret in the diff or in the new files (searched).

## 3. The three places I tried hardest to break

1. **"Bring in" sending twice or to the wrong person** (`service.ts:1642-1848`): a second press, a replay, two presses at once, a link sent earlier today by another path (placement, pasted link, "Send link", the ack of a refused add), a job of today that ended or is still waiting, a student blocked or archived after the row was queued. Result: SF-1 and SF-2; everything else held.
2. **An instructor reaching the chip** by every endpoint the role may call, on the server and in the mock. Result: SF-3 (cannot occur today); everything else held.
3. **The scheduler step and the push** crossing branches or running when they should not (setting off, no sender, before 09:00, at 21:00, twice a day, a failure in one branch, quiet hours, two branches with counts). Result: sound.

## 4. What was run

Each file was run alone (`npx vitest run <file>`), in `apps/api` unless the path says otherwise. All passed.

| File | Tests | Covers |
|---|---|---|
| `test/groups/d129.test.ts` | 18 | T-GRP-39 to 51, 53, 56; T-GRP-20, 25; T-DSH-12 |
| `test/groups/auto-check.test.ts` | 3 | T-GRP-52, with T-WA-28 and T-WA-36 for the new step |
| `test/push/groups-not-joined.test.ts` | 2 | T-PSH-16 |
| `test/matrix/roles.test.ts` | 4 | T-ROLE-01, 02, 09, 12, 18 with 138 IDs |
| `test/matrix/isolation.test.ts` | 3 | T-ISO-01 to 03, 10, with the two new routes in the matrix |
| `test/reminders/reminders-and-scheduler.test.ts` | 3 | the scheduler steps before the new one |
| `test/wa/wa.test.ts` | 3 | T-WA |
| `test/wa/wa-limits-and-flows.test.ts` | 3 | T-WA-LIM |
| `test/groups/wa-add-retry.test.ts` | 1 | the ended add job, after the refactor of `EP-GRP-10` |
| `test/groups/groups-and-placement.test.ts` | 2 | T-GRP before D-129 |
| `test/push/push.test.ts` | 13 | T-PSH-01 to 14 |
| `test/payments/payments.test.ts` | 5 | T-FEE (no payment code is changed by D-129) |
| `packages/mock-api/src/routes/d129.test.ts` | 18 | T-MOCK-09 |
| `packages/shared/src/permissions.test.ts` | 4 | the permission table, 138 IDs |

Checked by running: the 403 answers for an instructor on both new endpoints and for a Vehicle In-charge on every route but its nine; no `group` in an instructor's list and profile; dry runs writing nothing; the replay with the same key; the 200 caps; the link fall-back; `already_today`; the daily check's setting, sender, hours, marker and the failing branch; the push's receivers, text, hours and key; the settings role.

Checked by reading only: everything about two requests at the same moment; SF-1, SF-2 and SF-3; the instructor's other endpoints (`EP-DASH-02`, `EP-STU-18`, `EP-STU-19`, `EP-CLS-*`, `EP-PAY-09`, `EP-SET-01`); the ack of `check_members`; the money search; the web hooks that send the two calls (`apps/web/src/features/groups/api.ts`, one key for each action and body).

## 5. Could not check

- The full `pnpm test`, T-E2E-33 and T-E2E-34: not run, as the hand-off asked. Taken from the hand-off: typecheck and lint clean, every file passing alone, the two flows passing on the mock.
- A batch of 200 members on a real D1 database. "Place waiting" builds about 600 statements for 200 students and "Bring in" about 400; they pass in the local Workers pool (T-GRP-44, T-GRP-48). If a real database refused a batch of that size the whole batch would fail and nothing would be sent, so it is a question of the button working, not of safety.
- Anything on a real phone: V-21 (reading a group's member list), V-22 (direct adding), T-WA-DEV-19. The daily check must stay off until V-21 is proved: a member list that is not complete would clear `wa_added_at` of students who are in the group, the alert and the push would count them, and "Bring in" would send them the link again.
- Two requests at the same moment were reasoned from the code and not run.
- `apps/mobile`, `apps/desktop` and `apps/wa-gateway`: out of scope or unchanged. The web screens at each width belong to `responsive-checker`.
- I wrote no test, because I own no test folder. `qa-tester` may want one case for SF-1 (two invites of two dates waiting for one student) and one for SF-2 once they are decided.

## 6. The checklist of `12` section 12, for D-129

1. **Only `middleware/branch.ts` reads a branch binding?** Yes. Search of `apps/api/src`; D-129 adds none.
2. **`T-ISO` and `T-ROLE` for every branch endpoint?** Yes for the two new ones: both are in the isolation matrix (asserted in `isolation.test.ts`) and the role matrix counts 138 implemented IDs. Both files run and passed.
3. **Instructor obtaining fee, note, message, past student, discount?** D-129 adds none. `StudentLite` is unchanged; the new fields are on office shapes only (section 2, point 1).
4. **`UPDATE` or `DELETE` on the permanent tables?** None added (section 2, point 6). The delete batch of `EP-STU-22` and the linked `transactions` rows are not touched.
5. **Any write of `paid_paise` or `completed_classes`?** None added.
6. **Can a business action fail because WhatsApp is unavailable?** No new case. A disconnected or paused sender does not stop either button; rows wait in the outbox. A branch with no sender: `EP-GRP-13` answers `WA_NO_SENDER` as BR-GRP-16 says, and `EP-GRP-12` still places the students (`needs_staff`).
7. **One message sent twice, or after its cause was withdrawn?** Not for one business date and one group. Across dates while the queue stands still: SF-1. A row waiting for a student who is then archived or blocked is skipped when it is handed out (BR-WA-16).
8. **Caps, hours and pause with two pulls at once?** Not changed by D-129; the new rows are ordinary outbox rows and jobs. The direct-add count: SF-2.
9. **A secret in the repository or a client bundle?** None in the diff or the new files.
10. **Month totals and both-branch totals?** Not touched by D-129; not re-checked.
11. **Instructor fees, extra classes, cash list, switches?** Not touched by D-129; not re-checked.
12. **Vehicle In-charge beyond its nine endpoints; "not an instructor" taken as staff?** T-ROLE-18 passes with the two new routes refused. On the server the D-129 code names the roles. In the mock: SF-3.
13. **Vehicle log and paperwork money once in `transactions`?** Not touched; not re-checked.
14. **Password sign-in?** Not touched; not re-checked.
15. **Deleting a student?** Not touched. `delete-student.test.ts` changes only its counts (138 IDs, 60 codes) and marks members added so that the new push does not join the one it tests; not re-run by me.
16. **Starting passwords?** Not touched; not re-checked.

## 7. Passed on, outside these four areas

For `code-reviewer`, one line: BR-GRP-17 (as changed in the working tree) says a student whose only group is archived shows "No group", but "Place waiting students" and the alert `STUDENT_NO_GROUP` test for no `group_members` row at all (`service.ts:1530`, `dashboard/alerts.service.ts`), so such a student shows "No group" and is taken by neither. `group_members.student_id` is `UNIQUE`, so placing them would need the move of `EP-GRP-05`. I did not look further.
