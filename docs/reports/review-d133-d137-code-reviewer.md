# D-133, D-134, D-136, D-137: code review (the `code-reviewer` part)

```
Task:        Code of D-133 (830272f, 9815624, 4db4a62, 9eb7064), D-134 (the code inside 7cc312a; marker 46400ec),
             D-137 (d094e3d) and D-136 (a966dee, 42cd5cb, 4ad3e71, 1c819fd) against the documents, i.e. the
             tasks P3-T25 to P3-T28 and P2-T25 to P2-T27
Status:      done: 6 must fix, 10 should fix, 6 questions for the architect
Changed:     docs/reports/review-d133-d137-code-reviewer.md (this file, nothing else)
Tests:       apps/api, one file at a time:
               test/students/pending-students.test.ts → 13 passed
               test/payments/pending-collections.test.ts → 12 passed
               test/wa/receipt-pdf.test.ts → 7 passed
               test/wa/any-hour-receipts.test.ts → 2 passed
             apps/wa-gateway: test/attachment.test.ts → 8 passed
             two throwaway probes of the mock API (vite-node, kept in the session scratchpad, not in the
             repository) → findings 5, 6, 7 and 9 reproduced; the seed and demo sets hold 12 current students
             per branch (finding 1)
Verified:    read the diffs of the eleven commits (shared, mock, server, migrations, gateway, web, e2e) and the
             files they touch against docs 03, 04, 05, 06, 09, 12, 13, 14, 16, 17, AGENTS.md and the three stage
             reports; checked every deviation and question those reports list (table at the end)
Not verified: the web component tests, the end-to-end flows and the other API files were not run again by me
             (the stage reports list them as passing). No deploy, no real WhatsApp document, no CPU time of the
             first PDF render on Cloudflare (V-35). Branch separation, roles, money and WhatsApp safety belong to
             isolation-and-money-reviewer; one money race is flagged for them (finding 13). apps/mobile,
             apps/desktop and cafe286 (D-132) are out of scope. The branch head moved during the review to
             1c8c229 (2e85177, 26d5942, 1c8c229: test time limits and e2e harnesses); those commits were not reviewed.
Deviations:  none
Needs:       see "Who fixes what" at the end
```

Verdict: the migrations, the request and response shapes, the error codes, the alert codes and texts, the push
items and texts, the approval batches and the receipt PDF follow the documents closely. The serious gaps are D-136
pieces: the instructor's Students page shows only the first 50 current students of the branch, and the three
D-136 audit rows do not say what `docs/12` section 6.4 says they say. The other must-fix items are one screen text,
one missing refetch and two places where the mock disagrees with the documents and the server.

---

## Findings

### 1. Matches the documents

**1. `must fix` · `apps/web/src/features/classes/api.ts:31-43` · the instructor's Students page shows only the first 50 current students of the branch.**

- Document: `docs/09-web-app-screens.md:598-600` (SCR-MY-STUDENTS): "The branch's current students (D-136) ... EP-STU-01 with `q` (returns `StudentLite[]`, every current student of the branch, BR-STU-13)"; `docs/05-api-reference.md:482`.
- Code: `useMyStudents` calls `api.epStu01(q ? { q } : undefined)` with no `limit` and drops `next_cursor`; `my-students.page.tsx:173` draws what it gets and has no "Load more". The server answers 50 rows by default (`apps/api/src/modules/students/service.ts:141`), the mock too (`packages/mock-api/src/routes/students.ts:367`).
- What goes wrong: before D-136 an instructor listed only their own students, so 50 was rarely reached. Since D-136 the list is every current student of the branch. In a branch with 120 current students the page silently stops at the 50th name (by name order); the other 70 are reachable only by search. The seed and demo data hold 12 current students per branch (probe), so T-E2E-36 cannot see it.
- Smallest fix: read every page (follow `next_cursor`, with `limit: 200`, the largest `docs/05` §1 allows) or add CMP-LoadMore with `useInfiniteQuery`; one component test with more than 50 rows.

