# 04 · Business rules

Every behaviour of the system that is not WhatsApp sending. WhatsApp rules are `BR-WA-…` in `06`. Table and column names are from `03`. Error codes are listed in `05`, section 4.

## 0. Rules that apply to every area

| ID | Rule |
|---|---|
| BR-GEN-01 | "Today" is the business date in Indian Standard Time |
| BR-GEN-02 | Every change is one `db.batch()`: the data rows, the `audit_log` row and any `wa_outbox` row commit together or not at all |
| BR-GEN-03 | Money and class rows are never edited or deleted. A mistake is cancelled (void) or corrected with a new row that names who and why. **One exception (D-120):** when a whole student is deleted (BR-STU-22), that student's payments, refunds, hand-over lines and class entries are deleted with them, in one batch with the audit row. No other row is deleted by it, and no row of another student ever |
| BR-GEN-04 | **Soft rules.** Some checks warn instead of blocking. The API answers `409 CONFIRM_REQUIRED` with a list of codes; the screen shows them and the user may resend with `confirm: [codes]`. Soft-rule codes: `DUPLICATE_PHONE`, `SAME_DAY_CLASS`, `GENDER_MISMATCH`, `TEST_BEFORE_30_DAYS`, `ODOMETER_LOWER`, `SALARY_EXCEEDS_PAYABLE`, `STAFF_INACTIVE`, `START_KM_MISMATCH` (BR-VEH-05) |
| BR-GEN-05 | A reason typed by a user is trimmed and must be at least 5 characters |
| BR-GEN-06 | Archived students are read-only: no payment, no class, no message, no group placement. They can be restored, or deleted (BR-STU-22) |
| BR-GEN-07 | Requests that create money, class or message rows carry an `Idempotency-Key`; repeating the request returns the first result and creates nothing |

## 1. Students (`BR-STU`)

| ID | Rule |
|---|---|
| BR-STU-01 | A student gets a code `{prefix}-{5 digits}` from the `student` counter at creation (03, section 5). One sequence serves every type. The code never changes |
| BR-STU-02 | Required: `name` (2 to 80 characters), `whatsapp`, `category` (one of the three types, D-090: `learning_licence`, `learning`, `licence_only`), `gender`, `licence_class` (an active code in `settings.licence_classes`), `enrol_date` (not after today, not more than 365 days back) and, when a student is added by hand (`EP-STU-02`, `EP-STU-19`), `dob`, the date of birth (D-105). A row of a bulk import may leave `dob` empty (BR-IMP-02). The fee is not sent: it is the standard fee of BR-STU-05. A student whose type has classes (`learning_licence`, `learning`) cannot take a licence class whose fee for that type is 0 |
| BR-STU-03 | Phone numbers are cleaned before checking: remove everything except digits; if 12 digits starting `91` drop the `91`; if 11 digits starting `0` drop the `0`. The result must match `^[6-9][0-9]{9}$`. Applies to `whatsapp`, `alt_phone` and staff phones |
| BR-STU-04 | Soft rule `DUPLICATE_PHONE`: if another active student has the same `whatsapp`, the answer lists those students (code, name, category) and asks for confirmation. Siblings may share a number |
| BR-STU-05 | Defaults at creation. **Fee** (D-095): the standard fee is the fee of the licence class for the student's type (`fee_learning_licence_paise`, `fee_learning_paise` or `fee_licence_only_paise`), and `total_fee_paise` = standard fee − `discount_paise` (BR-FEE-18). It is not typed. A type with classes: `total_classes` and `hours_per_class` are copied from `settings.class_defaults`. Licence Only: both 0. `stage` = `enrolled`. `instructor_staff_id` is optional, and only for a type with classes |
| BR-STU-06 | The creation request may carry one initial payment (1 rupee up to the total fee, method, optional reference). It is saved in the same batch with `paid_on` = `enrol_date` and gets a receipt number. The welcome message reports it; no separate payment message is sent (BR-WA-40) |
| BR-STU-07 | Staff may edit: name, phones, gender, date of birth, address, licence class, application number, stage, licence number, licence issued on, instructor, notes. Each edit stores the changed fields' old and new values in `audit_log`. Changing `whatsapp` sets `wa_invalid` to 0. An edit does not ask for `dob`, so a student who has none (added before D-105, or imported) can still be saved; a `dob` that is set may be corrected but not removed (`VALIDATION`). A stage of `learners_passed` or later needs the application number (BR-STU-20) |
| BR-STU-08 | Changing `total_fee_paise` needs `fee_change_reason`. The new fee cannot be lower than `paid_paise` (`FEE_BELOW_PAID`): refund first. No message is sent |
| BR-STU-09 | Type change (D-090). Licence Only to a type with classes: allowed; `total_classes` and `hours_per_class` are set from `settings.class_defaults`. A type with classes to Licence Only: allowed only when `completed_classes` = 0 (`HAS_CLASSES`); class fields become 0 and the instructor is cleared. Between Learning + Licence and Learning: classes and instructor stay; moving to Learning sets `stage` to `enrolled` and clears `learners_test_date` (BR-STU-21). The fee is not changed automatically |
| BR-STU-10 | Archive needs a reason. Effects: BR-GEN-06; hidden from default lists; pending messages for the student are skipped when their turn comes. Restore returns the student to `active` with all history |
| BR-STU-11 | **Learner's test passed.** For one or many students whose type has a licence, with a `passed_on` date (not after today, not before `enrol_date`): set `learners_passed_on`; if `stage` is `enrolled` or `learners_applied`, set it to `learners_passed`. The pass does not touch groups: a student is placed when enrolled (BR-GRP-03, D-113). Students who already have a pass date, Learning students (`no_licence`) and students with no application number (`no_app_no`, BR-STU-20) are reported as skipped. A learner's test date stays as it is (BR-STU-21). Clearing the pass date returns a `learners_passed` stage to `enrolled` and leaves group membership as it is |
| BR-STU-12 | **Test date and stages.** `test_date` may be set for one or many students; it cannot be before `enrol_date`. Setting it needs the application number (BR-STU-20): when it is set for many, a student without the number is skipped (`no_app_no`), as an archived or a Learning student is. Setting it moves `stage` to `test_scheduled` when the stage is `enrolled`, `learners_applied`, `learners_passed` or `test_failed`. Clearing it moves `test_scheduled` back to `learners_passed` (if a pass date exists) or `enrolled`. Soft rule `TEST_BEFORE_30_DAYS` when there is no pass date or the test is less than 30 days after it. Staff set `test_passed`, `test_failed` and `licence_issued` by hand; so may the student's instructor (BR-STU-17). `learners_applied` is set by hand, or by a learner's test date (BR-STU-21). Stages, the learner's test date and the test date belong to the types with a licence. When `licence_issued` is set, `licence_no` (up to 30 characters) and `licence_issued_on` (not after today, not before `enrol_date`; today when left out) may be given, and may be added or corrected later (D-091). Stage diagram below |
| BR-STU-13 | **Instructor's view.** An instructor sees only active students whose type has classes, who are not past students (BR-STU-15) and whose `instructor_staff_id` equals the instructor's own `staff.id`, and only these fields: `id`, `code`, `category`, `name`, `whatsapp`, `alt_phone`, `gender`, `licence_class`, `stage`, `learners_test_date`, `learners_passed_on`, `test_date`, `total_classes`, `hours_per_class`, `completed_classes`, and, for taking a fee and adding extra classes (D-073), the balance (`total_fee_paise − paid_paise`) and the extra class fee of the student's licence class. No fee total, discount, payment, note, message or history. An instructor who may add students also receives the standard fees of BR-STU-19 (D-094) |
| BR-STU-14 | `wa_blocked` ("Do not message") is a staff switch. While it is 1 nothing is queued for the student and pending rows are cancelled. `wa_invalid` is set when the gateway reports the number is not on WhatsApp; while it is 1 nothing is queued and lists show a warning. It clears when the number is edited |
| BR-STU-15 | **Past student** (D-091). Computed, never stored: a student whose type has a licence and whose `stage` is `licence_issued`, or a Learning student with `total_classes` above 0 and `completed_classes` = `total_classes`. Effects: left out of the default student list, of every instructor answer and of the student counts of BR-DSH-02. Nothing is locked: payments, refunds, classes recorded by staff and messages work as for any active student, and the student stays in the dues list while a balance remains. Moving the stage back, or adding extra classes to a finished Learning student, makes the student current again |
| BR-STU-16 | **Past students screen** (SA, ST). Folders: one for each instructor who has past students and one for past students without an instructor, each with its count. The list is searched by name, code, phone, application number and `licence_no`, and filtered by instructor, type, licence class, gender, joining date (`enrol_date` from and to) and licence date (`licence_issued_on` from and to). Archived students are left out unless asked for |
| BR-STU-17 | **Stage set by an instructor** (D-092). The assigned instructor may set the stage of an own student (BR-STU-13) whose type has a licence, to any stage. `learners_passed` needs `passed_on` and has the effects of BR-STU-11; `test_scheduled` may carry a `test_date` under BR-STU-12, its soft rule included; `licence_issued` may carry `licence_no` and `licence_issued_on`. A stage of `learners_passed` or later, and a `test_date`, need the application number (BR-STU-20): without it the answer is `APP_NO_REQUIRED` and nothing is saved. An instructor cannot type the number, so the screen says "Ask the office to add the application number." Audit row `student.stage`. After `licence_issued` the student is a past student and leaves the instructor's lists |
| BR-STU-18 | **Instructor permissions** (D-093). A staff record has five switches, 0 when it is created: `can_collect_fees` (BR-FEE-15), `can_add_extra_classes` (BR-CLS-11), and `can_add_learning_licence`, `can_add_learning`, `can_add_licence_only` (BR-STU-19). Only the Super Admin changes them; staff see them. Audit row `staff.permissions` with the switches before and after. The switches have no effect for a staff member who is not an instructor |
| BR-STU-19 | **Student added by an instructor** (D-094). Allowed for a type whose switch is on (`FORBIDDEN` otherwise). Sent: `name`, `whatsapp`, `gender`, `dob` (D-105), `category`, `licence_class`, and optionally one payment taken now (`cash` or `upi`, 100 paise up to the fee, optional reference). Set by the server: `enrol_date` = today, the standard fee of BR-STU-05 with no discount, `stage` = `enrolled`, and, for a type with classes, `instructor_staff_id` = the instructor. A Licence Only student gets no instructor, so the instructor does not see that student afterwards. BR-STU-02 to BR-STU-04 and the welcome message of BR-STU-06 apply. The payment is a collection of BR-FEE-15, whatever the `can_collect_fees` switch says: `collected_by_staff_id` is the instructor and cash is "with the instructor" (BR-FEE-17). The answer gives the code, the name, the balance and the receipt, and nothing else about money. To show the fee before saving, the instructor's settings answer lists, for each active licence class and each type the instructor may add, the standard fee |
| BR-STU-20 | **Application number before the tests** (D-105). `licence_app_no` is not asked for when a student is added. For a student whose type has a licence it must be there (not empty after trimming) before a request may: set a learner's test date (BR-STU-21); record the learner's test as passed, by a pass date (BR-STU-11) or by the stage `learners_passed`; set a driving test date (BR-STU-12); or move the stage to `learners_passed`, `test_scheduled`, `test_failed`, `test_passed` or `licence_issued`. Clearing a date, and moving the stage back to `enrolled` or `learners_applied`, do not need it. An edit (`EP-STU-04`) may carry the number together with the change that needs it. A request for one student is refused with `APP_NO_REQUIRED` and saves nothing (`EP-STU-04`, `EP-STU-18`). A request for many students (`EP-STU-07`, `EP-STU-08`, `EP-STU-21`) skips the student with the reason `no_app_no` and saves the others. It is not a soft rule (BR-GEN-04): it cannot be confirmed away. A Learning student never needs the number. Bulk import is unchanged, opening mode included (BR-IMP-07) |
| BR-STU-21 | **Learner's test date** (D-106). Staff and the Super Admin may set or clear `learners_test_date` for one or many students whose type has a licence (`EP-STU-21`); it cannot be before `enrol_date`. Setting it needs the application number (BR-STU-20) and moves `stage` from `enrolled` to `learners_applied`; a student in any other stage keeps the stage. Clearing it moves `learners_applied` back to `enrolled`. Archived students, Learning students (`no_licence`) and students with no application number (`no_app_no`) are reported as skipped. When the learner's test is marked as passed (BR-STU-11) the date is left as it is: it is kept as history. Audit row `student.learners_test_date`. Nothing is sent when the date is set; the reminder of the day before is BR-WA-63 |
| BR-STU-22 | **Delete a student** (D-120, `EP-STU-22`). Staff and the Super Admin may delete any student of the branch, active, archived or past, with everything recorded for them. An instructor and a Vehicle In-charge may not (`FORBIDDEN`). The request carries a `reason` (5 to 200 characters after trimming) and `code`, the student's code as the person typed it: the server trims it, compares it with the student's code ignoring letter case, and answers `VALIDATION` on the field `code` when it differs. **One block:** while an instructor still holds cash from the student, that is, a cash payment with `collected_by_staff_id` set, not cancelled and in no hand-over (BR-FEE-17), the answer is `CASH_NOT_HANDED_OVER` and nothing is deleted; staff record the hand-over first. Nothing else blocks: not a balance, a refund, a test date or a waiting message. One batch (BR-GEN-02) removes the student with the rows of the table "What a delete removes" below and writes the audit row `student.delete`, which keeps `student_id` and a snapshot: code, name, type, total fee, amount paid, the numbers of payments, refunds and class entries, and the reason; no phone number (`12`, section 6.4). Nothing is sent to the student. The request carries no idempotency key: a second call finds no student and answers `NOT_FOUND`. It cannot be undone; a student who is to be kept is archived instead (BR-STU-10). Every Super Admin except the person who did it is told by push (BR-PSH-02) |

