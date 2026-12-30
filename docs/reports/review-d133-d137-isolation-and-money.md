# D-133, D-134, D-136, D-137 · branch separation, roles, money and WhatsApp safety (`isolation-and-money-reviewer`)

```
Task:        Review of D-133, D-134, D-136 and D-137 (commits 830272f 9815624 4db4a62 9eb7064 7cc312a d094e3d
             a966dee 42cd5cb 4ad3e71 1c819fd), read only
Status:      done
Changed:     docs/reports/review-d133-d137-isolation-and-money.md (this file; nothing else)
Tests:       19 test files run one at a time, 118 tests, all passed (table in section 5). The full `pnpm test`
             and the end-to-end flows were not run (instruction).
Verified:    the five areas of the hand-off, in the server code AND the mock, and by the tests of section 5
Not verified: section 3
Deviations:  none
Needs:       one `must fix` (MF-1), which needs a ruling by `architect` first because two documents disagree;
             then `api-builder` (server) and `contracts-builder` (mock). Seven `should fix`: SF-1, SF-2, SF-3, SF-5
             for `api-builder`; SF-4 and the mock half of SF-5 for `contracts-builder`; SF-6 for `gateway-builder`;
             SF-7 for `qa-tester`. Three wording points for `architect` at the end of section 2.
```

Reviewed on branch `frontend-f14-checkpoint` (working tree clean), 2026-12-30: the server (`apps/api`), the mock
(`packages/mock-api`), the contracts (`packages/shared`), the gateway (`apps/wa-gateway`) and, where a finding
depends on it, the web (`apps/web`). Not reviewed: `cafe286` (D-132), `apps/mobile`, `apps/desktop`.

## 1. Findings

### `must fix`

**MF-1. Branch Staff can switch back on what the Super Admin switched off for an instructor, by turning "Is an
instructor" off and on, and no `staff.permissions` row records it.**

- Where: `apps/api/src/modules/staff/service.ts:189-196` (a change of `is_instructor` from 0 to 1 with no
  `permissions` sets `can_collect_fees` and the three add-student switches to 1, whoever the actor is);
  `:123-125` (only `permissions` is kept for the Super Admin); `:224-259` (`staff.permissions` is written only
  when `req.permissions` is sent, so the switch change leaves only a `staff.update` row with `is_instructor`
  false → true). The mock does the same: `packages/mock-api/src/routes/staff.ts:247-253` (and also sets
  `add_extra_classes` to false, which the server does not). The web makes it two saves for any staff member:
  `apps/web/src/features/staff/pages/staff-detail.page.tsx:270-276` shows Edit to every role, and
  `apps/web/src/features/staff/components/staff.dialog.tsx:100-114` and `:205-210` send `is_instructor` from the
  "Is an instructor" switch on every save.
- Rule broken: `AGENTS.md` rule 3 ("switched on or off, for each instructor, by the Super Admin only (D-093; on by
  default since D-136)"); `04` BR-STU-18 ("Only the Super Admin changes a switch; staff see them. Audit row
  `staff.permissions` with the switches before and after"); `12` section 2 (Branch Staff: "read only").
  **But** `05` EP-STF-04 (roles SA ST) says "A change of `is_instructor` from false to true, in a request with no
  `permissions`, turns on `collect_fees` and the three `add_students` types (D-136)", and the code does exactly
  that. The documents disagree, so this is reported as `blocked` on the question below.
- Reproduce (read from the code, not run; ids and logins of `apps/api/test/seed.ts`):
  1. `owner@test`: `PATCH /api/staff/1` (Arun) `{ "permissions": { "collect_fees": false, "add_students": [] } }`
     → 200, a `staff.permissions` row; `instructor.a@test` now gets 403 on `EP-PAY-09` and `EP-STU-19`.
  2. `staff.a@test`: `PATCH /api/staff/1` `{ "is_instructor": false }` → 200 (the switches stay 0).
  3. `staff.a@test`: `PATCH /api/staff/1` `{ "is_instructor": true }` → 200; `can_collect_fees`,
     `can_add_learning_licence`, `can_add_learning` and `can_add_licence_only` are 1. The audit log holds two
     `staff.update` rows and no `staff.permissions` row, so the owner cannot see that the switches changed.
  4. `instructor.a@test`: `POST /api/students/2/collect` and `POST /api/students/enrol` → 200 again.
  In the web: Staff → Arun → Edit → untick "Is an instructor" → Save → Edit → tick it → Save. It also happens by
  mistake, without any intent.