**2. `must fix` · `apps/api/src/modules/students/pending.service.ts:179-184, 330-332` and `apps/api/src/modules/students/service.ts:429-440` · the three D-136 audit rows do not match `docs/12` section 6.4.**

- Document: `docs/12-security-and-permissions.md:187` (written in 7cc312a, before the build):
  - `student.request`: summary "{instructor} added {name} ({type}) for approval", with ", ₹{amount} taken in {cash|UPI}" when money was taken; `after_json` `{ category, licence_class, payment_amount_paise, payment_method }`.
  - `student.create` of an approval: summary "Approved {name} ({code}), added by {instructor}", with the group; `after_json` "the changed form fields, the discount, `pending_student_id` and the `uid` of the collection request it made, if any".
  - `student.reject`: summary "Rejected {name}, added by {instructor}: {reason}"; `after_json` `{ reason }`.
- Code:
  - request: `` `${staffRow.name} sent ${req.name} for approval` ``, `after_json` `{ category, licence_class, requested_by_staff_id }` (no type, no amount, no method).
  - approval: `` `Approved student ${req.name}, added by ${approval.instructorName} (${group or 'in no group'})` `` (no code); `after_json` `{ category, licence_class, total_fee_paise, discount…, added_by }` (no `pending_student_id`, no collection `uid`, not the changed fields).
  - reject: `` `${actor.name} rejected ${form.name}, added by ${row.instructor_name}` `` (no reason); `after_json` `{ reason, requested_by_staff_id }`.
  - The mock writes the same texts: `packages/mock-api/src/routes/students.ts:1397-1398, 290-300, 1507-1508`.