Stage diagram:

```
enrolled → learners_applied → learners_passed → test_scheduled → test_passed → licence_issued
                                   ▲                  │  ▲
                                   │                  ▼  │ (new test date)
                                   └──────────── test_failed
```

Staff may also move a stage by hand in either direction; every move is audited.

**The next step on the screens (D-116).** The screens do not ask the user to pick a stage. They offer the next step of the table below, as one button (two after a scheduled test). This changes no rule: BR-STU-11, BR-STU-12, BR-STU-17, BR-STU-20 and BR-STU-21 are as written above, the endpoints are the ones those rules name, and who may set a stage is unchanged. The table is one function, `nextLicenceSteps` of `packages/shared/src/licence-steps.ts`, which every screen uses; the stage names come from `STAGE_LABELS` of the same file.

| Stage now | Button | Asks for | Staff call | Instructor call |
|---|---|---|---|---|
| `enrolled` | Learner's test applied | Staff: the learner's test date. Instructor: nothing | `EP-STU-21` (BR-STU-21) | `EP-STU-18` `{ stage: "learners_applied" }` |
| `learners_applied` | Learner's test passed | The date passed (today unless changed) | `EP-STU-07` (BR-STU-11) | `EP-STU-18` with `passed_on` |
| `learners_passed` | Set driving test date | The test date | `EP-STU-08` (BR-STU-12) | `EP-STU-18` `{ stage: "test_scheduled", test_date }` |
| `test_scheduled` | Test passed · Test failed (two buttons; "Test passed" is the main one) | Nothing | `EP-STU-04` `{ stage }` | `EP-STU-18` `{ stage }` |
| `test_failed` | Set new test date | The test date | `EP-STU-08` | `EP-STU-18` `{ stage: "test_scheduled", test_date }` |
| `test_passed` | Licence issued | The licence number (optional) and the date issued (today unless changed) | `EP-STU-04` `{ stage: "licence_issued", licence_no, licence_issued_on }` | `EP-STU-18` with the same fields |
| `licence_issued` | None | | | |

1. A Learning student has no step (BR-STU-12). A step that asks for nothing is saved on the tap.
2. **Blocked.** When the step needs the application number and the student has none (BR-STU-20), the button is not offered. Staff are offered "Add application number"; an instructor is told to ask the office. The server still refuses the request by itself (`APP_NO_REQUIRED`, `no_app_no`).
3. The soft rule `TEST_BEFORE_30_DAYS` of BR-STU-12 is asked as before.
4. **Undo and "Go back one step"** are ordinary stage changes: the screen sends the existing endpoints, the server knows nothing of an "undo", and each call writes its own audit row (BR-GEN-02). The stage goes back one place: `learners_applied` to `enrolled`, `learners_passed` to `learners_applied`, `test_scheduled` to `learners_passed`, `test_failed` and `test_passed` to `test_scheduled`, `licence_issued` to `test_passed`. For staff the date that belongs to the step left behind is cleared with it: the learner's test date (`EP-STU-21` with `null`), the pass date (`EP-STU-04` with the earlier `stage` and `learners_passed_on: null` in one request), the test date (`EP-STU-08` with `null`, then `EP-STU-04` with the earlier `stage` when clearing did not already give it), the licence date and number (`EP-STU-04` with `stage: "test_passed"`, `licence_issued_on: null` and `licence_no: null`). An instructor sends `EP-STU-18` with the earlier stage; that endpoint sets dates and never clears one (BR-STU-17), so a pass date or a test date stays until staff clear it. Moving back to `learners_passed` or a later stage needs the application number like any other move (BR-STU-20).
5. An instructor cannot undo "Licence issued": the student is then a past student and outside the instructor's reach (BR-STU-13, BR-STU-17). Staff can.
6. Picking any stage by hand stays possible for staff and for the instructor, as "Change step by hand".

