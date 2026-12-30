# Review fixes of D-133 to D-138 (D-139, build plan P3-T30)

Date: 2026-12-30. Branch `frontend-f14-checkpoint`.

This round fixes the findings of three reviews:

- `review-d133-d137-isolation-and-money.md`
- `review-d133-d137-code-reviewer.md`
- `review-d136-responsive.md`

The orchestrator settled the open questions, and its decisions are recorded in the decisions log (`16`) as row D-139, with two Superseded rows. Every behaviour change went into the documents in the same commit as the code.

## Commits

| Commit | What |
|---|---|
| `d1087c1` | Documents, server, mock, contracts |
| `09042b9` | Web fixes, the responsive fixes, `07`/`09`/`16` lines, and the `e2e/screens.ts` ready texts |
| `b527505` | The gateway's receipt fetch (SF-6) and its tests |
| `06a8ed9` | The T-WA-LIM-05 boundaries (SF-7), and flow T-E2E-35 without the phone toast |
| this commit | Build plan row P3-T30 and this report |

Nothing was deployed. **The gateway change (SF-6) only takes effect after the gateway is deployed to Render.** The server changes need a Worker deploy.

## 1. Isolation and money review

| Finding | Result | Where |
|---|---|---|
| MF-1. Branch Staff could switch back on what the Super Admin switched off, by toggling "Is an instructor" | **Fixed, changed in docs** | EP-STF-02 writes the four switches on for every new staff row (extra classes off). EP-STF-04 never writes them, so toggling keeps the stored values. No `staff.permissions` audit row is written for the defaults. `/api/me` and the staff view give a non-instructor no switches. Code: `staff/service.ts`, `staff/mappers.ts`, `auth/routes.ts`; mock `routes/staff.ts`, `derive.ts`. Docs: `05` EP-STF-02/04, `04` BR-STU-18, `03` §3.2. Test: the D-139 case in `pending-students.test.ts` (off, toggle, still off) |
| SF-1. Two requests sent at the same moment could pass the balance together | **Fixed, changed in docs** | The cap is a conditional `INSERT … SELECT … WHERE` inside the batch. A refused insert deletes its idempotency key, so a retry with the same key works, and answers `AMOUNT_EXCEEDS_BALANCE`. Docs: `03` §3.4. Test: two ₹3,000 requests at once on a ₹5,000 balance give statuses 200 and 422 and one waiting row; a retry with the refused key and ₹2,000 gives 200 |
| SF-2. An instructor no longer marked as one could still send requests and add extra classes | **Fixed** | `is_instructor = 1` is required for EP-PAY-09 and for extra classes. Test: D-139 case, collect gives FORBIDDEN |
| SF-3. The D-136 audit rows did not hold what `12` §6.4 asks | **Fixed, changed in docs** | `student.request` reads "{instructor} added {name} ({type}) for approval[, ₹X taken in cash/UPI]" with the amount in `after_json`. The approval's `student.create` and `student.reject` match §6.4, including changed fields, `pending_student_id` and `collection_uid`. The D-133 texts were added to §6.4 and written by the server and the mock. Test: D-139 case, audit texts |
| SF-4. The mock kept the waiting record of a student deleted whole | **Fixed** | Mock EP-STU-22 removes the student's `pending_students` row. Test: mock `d136.test.ts`, "the review fixes in the mock (D-139)" |
| SF-5. Instructor checks by exclusion | **Fixed** | `classes/service.ts` names the office roles (`assertOfficeRole`) in each non-instructor branch. The three mock routes name the roles they allow |
| SF-6. The gateway followed redirects and checked 2 MB only after reading the whole body | **Fixed (needs a gateway deploy)** | `redirect: 'error'`, and a streamed read that stops past 2 MB even with no Content-Length. Tests (T-GW-20, T-GW-21): the media call carries `redirect: 'error'`; an endless body with no length fails as "too large" |
| SF-7. The D-137 boundaries had no test | **Fixed** | `any-hour-receipts.test.ts`, T-WA-LIM-05. Held: a reminder and a group add job (queued with `prepareEnqueueAddMemberJob`), plus a payment. At 07:59 only the payment goes. At 08:00 the reminder and the add go. At 20:59 the add goes. At 21:00 the add is held and only the payment goes |

## 2. Code review