- Why `must fix`: a role limit (group 2) that can actually occur through the normal screens. The damage is bounded,
  because a collection and an added student are only requests that staff approve (D-133, D-136), so no money is
  counted without approval; what is lost is the owner's decision that one instructor should not take money or add
  students, and the trace of who changed it.
- Question for `architect`: when a staff member stops being an instructor and becomes one again, should EP-STF-04
  restore the D-136 defaults (then Branch Staff can undo the Super Admin's switches, and BR-STU-18's "Only the Super
  Admin changes a switch" needs an exception), or should the defaults be written only by EP-STF-02 and migration
  0010 (or only when the actor is the Super Admin)? Either way, should every change of a switch value write
  `staff.permissions`? The D-136 builder asked the second half already (`docs/reports/phase-2-d136.md`, Needs).

### `should fix`

**SF-1. Two collection requests sent at the same moment can together pass the student's balance.**

- Where: `apps/api/src/modules/payments/collections.service.ts:180-185` (the cap is read: balance minus what
  waits), `:191-198` (the insert has no condition), `:213-214` (the batch).
- What goes wrong: the check and the insert are two round trips. Two requests for the same student, from two
  instructors (any instructor may ask for any current student since D-136) or a double tap with two keys, both read
  `waiting` before either batch commits and both insert.
- Rule: D-133 (1) "the amount is checked against the balance minus the student's other pending requests, so
  requests together cannot pass the balance"; BR-FEE-15; `03` 3.4 names only the service check, so the code keeps
  the letter of `03` but not the promise of D-133.
- Reproduce (read from the code, not run): student 2 owes ₹5,000 and has no waiting request. Two instructors of
  `pulikkal` (`instructor.a@test` and a second instructor login, as T-FEE-39 makes one), or one instructor tapping
  twice with two keys, send `POST /api/students/2/collect` `{ "amount_paise": 500000, "method": "cash" }` at the
  same moment with different `Idempotency-Key`s → both 200, `pending_collection_paise` ₹10,000.
- Why not `must fix`: no money is counted twice. The approval checks the balance again
  (`collections.service.ts:322-326`) and the `payments_guard_insert` trigger refuses an overpayment, so the second
  approval answers `AMOUNT_EXCEEDS_BALANCE` and the office rejects it (T-FEE-30, T-FEE-34 prove that path).
- What should happen: make the insert conditional in SQL (insert only while the amount fits the balance minus the
  waiting rows, and answer `AMOUNT_EXCEEDS_BALANCE` when nothing was inserted), or `architect` writes in D-133 that
  this race is accepted.

**SF-2. An instructor whose staff row is no longer an instructor can still send collection requests and add extra
classes; only adding a student checks it.**

- Where: `apps/api/src/modules/payments/collections.service.ts:175-178` and
  `apps/api/src/modules/classes/service.ts:328-331` check `active` and the switch, not `is_instructor`;
  `apps/api/src/modules/students/pending.service.ts:113-116` checks `is_instructor`.
- Rule: BR-STU-18, last sentence: "The switches have no effect for a staff member who is not an instructor."
- Reproduce (read from the code, not run): `staff.a@test` `PATCH /api/staff/1` `{ "is_instructor": false }` (the
  switches stay as they were, `staff/service.ts:183-196`); `instructor.a@test` (whose login role is still
  `instructor`) `POST /api/students/2/collect` → 200; `POST /api/students/2/extra-classes` `{ "count": 1 }` → 200 when
  `can_add_extra_classes` is 1 (the fee rises and a WhatsApp message is queued, with no approval); `POST
  /api/students/enrol` → 403.
- Note: the collect check was copied unchanged from the code before D-133; the extra-classes check is older. Fix
  together with MF-1: treat a switch as off when `is_instructor` is 0, as `pending.service.ts` already does.

**SF-3. The audit rows of D-136 do not hold what `12` section 6.4 asks, and the money an instructor reported taking
is in none of them.**

- Where: `apps/api/src/modules/students/pending.service.ts:165-187` (`student.request`: summary "{instructor} sent
  {name} for approval", `after_json` `{ category, licence_class, requested_by_staff_id }`);
  `apps/api/src/modules/students/service.ts:429-440` (the approval's `student.create`: summary "Approved student
  {name}, added by {instructor} ({group})", `after_json` with `added_by` and no `pending_student_id` and no `uid` of
  the collection request); `pending.service.ts:330-332` (`student.reject` adds `requested_by_staff_id`, which the
  push reads in `apps/api/src/modules/push/events.ts:220-227`).
- Rule: `12` section 6.4: `student.request` summary "{instructor} added {name} ({type}) for approval, ₹{amount}
  taken in {cash|UPI}" and `after_json` `{ category, licence_class, payment_amount_paise, payment_method }`; the
  approval's `student.create` summary "Approved {name} ({code}), added by {instructor}" and `after_json` with
  `pending_student_id` and the collection request's `uid`; `student.reject` `after_json` `{ reason }`. S33 relies
  on these rows. (The D-136 report says "the documents ask only that the summary names the instructor"; section 6.4
  asks for more.)
- Reproduce: `instructor.a@test` `POST /api/students/enrol` with `"payment": { "amount_paise": 100000, "method": "cash" }`
  → `SELECT summary, after_json FROM audit_log WHERE action = 'student.request'` holds no amount and no method.
  After staff approve and later delete that student whole, step 7a removes the approved waiting row, and nothing in
  the audit log ties the student to the money the instructor said they took except a later `payment.collect` or
  `payment.collect_reject` row.
- What should happen: write the fields of section 6.4 (the push can keep reading the receiver from the
  `pending_students` row, as BR-PSH-05 says), or `architect` changes section 6.4.

**SF-4. In the mock, deleting a student whole keeps the approved waiting record they came from.**

- Where: `packages/mock-api/src/routes/students.ts:784-791` removes collections, payments, classes, group places,
  attendance and messages, but not `b.pendingStudents`.
- Rule: D-136 (7); BR-STU-22 table ("The approved `pending_students` row the student came from"); `03` 3.3 step 7a.
  The server does it (`apps/api/src/modules/students/delete.service.ts:137-138`, proved by T-STU-53).
- Reproduce (mock): `owner@test` approves the seeded waiting student (`EP-STU-24`), deletes the new student
  (`EP-STU-22` with the code and a reason), then `GET /api/pending-students?status=approved` still lists the record,
  with `student: { id, code }` of a student that no longer exists.

**SF-5. Instructor checks by exclusion in the classes service and in three mock routes.**

- Where: `apps/api/src/modules/classes/service.ts:44`, `:77`, `:323` (`if (actor.role === 'instructor') { … }`, and
  every other role then gets the staff behaviour); `packages/mock-api/src/routes/classes.ts:72`, `:115`, `:222`;
  `packages/mock-api/src/routes/payments.ts:666-675` (EP-PAY-09: a caller that is not an instructor skips the reach
  and switch check).
- Rule: `12` section 2 "No check by exclusion" (D-109); item 12 of section 12. The students service names the roles
  (`apps/api/src/modules/students/service.ts:129-131`, `:167-169`, `:197-199`).
- Cannot occur today: `permissions.ts` refuses a Vehicle In-charge before the service runs (T-ROLE-18 passed). It is
  the same pattern as SF-3 of the D-129 review, and these exact lines were rewritten by D-136.

**SF-6. The gateway's media fetch follows redirects and checks the 2 MB limit only after it has read the whole body
when no `Content-Length` is sent.**

- Where: `apps/wa-gateway/src/puller.ts:505` (the host check is on the first URL only), `:509-512` (`fetch` with the
  default `redirect: 'follow'`), `:514-516` (`arrayBuffer()` reads everything before the size test).
- Rule: `06` 4.3 "Attachment": "at most 2 MB"; the D-134 builder's own rule that the PDF comes "only from the API host
  the gateway pulls from" (`docs/reports/phase-3-d134.md`, deviation 2).
- Reproduce: needs the API host to answer `EP-GW-05` with a 302 to another host, or with a chunked body above 2 MB.
  The API never does either, so this is hardening, not an attack path. Node's `fetch` drops `Authorization` on a
  cross-origin redirect (not verified on this machine), so the secret would not travel.
- What should happen: `redirect: 'error'` and a streamed read that stops at 2 MB.

**SF-7. The D-137 boundaries have no test.**

- Where: `apps/api/test/wa/any-hour-receipts.test.ts` covers the night pull and a paused sender only.
  `docs/13` T-WA-LIM-05 (rewritten by D-137: pulls at 07:59, 08:00, 20:59 and 21:00 with an `add_member` job held)
  is not in any test: `apps/api/test/wa/wa-limits-and-flows.test.ts:305-313` makes one pull at 22:00 on a queue that
  holds no money message.
- What the code does (read, not run at night): a disconnected or paused sender gets nothing
  (`apps/api/src/wa/gateway.routes.ts:221-226`, `apps/api/src/wa/limits.ts:57-62`); the hour and day caps are tested
  before the hours (`limits.ts:63-70`, `gateway.routes.ts:246-258`); outside the hours only `job = 'message'` rows of
  the three money kinds are selected (`gateway.routes.ts:307`, `:312`), so group adds and checks wait.
- Rule: `AGENTS.md` rule 9; `13` T-WA-LIM-05, T-WA-39 ("caps … hold the money messages back as before").

## 2. Checked and found sound

**1. The instructor view (server and mock).**

- `EP-STU-01`: an instructor gets `listCurrentStudents` (`apps/api/src/modules/students/queries.ts:271-299`: `status
  = 'active'` and not past) mapped by its own mapper `toStudentLite` (`apps/api/src/modules/students/mappers.ts:268-294`),
  whose only money fields are `balance_paise`, `extra_class_fee_paise` and `pending_collection_paise`; the response
  schema is strict (`packages/shared/src/schemas/students.ts:116-140`). Other query filters are ignored, so
  `status=archived` or `past=yes` change nothing (`service.ts:144-166`).
- `EP-STU-03`, `EP-STU-18`, `EP-CLS-01` to `03`, `EP-PAY-09`: each runs `assertInstructorReach`
  (`mappers.ts:138-145`: no staff id, not active, or past → `FORBIDDEN`) before anything else
  (`students/service.ts:186-196`, `:1488-1489`; `classes/service.ts:44-47`, `:77-82`, `:323-332`;
  `payments/collections.service.ts:173`). `EP-CLS-03` refuses a typed fee and a switched-off instructor; an
  instructor's answer has no total (`classes/service.ts:441-447`). `EP-PAY-09` answers only the request, the waiting
  total and the unchanged balance (`collections.service.ts:219-223`).
- `EP-DASH-02`: every current student as `StudentLite`, the counts of this instructor's own `class_log` rows, and
  `pending` = this instructor's own `pending` rows only (`apps/api/src/modules/students/pending.service.ts:241-256`)
  as `PendingStudentLite` (`:67-76`: name, type, licence class, time sent, amount and method). `form_json` (phones,
  address, date of birth, application number, notes) never reaches an instructor: `EP-STU-19` answers
  `PendingStudentLite` (`:205-207`), its replay returns the same stored answer, and `EP-STU-23` is Super Admin and
  staff only.
- `EP-DASH-04`: instructors search current students only (`students/service.ts:123-128`, `queries.ts:253-257`); a
  waiting student is in no query on `students`.
- `EP-STU-23` to `25` and `EP-PAY-13` to `15` are `SA_ST` in `packages/shared/src/permissions.ts:94-96`, `:116-118`,
  behind `requireRole` (`students/routes.ts:244-304`, `payments/routes.ts:170-227`); the role matrix walked every ID
  for every role, the Vehicle In-charge included (T-ROLE-01, 09, 18, 23, 24 passed). Alerts are `SA_ST`.
- Mock: `toStudentLite` (`packages/mock-api/src/derive.ts:459-483`), `isCurrentStudent` (`:613-615`) on search, list,
  detail, stage, classes and collect (`routes/students.ts:338-356`, `:378-388`, `:475-478`, `:1283-1285`;
  `routes/classes.ts:72-81`, `:115-123`, `:222-235`; `routes/payments.ts:666-675`); `EP-DASH-02` filters `pending`
  by the caller's staff id (`routes/dashboard.ts:426-427`); the money-field net runs on every branch answer
  (`handle.ts:335-341`, `routes/types.ts:87-103`); roles and the branch come only from the session and `X-Branch`
  (`handle.ts:235-283`).

**2. Branch separation.**

- `apps/api/src/middleware/branch.ts` is still the only file that reads `DB_BRANCH_*` or `FILES_*`; every other use goes
  through its `openBranchD1ByBinding`/`openBranchDbByBinding`. Every new route mounts `sessionMiddleware`,
  `branchMiddleware`, `requireRole` and uses `c.var.d1`/`c.var.db`; no body or query names a branch.
- `EP-GW-05` (`apps/api/src/wa/gateway.routes.ts:1075-1105`): the gateway secret (`middleware/gateway-auth.ts`), the
  documented `branch` slug and `lease_token`, then the row looked up in that branch only and required to be `leased`
  with that token and `attachment_kind = 'receipt'`; the payment is read from the same database
  (`apps/api/src/wa/receipt-pdf.ts:32-64`); `Cache-Control: no-store`, nothing stored. T-GW-19 proved: no secret,
  a staff cookie and a staff bearer → 401; wrong token, no token, a text row, another branch's row under this slug, a
  payment that is gone, an unknown slug → 404; the other branch's row under its own slug → 200; no write.
- The pull filter is applied per branch connection (`gateway.routes.ts:266-313`); a job carries its own slug.
- Push: receivers by role, branch and `active` (`apps/api/src/modules/push/receivers.ts`), one branch per scan.
- T-ISO-12, T-ISO-13 and the isolation matrix (T-ISO-01, 02, 03, 10) passed.

**3. Money.**

- `EP-PAY-14` is one `d1.batch()` (`collections.service.ts:336-459`): counter, payment (`collected_by_staff_id` = the
  instructor), for cash the hand-over and its item, the audit row, the `payment_received` row through
  `prepareEnqueue`, the decision, the idempotency row. Statements 1 to 4 run only while the row is `pending`; the
  decision has no guard but is refused by `pending_collections_guard`
  (`apps/api/migrations/branch/0008_pending_collections.sql:25-32`), which rolls the batch back; the service answers
  `WRONG_STATUS` (`:142-148`). Double approval, two at once and approve-after-reject write nothing (T-FEE-31, 33, 35);
  the balance is checked before and by the trigger, an archived student is refused (T-FEE-30, 34).
- `EP-PAY-09`, `EP-PAY-15`, `EP-STU-19`, `EP-STU-25` are one batch each and write no payment, counter or outbox row.
- `EP-STU-24` reuses the `EP-STU-02` batch (`students/service.ts:310-574`): counter, student, placement, welcome,
  collection request with the instructor's `requested_at`, decision, audit, idempotency; a lost race is refused by
  `pending_students_guard` and rolls back the counter and the welcome (T-STU-48, 51). The schema has no
  `initial_payment` (`packages/shared/src/schemas/students.ts:270-273`), so an approval cannot make a payment.
- Only `EP-PAY-14` inserts a payment with `collected_by_staff_id`. No `UPDATE` or `DELETE` on `payments`,
  `class_log`, `cash_handovers`, `cash_handover_items`, `pending_collections` or `pending_students` outside the void,
  the one decision of each request and the `EP-STU-22` batch (searched over `apps/api/src`). Nothing writes
  `paid_paise` or `completed_classes`.
- Migrations `0008` and `0010` match `03` 3.4 and 3.3 word for word (tables, checks, indexes, guard and no-delete
  triggers, the switch defaults).
- `EP-STU-22`: `COLLECTION_PENDING` before the batch and again inside statement 1, decided requests deleted before
  payments, the approved waiting row before the student, a trigger error mapped back
  (`students/delete.service.ts:68-75`, `:105-139`, `:161-171`; T-FEE-37, T-STU-53).
- `EP-PAY-10` lists no approved cash: the approval writes its hand-over item.

**4. WhatsApp.**

- Every `INSERT` into `wa_outbox` is in `apps/api/src/wa/enqueue.ts`. The approval's message is `pay:{payment_uid}`
  of the payment made in the same batch (`collections.service.ts:431`); the welcome of an approved student is
  `welcome:{student_uid}` in the approval batch (`students/service.ts:446-475`) and is rolled back with a lost race,
  so it is queued once. A rejection queues nothing (`pending.service.ts:308-338`).
- D-137: `canSendNow` still refuses a paused or disconnected sender and the hour and day caps before it looks at the
  hours (`limits.ts:57-75`); outside the hours it answers `anyHourOnly`, and the pull then selects only `job =
  'message'` rows of `payment_received`, `payment_cancelled`, `refund_issued` (`gateway.routes.ts:307`, `:312`);
  `canSendNow` has no other caller. T-WA-39 passed.
- D-134: only `payment_received` rows carry `attachment_kind` and `payment_uid`, and a call without `paymentUid`
  throws (`enqueue.ts:84-87`, `:206-207`; T-WA-37); the pull adds the address only for such a row whose payment still
  exists (`gateway.routes.ts:396-406`). The gateway refuses another host, more than 2 MB, a body that is not `%PDF-`,
  a non-200 answer and a time-out, logs `uid`, `branch` and the reason only, and sends the text alone
  (`apps/wa-gateway/src/puller.ts:427-438`, `:500-524`; T-GW-20, 21, 22 passed). A malformed URL cannot reach the
  gateway: `attachment.url` is `z.string().url()` (`packages/shared/src/schemas/gateway.ts:52-57`).

**5. Push.** Texts are a title and a count only (`apps/api/src/modules/push/text.ts:77-135`); "Collection to approve"
and "Student to approve" go to the branch's staff and every Super Admin, "Collection approved / rejected" and "Student
rejected" to the instructor who asked, found by `staff_id` in that branch (`push/events.ts:168-255`,
`receivers.ts:45-75`), "Test tomorrow" to every active instructor of the branch (`push/daily.ts:87-125`); the reason
of a rejection is never read into a push. T-PSH-17 to 20 passed.

**Wording points for `architect` (no code change asked):** (a) `02` 4.3 lists the gateway pull and ack but not
`EP-GW-05`, which also takes a branch from the gateway (a query slug, as `EP-GW-02` takes it in its body);
(b) S32 says the PDF "holds the figures that the WhatsApp text already holds", but by D-134 (2) it also holds the
payment's note, its reference, the licence class and "Received by {staff name}"; (c) BR-WA-65 lets a failing
`sendDocument` count as an ordinary failed send, so a receipt whose document keeps failing (for example a media upload
fault mapped to `UNKNOWN`) ends `failed` after three tries and never goes as text; staff still have the manual link.

## 3. Not checked

- Nothing deployed: real D1, the Worker's CPU limit on the first PDF render, the Render gateway and a real WhatsApp
  document were not seen.
- SF-1, SF-2 and MF-1 were read from the code; I added no test (read-only review), so the request sequences in
  section 1 were not run.
- Node's behaviour on a cross-origin redirect (SF-6) was not tried here.
- `apps/web` was read only where MF-1 depends on it; its unit tests and the end-to-end flows were not run.
- Before D-137 and unchanged by it: for a sender shared by both branches, two pulls at the same moment can pass the
  hour or day cap, because the lease guard counts leased rows in one branch database
  (`gateway.routes.ts:367-378`); the gateway pulls one at a time, so it needs two gateways running at once.
- `cafe286`, `apps/mobile`, `apps/desktop`; the full `pnpm test`.

## 4. The checklist of `12` section 12

1. Yes. Only `middleware/branch.ts` reads a branch binding; the gateway routes, scheduler, overview and others call
   its two helpers.
2. For the new endpoints: `EP-PAY-09` and `13` to `15` (T-ISO-12, T-ROLE-23), `EP-STU-19` and `23` to `25` (T-ISO-13,
   T-ROLE-24 to 26), `EP-GW-05` (T-GW-19, T-ROLE-12); the role matrix covers all 147 IDs. All passed.
3. No for the server and the mock: an instructor gets only `StudentLite`, the `EP-PAY-09` answer, `enrol_options` and
   their own `PendingStudentLite`; no past or archived student, discount, licence number or other instructor's
   waiting student (section 2.1).
4. No update or delete outside the void, the one decision of a request or waiting student, and the `EP-STU-22`
   batch; in that batch only the one student's rows pass the triggers, `cash_handovers` and `audit_log` stay, and
   `students.deleting` is set nowhere else.
5. No.
6. No. A refused or failed message never stops a payment, an approval or a student (`MessageResult`; BR-WA-41), and a
   failed PDF falls back to text.
7. No duplicate: unique keys, `INSERT OR IGNORE`, the lease, the journal; a waiting `payment_received` of a voided
   payment is cancelled as before. See the wording point (c) for a document that keeps failing.
8. For a sender of one branch, yes; D-137 changed only which kinds are selected outside the hours. For a sender of
   both branches, see section 3.
9. No secret in the reviewed commits (searched the diff); `.dev.vars` is ignored.
10. Not re-checked: the report queries did not change; an approved collection counts on the approval date.
11. No for each: past or archived (`FORBIDDEN`), above the balance minus waiting (`AMOUNT_EXCEEDS_BALANCE`, with the
    race of SF-1), a date or a method other than cash or UPI (schema), a typed extra-class fee (`FORBIDDEN`), the cash
    list, the hand-overs or the request list (403), approve or reject (403), any of it with the switch off (403) —
    except that Branch Staff can turn the switch back on (MF-1) and a non-instructor staff row keeps its switches
    (SF-2).
12. No for the new endpoints (403 to a Vehicle In-charge, T-ROLE-18). The classes service and three mock routes test
    "is instructor" and treat the rest as staff (SF-5), unreachable today.
13. Not in scope.
14. Not in scope.
15. Partly, for the D-133 and D-136 changes only: instructors and Vehicle In-charges get 403, a waiting request blocks
    the delete with `COLLECTION_PENDING`, the approved waiting row goes with the student.
16. Not in scope.
17. Only `EP-PAY-14` makes such a payment; `EP-PAY-09` writes none of those things; the approval is one batch and a
    second one writes nothing; instructors and other branches cannot list or decide; a decided request cannot change
    or be deleted; a student with a waiting request cannot be deleted.
18. No for each: no secret, a row that is not leased, another branch's row, a stale token → 401 or 404; no store; a
    failed fetch or render still lets the text go.
19. No waiting student reaches a list, count, report, alert other than `STUDENTS_TO_APPROVE`, search, dues list, group,
    message or class; only `EP-STU-24` makes the student, in one batch, once; a waiting row changes once and is never
    deleted except as the approved row of a deleted student; a rejected one is never messaged; instructors and Vehicle
    In-charges cannot list or decide, and an instructor reads only their own waiting students without the private
    fields; no instructor endpoint reaches a past or archived student. The audit rows are thinner than section 6.4
    asks (SF-3).

## 5. Tests run

| Package | File | Tests | Result |
|---|---|---|---|
| apps/api | test/payments/pending-collections.test.ts | 12 | passed |
| apps/api | test/students/pending-students.test.ts | 13 | passed |
| apps/api | test/wa/any-hour-receipts.test.ts | 2 | passed |
| apps/api | test/wa/receipt-pdf.test.ts | 7 | passed |
| apps/api | test/push/push.test.ts | 17 | passed |
| apps/api | test/matrix/roles.test.ts | 4 | passed |
| apps/api | test/matrix/isolation.test.ts | 3 | passed |
| apps/api | test/students/delete-student.test.ts | 6 | passed |
| apps/api | test/payments/payments.test.ts | 5 | passed |
| apps/api | test/classes/classes.test.ts | 5 | passed |
| apps/api | test/dashboard/dashboard.test.ts | 3 | passed |
| apps/api | test/wa/wa-limits-and-flows.test.ts | 3 | passed |
| apps/api | test/wa/wa.test.ts | 3 | passed |
| apps/wa-gateway | test/attachment.test.ts | 8 | passed |
| packages/mock-api | src/routes/d133.test.ts, d136.test.ts, payments.test.ts | 16 | passed |
| packages/shared | src/templates.test.ts, src/permissions.test.ts | 11 | passed |

Each `apps/api` file was run alone with `npx vitest run <file>` in `apps/api`; the others with `npx vitest run` and
the file names in their package. The "Can't read from request stream after response has been sent" lines printed by
workerd during some files are not failures.