**What a delete removes (BR-STU-22, D-120).**

| Removed with the student | Stays |
|---|---|
| The student row | The audit log, which nobody can change. Old rows stay, and one new row records the delete |
| All their payments and refunds, cancelled ones too | Hand-over rows (`cash_handovers`): the office did receive that cash, so the amount stays (BR-FEE-17) |
| Their lines in cash hand-overs (`cash_handover_items`) | Receipt numbers and the student code: never used again (BR-STU-01, BR-FEE-03) |
| Class log entries | Anything in file storage (an orphan is accepted, D-086) |
| Group membership, with any waiting "add to group" job (as `EP-GRP-06` does, BR-GRP-05) | The student's place in the WhatsApp group itself: staff remove them in WhatsApp by hand |
| Road Safety Class attendance rows | |
| WhatsApp outbox rows of the student, sent and waiting | |

It cannot be undone, and totals and reports of past months change, because the student's payments and classes no longer count (BR-FEE-09, BR-DSH-01, BR-DSH-02). The confirm dialog says both. The order of the batch, and the triggers that let only this student's rows through, are in `03`, section 3.3.

Example: Rahul (PLK-00042) paid ₹4,000; ₹1,000 of it was cash that Arun took and handed in together with ₹2,000 from another student, as one hand-over of ₹3,000. Staff delete Rahul with the reason "Entered twice by mistake". Rahul, his payments, class entries, group place and messages are gone. The hand-over still reads ₹3,000 and shows "Deleted students: ₹1,000". The month's fee income is ₹4,000 lower. The activity log holds "Deleted Rahul (PLK-00042): Entered twice by mistake", and the owner's phone shows "Student deleted · 1 student. Open the app." If Arun had not yet handed in the ₹1,000, the delete would be refused until the hand-over is recorded.

## 2. Classes (`BR-CLS`)

| ID | Rule |
|---|---|
| BR-CLS-01 | Classes exist only for active students whose type has classes: `learning_licence` and `learning` (D-090) |
| BR-CLS-02 | **Complete a class** adds one `class_log` row with `kind` = `class`, `delta` = +1. Allowed for the assigned instructor, staff and Super Admin. `class_date` defaults to today; an instructor may choose today or yesterday; staff may choose any date from `enrol_date` to today. `instructor_staff_id` on the row is the tapping instructor's staff ID, or for staff the student's assigned instructor unless another is chosen |
| BR-CLS-03 | The count cannot pass `total_classes` (`CLASS_COUNT_OUT_OF_RANGE`). The +1 button is disabled at the limit |
| BR-CLS-04 | **Reduce** adds a row with `kind` = `reduce`, `delta` = −1 and a reason. Allowed for the assigned instructor, staff and Super Admin. The count cannot go below 0 |
| BR-CLS-05 | **Correction** (staff and Super Admin only) adds a row with `kind` = `correction` and any non-zero `delta` that keeps the count between 0 and `total_classes`, with a reason |
| BR-CLS-06 | **Change total classes.** Staff may raise or lower `total_classes` (never below `completed_classes`, never above 100) with `classes_change_reason`. Audited. The fee does not change; to add classes together with their fee, use BR-CLS-11 |
| BR-CLS-07 | Soft rule `SAME_DAY_CLASS`: a second `class` row for the same student and `class_date` asks for confirmation |
| BR-CLS-08 | Every tap sends an `Idempotency-Key`. The button stays disabled until the answer arrives |
| BR-CLS-09 | Progress label: 0 completed = "Not started"; completed = total = "Completed"; completed ≥ 80% of total (rounded down) = "Almost completed"; otherwise "In progress". Hours done = `completed_classes × hours_per_class` |
| BR-CLS-10 | When the count reaches `total_classes`, an audit row `class.course_completed` is written and the screen shows the completion moment (08). No WhatsApp message |
| BR-CLS-11 | **Add extra classes, with their fee** (D-073). For an active student whose type has classes, at any time: when the course starts, during it, or after its last class. `count` from 1 to 20; the new total may not pass 100 (`CLASS_COUNT_OUT_OF_RANGE`). The fee per class is the `extra_class_fee_paise` of the student's licence class; staff and the Super Admin may give another fee per class for this student (0 to 100,000,000 paise), an instructor may not. One batch writes `total_classes` + count, `total_fee_paise` + count × fee per class, the audit row `student.extra_classes` (both fields before and after, the count, the fee per class) and the student's message (BR-WA-62). Allowed for staff, the Super Admin, and the assigned instructor (own students) while `can_add_extra_classes` is on (BR-STU-18; `FORBIDDEN` otherwise) |

Example: total 25, hours 4. After 12 completions the student shows 12/25, 48 h done, 13 classes (52 h) left, "In progress". At 20 it becomes "Almost completed".

Example (BR-CLS-11): A04 (LMV, extra class fee ₹500) has completed 25 of 25 and asks for 2 more. "Add extra classes" with 2 gives 25 of 27, a fee of ₹10,500 and a balance ₹1,000 higher, and A04 is told on WhatsApp.

## 3. Fees (`BR-FEE`)

| ID | Rule |
|---|---|
| BR-FEE-01 | Balance = `total_fee_paise − paid_paise`. It is always computed and can never be typed |
| BR-FEE-02 | **Payment.** Amount from 100 paise up to the balance (`AMOUNT_EXCEEDS_BALANCE`). Student must be active. `method` required; `reference` optional, up to 60 characters. `paid_on` is not after today and not before `enrol_date`; if it is more than 3 days back a note is required (`BACKDATE_NOTE_REQUIRED`) |
| BR-FEE-03 | Each payment and refund gets the next receipt number (03, section 5) |
| BR-FEE-04 | One batch writes: counter, payment, audit, message to the student (BR-WA-41), idempotency row |
| BR-FEE-05 | The answer carries the saved payment and the student's new totals so the screen can show the receipt at once |
| BR-FEE-06 | **Cancel (void).** Staff and Super Admin, with a reason. A cancelled payment cannot be cancelled again (`ALREADY_VOIDED`). The row stays, struck through, and its receipt shows CANCELLED. The cache is reversed by trigger. Guards: cancelling a payment may not make the paid total negative (`VOID_WOULD_GO_NEGATIVE`); cancelling a refund may not push the paid total above the fee (`VOID_WOULD_EXCEED_FEE`). If the payment's own message is still unsent it is cancelled and nothing else is sent; otherwise the student gets the cancellation message (BR-WA-42). Opening rows never produce a message |
| BR-FEE-07 | **Refund.** Staff and Super Admin. Amount up to `paid_paise` (`REFUND_EXCEEDS_PAID`), a method and a reason. Allowed for archived students. Gets a receipt number. The student gets the refund message (BR-WA-43) |
| BR-FEE-08 | Payment status label: total fee 0 = "No fee"; paid ≥ total = "Paid"; paid > 0 = "Partially paid"; otherwise "Pending" |
| BR-FEE-09 | **Fee income of a period** = payments (kind `payment`, not cancelled, `opening` = 0, `paid_on` in the period) minus refunds (not cancelled, `paid_on` in the period). Reports always show the position as of now, so cancelling an old payment lowers that old month |
| BR-FEE-10 | **Automatic reminder.** While a balance remains, the student is reminded a set number of days before `test_date` (BR-WA-44). No test date, no automatic reminder |
| BR-FEE-11 | **Manual reminder** for one student: staff and Super Admin; student active with a balance (BR-WA-45) |
| BR-FEE-12 | **Bulk reminder**: scope `all` (every active student with a balance), `group` (members of one group) or `students` (ticked). A dry run returns the count, the skipped students with reasons and the time estimate before anything is queued (BR-WA-45) |
| BR-FEE-13 | A student receives at most one balance reminder per business date, whatever its source |
| BR-FEE-14 | **Dues list**: active students with balance > 0, ordered by `test_date` (earliest first, no date last) then by balance (largest first). Flags: `test_soon` when the test is 0 to 7 days away; `overdue` when the test date has passed |
| BR-FEE-15 | **Collection by an instructor** (D-073). The assigned instructor may, while `can_collect_fees` is on (BR-STU-18; `FORBIDDEN` otherwise), record a fee taken from an own student (BR-STU-13): amount from 100 paise up to the balance (`AMOUNT_EXCEEDS_BALANCE`); `method` `cash` or `upi` only; an optional `reference` up to 60 characters (for a UPI reference). `paid_on` is today: the instructor cannot choose a date or write a note. The payment gets a receipt number, stores the instructor in `collected_by_staff_id`, and is saved in one batch with the audit row `payment.collect` and the student's message (BR-FEE-03, BR-FEE-04, BR-WA-41). An instructor cannot list, cancel or refund payments; a wrong collection is cancelled by the office (BR-FEE-06) |
| BR-FEE-16 | **Branch UPI QR** (D-073). Staff and the Super Admin may upload one picture per branch (`settings.payment_qr`), replace it or remove it. While it is set, it is shown wherever UPI is chosen to take a fee: the instructor's collection and the payment form. While it is not set, nothing is shown in its place. The software does not check that the money arrived: the person who takes the fee records it |
| BR-FEE-17 | **Cash with instructors** (D-073). A cash payment recorded by an instructor (BR-FEE-15) is "with the instructor" until staff record a hand-over: one instructor, the date the office received the cash (not after today), an optional note, and one or more of that instructor's cash payments that are still with them (`WRONG_STATUS` otherwise). Its amount is the sum of those payments. Hand-overs are never edited or deleted (BR-GEN-03). A payment that is cancelled while still with the instructor leaves the list; cancelling a payment after its hand-over does not change the hand-over. A UPI collection goes to the school's account and is never "with the instructor". Audit row `cash.handover`. **When a student is deleted** (BR-STU-22, D-120) their payments leave the hand-overs they were in, and each hand-over keeps its amount, because the office did receive that cash. Such a hand-over shows the part that no longer has a payment as "Deleted students: ₹X" (`deleted_paise` of `CashHandover`: the amount minus the payments still in it), and its number of receipts counts the payments still in it, which may be 0. A student whose cash is still with an instructor cannot be deleted (`CASH_NOT_HANDED_OVER`) |
| BR-FEE-18 | **Discount** (D-095). Staff and the Super Admin only. `discount_paise` is the whole discount of a student, 0 unless given. At creation: 0 up to the standard fee, with `discount_reason` (5 to 200 characters) when it is above 0. Later: a new discount replaces the old one, `total_fee_paise` moves by the difference, and the new fee may not be below `paid_paise` (`FEE_BELOW_PAID`) or below 0. A discount of 0 removes it and clears the reason. Extra classes (BR-CLS-11) and a fee change (BR-STU-08) leave `discount_paise` as it is. No message is sent. Audit row `student.discount` with the discount and the fee before and after |