| # | Finding | Result | Where |
|---|---|---|---|
| 1 | The instructor's Students showed only the first 50 | **Fixed** | `useMyStudents` reads every page, 200 at a time. Test: `instructor-d136.test.tsx`, a two-page answer shows the second page's student |
| 2 | The D-136 audit rows did not match `12` §6.4 | **Fixed, changed in docs** | Same as SF-3 |
| 3 | The −1 dialog said "This student is not assigned to you." | **Fixed** | Now "This student is no longer in the current list. Ask the office." |
| 4 | The dashboard refetched waiting students but not waiting collections | **Fixed** | Both lists refetch every 60 s (`refetchInterval`) |
| 5 | Mock EP-STU-24 enforced `AMOUNT_EXCEEDS_BALANCE` | **Fixed, changed in docs** | The mock refuses only through "fail next" (`17` rule 16). `collect.dialog.test.tsx` asks for it that way |
| 6 | Mock EP-STU-22 kept the waiting row | **Fixed** | Same as SF-4 |
| 7 | EP-PAY-13 "oldest first" was ordered by `id` | **Fixed** | Ordered by `requested_at` on the server and in the mock. Test: D-139 case |
| 8 | EP-DASH-02 read at most 500 students | **Fixed** | Reads pages of 500 until the last. **No test with more than 500 students** (see section 6) |
| 9 | Mock and server differed under ₹1 | **Fixed** | The mock answers VALIDATION with `fields.amount_paise`. Test: mock `d133.test.ts` |
| 10 | The Staff "Active" filter changed nothing | **Fixed, changed in docs** | The filter keeps the salary rows by `staff.active`. EP-STF-01 is no longer fetched. Docs: `09` SCR-STAFF |
| 11 | The mock's `payment.collect` summary left out the amount | **Fixed** | Includes the amount (`formatINR`) |
| 12 | `prepareCollectRequestAudit` was exported for nothing | **Fixed** | Now module-private |
| 13 | The EP-PAY-09 cap raced | **Fixed** | Same as SF-1 |
| 14 | The night filter wrote three placeholders | **Fixed** | `o.template_kind IN (SELECT value FROM json_each(?3))`, bound to one JSON value |
| 15 | Tests weaker than their catalogue rows | **Partly fixed** | Fixed: T-FEE-31 now asserts `attachment_kind` and `payment_uid` on the approval's outbox row; T-WA-LIM-05 (SF-7). **Not fixed:** T-STU-48's failing-last-statement case, the EP-DASH-01 / EP-GRP-12 dry-run / EP-WA-12 calls of T-STU-47, and the nightly check of T-DSH-19 and T-DSH-20 while rows wait. Why: these are test-only additions with no code change behind them. The round went to the findings that change behaviour. Left for `qa-tester` |
| 16 | Leftovers of the assigned instructor | **Fixed** | "Own students" comments reworded (`payments/routes.ts`, `students/routes.ts`, `shared/schemas/payments.ts`, `classes/api.ts`, `progress.dialog.tsx`, `dash-instructor.page.tsx`). Permissions card note: on by default. `assignedStaffIds` renamed `requesterStaffIds`. Classes tab "Not assigned" is now "No instructor". "Could not load the students." |

### Questions for the architect, decided by the orchestrator

| # | Question | Decision, where written |
|---|---|---|
| 1 | BR-STU-09 against D-136 | D-136 wins: nothing writes `students.instructor_staff_id`, and a type change no longer clears it. `04` BR-STU-09; `nextInstructorStaffId` removed |
| 2 | "Unassigned" in the classes report | Rows read "No instructor" (server and mock). `05` EP-REP-01 |
| 3 | Audit row for the switch defaults | None for the creation defaults. `04` BR-STU-18, `05` EP-STF-02/04 |
| 4 | Summaries of the D-133 audit rows | Texts for `payment.collect_request`, `payment.collect` and `payment.collect_reject` added. `12` §6.4 |
| 5 | EP-PAY-13 `totals` with a filter | Totals cover the rows the `instructor_staff_id` filter keeps. `05` EP-PAY-13 |
| 6 | Paging of "To approve" | Counts come from `totals`, each list shows 50 with "Show more", and EP-STU-23 answers `totals`. `05` EP-STU-23, `09` SCR-DASH |

### Wording points

| Point | Result |
|---|---|
| `02` §4.3 lists EP-GW-05 | **Changed in docs** |
| S32 wording | **Changed in docs** (`12`) |
| BR-WA-65, a document that keeps failing | **Changed in docs** (`06`): it ends `failed` and is sent by hand; no redirect; reading stops past 2 MB |

## 3. Responsive review