- What goes wrong: these are the lines staff read in "Recent activity" (`docs/12` section 6.3) and in a student's history. The stage report `phase-2-d136.md` says "Deviations: none" and that "the documents ask only that the summary names the instructor"; `docs/12:187` asks for more.
- Coupling to fix with it: the "Student rejected" push finds the instructor through `after_json.requested_by_staff_id` (`apps/api/src/modules/push/events.ts:175-177, 221-222`). BR-PSH-05 (`docs/04-business-rules.md:336`) names the receiver as the `instructor_staff_id` of the `pending_students` row.
- Smallest fix: write the three rows as `docs/12:187` says (the approval's audit insert already selects `FROM students s WHERE s.uid = ?8`, so the code can come from `s.code`); in the push scan select `entity_id` and read `pending_students.instructor_staff_id` for `student.reject`, so `after_json` can be `{ reason }`; the same texts in the mock; one summary assertion each in T-STU-47, T-STU-48 and T-STU-50.

**3. `must fix` · `apps/web/src/features/classes/components/reduce-class.dialog.tsx:63` · the −1 dialog still says "This student is not assigned to you."**

- Document: `docs/09-web-app-screens.md:638`: "`FORBIDDEN` (+1, −1) | This student is no longer in the current list. Ask the office. (D-136: the student was archived or has finished.)"
- The +1 path already uses the new text (`apps/web/src/features/classes/pages/my-students.page.tsx:91`); −1 kept the text of the assigned instructor that D-136 removed.
- Reproduce: an instructor opens −1 for a student whom another instructor has just moved to "Licence issued" (now past), types a reason, presses Reduce: the API answers `403 FORBIDDEN` and the dialog shows "This student is not assigned to you."
- Smallest fix: the `docs/09:638` text in place of the string.

**4. `must fix` · `apps/web/src/features/payments/api.ts:178-184` · "To approve" on the dashboard refetches the waiting students but not the waiting collections.**

- Document: `docs/09-web-app-screens.md:556`: "'To approve' (D-136): EP-STU-23 and EP-PAY-13, both with `status` = `pending`, refetched with the dashboard" (EP-DASH-01 is refetched every 60 s).
- Code: `usePendingStudents` has `refetchInterval: 60_000` (`apps/web/src/features/students/api.ts:90`); `usePendingCollections` has none, and the app turns `refetchOnWindowFocus` off (`apps/web/src/app/providers.tsx:13`).
- Reproduce: staff leave the dashboard open; an instructor sends a collection. Within a minute the bell shows `COLLECTIONS_TO_APPROVE`, but the "To approve" card shows the request only after a reload or a page change.
- Smallest fix: `refetchInterval: 60_000` in `usePendingCollections`.

**5. `must fix` · `packages/mock-api/src/routes/students.ts:1443-1446` (with `:245-246`) · the mock's EP-STU-24 enforces `AMOUNT_EXCEEDS_BALANCE`.**

- Document: `docs/17-frontend-first.md:92` (rule 17): "Soft rules and `AMOUNT_EXCEEDS_BALANCE` at approval appear only through "fail next" (rule 1)."
- Code: EP-STU-24 passes `takenPaise` to `addStudentFromForm`, which throws `AMOUNT_EXCEEDS_BALANCE` when the money taken passes the fee after the discount.
- Reproduced (probe, `seed`): Arun sends a student with ₹9,000 cash; staff approve with a ₹1,000 discount → `422 AMOUNT_EXCEEDS_BALANCE`.
- Smallest fix: drop `takenPaise` from the EP-STU-24 call (the initial-payment check of EP-STU-02 predates D-136 and is not in scope). If the architect prefers the mock to match the server here, change rule 17 instead (doc-change), since the server does refuse it.

**6. `must fix` · `packages/mock-api/src/routes/students.ts:784-791` · the mock's EP-STU-22 keeps the approved waiting row of a deleted student.**

- Document: `docs/05-api-reference.md:518`: "The approved `pending_students` row the student came from goes with them (D-136)"; `docs/03-data-model.md:459-460` (step 7a). The server does it (`apps/api/src/modules/students/delete.service.ts:138`).
- Reproduced (probe, `seed`): approve "Delete Me", delete the student (`204`), then `GET /api/pending-students?status=all` still lists the row with `student: {"id":17,"code":"PLK-00017"}`, a student that no longer exists. The server lists nothing for it.
- Smallest fix: `b.pendingStudents = b.pendingStudents.filter((p) => p.student?.id !== id);` beside line 784, and one case in `d136.test.ts`.

**7. `should fix` · `apps/api/src/modules/payments/collections.service.ts:101` (mock `packages/mock-api/src/routes/payments.ts:895`) · EP-PAY-13 "oldest first" is ordered by `id`, not by when the request was sent.**

- Document: `docs/05-api-reference.md:566` "Oldest first for `pending`"; BR-DSH-09 (`docs/04-business-rules.md:252`) "oldest first by the moment each was sent". Since D-136 a collection made by EP-STU-24 carries the instructor's earlier `requested_at` (BR-STU-23) but a newer `id`.
- Reproduced (probe; the server has the same `ORDER BY CASE … pc.id …`): a student sent with money at 04:00, a collection sent at 05:00, the student approved at 06:00 → EP-PAY-13 answers `Rahul Menon@05:00, Early Bird@04:00`.
- The web re-sorts the rows by `requested_at` (`to-approve.card.tsx:77-80`), so the screen is right; the API order and the page boundaries are not.
- Smallest fix: `ORDER BY pc.requested_at, pc.id` (descending for the other statuses), the same in the mock.

**8. `should fix` · `apps/api/src/modules/dashboard/queries.ts:390-393` · EP-DASH-02 reads at most 500 current students, and `students` is the length of that list (`dashboard/service.ts:124`).**

- Document: `docs/05-api-reference.md:475`: "`students`, `almost_done` and `items` cover every current student of the branch (BR-STU-13)".
- Before D-136 the 500 applied to one instructor's students; now it applies to the whole branch, and past it the count, "Almost done", the cards and the two test lists stop silently. The mock has no limit.
- Smallest fix: count with `COUNT(*)` for `students` and `almost_done`, and either page `items` or write the limit into `docs/05` (architect).

**9. `should fix` · `packages/mock-api/src/routes/payments.ts:685-687` · the mock and the server answer EP-PAY-09 differently for an amount under ₹1.**

- Server: `400 VALIDATION` with `fields.amount_paise` "Minimum payment is ₹1." (`apps/api/src/modules/payments/collections.service.ts:161-165`). Mock: `422 AMOUNT_EXCEEDS_BALANCE` (reproduced with `amount_paise: 50`).
- The mock's cap check itself (balance minus waiting requests) is not in rule 16 (`docs/17:90`), and rule 1 (`docs/17:74`) keeps rule errors to "fail next"; `d133.test.ts:69` asserts it.
- Smallest fix: answer `VALIDATION` with `fields.amount_paise` under 100 paise; then either remove the cap from the mock or have the architect add it to rule 16.

**10. `should fix` · `apps/web/src/features/staff/pages/staff.page.tsx:38-44, 163-167, 218` · the "Active" filter of SCR-STAFF changes nothing, and EP-STF-01 is now fetched only for its loading flag.**

- Document: `docs/09-web-app-screens.md:1280`: "Month, Active filter | Reload | EP-STF-01, EP-STF-08 | Table updates".
- The rows come from EP-STF-08; the Active select only changes the EP-STF-01 query, whose sole remaining use since D-136 is `staffQuery.isLoading`. The builder noticed it (`phase-2-d136.md`, "Noticed, not checked"); it was already so before D-136 for the rows, but D-136 removed the last use of the data.
- Smallest fix: filter the rows by `staff.active` from the select, and drop the unused EP-STF-01 call.

**11. `should fix` · `packages/mock-api/src/routes/payments.ts:997` · the mock's `payment.collect` summary leaves out the amount the server writes.**

- Server: "{approver} approved {₹amount} ({receipt}) collected by {instructor} from {student}" (`collections.service.ts:391`). Mock: "{approver} approved {receipt} collected by …". The documents are silent on the text (question 4), so the two should at least agree.
- Smallest fix: the server's sentence in the mock.

### 2. No more than asked

**12. `should fix` · `apps/api/src/modules/payments/collections.service.ts:228-265` · `prepareCollectRequestAudit` is exported "so it also serves EP-STU-19", which since D-136 writes no collection request.**

- Its only caller is in the same file (`:199`). The comment, the export and the `INSERT … SELECT … WHERE pc.uid = ?7` indirection exist for a use that D-136 removed (the approval's collection writes no `payment.collect_request`, `docs/03:509`).
- Smallest fix: make it module-private and fix the comment (or inline it as a plain `VALUES` insert).

No feature, setting, endpoint or table beyond the documents was found. The gateway's "API host only" refusal is in the P3-T28 row. The only new dependency is `pdf-lib` `1.17.1`, pinned exactly in `apps/api/package.json`, as `docs/02` section 2 lists it (the lockfile adds its own `pako`, `tslib`, `@pdf-lib/standard-fonts`, `@pdf-lib/upng`).

### 3. Structure

Nothing to report. Each change is one `db.batch()` with its audit and idempotency rows; the approval batches are in the order of `docs/03` sections 3.3 and 3.4; the gateway's EP-GW-05 opens the branch database through `openBranchD1ByBinding` of `middleware/branch.ts` (rule 2). Each agent's code is in its own folders.

### 4. Correctness and care

**13. `should fix` · `apps/api/src/modules/payments/collections.service.ts:180-198` · the cap of EP-PAY-09 is checked before the batch, not by it, so two requests at the same moment can together pass the balance.**

- Document: D-133 point (1) (`docs/16-decisions-log.md:150`): "The amount is checked against the balance minus the student's other pending requests, so requests together cannot pass the balance"; `docs/03:646`.
- Reproduce: A02 owes ₹5,000. Arun and Suresh (since D-136 any instructor of the branch may ask for any current student) each send ₹3,000 at the same moment. Both read "waiting 0" before either insert lands, so two pending rows of ₹6,000 in all are saved. Money stays right, because EP-PAY-14 checks the balance again and the second approval answers `AMOUNT_EXCEEDS_BALANCE`.
- Smallest fix: make the insert conditional (`INSERT … SELECT … WHERE ?amount <= total_fee_paise - paid_paise - (SELECT COALESCE(SUM(amount_paise),0) FROM pending_collections WHERE student_id = ?1 AND status = 'pending')`) and answer `AMOUNT_EXCEEDS_BALANCE` when it changed no row. For isolation-and-money-reviewer to confirm.

**14. `should fix` · `apps/api/src/wa/gateway.routes.ts:307, 312` · the night filter writes three placeholders for `ANY_HOUR_TEMPLATE_KINDS`.**

- `AND (?2 = 0 OR (o.job = 'message' AND o.template_kind IN (?3, ?4, ?5)))` with `.bind(at, flag, ...ANY_HOUR_TEMPLATE_KINDS)`. D-137 names `packages/shared/src/templates.ts:91` as the one place the list is kept. A fourth kind added there gives six values for five placeholders, and every pull fails, so nothing at all is sent.
- Smallest fix: `o.template_kind IN (SELECT value FROM json_each(?3))` bound to `JSON.stringify(ANY_HOUR_TEMPLATE_KINDS)`, or placeholders built from the list's length.

**15. `should fix` · tests weaker than their catalogue rows.**

- T-STU-48 (`docs/13-testing-and-qa.md:271`): no case with a database that fails the last statement (`apps/api/test/students/pending-students.test.ts:210-269`); T-FEE-31 has that case for collections, the student approval has none. The stage report says so.
- T-STU-47 (`docs/13:270`): EP-DASH-01, the EP-GRP-12 dry run and EP-WA-12 are not called, and the audit row is checked only for its actor (`pending-students.test.ts:162-208`).
- T-DSH-19 and T-DSH-20 (`docs/13:485-486`): the nightly check while requests or students wait is not run (`pending-collections.test.ts:535`, `pending-students.test.ts:120`).
- T-FEE-31 (`docs/13:333`; P3-T28 says "and the `attachment_kind` of T-FEE-31"): `pending-collections.test.ts:147-223` does not assert `attachment_kind`/`payment_uid` on the approval's outbox row. T-WA-37 covers the column, so this is small.
- T-WA-LIM-05 as D-137 changed it (`docs/13:620`): no test puts a waiting non-money message and an `add_member` job in the queue and pulls at 07:59, 08:00, 20:59 and 21:00. `wa-limits-and-flows.test.ts:305-313` pulls at 22:00 on a drained queue, and `any-hour-receipts.test.ts` has no group job, so the `o.job = 'message'` branch of the new filter is not exercised. Its first test's title says it keeps "the welcome" for 08:00, but it queues no welcome (`any-hour-receipts.test.ts:67`).
- Smallest fix: the missing steps in the files named; nothing in the code under test.

### 5. Readability

**16. `should fix` · leftovers of the assigned instructor in names, comments and two screen strings.**

- Comments: `apps/api/src/modules/payments/routes.ts:145` "(Idem; instructor own students)"; `apps/api/src/modules/students/routes.ts:445` "(instructor own students)"; `packages/shared/src/schemas/payments.ts:204` "(instructors, own students)"; `apps/web/src/features/classes/api.ts:125`, `apps/web/src/features/classes/components/progress.dialog.tsx:48` and `apps/web/src/features/dashboard/pages/dash-instructor.page.tsx:55` "own student(s)"; `apps/web/src/features/staff/components/permissions.card.tsx:26` "all off for a new instructor" (on by default since D-136).
- Name: `apps/api/src/modules/push/events.ts:169` `assignedStaffIds` holds the instructors who made a request.
- Screen strings the documents do not give: the empty choice "Not assigned" of the Classes tab's "Instructor" select, which D-136 made "who taught; empty by default" (`apps/web/src/features/classes/components/ClassesTab.tsx:73`, `docs/09:777`); "Could not load your students." (`my-students.page.tsx:255`).
- Smallest fix: reword them ("No instructor", "Could not load the students.").

---

## Questions for the architect (the documents are silent or disagree)

1. **BR-STU-09 against D-136.** BR-STU-09 (`docs/04:29`) still says a type change to Licence Only "clears the instructor", and the code does so (`apps/api/src/modules/students/service.ts:820`). D-136 and `docs/03:382` say `students.instructor_staff_id` "keeps what was recorded before D-136" and files a past student in a folder. Should a type change still clear it?
2. **"Unassigned" in the classes report.** Class rows with no instructor are grouped as "Unassigned" (`apps/api/src/modules/reports/queries.ts:259`). Since D-136 a class marked by staff has no instructor unless one is chosen, so this group will grow. Keep the word, or use "No instructor" as the Past students folder does? (`docs/05:676` is silent.)
3. **Audit row for the switch defaults.** EP-STF-02 and EP-STF-04 write the D-136 defaults with no `staff.permissions` row; BR-STU-18 names that row only for a change by the Super Admin (the builder's question).
4. **Summaries of the D-133 audit rows.** `docs/12` section 6.4 gives texts for the D-136 rows but still none for `payment.collect_request`, `payment.collect` and `payment.collect_reject` (the builder's D-133 question 3 stays open).
5. **EP-PAY-13 `totals` with a filter.** With `instructor_staff_id` set, the server and the mock answer the whole branch's waiting totals; `docs/05:566` says "`totals` … of the `pending` ones". Whole branch, or the filter's?
6. **Paging of "To approve".** EP-STU-23 and EP-PAY-13 answer 50 rows by default; the card reads one page of each and its badge counts that page (`apps/web/src/features/payments/components/to-approve.card.tsx:153`), while `docs/09:559` says "one row for each waiting item". Only matters past 50 waiting items; page, or accept the limit?

---

## The builders' deviations and questions, checked

| Report | Item | Verdict |
|---|---|---|
| phase-3-d133 | Approval statements 5 and 6 carry no `status = 'pending'` guard; the guard trigger rolls a stale batch back | Same result as `docs/03` 3.4 asks (T-FEE-33 proves one payment, one message). Accepted |
| phase-3-d133 | EP-PAY-13 is paged with `totals` | Matches `docs/05` §1 and the EP-PAY-13 row. Accepted (see question 5) |
| phase-3-d133 | "Balance after approval" = balance − waiting − amount | Consistent with `docs/09:616` ("Full balance" = the balance minus what is sent). Accepted |
| phase-3-d133 | EP-GW-05 registered as a 404 | Superseded by D-134 |
| phase-3-d133 | Q1 field name of EP-STU-19 | Superseded: D-136 answers `pending_student`, and `docs/13` T-STU-30 now says so |
| phase-3-d133 | Q3 audit summaries | Still silent: question 4 |
| phase-3-d134 | URL from the pull request's origin | `docs/05` says only "the absolute address of EP-GW-05". Accepted. T-WA-38's "https" cannot be shown in the http test pool |
| phase-3-d134 | Refuses an attachment on another host | Written into the P3-T28 row. Accepted |
| phase-3-d134 | `attachment` optional in `gatewayJobSchema` | A reader's leniency for the deploy order; the API always sends it. Accepted |
| phase-3-d134 | 404 for a missing `branch` or `lease_token` | Within the EP-GW-05 error list (an unknown branch is 404). Accepted |
| phase-3-d134 | Labels in normal case | As T-PDF-01 reads them. Accepted |
| phase-2-d136 | "Deviations: none" | Not so: finding 2 (`docs/12:187`) |
| phase-2-d136 | `added_by` in `after_json` "the documents ask only that the summary names the instructor" | `docs/12:187` names the `after_json` content: finding 2 |
| phase-2-d136 | `form_json` keeps the body as parsed | What `docs/03:479` says. Accepted |
| phase-2-d136 | No `staff.permissions` row for the defaults | Silent: question 3 |
| phase-2-d136 | SCR-STAFF Active select | Confirmed: finding 10 |
| phase-2-d136 | T-ROLE-26 run on the seeded database, T-FEE-39's second user inserted directly | Weaker set-up than the rows, same behaviour proved. Not listed as a finding |

## Checked and found sound

- Migrations `0008`, `0009`, `0010` are `docs/03` sections 3.4, 3.9 and 3.3 word for word (tables, checks, indexes, guard and no-delete triggers, the switch update). The Drizzle mirror has the new columns.
- EP-PAY-09, 13, 14, 15 and EP-STU-19, 23, 24, 25: paths, roles (`permissions.ts`), strict schemas, answers and error codes as `docs/05`; `COLLECTION_PENDING` with the `docs/05` message; 147 endpoint IDs and 62 codes.
- The approval batches: receipt counter, payment with `collected_by_staff_id`, hand-over for cash only, `payment.collect`, `payment_received` with key `pay:{uid}`, decided row, idempotency row; the student approval writes counter, student with no instructor, placement, `welcome:{uid}`, the collection dated at the request, the decided row. Second decisions and races end in `WRONG_STATUS` (trigger), and the delete batch has steps 2a and 7a in the right places (`results[9]` is the student row).
- The instructor's reach (`assertInstructorReach`) is used by every instructor read and action: student, classes, stage, extra classes, collection, search, lists, dashboard. Licence Only answers `classes: null` and extra fee 0.
- Alerts `COLLECTIONS_TO_APPROVE` and `STUDENTS_TO_APPROVE`: level, texts (singular and plural) and links as `docs/04` section 9, server and mock; `NO_INSTRUCTOR` is gone everywhere.
- Push items, titles, bodies, paths and channels as the two tables of `docs/04` section 13; the three instructor items of D-119 are gone; "Test tomorrow" goes to every active instructor of the branch.
- Switch defaults on EP-STF-02 and EP-STF-04 (server and mock) as BR-STU-18.
- Receipt PDF: one A5 page, Helvetica, "Rs.", `?` for any character WinAnsi cannot draw, the content of D-125 point (1) without the logo, "Received by {created_by_name}" as SCR-RECEIPT, the IST date of a cancellation, the file name rule of D-125, `Cache-Control: no-store`, nothing stored. The gateway fetch: secret, 15 s, 2 MB, `%PDF-`, text alone on any failure, `sendDocument` failures acked as failed sends.
- D-137: `canSendNow` holds paused, disconnected and capped senders first, then answers `anyHourOnly` outside the hours; the pull hands out only the three money messages then; "Sends at {time}" follows `docs/09:1330` on SCR-WA-LOG and the profile's Messages tab.
- Web texts compared and equal to `docs/09`: the "To approve" card and its confirm, reject dialog, toasts and error texts (SCR-PAYMENTS, SCR-DASH); "Take payment from {name}" with "already sent for approval", "Balance after approval", "Send for approval" and its toast and error; the instructor's "Add student" fields, hints and toasts; the approve mode's title, "Added by …", the read-only money line, "Approve student" and its error texts; "Waiting for approval"; the label "Students"; the Licence Only card; "Take fees" and the staff dialog hint; "A PDF receipt is attached to this message."

## Who fixes what

- `web-builder`: findings 1, 3, 4, 10, and the web lines of 16.
- `api-builder`: findings 2 (server and push), 7 (server), 8, 12, 13, and the API lines of 16.
- `whatsapp-automation`: finding 14.
- `contracts-builder`: findings 5, 6, 9, 11, and the mock parts of 2 and 7.
- `qa-tester`: finding 15, and the test lines of 2 and 6.
- `architect`: the six questions, and the alternative of finding 5.
- `isolation-and-money-reviewer`: please confirm finding 13.