Example: fee ₹10,000. Payments ₹3,000 and ₹2,000 give paid ₹5,000, balance ₹5,000, "Partially paid". A payment of ₹6,000 is refused. Cancelling the ₹2,000 payment gives paid ₹3,000, balance ₹7,000, and the student is told.

Example (BR-FEE-15, 17): Arun takes ₹2,000 in cash from A02 and ₹500 by UPI from A10. A02's balance falls to ₹3,000 and both get a receipt on WhatsApp (A10 only if messages are allowed). The office sees "Arun · ₹2,000 · 1 receipt" under cash with instructors; after "Mark received" the list is empty. The UPI ₹500 never appears there.

## 4. Groups (`BR-GRP`)

| ID | Rule |
|---|---|
| BR-GRP-01 | **Batch period** (D-113). Staff give `start_date` and `end_date` (the end on or after the start; there is no longest length, D-102) and paste the invite link of each of the two groups, which they made on the school's phone with the school's number as an admin. Both links are required and must start with `https://chat.whatsapp.com/` (`VALIDATION` otherwise). The period may not overlap any non-archived group (`GROUP_PERIOD_OVERLAP`). Two groups are created, `male` and `female`, named by BR-GRP-10, both `manual`. The software never creates a WhatsApp group |
| BR-GRP-02 | **Group state** (D-113). A group is `manual`: its link was pasted. Staff may replace the link later (`EP-GRP-04`). The values `pending`, `creating`, `ready` and `failed` belong to groups made before D-113: they are never set again, and a `ready` group keeps working. When a link is pasted on a group that has none, the members waiting for it are brought in (BR-GRP-04) |
| BR-GRP-03 | **Placement** (D-113). When a student is enrolled, by staff (`EP-STU-02`) or by an instructor (`EP-STU-19`), they join, in the same batch as the student, the non-archived group with the same gender whose period contains `enrol_date`, and are brought into it (BR-GRP-04). Every student type is placed. If no group matches, the student is "unplaced" (`no_group`) and appears in the alerts; the answer says so and the enrolment is saved. A student already in a group stays there. Staff may still add or move a student by hand (BR-GRP-05) |
| BR-GRP-04 | **Bringing a member into the WhatsApp group** (D-103, which replaces the link-only rule of D-100). A member is "To add" while `wa_added_at` is empty. When a member is placed (BR-GRP-03), added or moved (BR-GRP-05), or when their group becomes `ready` or `manual`, the software takes, for each such member who is not marked added, has no add queued and has not been sent a link, the first step below that applies, and names it in the answer (`step`). A member who is added already, is being added or has the link is left as they are, and the step says so (`in_group`, `adding`, `link_sent`). (1) The group is `pending`, `creating` or `failed`: the member waits (`waiting_for_group`). (2) The student is archived, not on WhatsApp or marked Do not message, or the branch has no sender: nothing is queued (`needs_staff`). (3) The sender's `adds_per_day` is 0: the invite message with the group's link is queued (BR-WA-46), as under D-100 (`link_sent`). (4) The day's direct adds are used up (BR-WA-52): nothing is queued (`limit_reached`). (5) Otherwise an `add_member` job is queued and `add_queued_at` is set (`adding`); no link is queued. When the job ends (BR-WA-54), `add_queued_at` is cleared and: the student was added, or was in the group already → `wa_added_at` = now; WhatsApp did not allow it → `add_error` = `refused` and the link is queued (BR-WA-46); the sender is not an admin of the group → `add_error` = `not_admin` and the link is queued; any other final failure → `add_error` = `failed` and the member stays To add. Staff mark a member who joined by the link as added (BR-GRP-11). `waiting_count` counts the members who need a person: not added, no add queued and no link sent |
| BR-GRP-05 | Staff may add, move or remove members by hand. Adding a student who is in another group moves them, and the moved member is To add again and is brought into the new group (BR-GRP-04). An `add_member` job still waiting for a member who is moved or removed is cancelled. Soft rule `GENDER_MISMATCH` when the student's gender differs from the group's |
| BR-GRP-06 | **Send link.** Staff send the invite message (BR-WA-46), again or for the first time, to the members they choose, in a `ready` or `manual` group (`GROUP_NOT_READY` otherwise); a student gets at most one invite per business date |
| BR-GRP-07 | After `end_date` nothing is placed automatically (the date test in BR-GRP-03). The group can still be used for manual adds and as an audience |
| BR-GRP-08 | Creating a batch period also places the current students, not yet in a group, whose `enrol_date` is inside it and whose gender is the group's; past students (BR-STU-15) and archived students are left out here and in the count of students "in no group". The answer gives the number placed; each is brought in as BR-GRP-04 says |
| BR-GRP-09 | The name can be changed at any time: it is the software's label, and the name of the group on WhatsApp is not changed. Dates can be changed within the overlap rule; members are not re-evaluated. An archived group is ignored for placement and hidden by default |
| BR-GRP-10 | Name = `settings.groups.name_pattern` with `{branch}` = `settings.profile.short_name`, `{gender}` = "Boys" or "Girls", `{month}` = three-letter month of `start_date`, `{year}` = four-digit year. Example: "Pulikkal Boys Dec 2026". Maximum 60 characters. The pattern must contain `{gender}`, so the two groups of a period never share a name |
| BR-GRP-11 | **Contacts file and Mark as added** (D-096). For the members the software did not bring in, or whom staff prefer to add themselves, the apps build a contacts file (vCard 3.0) of a group's To-add members from the member list: each contact's name is the group's name followed by the student's name, and its number is the student's WhatsApp number with `+91`. Staff mark chosen members as added, or as not added to undo a mistake: `wa_added_at` is set to now or cleared; marking as added also clears `add_queued_at` and `add_error`. Audit row `group.members_marked` with the count |
| BR-GRP-12 | Removed (D-113). The group is no longer shown or chosen when a pass is saved |
| BR-GRP-13 | **Add on WhatsApp** (D-103). Staff queue the direct add (BR-WA-54) for chosen members of a `ready` or `manual` group (`EP-GRP-10`): `GROUP_NOT_READY` for another status, `WA_NO_SENDER` when the branch has no sender, `WRONG_STATUS` when the sender's `adds_per_day` is 0. Each chosen member is queued (`add_queued_at` set, `add_error` cleared) or reported as skipped: `in_group`, `already_queued`, `archived`, `invalid_number`, `blocked`, or `limit_reached` when the day's adds are used up (BR-WA-52). Audit row `group.members_add_queued` with the count |
| BR-GRP-14 | **Check who joined** (D-113, `EP-GRP-11`). Staff and the Super Admin press the button on a group that has a link: `WA_NO_SENDER` when the branch has no sender. A `check_members` job is queued (BR-WA-55); the gateway reads the group's members and the API, in one batch, sets `wa_added_at` = now for each member of the group who is in the list and was not marked added, clears `wa_added_at` (the member is To add again) for each member who was marked added and is not in the list, and sets `groups.members_checked_at`. A member in the list who is not a member in the software is ignored. Nothing is sent to anyone. Audit row `group.members_checked` with the two counts. When the gateway answers `NOT_GROUP_ADMIN` (the link no longer works, or the school's number is not in the group) the group's `wa_error` is set to "The school's number cannot read this group. Check the link and that the number is an admin." and the members are left as they are; a successful check clears `wa_error`. Whether the gateway may read the list safely is V-21: until it is proved, "Mark as added" (BR-GRP-11) is the path |