| Finding | Result | Where |
|---|---|---|
| M1. Focus stayed on the page behind the confirm | **Fixed, changed in docs** | In the CMP-ConfirmDialog primitive: "Go back"/"Cancel" is an `AlertDialog.Cancel` and takes the focus on open; Tab stays inside; Esc closes. On close the focus returns to the opener, or to the next control after it when the opener's row is gone. `07` CMP-ConfirmDialog. Test: `ui-part2.test.tsx`, focus in, back on Esc, to the next row after Approve (T-UI-09) |
| M2. Stale ready text in `e2e/screens.ts` | **Fixed** | Both entries wait for "No current students in this branch yet." The screen run passed (section 5) |
| S1. Two toasts after "Approve student" | **Fixed, changed in docs** | One toast: saved, then the group sentence, then the money that waits. It is an error toast when the group step needs office staff, so that it stays. `09` SCR-STUDENT-FORM |
| S2. On phones the toast covered the drawer's Payment card | **Fixed, changed in docs** | On a phone the success toast is left out, because the open drawer shows "₹… sent for approval" itself (`07` CMP-Toast, `09` SCR-MY-STUDENTS). Errors still show. Flow T-E2E-35 now expects the toast only from 768 px |
| S3. The dashboard jumped when "To approve" arrived | **Fixed, changed in docs** | While the lists load, the card holds the place the kept alert counts (`STUDENTS_TO_APPROVE` + `COLLECTIONS_TO_APPROVE`) promise. It is an empty spacer first, filled with row placeholders after 400 ms, and nothing when the counts are 0. No new request and nothing new kept on the device. `09` SCR-DASH |
| S4. A failed list was silent | **Fixed, changed in docs** | "Could not load what waits for approval." with "Try again" inside the card. `09` SCR-DASH. Test: `to-approve.card.test.tsx` |
| S5. Long names cut; a code broke at its hyphen | **Fixed** | Names wrap (`break-words`) in "Waiting for approval" and "To approve". Codes use `whitespace-nowrap` |
| S6. Dialog titles clamped to two lines | **Fixed** | No clamp in CMP-Dialog; titles wrap in full |
| S7. On phones the "To approve" rows were sections of one card | **Fixed** | One bordered card per row below 768 px, divided rows from 768 px |
| S8. The instructor's "Add student" money fields left the two columns | **Fixed** | Amount, Method and Reference sit in the two-column grid from 768 px; the UPI QR spans both |

## 4. D-138 kept working

These tests still pass:

- `receipt-pdf.test.ts` 7, `receipt-upload.test.ts` 3, `any-hour-receipts.test.ts` (now 3).
- T-FEE-31, which also asserts the receipt columns.
- The gateway attachment tests, 9.

## 5. Tests run

Each test file was run on its own. The whole `pnpm test` was not run.

**Server, one file at a time** (counts are tests passed)

- staff 1
- pending-students 14
- pending-collections 13
- classes 5
- push 17
- dashboard 3
- students 5
- payments 5
- any-hour-receipts 3
- wa-limits-and-flows 3
- reports 1
- roles 4
- isolation 3
- delete-student 6
- receipt-pdf 7
- receipt-upload 3
- auth-guards 11
- d116 5

**Other packages**

| Package | Files | Tests passed |
|---|---|---|
| Contracts (`students.test.ts` and `client.test.ts`) | 2 | 65 |
| Mock | 27 | 219 |
| Web: `ui-part2` plus `features/classes`, `dashboard`, `payments`, `staff`, `students` | 43 | 214 |
| Web, the earlier run with all of `components/ui` | 44 | 234 |
| Gateway | 4 | 22 (attachment 9) |

**End to end, mock**

- Screen entries of the changed screens: **110 passed**. Command: `pnpm e2e:mock --project=screens --grep "SCR-DASH|SCR-PAYMENTS|SCR-MY-STUDENTS|SCR-STAFF|SCR-STUDENT-FORM|SCR-STUDENTS"`.
- Flows T-E2E-35 and T-E2E-36 at 360, 768 and 1280 px, first run: 5 passed, 1 failed. T-E2E-35 at 360 px waited for the collect toast that S2 removes on phones.
- The flow was changed (`06a8ed9`). Second run: **6 passed**.

**Typecheck and lint**

- No errors from `tsc --noEmit` in `apps/web`, `apps/api` and `apps/wa-gateway`.
- `pnpm typecheck` across the workspace ran clean before `d1087c1`.
- `eslint` is clean on every changed file.

## 6. Not fixed or not verified

- **Gateway deploy.** SF-6 takes effect only after the gateway is deployed to Render. Not done in this round, as instructed.
- **No test for more than 500 students** on EP-DASH-02 (code review 8). The loop over pages is read and typechecked, not run with that many rows.
- **Code review 15, the test-only parts:**
  - T-STU-48 failing-last-statement case
  - T-STU-47 missing calls
  - T-DSH-19 and T-DSH-20 nightly checks while rows wait
- **The S3 held place uses an estimated row height** (96 px a row, 56 px for the header). The jump is smaller, but it was not measured again at the four widths by `responsive-checker`.
- **Contracts suite.** Not run whole after the two `totals` fixes; the two touched files were.