Example: batch 1 to 31 December. A male student marked passed on 14 December joins "Pulikkal Boys Dec 2026" and shows under To add. Staff save the contacts file on the school's phone, add him in WhatsApp and press "Mark as added". A female student marked passed on 2 January joins nothing until a January batch exists; she shows under "Passed, no group".

## 5. Road Safety Class (`BR-SAF`)

| ID | Rule |
|---|---|
| BR-SAF-01 | Create with `name` (default from `settings.safety_class.default_name`), `class_date` (today or later), `start_time`, optional `place` and `note`, and up to 4 reminders, each `days_before` 0 to 7 with a time (defaults from settings) |
| BR-SAF-02 | Invitees are added by group and by individual student. Archived students are left out. Students with a `present` row in any class are left out unless `include_attended` is true. Adding someone already invited changes nothing |
| BR-SAF-03 | Each invitee gets personal reminders at the configured times (BR-WA-47) |
| BR-SAF-04 | **Attendance.** From the class date onward, staff mark each invitee `present` or `absent` (or back to `invited`). When no row is `invited` the class becomes `done`; changing a mark back reopens it |
| BR-SAF-05 | **Create next class from this one** makes a new class with a new date and time and the same name, place and reminders, and invites the students who were `absent` or still `invited` in the source. `copied_from_id` records the source |
| BR-SAF-06 | If date, time or place changes after a reminder for the class was queued, `change_stamp` increases by 1, unsent reminders are cancelled and reminders are scheduled again from the new time. With `notify: true` every invitee still `invited` gets the change message (BR-WA-48) |
| BR-SAF-07 | **Cancel** sets `status` = `cancelled` and cancels unsent reminders. With `notify: true` invitees still `invited` get the cancellation message (BR-WA-48) |
| BR-SAF-08 | A student's Road Safety status is: "Attended on {date}" (latest `present`), else "Invited for {date}" (next scheduled class), else "Not attended" |
| BR-SAF-09 | An invitee still `invited` can be removed (their unsent reminders are cancelled). A marked invitee cannot be removed; change the mark |

## 6. Money (`BR-TXN`)

| ID | Rule |
|---|---|
| BR-TXN-01 | An entry has `type` (`expense` or `income`), an active category of the same type, an amount above 0, `txn_date` not after today, a method, an optional note and an optional bill photo |
| BR-TXN-02 | **Petrol** (category with `system_key` = `petrol`) also needs `vehicle_no` (stored upper case without spaces, 4 to 12 characters) and `litres_milli` > 0. `odometer_km` and `station` are optional. Soft rule `ODOMETER_LOWER` when the reading is below the latest reading for that vehicle. The fuel row of a vehicle log entry is a petrol row too (BR-VEH-03); it is not written here and `ODOMETER_LOWER` is not asked for it. Office staff may still add a petrol bill here (D-110) |
| BR-TXN-03 | Salary entries are created only through the salary endpoint (`EP-STF-07`). The general endpoint refuses the salary category (`USE_SALARY_ENDPOINT`). The payments of a paperwork job are created only through the job endpoints (BR-JOB-03): the general endpoint refuses the `paperwork` category, for a new entry and for an edit that would move an entry into it (`CATEGORY_NOT_ALLOWED`, D-108) |
| BR-TXN-04 | Staff may edit an entry that is not cancelled: amount, date, method, category (same type, never to or from salary), note, bill, petrol fields. Old and new values go to `audit_log`. A linked row, one with `vehicle_log_id` or `job_id`, cannot be edited: `LINKED_ENTRY` (BR-VEH-07, BR-JOB-06) |
| BR-TXN-05 | Cancel with a reason. The row stays and is left out of every total. A linked row is not cancelled here (`LINKED_ENTRY`): the row of a vehicle log entry is cancelled with its entry (BR-VEH-06), and the payment of a paperwork job through the job (BR-JOB-06) |
| BR-TXN-06 | **Period totals.** Expenses = non-cancelled `expense` rows with `txn_date` in the period. Other income = non-cancelled `income` rows. Total income = fee income (BR-FEE-09) + other income. Net = total income − expenses. Linked rows are counted like any other row: the fuel and other expenses of a vehicle log entry are expenses from the moment the entry is saved (D-110), and the payments of paperwork jobs are other income (D-108). So the dashboard (BR-DSH-01), the Super Admin overview (BR-DSH-05), the income statement and the petrol report keep their shape |
| BR-TXN-07 | Categories can be added, renamed, reordered and switched off (hidden from new entries, kept in history). System categories cannot be renamed or switched off: Salary, Petrol, Vehicle maintenance (`system_key` `vehicle`, D-110) and Paperwork (`paperwork`, D-108). No category is ever deleted |

## 7. Salary (`BR-SAL`)

| ID | Rule |
|---|---|
| BR-SAL-01 | Payable for a staff member and month = `salary_months.payable_paise` if a row exists, otherwise `staff.monthly_salary_paise`. The row is created when staff edit the payable amount (with a note, for example a deduction) or when the first salary or advance for that month is recorded |
| BR-SAL-02 | Paid for the month = non-cancelled `transactions` for that staff member and `salary_month` with `salary_kind` `salary` or `advance`. Pending = payable − paid, never below 0 |
| BR-SAL-03 | A bonus (`salary_kind` = `bonus`) is an expense but does not count toward paid or pending |
| BR-SAL-04 | Soft rule `SALARY_EXCEEDS_PAYABLE` when a salary or advance would make paid greater than payable |
| BR-SAL-05 | `salary_month` may be any month from the staff member's joining month to next month |
| BR-SAL-06 | Changing `monthly_salary_paise` affects only months that have no `salary_months` row. Soft rule `STAFF_INACTIVE` when paying someone who is switched off |

Example: salary ₹18,000. On the 10th an advance of ₹5,000 for December; on the 31st a salary payment of ₹13,000 for December. Paid ₹18,000, pending ₹0. A deduction of ₹1,000 is entered by setting December's payable to ₹17,000 with a note; pending then shows ₹0 and the last payment would have been ₹12,000.

## 8. Bulk import (`BR-IMP`)

| ID | Rule |
|---|---|
| BR-IMP-01 | The browser reads `.csv` and `.xlsx` files (V-4). First row is headers. At most 2,000 data rows |
| BR-IMP-02 | Columns: `name`*, `whatsapp`*, `gender`, `alt_phone`, `licence_class`, `enrol_date`, `instructor`, `total_fee`, `licence_app_no`, `address`, `dob`, `notes`. Opening mode adds `amount_paid`, `classes_done`, `learners_passed_on`, `test_date`. Headers are matched by the synonym table below; staff can correct the mapping |
| BR-IMP-03 | The server checks each row with the single-add rules and these defaults: no licence class = first active class; no enrolment date = today; dates accepted as `YYYY-MM-DD`, `DD-MM-YYYY` or `DD/MM/YYYY`; no fee = the default for that class and category; gender accepts m, f, male, female, boy, girl in any case, and may be empty (warning: cannot be placed in a group); instructor is matched by exact name (ignoring case) among instructors, and an unknown name gives a warning and leaves the student unassigned. Applying the defaults for licence class, enrolment date and fee keeps the row `valid` (with the defaulted values in `normalised`); only an empty gender or an unknown instructor marks the row `warning` (D-074) |
| BR-IMP-04 | Duplicates: a phone equal to an active student's, or repeated earlier in the file, marks the row `duplicate`. Duplicates are skipped unless staff tick "include duplicates" |
| BR-IMP-05 | Row status: `valid`, `warning` (imported, with notes), `duplicate`, `invalid` (never imported, with reasons) |
| BR-IMP-06 | Commit is sent in chunks of 50 rows with one `import_uid` and each row's number. The server checks again and inserts. Sending a chunk twice inserts nothing twice |
| BR-IMP-07 | **Opening mode** (for students who existed before go-live): `amount_paid` becomes one payment with `opening` = 1, method `other`, note "Opening balance", `paid_on` = `enrol_date`; `classes_done` becomes one `class_log` row of kind `opening`; pass date and test date are stored and the stage set to match. No group placement and no WhatsApp message of any kind |
| BR-IMP-08 | Normal mode has a "send welcome message" tick, on by default. The preview shows how many messages and how long they will take (BR-WA-38) |
| BR-IMP-09 | The `bulk_imports` row keeps the counts. The answer lists every skipped row with its reason. One audit row `import.commit` |

Header synonyms (compare lower case with everything except letters and digits removed; the header must contain the synonym):

| Field | Synonyms |
|---|---|
| `name` | name, student |
| `whatsapp` | whatsapp, mobile, phone, number |
| `alt_phone` | alt, secondary, other |
| `gender` | gender, sex |
| `licence_class` | licence, license, class, type |
| `enrol_date` | enrol, enroll, joining, admission, date |
| `instructor` | instructor, trainer |
| `total_fee` | totalfee, fee |
| `amount_paid` | paid, amountpaid |
| `classes_done` | classesdone, completed, classes |
| `learners_passed_on` | learner, llpass |
| `test_date` | test |
| `licence_app_no` | application, appno |

A header is given to the first field in this order that it matches and that is still free: `alt_phone`, `amount_paid`, `classes_done`, `learners_passed_on`, `test_date`, `total_fee`, `licence_app_no`, `enrol_date`, `instructor`, `gender`, `licence_class`, `whatsapp`, `name`.

## 9. Dashboards and alerts (`BR-DSH`)

| ID | Rule |
|---|---|
| BR-DSH-01 | **Month figures** for a branch: fee income, other income, expenses, net (BR-FEE-09, BR-TXN-06), each with last month's value for comparison |
| BR-DSH-02 | **Now figures**: current students (active and not past, BR-STU-15), in all and for each of the three types; outstanding = sum of balances of active students; collection ratio = sum of `paid_paise` ÷ sum of `total_fee_paise` over active students (0 when there are no fees); classes completed this month (sum of `class_log.delta` with `class_date` in the month); salary pending this month. The students with a test in the next 7 days are the two lists of BR-DSH-08 (D-107) |
| BR-DSH-03 | **Recent activity**: the last 15 `audit_log` rows whose action is in the visible list (12, section 6) |
| BR-DSH-04 | **Instructor dashboard**: number of my students; classes I marked today and this month; my students at 80% or more; my students with progress. From those students the app shows the two test lists of BR-DSH-08 for the instructor's own students, with no money |
| BR-DSH-05 | **Super Admin overview**: BR-DSH-01 and the main BR-DSH-02 numbers for each branch, their sums, each sender's status and usage today, cancelled payments this month (count and amount) and any reconcile alert |
| BR-DSH-06 | **Nightly check** of the two caches (03, section 6). A mismatch is logged and alerted, never auto-corrected |
| BR-DSH-07 | **Alerts** are computed on request, not stored. List below |
| BR-DSH-08 | **Test lists** (D-107). Two lists on the branch dashboard. **Learner's tests**: every active student whose `learners_test_date` is from today to today + 7 and who has no `learners_passed_on`. **Driving tests**: every active student whose `test_date` is from today to today + 7. A balance is not needed, and neither list has a longest length. Each list is ordered by the date, then by name. The screens show each list under "Today", "Tomorrow" and "Next 7 days" (today + 2 to today + 7). In the Driving list a student whose balance is above 0 shows the balance and "Remind" (BR-FEE-11); the others show neither. An instructor sees the same two lists for own students (BR-STU-13), with no balance and no "Remind": the app builds them from the `StudentLite` items of `EP-DASH-02`. The alert `TEST_SOON_DUE` is unchanged |

| Alert code | Shown to | Condition |
|---|---|---|
| `WA_NO_SENDER` | staff, super_admin | The branch has no sender |
| `WA_DISCONNECTED` | staff, super_admin | The branch's sender status is not `connected` |
| `WA_GATEWAY_OFFLINE` | staff, super_admin | The gateway has not pulled for more than 3 minutes |
| `WA_PAUSED` | staff, super_admin | The sender is paused (with the reason) |
| `WA_FAILED` | staff, super_admin | Messages with status `failed` in the last 24 hours (count) |
| `WA_EXPIRED` | staff, super_admin | Messages that expired unsent in the last 24 hours (count) |
| `WA_QUEUE_LONG` | staff, super_admin | More pending messages than the sender's daily limit |
| `WA_INVALID_NUMBERS` | staff, super_admin | Active students with `wa_invalid` = 1 (count) |
| `TEST_SOON_DUE` | staff, super_admin | Students with a test within 7 days and a balance (count) |
| `STUDENT_NO_GROUP` | staff, super_admin | Current students (BR-STU-15) in no group because none matched their `enrol_date`, or their gender is empty (count; D-113) |
| `GROUP_FAILED` | — | Removed (D-113): the software no longer creates groups |
| `GROUP_TO_ADD` | staff, super_admin | Members of groups that are not archived who need a person: not added, no add queued and no link sent (count; BR-GRP-04). This is how staff are told that a student marked as passed could not be added by the software (D-103) |
| `NO_INSTRUCTOR` | staff, super_admin | Current students whose type has classes and who have no instructor (count) |
| `TEST_FAILED` | staff, super_admin | Current students (BR-STU-15) at the stage `test_failed` (count; D-116). Level `warning`. Link `/b/{slug}/students?stage=test_failed`. It clears when a new test date is set |
| `TEST_PASSED` | staff, super_admin | Current students at the stage `test_passed` (count; D-116). Level `info`. Link `/b/{slug}/students?stage=test_passed`. It clears when the licence is recorded as issued |
| `LICENCE_ISSUED_RECENT` | staff, super_admin | Students who are not archived, at the stage `licence_issued`, whose `licence_issued_on` is one of the last 7 business dates, today included (count; D-116). Level `info`. Link `/b/{slug}/past-students`. It clears by itself on the eighth day, or when the stage is moved back |
| `RECONCILE_MISMATCH` | super_admin | The nightly check found a difference |

## 10. Demo behaviours that change

| Demo (`driving-school-demo/`) | New rule |
|---|---|
| A payment could exceed the fee | Refused (BR-FEE-02) |
| No duplicate check when adding by hand | Soft rule (BR-STU-04) |
| Bulk import gave a row with no instructor to the first instructor | Left unassigned (BR-IMP-03) |
| Admin correction reason checked only by the browser | Checked by the server and by a database constraint (BR-CLS-05) |
| Dates computed in UTC | IST business dates (BR-GEN-01) |
| Payments, class history and messages kept in browser storage | Database, with audit |
| "Simulate send" for WhatsApp, could log twice | Real outbox with a unique key per message (BR-WA-11) |
| Separate ID sequences per category (`PK-LO`, `PK-LR`) | One sequence (BR-STU-01) |
| Reception role | Replaced by Branch Staff, who also handle money |
| School name "Pural Kerala Motor" | Pulikkal Motor Driving School |

## 11. Vehicle log (`BR-VEH`)

D-110. Tables `vehicle_logs` and `transactions` (`03`, sections 3.11 and 3.8). Endpoints `EP-VEH-01` to `EP-VEH-04`.

| ID | Rule |
|---|---|
| BR-VEH-01 | **Vehicles.** The branch keeps its vehicles in `settings.vehicles`: `vehicle_no` (cleaned as in BR-TXN-02: upper case, no spaces, 4 to 12 letters and digits), `label`, `fuel` (`petrol` or `diesel`) and `active`. A number is unique in the list and is never changed once an entry uses it; a vehicle is switched off, never removed. Staff and the Super Admin edit the list. There is no vehicles table |
| BR-VEH-02 | **An entry** is made by a Vehicle In-charge only, and its driver is the staff row linked to that user. It has: `log_date`, which is today or yesterday (anything else is `VALIDATION`); a vehicle that is active in `settings.vehicles` (`VALIDATION` otherwise); `start_km` of 0 or more; `end_km` not below `start_km`; an optional note. `fuel` is not sent: it is copied from the vehicle. It may carry **fuel bought**: an amount above 0, `litres_milli` above 0 (required when fuel is entered), a method and an optional station. It may carry up to 10 **other expenses**, each with an amount above 0, a note of 2 to 200 characters saying what it was (required) and a method |
| BR-VEH-03 | **One batch** (BR-GEN-02) writes: the `vehicle_logs` row; when fuel was entered, one `transactions` row in the `petrol` category with `txn_date` = `log_date`, the vehicle's number, `litres_milli`, `odometer_km` = `end_km` and the station; one `transactions` row in the `vehicle` category ("Vehicle maintenance") for each other expense, with its note; the audit row `vehicle_log.create`; the idempotency row. Every money row carries `vehicle_log_id` and is created in the in-charge's name. The money counts in the branch's expenses at once (BR-TXN-06). No message is sent |
| BR-VEH-04 | **One entry for a vehicle and day.** A second entry for the same `vehicle_no` and `log_date` while the first is not cancelled is refused: `VEHICLE_LOG_EXISTS`, whoever entered the first. After the first is cancelled a new one may be entered, while the date is still today or yesterday |
| BR-VEH-05 | Soft rule `START_KM_MISMATCH` (BR-GEN-04): `start_km` is not the `end_km` of the vehicle's latest entry that is not cancelled and is dated before `log_date`. Its `data` is `{ last_end_km, last_date }`. The in-charge confirms and saves. A vehicle with no earlier entry is not asked |
| BR-VEH-06 | **Permanent** (BR-GEN-03). Nobody edits an entry, and the in-charge cannot cancel one. Staff and the Super Admin cancel an entry with a reason (BR-GEN-05): one batch sets the void columns of the entry and of every linked `transactions` row that is not cancelled, and writes the audit row `vehicle_log.void`. The rows stay and leave every total. `ALREADY_VOIDED` for an entry that is already cancelled |
| BR-VEH-07 | **Linked rows.** A `transactions` row with `vehicle_log_id` is not edited or cancelled through the Money endpoints: `EP-TXN-03` and `EP-TXN-04` answer `LINKED_ENTRY`. In lists the row carries `link: { kind: "vehicle_log", id }`, and the screens show a "Vehicle log" badge in place of Edit and Cancel |
| BR-VEH-08 | **Reading the log.** Staff and the Super Admin read every entry of the branch, with totals for the filter, the same totals for each vehicle, and for each driver ("driver expense"). A Vehicle In-charge reads only the entries whose driver is their own staff row, with their totals, and gets no list by vehicle or by driver. Totals leave out cancelled entries: entries; km run = sum of `end_km` − `start_km`; fuel amount; litres; other expenses; total = fuel + other; cost per km = total ÷ km run, rounded to a whole paisa, and empty when the km run is 0. The vehicle picker (`EP-VEH-01`) lists the active vehicles, each with the `end_km` and date of its latest entry that is not cancelled, whoever entered it |

Example: KL10AB1234 ran 45,280 to 45,330 km today; fuel ₹1,000 for 10 litres in cash; "Air and wash" ₹150 in cash. The batch writes one log row, one Petrol row of ₹1,000 with odometer 45,330, and one Vehicle maintenance row of ₹150. The month's expenses rise by ₹1,150 at once. If staff cancel the entry, all three rows are cancelled together and the expenses fall by ₹1,150.

## 12. Paperwork jobs (`BR-JOB`)

D-108. Tables `paperwork_jobs` and `transactions` (`03`, sections 3.12 and 3.8). Endpoints `EP-JOB-01` to `EP-JOB-06`. Super Admin and Branch Staff only; an instructor and a Vehicle In-charge never reach them.

| ID | Rule |
|---|---|
| BR-JOB-01 | **Kinds.** The branch keeps the kinds of paperwork in `settings.paperwork_kinds`: `code` (unique, never changed once a job uses it), `label`, `fee_paise` (the standard fee) and `active`. A kind is switched off, never removed. Staff and the Super Admin edit the list |
| BR-JOB-02 | **A job** has: `customer_name` (2 to 80 characters); `phone` (cleaned and checked as in BR-STU-03); an optional `vehicle_no` (cleaned as in BR-TXN-02); `kind`, an active code of BR-JOB-01; `agreed_fee_paise`, which is the kind's `fee_paise` when it is not sent and may be typed; `received_on` (today when not sent; not after today); an optional note. The customer need not be a student, and a job is not tied to a student record. A new job has the status `received`. It has no number beyond its `id` |
| BR-JOB-03 | **Money.** A payment of a job is an `income` row of `transactions` in the `paperwork` category, carrying `job_id`. Paid = the job's rows that are not cancelled, added up when read, as salary is (BR-SAL-02); nothing is cached. Balance = `agreed_fee_paise` − paid, and 0 for a cancelled job. A payment has an amount above 0 and not above the balance (`AMOUNT_EXCEEDS_BALANCE`), a method, a date not after today (today when not sent) and an optional note. A job may be created with one first payment, dated `received_on`, in the same batch. A cancelled job takes no payment (`WRONG_STATUS`). The money is other income of the branch (BR-TXN-06) |
| BR-JOB-04 | **Editing.** A job row is not a money row: while it is not cancelled, staff may change the customer's name, phone, vehicle number, kind (to an active one), agreed fee, date received and note, with the old and new values in `audit_log`. The agreed fee cannot go below what is paid (`FEE_BELOW_PAID`). A cancelled job cannot be changed (`WRONG_STATUS`). A job is never deleted |
| BR-JOB-05 | **Status.** The order is `received` → `submitted` (shown as "Submitted at RTO") → `finished` → `delivered`. A job may move forward by one step or more. It may be cancelled from `received`, `submitted` or `finished`, with a `cancel_reason` (BR-GEN-05). It never moves back, a delivered job is not cancelled, and a cancelled job is not opened again: each of these is `WRONG_STATUS` |
| BR-JOB-06 | **A wrong payment** is cancelled with a reason through the job (`EP-JOB-06`); it is never edited or deleted (BR-GEN-03). `EP-TXN-03` and `EP-TXN-04` refuse a row with `job_id` (`LINKED_ENTRY`), and in lists the row carries `link: { kind: "job", id }` and shows a "Paperwork" badge in place of Edit and Cancel. Cancelling a job leaves its payments as they are: staff cancel a payment only when the money is given back |
| BR-JOB-07 | A job has no receipt and no receipt number, and its customer gets no WhatsApp message: no job endpoint writes to `wa_outbox` |
| BR-JOB-08 | **The list** is filtered by status, kind, a range of `received_on`, and a search on the customer's name, phone digits and vehicle number; newest first. Its totals for the filter: agreed fee and balance of the jobs that are not cancelled, and paid of all of them |

Example: a job for RC work, agreed ₹1,000. ₹500 is paid when it is received: balance ₹500. It moves to Submitted at RTO, then to Finished. ₹500 more is paid: balance ₹0. It moves to Delivered. The branch's other income rose by ₹500 on each of the two payment dates.

## 13. Push notifications (`BR-PSH`)

D-119. Android only. Table `push_tokens` and the push keys of `system_kv` (`03`, section 2). Endpoints `EP-PUSH-01` and `EP-PUSH-02`. The phone's side is in `10`, section 15.

| ID | Rule |
|---|---|
| BR-PSH-01 | **A push is an extra.** It tells a person that something needs them; it is never the only place a fact is shown. Everything a push speaks of is also in the app: the alerts (BR-DSH-07), the dashboards, the lists. A person who said "Not now", a phone without internet and a lost push lose nothing but the reminder. Pushes go to the Android app only: not to the web, not to the `.exe`, and never to a student |
| BR-PSH-02 | **Who is told what** is the first table below. A row names its receivers by role; nobody else gets it. A Super Admin gets the rows that name the Super Admin, not the rows of staff |
| BR-PSH-03 | **The text** is a short English title and a body with a count, from the second table below. It never holds a name, a phone number, a student code, a receipt number or an amount, for any role, because a notification is read on a locked screen. Several items of one kind found in one run for one person are one push with their count |
| BR-PSH-04 | **The data** of a push is `{ path, branch?, channel }`. `path` is an in-app route of the receiver's role, from the second table. `branch` is the branch's slug, present on every push that comes from one branch. `channel` is `students`, `money`, `system` or `summary`, and the message's Android `channelId` is the same value. `path` is written in the app's own route form (`/(staff)/…`, `/(instructor)/…`, `/(vehicle)/…`, `/(admin)/overview`); the app drops any other form. Nothing else is sent: no ID of a student, a payment or a user |
| BR-PSH-05 | **Reach.** Receivers are found when the push is sent, among the users that are active. Branch staff: role `staff` with that branch. An instructor: the user whose `staff_id` is the `instructor_staff_id` of the student, in that branch; an instructor is told about own students only (BR-STU-13) and never an amount (rule 3 of `AGENTS.md`). A Vehicle In-charge: role `vehicle_incharge` with that branch. A Super Admin: every active Super Admin. A user that was switched off, or moved to another role or branch, gets nothing more from the old place, with no clean-up needed |
| BR-PSH-06 | **Nobody is told about their own action.** The user in `actor_id` of the audit row is left out of its receivers. For a central row, the person the row is about is left out as well |
| BR-PSH-07 | **Quiet hours: 21:00 to 07:00 IST.** Nothing is sent in that time. The cursor stays where it is, and the first run at or after 07:00 sends each person one push for everything that happened to them in the quiet hours ("While you were away", with the count), then goes on as usual. The daily items have their own times, all outside the quiet hours |
| BR-PSH-08 | **Each item is sent once.** Events: the scan handles the audit rows above the cursor (`push.cursor.{slug}`, `push.cursor.central`) and then moves the cursor, in every case, also when the send failed: a lost push is not sent again. State of the WhatsApp number: a push goes out only when the state changes to `disconnected` or `paused` (`push.wa.{slug}`), and "messages failed" at most once a day (`push.wa_failed.{slug}`). Daily items: the first run at or after the item's time on a business date handles it and writes the date (`push.daily.…`); a later run of that day does nothing. A daily item whose count is 0 sends nothing. When the scan did not run at the item's time, the item still goes out at the next run of that day before 21:00, and not at all after that |
| BR-PSH-09 | **A failed push never fails or delays work.** No request sends a push: `EP-PAY-02`, `EP-STU-04` and every other endpoint answer exactly as before D-119. Pushes are sent only by the 5-minute cron (`02`, section 8, step 6), after the WhatsApp steps, one branch at a time, each inside its own `try/catch`. An error of Expo's service, a time-out or a bad answer is logged and the run goes on |
| BR-PSH-10 | **A dead token is switched off.** When Expo answers `DeviceNotRegistered` for a token, `push_tokens.disabled_at` is set and the token is not sent to again. When the same phone registers the token again (`EP-PUSH-01`), `disabled_at` is cleared |
| BR-PSH-11 | **Tokens.** Any signed-in user of the Android app may register the phone's token (`EP-PUSH-01`); the call is an upsert by `token`: a new token makes a row, a known one gets `last_seen_at`, and a token held by another user moves to the caller. One user may have several phones, and each gets every push of that user. **Signing out removes the phone's token**: the app calls `EP-PUSH-02` with its token before `EP-AUTH-03`; a failure of that call does not stop the sign-out. A user deletes only a token of their own row. The server does not rely on that call: a session that ends by expiry cannot make it, and `EP-AUTH-03` has no body and removes no token. Such a token is cleaned up by the next sign-in on that phone, which moves it to the new user, by BR-PSH-10, and by BR-PSH-05, which sends nothing to a user that is switched off |
| BR-PSH-12 | **Branch separation.** The scan reads one branch database in each iteration, as every scheduled step does (`02`, section 4.3). A push built from a branch goes only to that branch's staff, instructors and Vehicle In-charge and to Super Admins, and carries that branch's slug. Counts of two branches are never added together: the Super Admin's daily summary holds no figure at all. `push_tokens` is central and holds no branch data |

**Who is told what (BR-PSH-02).** "Event" rows are read from the audit log; they go out at the next run, at most 5 minutes later. Times are IST.

| Receiver | Item | Kind | Read from | Channel |
|---|---|---|---|---|
| Branch staff | Test failed · Test passed · Licence issued | event | `student.stage` rows whose new stage is `test_failed`, `test_passed` or `licence_issued` | `students` |
| Branch staff | The WhatsApp number is disconnected or paused | state change | The branch's sender: `status` is not `connected`, or `paused` = 1 | `system` |
| Branch staff | WhatsApp messages failed | state change, once a day | `wa_outbox` rows with status `failed` in the last 24 hours, as the alert `WA_FAILED` counts them | `system` |
| Branch staff | An instructor took a payment; when it was cash, the cash is to be received by the office | event | `payment.collect` rows (BR-FEE-15, BR-FEE-17) | `money` |
| Branch staff | Driving tests tomorrow | daily, 18:00 | Active students whose `test_date` is tomorrow | `students` |
| Branch staff | Fees overdue | daily, 09:00 | The students of the dues list flagged `overdue` (BR-FEE-14) | `money` |
| Instructor | A student was given to me | event | `student.create` and `student.update` rows that set `instructor_staff_id` to the instructor's staff row | `students` |
| Instructor | Extra classes were added for my student | event | `student.extra_classes` rows | `students` |
| Instructor | A payment was recorded for my student | event | `payment.create` rows | `money` |
| Instructor | My student has the driving test tomorrow | daily, 18:00 | Own active students whose `test_date` is tomorrow | `students` |
| Super Admin | Daily summary of both branches | daily, 20:00 | Nothing is read: the push only says that the day's figures are ready | `summary` |
| Super Admin | A refund · A cancelled payment | event | `refund.create` and `payment.void` rows of either branch | `money` |
| Super Admin | A student was deleted (D-120, BR-STU-22) | event | `student.delete` rows of either branch | `system` |
| Super Admin | A password reset was asked for · An account was locked (D-115) | event | Central rows `auth.password_reset_requested`, and the `auth.login_refused` row of the wrong password that set the lock | `system` |
| Vehicle In-charge | No vehicle log entry today | daily, 18:00 | No entry of the in-charge's own staff row dated today that is not cancelled (BR-VEH-08) | `system` |

"Cash handover waiting for confirmation" is not a separate item. A hand-over is recorded by staff themselves (BR-FEE-17) and nothing waits for a confirmation; what waits is the cash an instructor took, and the `payment.collect` push says so.

**Text and path (BR-PSH-03, BR-PSH-04).** `{n}` is the count. With a count of 1 the noun is singular ("1 student."). Every body ends with "Open the app."

| Item | Title | Body | Path |
|---|---|---|---|
| Test failed | "Test failed" | "{n} students. Open the app." | `/(staff)/(tabs)/students` |
| Test passed | "Test passed" | "{n} students. Open the app." | `/(staff)/(tabs)/students` |
| Licence issued | "Licence issued" | "{n} students. Open the app." | `/(staff)/past-students` |
| WhatsApp disconnected | "WhatsApp is disconnected" | "Messages are waiting. Open the app." | `/(staff)/whatsapp` |
| WhatsApp paused | "WhatsApp is paused" | "Messages are waiting. Open the app." | `/(staff)/whatsapp` |
| WhatsApp messages failed | "WhatsApp messages failed" | "{n} messages. Open the app." | `/(staff)/whatsapp` |
| Cash taken by an instructor | "Cash to receive" | "{n} payments taken by an instructor. Open the app." | `/(staff)/(tabs)/payments` |
| Another payment taken by an instructor (UPI) | "Payment taken by an instructor" | "{n} payments. Open the app." | `/(staff)/(tabs)/payments` |
| Driving tests tomorrow | "Driving tests tomorrow" | "{n} students. Open the app." | `/(staff)/(tabs)` |
| Fees overdue | "Fees overdue" | "{n} students. Open the app." | `/(staff)/(tabs)/payments` |
| A student given to the instructor | "New student" | "{n} students given to you. Open the app." | `/(instructor)/(tabs)` |
| Extra classes for the instructor's student | "Extra classes added" | "{n} of your students. Open the app." | `/(instructor)/(tabs)` |
| Payment for the instructor's student | "Payment recorded" | "{n} of your students. Open the app." | `/(instructor)/(tabs)` |
| The instructor's test tomorrow | "Test tomorrow" | "{n} of your students. Open the app." | `/(instructor)/(tabs)` |
| Daily summary | "Daily summary" | "Today's figures of both branches are ready. Open the app." | `/(admin)/overview` |
| Refund | "Refund recorded" | "{n} refunds. Open the app." | `/(staff)/(tabs)/payments` |
| Cancelled payment | "Payment cancelled" | "{n} payments. Open the app." | `/(staff)/(tabs)/payments` |
| Student deleted (D-120) | "Student deleted" | "{n} students. Open the app." | `/(staff)/(tabs)/students` |
| Password reset asked for | "Password reset asked" | "{n} accounts. Open the app." | `/(admin)/overview` |
| Account locked | "Account locked" | "{n} accounts. Open the app." | `/(admin)/overview` |
| No vehicle log today | "Vehicle log" | "No entry for today yet. Open the app." | `/(vehicle)/(tabs)` |
| After the quiet hours | "While you were away" | "{n} updates. Open the app." | The home of the role: `/(staff)/(tabs)`, `/(instructor)/(tabs)`, `/(admin)/overview` or `/(vehicle)/(tabs)` |

A Super Admin's push about a branch (a refund, a cancelled payment, a deleted student) carries `branch`; the app chooses that branch before it opens the path (`10`, section 15). The two central items and the daily summary carry no `branch`.

Example: at 11:02 staff of `pulikkal` mark two students as failed, and Arun (an instructor) takes ₹2,000 in cash. At the run of 11:05 every other staff phone of `pulikkal` shows "Test failed · 2 students. Open the app." and "Cash to receive · 1 payment taken by an instructor. Open the app." The staff member who marked the two students gets only the second. No phone of `branch2` shows anything, and no push names a student or the ₹2,000. The same at 22:30 sends nothing until 07:00, when each of those other staff phones gets one "While you were away · 3 updates. Open the app."
