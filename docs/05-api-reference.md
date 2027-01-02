# 05 · API reference

All endpoints are under `/api` on `https://<APP_DOMAIN>`. Requests and responses are JSON unless stated. Names of fields match the columns in `03`. Behaviour is defined by the rule IDs in `04` and `06`.

## 1. Conventions

| Topic | Convention |
|---|---|
| Authentication | Web and `.exe`: cookie `sid` (`HttpOnly; Secure; SameSite=Lax; Path=/`). Android: `Authorization: Bearer <token>`. Gateway: `Authorization: Bearer <GATEWAY_SECRET>` on `/api/gateway/*` only |
| Branch | Branch routes (sections 7 to 17) need a branch. The client sends `X-Branch: <slug>`. Resolution rules: `02`, section 4.2 |
| Cross-site protection | A non-GET request authenticated by cookie must carry `X-Requested-With: pulikkal` and an `Origin` equal to `https://<APP_DOMAIN>`; otherwise `403 CSRF` |
| Idempotency | Endpoints marked **Idem** require `Idempotency-Key: <uuid v4>`. A repeat with the same key returns the first result with header `Idempotent-Replay: true`. **Client rule, for every app:** make one key for an action when its form opens or the action is first pressed, and keep it for the same request body until the server gives a definite answer (a success, or a refusal with a 4xx code other than 408 and `IDEMPOTENCY_CONFLICT`), also when the form is closed and opened again (D-084); send the same key again only while there is no definite answer (a network failure, a time-out, a 408, a 5xx or `IDEMPOTENCY_CONFLICT`) and for the automatic repeat after `IDEMPOTENCY_CONFLICT`; after a success or a 4xx refusal other than 408 and `IDEMPOTENCY_CONFLICT`, the next submission uses a new key. A changed body is a new request, so when the body differs from the one that got no answer, the next submission uses a new key (D-082). A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. |
| Soft rules | BR-GEN-04. Body may contain `confirm: string[]`. Missing confirmations answer `409 CONFIRM_REQUIRED` |
| Money | Integer paise in fields ending `_paise` |
| Dates | Business dates `YYYY-MM-DD`; months `YYYY-MM`; moments UTC ISO with `Z`; times `HH:MM` |
| Lists | `?limit=` (default 50, max 200; a larger value is `VALIDATION`) and `?cursor=`. Response `{ "items": [...], "next_cursor": string \| null }` |
| Unknown fields | Rejected (`VALIDATION`). Schemas are strict |
| Roles | `SA` = super_admin, `ST` = staff, `IN` = instructor, `VI` = vehicle_incharge (D-109). The roles on each endpoint here are the source for `packages/shared/src/permissions.ts` |
| Vehicle In-charge | A `VI` user may call `EP-AUTH-03`, `EP-AUTH-04`, `EP-VEH-01`, `EP-VEH-02` and `EP-VEH-03`, `EP-AUTH-10` and `EP-AUTH-11` for their own password and user ID (D-115), and `EP-PUSH-01` and `EP-PUSH-02` for their own phone's push token (D-119), nine endpoints in all, and nothing else: every other endpoint that needs a user session answers `403 FORBIDDEN` (D-109). "SA ST IN" on an endpoint never includes `VI`. Code never takes "not an instructor" to mean staff: a check names the roles it allows (`12` section 2) |
| Client header | `X-Client: web \| desktop \| android`, stored in `audit_log.client` |

### Error shape

```json
{ "error": { "code": "AMOUNT_EXCEEDS_BALANCE", "message": "The amount is more than the balance of ₹5,000.",
             "fields": { "amount_paise": "Too high" }, "confirm": [ { "code": "DUPLICATE_PHONE", "message": "…", "data": {} } ] } }
```

`fields` appears with `VALIDATION`; `confirm` appears with `CONFIRM_REQUIRED`.

## 2. Error codes

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION` | Body, query or path failed the schema, including a date outside the range a rule allows |
| 400 | `BRANCH_REQUIRED` | Super Admin called a branch route without a valid `X-Branch` |
| 401 | `UNAUTHENTICATED` | No session, or it is expired or revoked |
| 401 | `GOOGLE_TOKEN_INVALID` | Google ID token failed verification |
| 401 | `BAD_CREDENTIALS` | Password sign-in: the login is unknown, the account has no password, or the password is wrong. The answer does not say which (D-115) |
| 401 | `CODE_INVALID` | `EP-AUTH-13`: the emailed code is wrong, used, expired or has had its 5 tries, or no code was asked for. The answer does not say which (D-131). Message: "That code is wrong or has expired. Ask for a new one." |
| 403 | `WRONG_PASSWORD` | `EP-AUTH-10`: the current password is wrong |
| 403 | `FORBIDDEN` | The role may not use this endpoint (a Vehicle In-charge on anything but the nine endpoints of section 1, D-109, D-115, D-119), the record is outside the user's reach (an instructor and a student who is not a current student of the branch: a past or an archived one, BR-STU-13, D-136), or the instructor's switch for the action is off (BR-STU-18) |
| 403 | `BRANCH_FORBIDDEN` | A branch user named another branch |
| 403 | `NOT_REGISTERED` | Google email is not in `users` |
| 403 | `USER_INACTIVE` | The user is switched off |
| 403 | `CSRF` | Cross-site protection failed |
| 404 | `NOT_FOUND` | The record does not exist in this branch. `error.entity` names the table |
| 409 | `CONFIRM_REQUIRED` | A soft rule needs confirmation |
| 409 | `IDEMPOTENCY_CONFLICT` | The same key is being processed; retry |
| 409 | `ALREADY_VOIDED` | Payment, transaction or vehicle log entry is already cancelled |
| 409 | `STUDENT_ARCHIVED` | The action is not allowed for an archived student |
| 409 | `GROUP_PERIOD_OVERLAP` | BR-GRP-01 |
| 409 | `HAS_CLASSES` | BR-STU-09 |
| 409 | `EXISTS` | Unique value already used (`error.fields` names it): user email, branch slug, category name |
| 409 | `SENDER_IN_USE` | A sender assigned to a branch cannot be deleted |
| 409 | `LAST_SUPER_ADMIN` | The only active Super Admin cannot be switched off or demoted |
| 409 | `WRONG_STATUS` | The record's current status does not allow this action (for example retrying a message that is not `failed` or `expired`; a paperwork job moved back, changed or paid after it was cancelled, or cancelled after it was delivered: BR-JOB-03 to 05) |
| 409 | `USERNAME_TAKEN` | `EP-AUTH-11`: another user has this user ID |
| 409 | `VEHICLE_LOG_EXISTS` | The vehicle already has an entry for that day that is not cancelled (BR-VEH-04, D-110) |
| 409 | `COLLECTION_PENDING` | `EP-STU-22`: a collection request of an instructor for this student is waiting for approval, so the student cannot be deleted. Message: "A collection for this student is waiting for approval. Approve or reject it first." (BR-STU-22, D-133) |
| 409 | `CASH_NOT_HANDED_OVER` | `EP-STU-22`: an instructor still holds cash from this student, so the student cannot be deleted. Message: "An instructor still holds cash from this student. Record the hand-over first." (BR-STU-22, D-120) |
| 422 | `GROUP_NAME_LOCKED` | Removed (D-113): a group's name can always be changed (BR-GRP-09) |
| 422 | `CATEGORY_NOT_ALLOWED` | A transaction cannot be moved to or from the salary category (BR-TXN-04), and the general endpoints cannot create an entry in the `paperwork` category or move one into it (BR-TXN-03, D-108) |
| 422 | `LINKED_ENTRY` | The transaction belongs to a vehicle log entry or a paperwork job (`Transaction.link`): it is not edited or cancelled through `EP-TXN-03` and `EP-TXN-04` (BR-VEH-07, BR-JOB-06; D-108, D-110) |
| 422 | `AMOUNT_EXCEEDS_BALANCE` `REFUND_EXCEEDS_PAID` `VOID_WOULD_GO_NEGATIVE` `VOID_WOULD_EXCEED_FEE` `FEE_BELOW_PAID` `BACKDATE_NOTE_REQUIRED` `NO_BALANCE` | Fee rules. `AMOUNT_EXCEEDS_BALANCE` and `FEE_BELOW_PAID` are also answered for a paperwork job (BR-JOB-03, BR-JOB-04) |
| 422 | `CLASS_COUNT_OUT_OF_RANGE` `NOT_A_LEARNING_STUDENT` | Class rules |
| 422 | `APP_NO_REQUIRED` | The student's type has a licence, the student has no application number, and the request sets a test date or a stage that needs it (BR-STU-20, D-105). Bulk requests do not answer it: they skip the student with the reason `no_app_no` |
| 422 | `USE_SALARY_ENDPOINT` | BR-TXN-03 |
| 422 | `WA_BLOCKED` `WA_INVALID` `WA_NO_SENDER` `TEMPLATE_DISABLED` `TEMPLATE_UNKNOWN_VARIABLE` `GROUP_NOT_READY` | WhatsApp rules |
| 422 | `GENDER_REQUIRED` | `EP-GRP-05`: a student named in the request has no gender, so cannot be added or moved into a group. Nothing is saved. Message: "Set the gender of {names} before adding them to a group." (up to 5 names, then "and {k} more"). Checked before `CONFIRM_REQUIRED` (BR-GRP-05, D-129) |
| 422 | `ATTENDANCE_TOO_EARLY` `CLASS_NOT_EDITABLE` `INVITEE_MARKED` | Road Safety Class rules |
| 422 | `UNKNOWN_BINDING` | Branch creation named a binding the Worker does not have |
| 422 | `FILE_TOO_LARGE` `FILE_TYPE` | Upload rules |
| 422 | `HANDOFF_INVALID` | Desktop hand-off code wrong, used or expired |
| 422 | `RESET_LINK_INVALID` | `EP-AUTH-09`: the token of the reset link is wrong, used or expired |
| 429 | `ACCOUNT_LOCKED` | Password sign-in: 5 wrong passwords in a row. Password sign-in is refused for that account for 15 minutes; Google sign-in still works (D-115) |
| 429 | `RATE_LIMITED` | Too many sign-in attempts |
| 500 | `INTERNAL` | Unexpected. The response carries a `request_id` |
| 503 | `SERVICE_LIMIT` | A platform daily limit was reached (02, section 10) |

A database trigger that aborts with one of these codes as its message is mapped to the same code.

## 3. Shared data shapes

```ts
type Role = 'super_admin' | 'staff' | 'instructor' | 'vehicle_incharge'   // vehicle_incharge: D-109
type Method = 'cash' | 'upi' | 'bank' | 'other'
type Ref = { id: number; name: string }
type StudentRef = { id: number; code: string; name: string; whatsapp: string }

type User = { id: number; email: string; name: string; role: Role; branch_slug: string | null;
              staff_id: number | null; picture_url: string | null; active: boolean; last_login_at: string | null;
              password_state?: 'none' | 'starting' | 'set'; locked?: boolean }
              // password_state and locked (D-121) are filled only on the answers of EP-ADM-04, 05 and 06.
              // 'none': no password. 'starting': set by the Super Admin and not yet replaced by the person
              // (users.must_change_password = 1). 'set': the person's own. locked: users.locked_until is in the
              // future. The password and its hash are never sent. The user inside EP-AUTH-01, 04 and 07 may
              // leave both out.
type BranchRef = { id: number; slug: string; name: string; code_prefix: string }

type StudentCategory = 'learning_licence' | 'learning' | 'licence_only'   // the student's type (D-090)

type StudentMoney = { total_fee_paise: number; paid_paise: number; balance_paise: number;
                      payment_status: 'no_fee' | 'paid' | 'partial' | 'pending' }
type ClassProgress = { total_classes: number; hours_per_class: number; completed_classes: number;
                       ground_total: number; ground_completed: number;   // D-147: the ground part; road = total − ground
                       class_status: 'not_started' | 'in_progress' | 'almost' | 'completed' }

// Staff and Super Admin
type Student = {
  id: number; code: string; category: StudentCategory; name: string; whatsapp: string;
  alt_phone: string | null; gender: 'male' | 'female' | null; dob: string | null; address: string | null;
  licence_class: string; licence_app_no: string | null; stage: string; enrol_date: string;
  learners_test_date: string | null;                         // the learner's test date (BR-STU-21, D-106); kept after the pass
  learners_passed_on: string | null; test_date: string | null; instructor: Ref | null;
  licence_no: string | null; licence_issued_on: string | null;                 // D-091
  money: StudentMoney; classes: ClassProgress | null;        // classes is null for licence_only
  discount_paise: number; discount_reason: string | null;    // BR-FEE-18; money.total_fee_paise is the fee after it
  past: boolean;                                             // BR-STU-15, computed
  wa_blocked: boolean; wa_invalid: boolean; notes: string | null;
  status: 'active' | 'archived'; archived_at: string | null; archived_reason: string | null;
  group: StudentGroup | null;                                // null = no group (BR-GRP-17, D-129)
  safety: { state: 'attended' | 'invited' | 'none'; date: string | null };   // BR-SAF-08
  created_at: string; created_by_name: string }

// Instructor (BR-STU-13): every current student of the branch, of every type (D-136). No notes, group, safety or discount.
// Money only as the balance and the fee of one extra class of the student's licence class (D-073), and the total of the
// student's collection requests that wait for approval (D-133).
type StudentLite = { id: number; code: string; category: StudentCategory; name: string; whatsapp: string;
                     alt_phone: string | null;
                     gender: 'male' | 'female' | null; licence_class: string; stage: string;
                     learners_test_date: string | null;   // with test_date, for the instructor's two test lists (BR-DSH-08)
                     learners_passed_on: string | null;   // so the Progress dialog knows a pass is recorded now
                     test_date: string | null;
                     classes: ClassProgress | null;       // null for licence_only (D-136: instructors see those students too)
                     balance_paise: number;
                     extra_class_fee_paise: number;       // 0 for licence_only
                     pending_collection_paise: number }   // D-133: the total of this student's collection requests that wait for approval, by any instructor (D-136), 0 when none; the balance does not yet include them

type StudentRow = Pick<Student, 'id'|'code'|'category'|'name'|'whatsapp'|'gender'|'licence_class'|'stage'|'test_date'
                               |'learners_test_date'|'learners_passed_on'        // D-106
                               |'instructor'|'money'|'classes'|'wa_invalid'|'wa_blocked'|'status'|'enrol_date'
                               |'licence_no'|'licence_issued_on'|'past'>
// The rows of EP-STU-01 for SA and ST (D-129): a StudentRow with the student's group. The rows of the dues list
// (EP-PAY-06) and of the dashboard test lists (EP-DASH-01) stay StudentRow, with no group.
type StudentListRow = StudentRow & { group: StudentGroup | null }

type Payment = { id: number; kind: 'payment' | 'refund'; receipt_no: string; student: StudentRef;
                 amount_paise: number; method: Method; reference: string | null; note: string | null;
                 paid_on: string; opening: boolean; created_at: string; created_by_name: string;
                 voided_at: string | null; voided_by_name: string | null; void_reason: string | null;
                 collected_by: Ref | null;        // the instructor who took it (BR-FEE-15)
                 handed_over_on: string | null }  // cash taken by an instructor: the hand-over's received_on (BR-FEE-17)

type CashHandover = { id: number; instructor: Ref; amount_paise: number; count: number; received_on: string;
                      note: string | null; created_at: string; created_by_name: string;    // BR-FEE-17
                      deleted_paise: number }  // D-120: amount_paise minus the payments still in it; 0 unless a student of it
                                               // was deleted. `count` is the payments still in it, and may then be 0

// Staff and Super Admin only (D-133). An instructor never receives this type.
type PendingCollection = { id: number; uid: string; student: StudentRef; instructor: Ref; amount_paise: number;
                           method: 'cash' | 'upi'; reference: string | null; requested_at: string;
                           status: 'pending' | 'approved' | 'rejected';
                           decided_at: string | null; decided_by_name: string | null; reject_reason: string | null;
                           payment: { id: number; receipt_no: string } | null;   // set when approved
                           balance_paise: number }   // the student's balance now, so a stale request is visible

// D-136. The body of EP-STU-19: the student form of EP-STU-02 without the discount and without an instructor.
// Stored as sent in pending_students.form_json (03 §3.3).
type InstructorEnrolForm = { category: StudentCategory; name: string; whatsapp: string; gender: 'male' | 'female';
                             dob: string; licence_class: string; enrol_date: string;
                             alt_phone?: string; address?: string; licence_app_no?: string; notes?: string;
                             payment?: { amount_paise: number; method: 'cash' | 'upi'; reference?: string } }
// Staff and Super Admin only (D-136). An instructor never receives this type.
type PendingStudent = { id: number; uid: string; instructor: Ref; requested_at: string;
                        form: InstructorEnrolForm;           // the instructor's form as sent; staff fill the approval form from it
                        status: 'pending' | 'approved' | 'rejected';
                        decided_at: string | null; decided_by_name: string | null; reject_reason: string | null;
                        student: { id: number; code: string } | null }   // set when approved
// What an instructor sees of a student they added that waits (EP-STU-19, EP-DASH-02). Never the phones, address,
// date of birth, application number or notes of the form, and never another instructor's.
type PendingStudentLite = { id: number; name: string; category: StudentCategory; licence_class: string;
                            requested_at: string;
                            payment: { amount_paise: number; method: 'cash' | 'upi' } | null }   // the money they took, waiting

type ClassEntry = { id: number; kind: 'class' | 'reduce' | 'correction' | 'opening'; delta: number;
                    class_type: 'road' | 'ground';   // D-147
                    class_date: string; instructor: Ref | null; note: string | null;
                    created_at: string; created_by_name: string; count_after: number }   // count_after: all classes of both kinds (D-147)

type Group = { id: number; name: string; gender: 'male' | 'female'; start_date: string; end_date: string;
               wa_status: 'pending' | 'creating' | 'ready' | 'failed' | 'manual'; invite_link: string | null;   // a group made from D-113 on is always 'manual'
               wa_error: string | null; members_checked_at: string | null;   // BR-GRP-14
               archived: boolean; member_count: number; invited_count: number;
               added_count: number;                // members in the WhatsApp group: wa_added_at is set (D-103)
               waiting_count: number;              // members who need a person: not added, no add queued, no link sent (BR-GRP-04)
               direct_add: boolean }               // the group has a link and the sender's adds_per_day is above 0 (BR-WA-52)
type GroupMember = { student: StudentRef; source: 'learners_passed' | 'manual' | 'enrolment'; added_at: string;
                     added_by_name: string; invite_sent_at: string | null;
                     wa_added_at: string | null;   // null = not in the group yet (BR-GRP-11)
                     add_queued_at: string | null; // a direct add is queued and has not ended (BR-GRP-04)
                     add_error: 'refused' | 'not_admin' | 'failed' | null;   // why the last direct add did not add them
                     state: MemberState;           // BR-GRP-17, D-129: the chip; derived, same rule as StudentGroup.state
                     wrong_gender: boolean }       // BR-GRP-17: the student's gender is set and is not the group's
// D-129. `group_state` of a student is `no_group` when `group` is null, else `group.state`. Derived when read, stored nowhere.
type MemberState = 'in_group' | 'adding' | 'link_sent' | 'to_add'
type StudentGroup = Ref & { state: MemberState; wrong_gender: boolean }
// EP-STU-04, when it changes `gender` of a member of a group of the other gender (BR-GRP-17): `suggested` is the
// not archived group of the new gender whose period holds the student's `enrol_date`, or null.
type GroupMismatch = { current: Ref; suggested: Ref | null }
type BringInSkip = { student: StudentRef; reason: 'needs_staff' | 'already_today' }   // EP-GRP-13
type GroupStep = 'adding' | 'link_sent' | 'waiting_for_group' | 'limit_reached' | 'needs_staff'
               | 'in_group'                        // BR-GRP-04; in_group: a member already, and in the WhatsApp group
type GroupPlacement = { group: Ref; step: GroupStep }

type Reminder = { days_before: number; time: string }
type SafetyClass = { id: number; name: string; class_date: string; start_time: string; place: string | null;
                     note: string | null; reminders: Reminder[]; status: 'scheduled' | 'cancelled' | 'done';
                     copied_from_id: number | null; counts: { invited: number; present: number; absent: number };
                     groups: Ref[] }   // the groups the class tells on WhatsApp (BR-SAF-10, D-143): id and name, in id order
type Attendance = { student: StudentRef; status: 'invited' | 'present' | 'absent';
                    marked_at: string | null; marked_by_name: string | null }

type Category = { id: number; name: string; type: 'expense' | 'income';
                 system_key: 'salary' | 'petrol' | 'vehicle' | 'paperwork' | null;   // vehicle, paperwork: D-110, D-108
                  active: boolean; sort_order: number }
type Transaction = { id: number; type: 'expense' | 'income'; category: Category; amount_paise: number;
                     txn_date: string; method: Method; note: string | null; bill_key: string | null;
                     staff: Ref | null; salary_kind: 'salary' | 'advance' | 'bonus' | null; salary_month: string | null;
                     vehicle_no: string | null; litres_milli: number | null; odometer_km: number | null;
                     station: string | null; created_at: string; created_by_name: string; updated_at: string | null;
                     voided_at: string | null; voided_by_name: string | null; void_reason: string | null;
                     link: { kind: 'vehicle_log' | 'job'; id: number } | null }   // a linked row: no Edit, no Cancel (BR-VEH-07, BR-JOB-06)

// Vehicle log (D-110)
type Fuel = 'petrol' | 'diesel'
type Vehicle = { vehicle_no: string; label: string; fuel: Fuel; active: boolean }        // an item of settings.vehicles
type VehicleRef = { vehicle_no: string; label: string }
type VehicleLog = { id: number; log_date: string; vehicle: VehicleRef; driver: Ref;      // driver: the in-charge's staff row
                    start_km: number; end_km: number; km: number;                         // km = end_km - start_km
                    fuel: Fuel;
                    fuel_entry: { amount_paise: number; litres_milli: number; method: Method; station: string | null } | null;
                    other_expenses: { amount_paise: number; note: string; method: Method }[];
                    total_paise: number;                                                  // fuel + other expenses
                    note: string | null; created_at: string; created_by_name: string;
                    voided_at: string | null; voided_by_name: string | null; void_reason: string | null }
type VehicleLogTotals = { entries: number; km: number; fuel_paise: number; litres_milli: number; other_paise: number;
                          total_paise: number; cost_per_km_paise: number | null }         // null when km is 0 (BR-VEH-08)

// Paperwork jobs (D-108)
type PaperworkKind = { code: string; label: string; fee_paise: number; active: boolean }  // an item of settings.paperwork_kinds
type JobStatus = 'received' | 'submitted' | 'finished' | 'delivered' | 'cancelled'
type Job = { id: number; customer_name: string; phone: string; vehicle_no: string | null;
             kind: string;                                                                // a code of settings.paperwork_kinds
             agreed_fee_paise: number; paid_paise: number; balance_paise: number;         // added up when read (BR-JOB-03)
             status: JobStatus; cancel_reason: string | null; received_on: string; note: string | null;
             created_at: string; created_by_name: string; updated_at: string | null }

type Staff = { id: number; name: string; phone: string; designation: string; is_instructor: boolean;
               monthly_salary_paise: number; join_date: string | null; address: string | null; notes: string | null;
               user_id: number | null; active: boolean;
               permissions: InstructorPermissions }   // BR-STU-18; all off for a staff member who is not an instructor
type InstructorPermissions = { collect_fees: boolean; add_extra_classes: boolean;
                               add_students: StudentCategory[] }   // the types whose switch is on
type SalaryMonth = { month: string; payable_paise: number; paid_paise: number; pending_paise: number;
                     bonus_paise: number; note: string | null; payments: Transaction[] }

type OutboxItem = { id: number; uid: string; template_kind: string; target_type: 'phone' | 'group'; target: string;
                    student: StudentRef | null; body: string; priority: number;
                    status: 'pending'|'leased'|'sent'|'sent_manual'|'failed'|'expired'|'cancelled'|'skipped';
                    attempts: number; last_error: string | null; send_after: string; expires_at: string | null;
                    sent_at: string | null; delivered_at: string | null; created_at: string;
                    created_by_name: string | null; manual_link: string | null;   // manual_link = https://wa.me/91…?text=…
                    group_name: string | null }   // D-143: for target_type 'group', the name of the group whose JID or link is `target`; null for a phone, or when no group has that link any more
type Estimate = { count: number; minutes: number; finishes_at: string; spills_to_next_day: boolean }   // BR-WA-38
type SkipReason = 'already_today' | 'blocked' | 'invalid_number' | 'archived' | 'no_balance'
type Queued = { queued: number; skipped: { student: StudentRef; reason: SkipReason }[]; estimate: Estimate }
type MessageResult = 'queued' | 'off' | 'no_sender' | 'blocked' | 'invalid_number'

type Sender = { id: number; label: string; phone: string | null; status: string; desired: string;
                link_method: 'qr' | 'code' | null; qr_payload: string | null; pairing_code: string | null;
                link_expires_at: string | null; last_seen_at: string | null; connected_at: string | null;
                last_error: string | null; per_hour: number; per_day: number; gap_min_s: number; gap_max_s: number;
                send_from_min: number; send_to_min: number; autopause_failures: number; consecutive_failures: number;
                paused: boolean; paused_reason: string | null; sent_this_hour: number; sent_today: number;
                adds_per_day: number; added_today: number;      // direct adds to groups: the day's limit and those queued today (BR-WA-52)
                branches: BranchRef[] }
// What a branch's staff see while linking their branch's number (D-097). `status` is the sender's status,
// or 'none' when the branch has no sender.
type LinkState = { status: string; link_method: 'qr' | 'code' | null; qr_payload: string | null;
                   pairing_code: string | null; link_expires_at: string | null; phone: string | null;
                   last_error: string | null }
type Alert = { code: string; level: 'info' | 'warning' | 'danger'; count: number | null; message: string; link: string | null }
type AuditEntry = { id: number; at: string; actor_name: string; actor_role: string; action: string; entity: string;
                    entity_id: number | null; student: StudentRef | null; summary: string;
                    before: object | null; after: object | null; client: string | null }
                    // student is null when the row concerns no student, and for every row of a student who was
                    // deleted since (D-120): the summary still names them
```

## 4. Public and sign-in (no branch)

### EP-AUTH-01 · `POST /api/auth/google`
Sign in. **Roles** public.
**Body** `{ credential: string, login_slug: "admin" | "app" | <branch slug>, client: "web" | "desktop" | "android", state?: string }` (`state` required for `desktop`, at least 43 characters).
**200** web: `{ user: User, home: string }` + `Set-Cookie sid`. android: `{ user, token, home }`. desktop: `{ handoff_code: string }` and no cookie.
**Errors** `GOOGLE_TOKEN_INVALID` `NOT_REGISTERED` `USER_INACTIVE` `RATE_LIMITED`.
**Notes** `login_slug` `app` is accepted only with `client` `android`. Every `login_slug` admits any listed, active user (D-145): no page refuses a person, and `login_slug` only decides where a Super Admin lands. `home` is `/b/<own slug>` for a branch user, whatever `login_slug` says; for a Super Admin it is `/b/<slug>` when `login_slug` is the slug of an active branch, else `/admin`. Verifies signature against Google's keys, `iss`, `aud` = `<GOOGLE_WEB_CLIENT_ID>`, expiry, `email_verified`. Updates `last_login_at`. See `02`, section 6.

### EP-AUTH-02 · `GET /api/auth/desktop/finish?code=&state=`
Complete the `.exe` hand-off. **Roles** public.
**302** to the user's home with `Set-Cookie sid` (session `client` = `desktop`). On failure `302` to `/admin/login?error=HANDOFF_INVALID`.
**Notes** Code is single use, 120 seconds, and must match the stored hash of `state`.

### Local test route (not a product endpoint)

`POST /api/test/session` with `{ email, client?: "web" | "android" }` (`client` defaults to `web`) creates a session for an existing, active user without Google.
**200** as `EP-AUTH-01` answers for that client: web `{ user, home }` + `Set-Cookie sid`; android `{ user, token, home }`. `home` is `/admin` for a Super Admin and `/b/<slug>` for everyone else.
**Errors** `NOT_REGISTERED` `USER_INACTIVE`.
**Notes** Registered only when the Worker variable `ENV` is `local`. In `staging` and `production` the route does not exist and answers `404 NOT_FOUND`. It is used by the end-to-end tests, the responsive check and the local sign-in panel (`17`). It has no endpoint ID and no row in `permissions.ts`. The mock API answers it in the same way (`17` section 2.6).

### EP-AUTH-03 · `POST /api/auth/logout`
**Roles** any signed-in (SA ST IN VI). **204**. Revokes the current session and clears the cookie. It has no body and does not touch `push_tokens`: the Android app removes its phone's push token with `EP-PUSH-02` just before this call (BR-PSH-11, D-119).

### EP-AUTH-04 · `GET /api/me`
**Roles** any signed-in (SA ST IN VI). **200** `{ user: User, branches: BranchRef[], instructor: InstructorPermissions | null, username: string | null, has_password: boolean, must_change_password?: boolean }`. `username` is the person's user ID or `null`; `has_password` tells whether a password is set (D-115). Neither the password nor its hash is ever returned. `must_change_password` (D-121) is true while the person's password is one the Super Admin set (`EP-ADM-05`, `EP-ADM-06`) and the person has not chosen their own; the apps then ask for a new password before anything else (`09` SCR-SHELL, `10` section 4), whichever way the person signed in. The API always sends it; it is optional in the shared schema only so that the answer of a server built before D-121 still parses, and absent means false. No other endpoint is refused while it is true (`12` section 4). `branches` is every active branch for a Super Admin and the user's own branch otherwise. `instructor` is the permission set of the signed-in instructor's staff record (BR-STU-18) and `null` for the other roles. For a Vehicle In-charge `user.role` is `vehicle_incharge`, `user.staff_id` is the linked staff row and `instructor` is `null` (D-109).

### EP-AUTH-05 · `GET /api/public/branches/:slug`
Login page branding. **Roles** public. **200** `{ slug, name }`. **Errors** `NOT_FOUND`.

### EP-AUTH-06 · `GET /api/health`
**Roles** public. **200** `{ ok: true, time: string }`. Used by the `.exe` loader and by monitoring.

### EP-AUTH-07 · `POST /api/auth/password`
Sign in with a password (D-115). **Roles** public.
**Body** `{ login: string, password: string, login_slug: "admin" | "app" | <branch slug>, client: "web" | "desktop" | "android", state?: string }`. `login` is the Gmail address or the user ID, trimmed and lower-cased. `login_slug`, `client` and `state` follow the rules of `EP-AUTH-01`.
**200** the shapes of `EP-AUTH-01`: web `{ user, home }` + `Set-Cookie sid`; android `{ user, token, home }`; desktop `{ handoff_code }` and no cookie.
**Errors** `BAD_CREDENTIALS` `ACCOUNT_LOCKED` `USER_INACTIVE` `RATE_LIMITED`.
**Notes** An unknown login, an account with no password and a wrong password all answer `BAD_CREDENTIALS`. Each wrong password adds 1 to `users.failed_logins`; the fifth in a row locks password sign-in for that account for 15 minutes (`ACCOUNT_LOCKED`, answered without checking the password). A right password sets the count to 0, and only then is a switched-off account refused (`USER_INACTIVE`) and the person placed, as in `EP-AUTH-01` (D-145). Updates `last_login_at`. Audit `auth.password_login`; a refusal writes `auth.login_refused`, and the row of the wrong password that sets the lock carries `{ "locked": true }` in `after_json` (read by the push scan, BR-PSH-02). See `02`, section 6.7. **The `.exe` (D-117):** the password form on the login page inside the `.exe` sends `client: "web"`, so the answer is the web one and the `sid` cookie is set in the app's own window; no hand-off code is involved. `client: "desktop"` with `state` is unchanged and is sent only by the password form of `/desktop-login` in the system browser (`09`, `SCR-LOGIN`).

### EP-AUTH-08 · `POST /api/auth/forgot`
Ask for a reset link (D-115). **Roles** public.
**Body** `{ login: string }`: the Gmail address or the user ID.
**200** `{ ok: true }`, always: whether the account exists or not, is switched off, or has had its emails for the hour.
**Errors** `RATE_LIMITED`.
**Notes** For an active user with fewer than 3 reset rows in the last hour: one batch inserts a `password_resets` row (the SHA-256 hash of a 32-byte random token, `expires_at` 30 minutes ahead) and the audit row `auth.password_reset_requested`; then the link `{APP_ORIGIN}/reset-password?token=<token>` is emailed to `users.email` through the Gmail API (`02`, section 6.7; D-132), subject "Reset your password - Pulikkal Motor Driving School". A failed send is logged and the answer is still `{ ok: true }`.

### EP-AUTH-09 · `POST /api/auth/reset`
Set a new password with the token of the emailed link (D-115). **Roles** public.
**Body** `{ token: string, new_password: string }` (`new_password` 8 to 72 characters).
**200** `{ ok: true }`. No session is created: the person signs in next.
**Errors** `RESET_LINK_INVALID` `VALIDATION` `RATE_LIMITED`.
**Notes** The token must match an unused row of `password_resets` that has not expired and whose user is active. One batch: store the new `password_hash` and `password_set_at`, set `failed_logins` to 0 and clear `locked_until`, set `must_change_password` to 0 (D-121), mark the row used, revoke all the user's sessions, audit `auth.password_set`.

### EP-AUTH-12 · `POST /api/auth/code`
Ask for a sign-in code by email (D-131). **Roles** public.
**Body** `{ email: string }`: the Gmail address, trimmed and lower-cased. A user ID is not accepted (the code goes to `users.email`, and only an address can be told apart from a user ID).
**200** `{ ok: true }`, always: whether the address is listed or not, the account is switched off, a code was asked for less than 30 seconds ago, or the person has had 5 codes this hour. The screen says "If this address is listed, a code was sent."
**Errors** `VALIDATION` `RATE_LIMITED`.
**Notes** For an active user with no code asked for in the last 30 seconds and fewer than 5 in the last hour: one batch kills the person's older unused codes (`used_at` set), inserts a `login_codes` row (6 digits from `crypto.getRandomValues`, `code_hash` = SHA-256 hex of `salt + code`, a random `salt`, `expires_at` 10 minutes ahead) and the audit row `auth.code_requested`; then the code is emailed to `users.email` through the Gmail API (`02`, section 6.7; D-132), subject "Your sign-in code - Pulikkal Motor Driving School", the text holding the code, "It works once and for 10 minutes" and "If you did not ask for it, ignore this email." A failed send is logged and the answer is still `{ ok: true }`. No code is ever in an answer or a log line. See `02`, section 6.8.

### EP-AUTH-13 · `POST /api/auth/code/verify`
Sign in with the emailed code (D-131). **Roles** public.
**Body** `{ email: string, code: string, login_slug: "admin" | "app" | <branch slug>, client: "web" | "desktop" | "android", state?: string }`. `code` is exactly 6 digits (spaces are removed first). `login_slug`, `client` and `state` follow the rules of `EP-AUTH-01`.
**200** the shapes of `EP-AUTH-01`: web `{ user, home }` + `Set-Cookie sid`; android `{ user, token, home }`; desktop `{ handoff_code }` and no cookie.
**Errors** `CODE_INVALID` `USER_INACTIVE` `VALIDATION` `RATE_LIMITED`.
**Notes** The newest unused, unexpired code of that address is compared in constant time. A wrong code adds 1 to its `tries`; the fifth kills it. An unknown address, an inactive one, no code, a used, expired or dead code and a wrong code all answer `CODE_INVALID`, so the answer tells nothing. Only after a right code is a switched-off account refused (`USER_INACTIVE`) and the person placed, as for `EP-AUTH-07` (D-145). One batch: the code is marked used, `last_login_at` is set, the session (or hand-off) is made and the audit row `auth.code_login` is written; a refusal writes `auth.login_refused`. The password, `failed_logins`, `locked_until` and `must_change_password` are not touched. See `02`, section 6.8.

### EP-AUTH-10 · `PUT /api/me/password`
Set or change one's own password (D-115). **Roles** any signed-in (SA ST IN VI).
**Body** `{ current_password?: string, new_password: string }` (`new_password` 8 to 72 characters). `current_password` is required when a password is set, and ignored when none is. While the caller's `must_change_password` is 1 (D-121) it is not required and not checked: the body is `{ new_password }`, and a `current_password` that is sent is ignored.
**200** `{ ok: true }`.
**Errors** `WRONG_PASSWORD` `VALIDATION`.
**Notes** One batch: store the new `password_hash` and `password_set_at`, set `must_change_password` to 0 (D-121), revoke the user's other sessions (the session that made the call stays), audit `auth.password_set`. After a success the current password is asked for again at the next change.

### EP-AUTH-11 · `PUT /api/me/username`
Set, change or remove one's own user ID (D-115). **Roles** any signed-in (SA ST IN VI).
**Body** `{ username: string | null }`: 4 to 20 characters of `a-z 0-9 . _`, trimmed and lower-cased; `null` removes it.
**200** `{ username: string | null }`.
**Errors** `USERNAME_TAKEN` `VALIDATION`.
**Notes** Audit `auth.username_set`.

### EP-PUSH-01 · `PUT /api/me/push-token`
Register this phone for push (D-119). **Roles** any signed-in (SA ST IN VI).
**Body** `{ token: string, device_label?: string }`. `token` is the Expo push token of the phone (`ExponentPushToken[...]`), 10 to 200 characters; `device_label` is the phone's name, up to 60 characters.
**200** `{ ok: true }`.
**Errors** `VALIDATION`.
**Notes** An upsert by `token` in the central table `push_tokens` (BR-PSH-11): a new token makes a row for the caller; a known one gets `last_seen_at` and the new `device_label`, and `disabled_at` is cleared; a token held by another user moves to the caller. The Android app calls it after "Turn on" and again at each start while signed in. No branch is involved and no audit row is written: a token is an address, not a record.

### EP-PUSH-02 · `DELETE /api/me/push-token`
Remove this phone's push token (D-119). **Roles** any signed-in (SA ST IN VI).
**Body** `{ token: string }` (10 to 200 characters).
**200** `{ ok: true }`, also when the caller has no such token.
**Errors** `VALIDATION`.
**Notes** Deletes the row of `push_tokens` with that `token` when it belongs to the caller; a token of another user is left alone. The Android app calls it before `EP-AUTH-03` when the person signs out; a failure does not stop the sign-out.

## 5. Super Admin: central data (no branch)

All **Roles** SA.

| ID | Method and path | Body / query | 200 | Notes |
|---|---|---|---|---|
| EP-ADM-01 | `GET /api/admin/branches` | — | `{ items: (BranchRef & { active, wa_sender_id, db_binding, r2_binding })[] }` | |
| EP-ADM-02 | `POST /api/admin/branches` | `{ slug, name, code_prefix, db_binding, r2_binding }` | the branch | Slug: 2 to 20 of a-z, 0-9 and hyphen. Prefix: 2 to 4 uppercase letters or digits starting with a capital letter (`/^[A-Z][A-Z0-9]{1,3}$/`, D-063). `UNKNOWN_BINDING` if the Worker has no such binding; `EXISTS` |
| EP-ADM-03 | `PATCH /api/admin/branches/:id` | `{ name?, wa_sender_id?: number \| null, active? }` | the branch | Slug, prefix and bindings never change |
| EP-ADM-04 | `GET /api/admin/users` | `?branch_id=&role=&active=` | `{ items: User[] }` | Each `User` carries `password_state` and `locked` (D-121; section 3) |
| EP-ADM-05 | `POST /api/admin/users` | `{ email, name, role, branch_id?, staff_id?, phone?, monthly_salary_paise?, password? }` | `User` | Email lower-cased. `branch_id` required unless `super_admin`. **Staff record (D-149):** every role but `super_admin` is linked to a staff record of that branch, given in one of two ways. `staff_id` picks an existing one: for `instructor` an active row with `is_instructor` = 1 and no login (`EXISTS` when it has one); for `staff` and `vehicle_incharge` (D-109) an active row with no login (`staff.user_id` empty), instructor or not. Or `phone` (a valid Indian mobile, as in `EP-STF-02`) with an optional `monthly_salary_paise` (0 to 100,000,000; 0 when left out) makes a new one first, as `EP-STF-02` does, with its `staff.create` audit row: `name` = the user's name, `designation` "Office staff", "Instructor" or "Vehicle in-charge" by role, `is_instructor` 1 only for `instructor`, `join_date` the IST day, the switches of every new row (BR-STU-18). Neither, or both, is `VALIDATION` (`fields.staff_id`; a wrong number `fields.phone`); `super_admin` ignores the three fields. Then the user row and `user.create` in one batch, and `staff.user_id` is set. The new record is written before the login: when the login then fails (`EXISTS` in a race), the record stays, with no login, and can be picked. `EXISTS`. **`password` (D-121):** an optional starting password, 8 to 72 characters, not trimmed, the rule of every new password (`VALIDATION` with `fields.password` otherwise). When given, the same batch stores its hash in `password_hash` with `password_set_at` and sets `must_change_password` to 1; the answer has `password_state` `starting`. When left out the user has no password (`password_state` `none`) and signs in with Google. The audit row `user.create` holds `"starting_password": true` or `false` in `after_json`, never the password |
| EP-ADM-06 | `PATCH /api/admin/users/:id` | `{ name?, role?, branch_id?, staff_id?, phone?, monthly_salary_paise?, active?, new_password? }` | `User` | Any change of role, branch or `active` revokes all the user's sessions. A Super Admin cannot switch off or demote the last active Super Admin (`LAST_SUPER_ADMIN`). A change to `instructor` or `vehicle_incharge`, a new `staff_id`, or a `phone` follows the staff-record rules of EP-ADM-05 (`VALIDATION`); `phone` makes a new record in the user's branch (the new one when it changes) and links it (D-149). When `branch_id` changes for a role that is linked to a staff record (`staff`, `instructor`, `vehicle_incharge`; `staff` since D-149), a `staff_id` of the new branch or a `phone` must be sent: the old one is never carried over, because a staff ID belongs to one branch's database and would point at somebody else in the other (`VALIDATION` with `fields.staff_id`; T-ROLE-22). An office-staff login from before D-149 has no record and may keep none while its role and branch stay. When the link changes, the old record's `staff.user_id` is cleared, whatever the old role (D-149). **`new_password` (D-121):** a new starting password for another person, 8 to 72 characters (`VALIDATION` with `fields.new_password` otherwise). One batch stores its hash and `password_set_at`, sets `must_change_password` to 1, `failed_logins` to 0 and `locked_until` to NULL, so it also unlocks, revokes all that person's sessions and writes the audit row `user.password_set` (actor: the Super Admin; the row holds neither the password nor its hash). A request that carries only `new_password` writes that row and no `user.update` row; with other fields as well, their usual row is written beside it in the same batch. For the caller's own account `new_password` answers `VALIDATION` with `fields.new_password` = "Use "Password" in your profile menu for your own account." and changes nothing: one's own password goes through `EP-AUTH-10`. The answer has `password_state` `starting` and `locked` false |
| EP-ADM-07 | `GET /api/admin/overview?month=YYYY-MM` | — | `{ month, branches: [{ branch: BranchRef, month: MonthFigures, now: NowFigures, alerts: Alert[] }], combined: { month: MonthFigures, now: NowFigures }, senders: Sender[], voids: { count, amount_paise } }` | BR-DSH-05. Reads each branch; writes nothing |
| EP-ADM-08 | `GET /api/admin/audit` | `?from=&to=&action=&cursor=` | list of central audit rows | |
| EP-ADM-10 | `GET /api/admin/wa/senders` | — | `{ items: Sender[], gateway: { last_pull_at, version, online: boolean } }` | |
| EP-ADM-11 | `POST /api/admin/wa/senders` | `{ label }` | `Sender` | Status `unlinked` |
| EP-ADM-12 | `GET /api/admin/wa/senders/:id` | — | `Sender` | Polled every 2 s while the link dialog is open |
| EP-ADM-13 | `PATCH /api/admin/wa/senders/:id` | `{ label?, per_hour?, per_day?, adds_per_day?, gap_min_s?, gap_max_s?, send_from_min?, send_to_min?, autopause_failures?, paused? }` | `Sender` | BR-WA-30. `adds_per_day` is 0 to 200; 0 switches direct adding off (BR-WA-52). Setting `paused` false clears `consecutive_failures` |
| EP-ADM-14 | `POST /api/admin/wa/senders/:id/link` | `{ method: "qr" \| "code", phone?: string }` | `Sender` | BR-WA-02, BR-WA-03. Sets `desired` = `link` |
| EP-ADM-15 | `POST /api/admin/wa/senders/:id/logout` | — | `Sender` | BR-WA-06. Sets `desired` = `logout` |
| EP-ADM-16 | `POST /api/admin/wa/pause-all` | `{ paused: boolean }` | `{ items: Sender[] }` | BR-WA-37 |
| EP-ADM-17 | `DELETE /api/admin/wa/senders/:id` | — | 204 | `SENDER_IN_USE` |

```ts
type MonthFigures = { fee_income_paise: number; other_income_paise: number; expenses_paise: number; net_paise: number;
                      previous: { fee_income_paise: number; other_income_paise: number; expenses_paise: number; net_paise: number } }
type NowFigures = { students_active: number; students_learning_licence: number; students_learning: number;
                    students_licence_only: number;   // current students: active and not past (BR-STU-15)
                    outstanding_paise: number; collection_ratio: number;      // 0 to 1
                    classes_this_month: number; salary_pending_paise: number }
```

## 6. Gateway (the gateway service only)

Called only by the gateway service, on a VPS or on Render (D-128). Authenticated by the gateway secret. Not reachable with a user session: a user session on these routes, or the gateway secret on any other route, answers `401 UNAUTHENTICATED`. Semantics: `06`, sections 3 and 4. `EP-GW-03` and `EP-GW-04` keep the gateway's login keys for a host with no lasting disk; a gateway with `STATE_STORE=disk` never calls them. `EP-GW-05` hands over the receipt PDF of one leased message (D-134).

### EP-GW-01 · `POST /api/gateway/pull`
**Body**
```ts
{ version: string, max_jobs: number /* 1 to 10 */,
  senders: { sender_id: number, state: 'idle'|'pairing'|'connected'|'disconnected'|'logged_out',
             ready: boolean,                                       // true when its local queue is empty
             phone?: string, qr?: string, pairing_code?: string, error?: string }[],
  receipts?: { uid: string, branch: string, at: string }[] }      // delivery ticks
```
**200**
```ts
{ server_time: string, poll_after_s: number,                       // 15 normally, 2 while any sender is linking
  senders: { sender_id: number, desired: 'idle'|'link'|'logout', link_method: 'qr'|'code'|null, link_phone: string|null,
             gap_min_s: number, gap_max_s: number,
             jobs: { uid: string, branch: string, lease_token: string, job: 'message'|'add_member'|'check_members',
                     target_type: 'phone'|'group', target: string, body: string, expires_at: string|null,
                     attachment: { url: string, filename: string, mime: 'application/pdf' } | null }[] }[] }   // D-134
```
The response lists every sender in the central database, including ones the gateway did not report. `attachment` is null for every job except a `payment_received` message whose row has `attachment_kind` = `receipt` (`03`, 3.9; `06`, BR-WA-65): `url` is the absolute address of `EP-GW-05` for that row, `filename` is `Receipt-<receipt_no>.pdf` (D-125 rules for the characters), `mime` is `application/pdf`. `body` stays the Malayalam text, which the gateway sends as the caption.

### EP-GW-02 · `POST /api/gateway/ack`
**Body** `{ uid, branch, lease_token, result: "sent" | "failed", wa_message_id?, error_code?: "NOT_ON_WHATSAPP" | "DISCONNECTED" | "TIMEOUT" | "REJECTED" | "EXPIRED" | "UNKNOWN" | "ADD_REFUSED" | "NOT_GROUP_ADMIN", error?, add?: "added" | "already_member", members?: string[] }`
**200** `{ ok: true }`. An ack whose `lease_token` no longer matches is ignored and still answers 200; so is an ack for a row that no longer exists because its student was deleted (D-120). `add`, `ADD_REFUSED` and `NOT_GROUP_ADMIN` belong to an `add_member` job (BR-WA-54); `members`, the 10-digit phone numbers in the group, belongs to a `check_members` job (BR-WA-55), which can also end `NOT_GROUP_ADMIN`.

### EP-GW-03 · `GET /api/gateway/state`
**200** `{ senders: { sender_id: number, rows: { type: string, id: string, value: string }[] }[] }`. Every stored row of every sender in `gateway_auth_state` (`03`, section 2; D-128). A sender with no rows is left out. `value` is ciphertext; the API cannot read it.

### EP-GW-04 · `PUT /api/gateway/state/:sender_id`
**Body** `{ clear?: boolean, set: { type: string, id: string, value: string }[], delete: { type: string, id: string }[] }`. `set` and `delete` hold at most 50 items each; `type` is 1 to 40 characters, `id` 1 to 200 characters, `value` 1 to 500,000 characters of ciphertext. Anything else answers `400 VALIDATION`.
**200** `{ ok: true }`. In one batch: `clear: true` first deletes all rows of the sender, then the rows of `delete` are removed, then the rows of `set` are written (insert, or replace the row with the same `type` and `id`), with `updated_at` = now. An unknown `sender_id` answers `200 { ok: true }` and stores nothing, as `EP-GW-02` does for a missing row. No audit row: it is machine data, like `wa_send_counts`.

### EP-GW-05 · `GET /api/gateway/media/:uid`
**Query** `branch` (the slug, as `EP-GW-02` takes it in its body), `lease_token`. `:uid` is the `uid` of the leased `wa_outbox` row.
**200** the receipt PDF as bytes, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="Receipt-<receipt_no>.pdf"`, `Cache-Control: no-store`. The API finds the row in that branch's outbox and checks that it is `leased` with this `lease_token` and has `attachment_kind` = `receipt`. **Since D-138** it answers with the browser's PDF stored by `EP-PAY-16` at `receipts/<payment uid>.pdf` in that branch's file bucket. When that object is missing and the payment was made less than 20 seconds ago, it looks again about once a second for up to 10 seconds (the upload may still be on its way). When there is still none, or the payment is older, it reads the payment, the student and the branch and draws the D-134 PDF at that moment (one A5 page in English with "Rs." and a built-in Latin font; `02`, section 7), stored nowhere (BR-WA-65).
**Errors** `401 UNAUTHENTICATED` (no gateway secret, or a user session) · `404 NOT_FOUND` (an unknown branch, a missing row, a stale or wrong `lease_token`, a row without an attachment, or a payment that no longer exists) · `500` when the drawing fails. On any answer other than 200 the gateway sends the text alone (BR-WA-65). No audit row: it is machine data, like `EP-GW-03`.

## 7. Settings, dashboard, search (branch)

| ID | Method and path | Roles | Body / query | 200 | Rules |
|---|---|---|---|---|---|
| EP-SET-01 | `GET /api/settings` | SA ST IN | — | `{ profile, class_defaults, licence_classes, fee_reminder, test_reminder, safety_class, welcome, groups, payment_qr, vehicles, paperwork_kinds }` (`vehicles: Vehicle[]`, `paperwork_kinds: PaperworkKind[]`; D-110, D-108); an instructor receives only `profile`, `class_defaults` and `payment_qr`, and, when they may add students, `enrol_options: { licence_class: string, label: string, category: StudentCategory, standard_fee_paise: number }[]`: one row for each active licence class and each type whose switch is on, a type with classes being left out where its fee is 0 (BR-STU-19, D-094). A Vehicle In-charge may not call it: `EP-VEH-01` gives the vehicles | 03 §3.1 |
| EP-SET-02 | `PUT /api/settings/:key` | per key (03 §3.1) | the full value for that key | the saved value | Whole value replaced; audited with before and after. `vehicles` and `paperwork_kinds` are saved by staff and the Super Admin; a `vehicle_no` or a `code` that is in use and is changed or left out is `VALIDATION` (BR-VEH-01, BR-JOB-01). A `licence_classes` item may leave out `retest_fee_paise` and `reissue_fee_paise` (D-150): it then keeps the two prices stored for its code (0 for a new code); EP-SET-01 always answers both (0 when never set). `groups` is `{ name_pattern: string, auto_check: boolean }` and is saved by the Super Admin only (D-129, `03` §3.1); the "Check who joined every day" switch of the web app saves it as it saves every setting, with `auto_check` omitted meaning false, and the audit row `settings.update` holds the old and new value |
| EP-SET-03 | `GET /api/settings/payment-qr` | SA ST IN | — | the picture of `settings.payment_qr`, `Cache-Control: private, max-age=300` | BR-FEE-16 (D-073). `NOT_FOUND` when none is set. Read only from the resolved branch's bucket |
| EP-DASH-01 | `GET /api/dashboard?month=YYYY-MM` | SA ST | — | `{ month: MonthFigures, now: NowFigures, tests: { learners: StudentRow[], driving: StudentRow[] }, activity: AuditEntry[], trend: { month: string, fee_income_paise, expenses_paise }[] /* last 6 months */, expense_breakdown: { category: string, amount_paise }[] }` | BR-DSH-01..03, BR-DSH-08 (D-107). `tests` replaces `tests_soon`: each list holds every active student with that test from today to today + 7, with or without a balance, by date and then by name, and has no longest length |
| EP-DASH-02 | `GET /api/dashboard/instructor` | IN | — | `{ students: number, marked_today: number, marked_this_month: number, almost_done: number, items: StudentLite[], pending: PendingStudentLite[] }` | BR-DSH-04 (D-136). `students`, `almost_done` and `items` cover every current student of the branch (BR-STU-13); `marked_today` and `marked_this_month` count the `class_log` rows of this instructor; `pending` is the students this instructor added that wait for approval, oldest first. The app builds the instructor's two test lists from `learners_test_date`, `learners_passed_on` and `test_date` of `items` (BR-DSH-08) |
| EP-DASH-03 | `GET /api/alerts` | SA ST | — | `{ items: Alert[] }` | BR-DSH-07. The codes, who sees each and what it counts: the alert table of `04` section 9. D-116 added `TEST_FAILED` (`warning`), `TEST_PASSED` (`info`) and `LICENCE_ISSUED_RECENT` (`info`), each with a `count` and a `link`; the shape `Alert` did not change. D-129 widened `GROUP_TO_ADD` (members who have not joined, links sent included; message and link in `04`), added `GROUP_WRONG_GENDER` (`warning`) and a second sentence to `STUDENT_NO_GROUP` when students in it have no gender; the shape `Alert` did not change. D-133 added `COLLECTIONS_TO_APPROVE` (`warning`; staff and Super Admin). D-136 added `STUDENTS_TO_APPROVE` (`warning`; staff and Super Admin; link `/b/{slug}`) and removed `NO_INSTRUCTOR`: 18 codes |
| EP-DASH-04 | `GET /api/search?q=` | SA ST IN | `q` at least 2 characters | `{ items: { id, code, name, whatsapp, category, status, past }[] }` max 8 | Matches name (contains), code, phone digits, application number, licence number. Past students are found too (`past`: BR-STU-15). Instructors: the current students of the branch only (BR-STU-13, D-136): no past or archived student. A student who waits for approval (D-136) is in no search |

## 8. Students (branch)

### EP-STU-01 · `GET /api/students`
**Roles** SA ST IN (an instructor gets `StudentLite[]`, every current student of the branch, BR-STU-13, D-136, and may use only `q`).
**Query** `category` · `status` (`active` default, `archived`, `all`) · `past` (`no` default, `yes`, `all`; BR-STU-15) · `q` (also matches the licence number) · `licence_class` · `gender` (`male`, `female`) · `enrol_from`, `enrol_to` · `licence_from`, `licence_to` (on `licence_issued_on`) · `stage` · `instructor_id` (the instructor recorded on the student, `none` for no instructor; since D-136 only the Past students screen sends it, BR-STU-16) · `payment` (`due`, `paid`, `pending`, `partial`) · `group_id` (`none` for current students in no group, D-113) · `learners` (`passed`, `pending`) · `safety` (`attended`, `pending`) · `test_from`, `test_to` · `wa` (`invalid`, `blocked`) · `sort` (`recent` default, `name`, `test_date`, `balance`, `licence_date`: newest licence first, then by name; the Past students screen uses it).
**200** list of `StudentListRow` for SA and ST (a `StudentRow` with `group: StudentGroup | null`: the chip and the "Wrong group" mark of BR-GRP-17, D-129). An instructor gets `StudentLite[]`, with no group, as before (rule 3 of `AGENTS.md`).

### EP-STU-02 · `POST /api/students` · Idem
**Roles** SA ST.
**Body** `{ category, name, whatsapp, gender, dob, licence_class, enrol_date, discount_paise?, discount_reason?, alt_phone?, address?, licence_app_no?, notes?, initial_payment?: { amount_paise, method, reference? }, confirm? }`. The fee is not sent: the server takes the standard fee of the licence class and type and subtracts the discount (BR-STU-05, D-095). `dob` is required (D-105); `licence_app_no` is not. There is no `instructor_staff_id` since D-136 (an unknown field is `VALIDATION`).
**200** `{ student: Student, payment: Payment | null, message: MessageResult, placement: GroupPlacement | null, unplaced: "no_group" | "no_gender" | null }`. The student is placed in a group in the same batch (BR-GRP-03, D-113): `placement` names the group and the step taken (BR-GRP-04); `unplaced` says why there is none.
**Errors** `VALIDATION` `CONFIRM_REQUIRED` (`DUPLICATE_PHONE`; its item's `data` is `{ students: { code, name, category }[] }`, the active students with the same `whatsapp`, BR-STU-04) `AMOUNT_EXCEEDS_BALANCE`.
**Rules** BR-STU-01..06, BR-FEE-18, BR-GRP-03, BR-GRP-04, BR-WA-40.

### EP-STU-03 · `GET /api/students/:id`
**Roles** SA ST IN (instructor: `StudentLite` of a current student of the branch; a past or archived student `FORBIDDEN`; BR-STU-13, D-136). **200** `{ student }`. For SA and ST `student.group` is `StudentGroup | null`: the group's `id` and `name` with `state` and `wrong_gender` (BR-GRP-17, D-129).

### EP-STU-04 · `PATCH /api/students/:id`
**Roles** SA ST.
**Body** any of `name, whatsapp, alt_phone, gender, dob, address, licence_class, licence_app_no, stage, licence_no, licence_issued_on, notes, wa_blocked, category, learners_passed_on (null to clear), total_fee_paise + fee_change_reason, total_classes and/or ground_total + classes_change_reason (D-147: `total_classes` counts both kinds, `ground_total` the ground part; BR-CLS-06), confirm`. `dob` is never required here, and `dob: null` is refused (`VALIDATION`) once the student has a date of birth (D-105). The learner's test date and the test date are not set here: EP-STU-21 and EP-STU-08.
**200** `{ student, group_mismatch: GroupMismatch | null }` (D-129). `group_mismatch` is not null only when the request changes `gender` of a student who is a member of a group whose gender differs from the new one: `current` is that group and `suggested` the not archived group of the new gender whose period holds the student's `enrol_date`, or null. The edit is saved either way and no group is changed by it; the screen asks "Move to {suggested}?" and on yes calls `EP-GRP-05` for `suggested` (no new endpoint). Every other edit answers `group_mismatch: null`.
**Errors** `FEE_BELOW_PAID` `HAS_CLASSES` `CLASS_COUNT_OUT_OF_RANGE` `STUDENT_ARCHIVED` `CONFIRM_REQUIRED` `APP_NO_REQUIRED` (a `learners_passed_on`, or a `stage` of `learners_passed` or later, for a student whose type has a licence and who has no application number; the number may be sent in the same request).
**Rules** BR-STU-07..09, BR-STU-12, BR-STU-14, BR-STU-20, BR-CLS-06, BR-GRP-17. The discount is not set here: EP-STU-17.

| ID | Method and path | Roles | Body | 200 | Rules |
|---|---|---|---|---|---|
| EP-STU-05 | `POST /api/students/:id/archive` | SA ST | `{ reason }` | `{ student }` | BR-STU-10 |
| EP-STU-06 | `POST /api/students/:id/restore` | SA ST | — | `{ student }` | BR-STU-10 |
| EP-STU-07 | `POST /api/students/learners-passed` · Idem | SA ST | `{ student_ids: number[] (1 to 200), passed_on }` | `{ updated: number, skipped: { student: StudentRef, reason: "already_passed" \| "archived" \| "no_licence" \| "no_app_no" }[] }` | BR-STU-11, BR-STU-20 (D-113: the pass no longer places a student in a group; it had `male_group_id`, `female_group_id`, `placed` and `unplaced` before). A student with no application number is skipped (`no_app_no`, D-105) |
| EP-STU-08 | `POST /api/students/test-date` · Idem | SA ST | `{ student_ids: number[] (1 to 200), test_date: string \| null, confirm? }` | `{ updated: number, skipped: { student: StudentRef, reason: "archived" \| "no_licence" \| "no_app_no" }[] }` | BR-STU-12, BR-STU-20. Setting a date skips a student with no application number (`no_app_no`, D-105); clearing it (`null`) does not need the number |
| EP-STU-09 | `POST /api/students/bulk/validate` | SA ST | `{ category, opening: boolean, rows: ImportRow[] (max 200 per call) }` | `{ rows: { row_no, status: "valid"\|"warning"\|"duplicate"\|"invalid", messages: string[], normalised: ImportRow }[], summary: { valid, warning, duplicate, invalid } }` | BR-IMP-03..05. The time estimate for the welcome messages (BR-IMP-08) comes from EP-WA-12 |
| EP-STU-10 | `POST /api/students/bulk/commit` | SA ST | `{ import_uid, file_name, category, opening, send_welcome, include_duplicates, total_rows, rows: ImportRow[] (max 50 per call) }` | `{ imported: number, skipped: { row_no, reason }[], queued: number }` | BR-IMP-06..09. Safe to repeat for the same `import_uid` and rows |
| EP-STU-14 | `GET /api/students/:id/history` | SA ST | `?cursor=` | list of `AuditEntry` | Rows with this `student_id` |
| EP-STU-15 | `GET /api/students/:id/messages` | SA ST | `?cursor=` | list of `OutboxItem` | |
| EP-STU-16 | `GET /api/students/past/folders` | SA ST | — | `{ items: { instructor: Ref \| null, count: number }[], total: number }` | BR-STU-16. Past students that are not archived, counted by instructor; `instructor: null` is the folder of students without one. The students of a folder come from EP-STU-01 with `past=yes` and `instructor_id` |
| EP-STU-17 | `POST /api/students/:id/discount` · Idem | SA ST | `{ discount_paise: number, reason?: string }` | `{ student: Student }` | BR-FEE-18 (D-095). The whole discount of the student; `reason` (5 to 200 characters) is required when it is above 0. `FEE_BELOW_PAID` `STUDENT_ARCHIVED` `VALIDATION` |
| EP-STU-18 | `POST /api/students/:id/stage` | IN (current students of the branch, BR-STU-13, D-136) | `{ stage, passed_on?, test_date?, licence_no?, licence_issued_on?, confirm? }` | `{ student: StudentLite, past: boolean }` | BR-STU-17 (D-092). `passed_on` is required for `learners_passed`. `past` is true when the student has become a past student and left the instructor's lists. The pass does not touch groups (D-113). `FORBIDDEN` `VALIDATION` `CONFIRM_REQUIRED` (`TEST_BEFORE_30_DAYS`) `APP_NO_REQUIRED` (a stage of `learners_passed` or later, or a `test_date`, for a student with no application number; the body cannot carry the number, because only the office adds it: BR-STU-20, D-105) |
| EP-STU-19 | `POST /api/students/enrol` · Idem | IN | `InstructorEnrolForm` (section 3): `{ category, name, whatsapp, gender, dob, licence_class, enrol_date, alt_phone?, address?, licence_app_no?, notes?, payment?: { amount_paise, method: "cash" \| "upi", reference? } }` | `{ pending_student: PendingStudentLite }` | BR-STU-19 (D-094; D-136: the staff form without the discount, and **the student waits for approval**). One batch writes one `pending_students` row and the audit row `student.request`, and nothing else: no student, no code, no group placement, no message, no collection request (`03` 3.3). `dob` and `enrol_date` follow BR-STU-02. `payment.amount_paise` is 100 up to the standard fee of the licence class and type. There is no `discount_paise`, `instructor_staff_id`, `initial_payment` or `confirm` (`VALIDATION`): the duplicate number is asked when staff approve. `FORBIDDEN` when the instructor's switch for that type is off. `VALIDATION` `AMOUNT_EXCEEDS_BALANCE` (a payment above the standard fee) |
| EP-STU-21 | `POST /api/students/learners-test-date` · Idem | SA ST | `{ student_ids: number[] (1 to 200), learners_test_date: string \| null }` | `{ updated: number, skipped: { student: StudentRef, reason: "archived" \| "no_licence" \| "no_app_no" }[] }` | BR-STU-21, BR-STU-20 (D-106). Sets the learner's test date, or clears it with `null`. Setting it moves `enrolled` to `learners_applied`; clearing it moves `learners_applied` back to `enrolled`. A student with no application number is skipped when a date is set (`no_app_no`); clearing does not need the number. `VALIDATION` for a date before a student's `enrol_date` |
| EP-STU-22 | `DELETE /api/students/:id` | SA ST | `{ reason: string, code: string }` | `204`, no body | BR-STU-22 (D-120). Deletes the student with all their records: active, archived or past. `reason` has 5 to 200 characters after trimming. `code` (1 to 40 characters after trimming) is the student's code as the person typed it; it is compared with the student's code ignoring letter case. Not Idem: a second call answers `NOT_FOUND`. `NOT_FOUND` (also for a student of the other branch) `VALIDATION` (`fields.code` when the code differs; `fields.reason`) `FORBIDDEN` (an instructor, a Vehicle In-charge) `BRANCH_FORBIDDEN` `CASH_NOT_HANDED_OVER` `COLLECTION_PENDING` (D-133). The apps enable the button with `canConfirmStudentDelete(code, typed, reason)` of `packages/shared`, and the server checks both again. The approved `pending_students` row the student came from goes with them (D-136) |
| EP-STU-23 | `GET /api/pending-students` | SA ST | `status` (`pending` \| `approved` \| `rejected` \| `all`, default `pending`), `instructor_staff_id` | list of `PendingStudent` plus `totals: { count }` of the `pending` ones that the `instructor_staff_id` filter keeps (D-139) | BR-STU-23 (D-136). Oldest first for `pending`, newest first otherwise. Not available to an instructor: it sees only its own waiting students, as `pending` of `EP-DASH-02` |
| EP-STU-24 | `POST /api/pending-students/:id/approve` · Idem | SA ST | The whole student form, filled from `form` and corrected by staff: `{ category, name, whatsapp, gender, dob, licence_class, enrol_date, discount_paise?, discount_reason?, alt_phone?, address?, licence_app_no?, notes?, confirm? }` (the body of `EP-STU-02` without `initial_payment`) | `{ student: Student, message: MessageResult, placement: GroupPlacement \| null, unplaced: "no_group" \| "no_gender" \| null, collection: PendingCollection \| null }` | BR-STU-23, BR-STU-01..05, BR-FEE-18, BR-GRP-03, BR-GRP-04, BR-WA-40 (D-136). Every field is checked as for `EP-STU-02`. One batch (`03` 3.3): the code, the student, the group placement, the welcome, the collection request for the money the instructor took (`collection`, `null` when none; it waits for `EP-PAY-14`), the row marked `approved`, the audit row `student.create`. `NOT_FOUND` `WRONG_STATUS` (already decided) `VALIDATION` `CONFIRM_REQUIRED` (`DUPLICATE_PHONE`, as `EP-STU-02`) `AMOUNT_EXCEEDS_BALANCE` (the money taken is more than the fee after the discount) |
| EP-STU-25 | `POST /api/pending-students/:id/reject` · Idem | SA ST | `{ reason: string /* 5 to 200 characters after trimming */ }` | `{ pending_student: PendingStudent }` | BR-STU-23 (D-136). Writes the decision and the audit row `student.reject` only: no student, no code, no message. `NOT_FOUND` `WRONG_STATUS` `VALIDATION` (`fields.reason`) |

```ts
type ImportRow = { row_no: number; name: string; whatsapp: string; gender?: string; alt_phone?: string;
                   licence_class?: string; enrol_date?: string; instructor?: string; total_fee?: string;
                   licence_app_no?: string; address?: string; dob?: string; notes?: string;
                   amount_paid?: string; classes_done?: string; learners_passed_on?: string; test_date?: string }
```
Import values arrive as the text found in the file. Money is typed in rupees there; the server converts to paise.

## 9. Classes (branch)

### EP-CLS-01 · `GET /api/students/:id/classes`
**Roles** SA ST IN (current students of the branch, BR-STU-13, D-136). **200** `{ progress: ClassProgress, items: ClassEntry[] }` newest first.

### EP-CLS-02 · `POST /api/students/:id/classes` · Idem
**Roles** SA ST IN (current students of the branch, D-136; an instructor may use `complete` and `reduce` only).
**Body** `{ action: "complete" | "reduce" | "correct", class_type?: "road" | "ground" /* D-147; default road */, delta?: number /* correct only */, note?: string, class_date?: string, instructor_staff_id?: number /* staff only: the instructor who taught; left out, the row has none (D-136) */, confirm? }`
**200** `{ entry: ClassEntry, progress: ClassProgress, completed_course: boolean }`
**Errors** `NOT_A_LEARNING_STUDENT` `STUDENT_ARCHIVED` `CLASS_COUNT_OUT_OF_RANGE` `CONFIRM_REQUIRED` (`SAME_DAY_CLASS`) `FORBIDDEN` `VALIDATION`.
**Rules** BR-CLS-01..10.

### EP-CLS-03 · `POST /api/students/:id/extra-classes` · Idem
**Roles** SA ST IN (current students of the branch, D-136; an instructor may not send `fee_per_class_paise`). D-073.
**Body** `{ count: number /* 1 to 20 */, class_type?: "road" | "ground" /* D-147; default road */, fee_per_class_paise?: number /* SA ST only; default: the licence class's extra_class_fee_paise */ }`
**200** `{ progress: ClassProgress, added_fee_paise: number, balance_paise: number, message: MessageResult }`; SA and ST also get `total_fee_paise: number`, the student's fee after this change, and an instructor's answer has no total (D-073, D-087).
**Errors** `NOT_A_LEARNING_STUDENT` `STUDENT_ARCHIVED` `CLASS_COUNT_OUT_OF_RANGE` (the new total would pass 100) `FORBIDDEN` (for an instructor: a past or archived student, `fee_per_class_paise` sent, or `can_add_extra_classes` off: BR-STU-18) `VALIDATION`.
**Rules** BR-CLS-11, BR-WA-62.

## 10. Payments and dues (branch)

| ID | Method and path | Roles | Body / query | 200 | Rules |
|---|---|---|---|---|---|
| EP-PAY-01 | `GET /api/payments` | SA ST | `from, to, method, kind, voided (yes\|no\|all, default all), opening (yes\|no, default no), q, student_id, collected_by_staff_id` | list of `Payment` plus `totals: { received_paise, refunded_paise, voided_paise, count }` for the filter | Newest first |
| EP-PAY-02 | `POST /api/students/:id/payments` · Idem | SA ST | `{ amount_paise, method, reference?, note?, paid_on? }` | `{ payment: Payment, money: StudentMoney, message: MessageResult }` | BR-FEE-02..05, BR-WA-41 |
| EP-PAY-03 | `POST /api/students/:id/refunds` · Idem | SA ST | `{ amount_paise, method, reason, reference?, paid_on? }` | same as EP-PAY-02 | BR-FEE-07, BR-WA-43 |
| EP-PAY-04 | `GET /api/payments/:id` | SA ST | — | `{ payment: Payment, money: StudentMoney, branch: { name, address, phone }, student: Pick<Student,'code'\|'name'\|'category'\|'licence_class'\|'whatsapp'> }` | Everything the receipt page needs |
| EP-PAY-05 | `POST /api/payments/:id/void` | SA ST | `{ reason }` | `{ payment: Payment, money: StudentMoney, message: MessageResult \| "original_cancelled" \| "none" }` | BR-FEE-06, BR-WA-42 |
| EP-PAY-06 | `GET /api/dues` | SA ST | `category, group_id, test_within_days, q` | list of `StudentRow & { test_soon: boolean, overdue: boolean, last_reminded_on: string \| null }` plus `totals: { students, outstanding_paise }` | BR-FEE-14 |
| EP-PAY-07 | `POST /api/students/:id/remind` · Idem | SA ST | — | `{ message: MessageResult \| "already_today" }` | BR-FEE-11, BR-FEE-13, BR-WA-45. `NO_BALANCE` |
| EP-PAY-08 | `POST /api/dues/remind` · Idem | SA ST | `{ scope: "all" \| "group" \| "students", group_id?, student_ids?, dry_run: boolean }` | `Queued` (with `queued` = 0 on a dry run and `estimate.count` = what would be queued) | BR-FEE-12, BR-FEE-13, BR-WA-45 |
| EP-PAY-09 | `POST /api/students/:id/collect` · Idem | IN (current students of the branch, of every type, BR-STU-13, D-136) | `{ amount_paise, method: "cash" \| "upi", reference? }` | `{ request: { uid, amount_paise, method, requested_at }, pending_collection_paise: number, balance_paise: number }` | BR-FEE-15 (D-073, D-133). **Sends a request, makes no payment:** no receipt number, no message, `balance_paise` unchanged; `pending_collection_paise` is the total waiting for this student, from any instructor, with this request in it. `AMOUNT_EXCEEDS_BALANCE` when the amount is above the balance minus the other waiting requests; the insert itself checks it again, so two requests sent at the same moment cannot together pass the balance (D-139). `FORBIDDEN` for a past or archived student, or when the instructor's `can_collect_fees` is off (BR-STU-18). Since D-136 a Licence Only student is allowed (no `NOT_A_LEARNING_STUDENT`) |
| EP-PAY-10 | `GET /api/cash-with-instructors` | SA ST | — | `{ items: { instructor: Ref, amount_paise, count, payments: Payment[] }[], total_paise }` | BR-FEE-17. An instructor with nothing pending is left out. Since D-133 it lists only cash collected before D-133: an approval hands its cash over by itself |
| EP-PAY-11 | `POST /api/cash-handovers` · Idem | SA ST | `{ instructor_staff_id, payment_ids: number[] /* 1 to 200 */, received_on?, note? }` | `{ handover: CashHandover }` | BR-FEE-17. `WRONG_STATUS` when a payment is not cash still with that instructor |
| EP-PAY-12 | `GET /api/cash-handovers` | SA ST | `instructor_staff_id, from, to` | list of `CashHandover` | BR-FEE-17. Newest first. Includes the hand-overs made by approvals (D-133) |
| EP-PAY-13 | `GET /api/pending-collections` | SA ST | `status` (`pending` \| `approved` \| `rejected` \| `all`, default `pending`), `instructor_staff_id` | list of `PendingCollection` plus `totals: { count, amount_paise }` of the `pending` ones that the `instructor_staff_id` filter keeps (D-139) | BR-FEE-19 (D-133). Oldest first by `requested_at` for `pending`, newest first otherwise (D-139: a request made by a student's approval carries the instructor's earlier time). Not available to an instructor: it sees only `pending_collection_paise` of the current students (`StudentLite`). It also lists the requests that the approval of a student made (`EP-STU-24`, D-136) |
| EP-PAY-14 | `POST /api/pending-collections/:id/approve` · Idem | SA ST | — | `{ collection: PendingCollection, payment: Payment, money: StudentMoney, handover: CashHandover \| null, message: MessageResult }` | BR-FEE-19, BR-WA-41. One batch (`03`, 3.4). `handover` is set for cash, `null` for UPI. `NOT_FOUND` `WRONG_STATUS` (already decided) `AMOUNT_EXCEEDS_BALANCE` `STUDENT_ARCHIVED` |
| EP-PAY-15 | `POST /api/pending-collections/:id/reject` · Idem | SA ST | `{ reason: string /* 5 to 200 characters after trimming */ }` | `{ collection: PendingCollection }` | BR-FEE-19. Writes no payment, no counter and no message. `NOT_FOUND` `WRONG_STATUS` `VALIDATION` (`fields.reason`) |
| EP-PAY-16 | `POST /api/payments/:id/receipt-pdf` | SA ST | `multipart/form-data`: `file` (the PDF of SCR-RECEIPT, D-125) | `204` | BR-WA-65 (D-138). Called by the screen in the background right after a save that made a payment (`EP-PAY-02`, `EP-PAY-14`, `EP-STU-02` with `initial_payment`). The payment must be of the request's branch (else `NOT_FOUND`), a `payment` and not cancelled (else `WRONG_STATUS`); the file must start with `%PDF-` (else `FILE_TYPE`) and be at most 2 MB (else `FILE_TOO_LARGE`). Stored in the branch's file bucket at `receipts/<payment uid>.pdf` only when no object is there: a second upload answers 204 and changes nothing. No D1 write and no audit row. Not reachable through `EP-FILE-02` |

**Errors** for EP-PAY-02, 03, 05, 09, 14: `STUDENT_ARCHIVED` `AMOUNT_EXCEEDS_BALANCE` `REFUND_EXCEEDS_PAID` `BACKDATE_NOTE_REQUIRED` `ALREADY_VOIDED` `VOID_WOULD_GO_NEGATIVE` `VOID_WOULD_EXCEED_FEE`.

## 11. Groups (branch)

All **Roles** SA ST.

| ID | Method and path | Body / query | 200 | Rules |
|---|---|---|---|---|
| EP-GRP-01 | `GET /api/groups` | `?archived=yes\|no (default no)` | `{ items: Group[], unplaced: number }` | Newest period first |
| EP-GRP-02 | `POST /api/groups/batch` · Idem | `{ start_date, end_date, male_invite_link, female_invite_link }` | `{ groups: Group[2], placed: number }` | BR-GRP-01, BR-GRP-08, BR-WA-53 (D-113). Both links are required and must start with `https://chat.whatsapp.com/` (`VALIDATION`). Both groups are `manual` at once |
| EP-GRP-03 | `GET /api/groups/:id` | — | `{ group: Group, members: GroupMember[] }` | Each member carries `state` and `wrong_gender` (BR-GRP-17, D-129) |
| EP-GRP-04 | `PATCH /api/groups/:id` | `{ name?, start_date?, end_date?, invite_link?, archived? }` | `{ group, brought_in: number }` | BR-GRP-02, BR-GRP-09. The name is never locked (D-113). Setting `invite_link` sets `wa_status` = `manual` and brings in the members who have no link, no add queued and are not added (BR-GRP-04, D-103); `brought_in` is the number of them for whom an add or the link was queued, 0 otherwise (it was `links_queued` before D-103). `GROUP_PERIOD_OVERLAP` |
| EP-GRP-05 | `POST /api/groups/:id/members` · Idem | `{ student_ids: number[] (1 to 200), confirm? }` | `{ added: number, moved: number }` | BR-GRP-04, BR-GRP-05. The new members are To add and are brought into the group by themselves when it has a link (D-103). Errors: `422 GENDER_REQUIRED` when any named student has no gender (the whole request is refused; D-129), `409 CONFIRM_REQUIRED` with `GENDER_MISMATCH` (its `data.students` names them; once confirmed they are kept and show "Wrong group", and the audit row `group.member_add` or `group.member_move` has `after.gender_mismatch`), `409 WRONG_STATUS` for an archived group, `STUDENT_ARCHIVED`, `NOT_FOUND` |
| EP-GRP-06 | `DELETE /api/groups/:id/members/:studentId` | — | 204 | BR-GRP-05 |
| EP-GRP-08 | `POST /api/groups/:id/send-invites` · Idem | `{ student_ids: number[] (1 to 200), dry_run: boolean }` | `Queued` | BR-GRP-06, BR-WA-46 ("Send link", D-096). Only the members named; one who was sent a link today is skipped (`already_today`). `GROUP_NOT_READY` |
| EP-GRP-09 | `POST /api/groups/:id/members/mark-added` | `{ student_ids: number[] (1 to 200), added: boolean }` | `{ group: Group, members: GroupMember[] }` | BR-GRP-11 (D-096). Sets `wa_added_at` to now, or clears it, for those members |
| EP-GRP-10 | `POST /api/groups/:id/wa-add` · Idem | `{ student_ids: number[] (1 to 200) }` | `{ group: Group, members: GroupMember[], queued: number, skipped: { student: StudentRef, reason: "in_group" \| "already_queued" \| "archived" \| "invalid_number" \| "blocked" \| "limit_reached" }[] }` | BR-GRP-13, BR-WA-54 ("Add on WhatsApp", D-103). Queues an `add_member` job for each named member who is not skipped. `VALIDATION` for a student who is not a member. `GROUP_NOT_READY` `WA_NO_SENDER` `WRONG_STATUS` (the sender's `adds_per_day` is 0) |
| EP-GRP-11 | `POST /api/groups/:id/check-members` · Idem | — | `{ group: Group, queued: boolean }` | BR-GRP-14, BR-WA-55 ("Check who joined", D-113). Queues a `check_members` job and answers at once; `queued` is false when one for this hour is already waiting. The screen reloads `EP-GRP-03` until `members_checked_at` changes. `GROUP_NOT_READY` (the group has no link) `WA_NO_SENDER` |
| EP-GRP-12 | `POST /api/groups/:id/place-waiting` · Idem | `{ dry_run: boolean }` | With `dry_run` true: `{ count: number, students: StudentRef[] }`, `count` being every student the call could take and `students` the first 200 of them (oldest `enrol_date` first, then `id`); nothing is changed. With `dry_run` false: `{ placed: number, steps: Record<GroupStep, number>, remaining: number }`: `placed` students (at most 200), how many of them ended in each step of BR-GRP-04 (all six keys, 0 when none), and how many are still waiting | BR-GRP-15, BR-GRP-04 ("Place waiting students", D-129). Takes the current, not archived students in no group whose gender is the group's, whatever their `enrol_date`; never a student with no gender. One batch: the members (`source` `manual`), what BR-GRP-04 queues for each, and the audit row `group.place_waiting`. The group may have any `wa_status`; the step of a group with no link is `waiting_for_group`. `409 WRONG_STATUS` (archived group) `NOT_FOUND` `VALIDATION` |
| EP-GRP-13 | `POST /api/groups/:id/bring-in` · Idem | `{ dry_run: boolean }` | With `dry_run` true: `{ adds: StudentRef[], links: StudentRef[], skipped: BringInSkip[], remaining: number, estimate: Estimate }`: who would be added on WhatsApp, who would be sent the link, who is skipped and why, how many members were not looked at, and the time for `adds` plus `links` messages (BR-WA-38); nothing is changed. With `dry_run` false: `{ adds_queued: number, links_queued: number, skipped: BringInSkip[], remaining: number }` | BR-GRP-16, BR-WA-46, BR-WA-52, BR-WA-54 ("Bring in {n} not joined", D-129). Takes the members whose `state` is `to_add` or `link_sent`, oldest first; at most 200 are queued in one call (a skipped member is not counted); the order of rules per member is in BR-GRP-16. One batch: the `add_member` jobs with `add_queued_at`, the `group_invite` rows with `invite_sent_at`, and the audit row `group.bring_in`; `wa_send_counts.adds` is raised for the adds as BR-WA-52 says. `GROUP_NOT_READY` (not `ready` or `manual`) `WA_NO_SENDER` `409 WRONG_STATUS` (archived group) `NOT_FOUND` `VALIDATION` |

## 12. Road Safety Class (branch)

All **Roles** SA ST.

| ID | Method and path | Body / query | 200 | Rules |
|---|---|---|---|---|
| EP-SAF-01 | `GET /api/safety-classes` | `?status=&from=&to=` | list of `SafetyClass` | Upcoming first, then past newest first |
| EP-SAF-02 | `POST /api/safety-classes` · Idem | `{ name?, class_date, start_time, place?, note?, reminders?: Reminder[], group_ids?: number[], student_ids?: number[], include_attended?: boolean }` | `{ safety_class: SafetyClass, invited: number, left_out: { student: StudentRef, reason: "attended" \| "archived" }[], estimate: Estimate }` | BR-SAF-01..02. The groups in `group_ids` become the class's groups and each is told at once (BR-SAF-10, BR-WA-47, D-143); `estimate.count` is the number of group messages queued now, 0 when none |
| EP-SAF-03 | `GET /api/safety-classes/:id` | — | `{ safety_class: SafetyClass, attendance: Attendance[], reminders_sent: { index: number, queued: number, sent: number, failed: number, expired: number }[] }` | |
| EP-SAF-04 | `PATCH /api/safety-classes/:id` | `{ name?, class_date?, start_time?, place?, note?, reminders?, notify?: boolean }` | `{ safety_class, notified: Queued \| null }` | BR-SAF-06, BR-WA-48. `CLASS_NOT_EDITABLE` when cancelled or done. `notified.queued` counts group messages and `notified.skipped` is always empty (D-143) |
| EP-SAF-05 | `POST /api/safety-classes/:id/cancel` | `{ notify: boolean }` | `{ safety_class, notified: Queued \| null }` | BR-SAF-07, BR-WA-48. `notified` as in `EP-SAF-04` |
| EP-SAF-06 | `POST /api/safety-classes/:id/invitees` · Idem | `{ group_ids?, student_ids?, include_attended? }` | `{ invited: number, left_out: [...] }` | BR-SAF-02. The groups in `group_ids` are added to the class's groups and a group not yet told is told at once (BR-SAF-10, D-143); the audit row is written when a group was linked or a student invited |
| EP-SAF-07 | `DELETE /api/safety-classes/:id/invitees/:studentId` | — | 204 | BR-SAF-09. `INVITEE_MARKED` |
| EP-SAF-08 | `PUT /api/safety-classes/:id/attendance` | `{ marks: { student_id, status: "present" \| "absent" \| "invited" }[] }` | `{ safety_class, attendance: Attendance[] }` | BR-SAF-04. `ATTENDANCE_TOO_EARLY` |
| EP-SAF-09 | `POST /api/safety-classes/:id/copy` · Idem | `{ class_date, start_time }` | `{ safety_class, invited: number }` | BR-SAF-05. The new class takes the source's groups and each is told at once (BR-SAF-10, D-143) |
| EP-SAF-10 | `GET /api/safety-classes/candidates` | `?group_ids=1,2&q=` | `{ items: (StudentRef & { group: Ref \| null, attended_on: string \| null })[] }` | Students who can be invited; attended ones are marked |

## 13. Money (branch)

All **Roles** SA ST.

| ID | Method and path | Body / query | 200 | Rules |
|---|---|---|---|---|
| EP-TXN-01 | `GET /api/transactions` | `type, category_id, from, to, staff_id, vehicle_no, voided (yes\|no\|all, default no), q` | list of `Transaction` plus `totals: { expense_paise, income_paise, count }` | Each item carries `link` (BR-VEH-07, BR-JOB-06). Linked rows are listed and counted like any other |
| EP-TXN-02 | `POST /api/transactions` · Idem | `{ type, category_id, amount_paise, txn_date, method, note?, bill_key?, vehicle_no?, litres_milli?, odometer_km?, station?, confirm? }` | `{ transaction }` | BR-TXN-01..03. `link` is always `null` here: a linked row is never created by this endpoint. `CATEGORY_NOT_ALLOWED` for the `paperwork` category |
| EP-TXN-03 | `PATCH /api/transactions/:id` | any of the EP-TXN-02 fields except `type`; salary rows also `salary_month` | `{ transaction }` | BR-TXN-04. `ALREADY_VOIDED` `CATEGORY_NOT_ALLOWED` `LINKED_ENTRY` (a row with `link`) |
| EP-TXN-04 | `POST /api/transactions/:id/void` | `{ reason }` | `{ transaction }` | BR-TXN-05. `ALREADY_VOIDED` `LINKED_ENTRY` (a row with `link`) |
| EP-TXN-05 | `GET /api/expense-categories` | `?active=` | `{ items: Category[] }` | |
| EP-TXN-06 | `POST /api/expense-categories` | `{ name, type }` | `Category` | BR-TXN-07. `EXISTS` |
| EP-TXN-07 | `PATCH /api/expense-categories/:id` | `{ name?, active?, sort_order? }` | `Category` | BR-TXN-07. System categories: `FORBIDDEN` |
| EP-TXN-08 | `GET /api/vehicles` | — | `{ items: { vehicle_no, last_odometer_km, last_date }[] }` | Distinct petrol vehicles, for the picker of the petrol bill. The vehicles of the vehicle log come from `EP-VEH-01` |

### 13.1 Vehicle log (D-110)

| ID | Method and path | Roles | Body / query | 200 | Rules |
|---|---|---|---|---|---|
| EP-VEH-01 | `GET /api/vehicle-log/vehicles` | SA ST VI | — | `{ items: { vehicle_no, label, fuel: Fuel, last_end_km: number \| null, last_date: string \| null }[] }` | BR-VEH-01, BR-VEH-08. The active vehicles of `settings.vehicles`, in the order of the list. `last_end_km` and `last_date` are the `end_km` and `log_date` of the vehicle's latest entry that is not cancelled, whoever entered it; `null` when it has none |
| EP-VEH-02 | `GET /api/vehicle-log` | SA ST VI | `from, to` (on `log_date`), `vehicle_no`, `driver_staff_id`, `voided (yes\|no\|all, default no)` | list of `VehicleLog`, newest `log_date` first, plus `totals: VehicleLogTotals`, `by_vehicle: ({ vehicle: VehicleRef } & VehicleLogTotals)[] \| null`, `by_driver: ({ driver: Ref } & VehicleLogTotals)[] \| null` | BR-VEH-08. The totals and the two lists are for the whole filter, not for the page, and leave out cancelled entries. For `VI`: only the entries whose driver is the user's own staff row, whatever `driver_staff_id` says, and `by_vehicle` and `by_driver` are `null` |
| EP-VEH-03 | `POST /api/vehicle-log` · Idem | VI | `{ log_date, vehicle_no, start_km, end_km, fuel?: { amount_paise, litres_milli, method, station? }, other_expenses?: { amount_paise, note, method }[] /* 0 to 10 */, note?, confirm? }` | `{ log: VehicleLog }` | BR-VEH-02 to 05. `VALIDATION` (a `log_date` that is not today or yesterday, a vehicle that is not active, `end_km` below `start_km`, fuel without litres, an expense without a note) `VEHICLE_LOG_EXISTS` `CONFIRM_REQUIRED` (`START_KM_MISMATCH`; its item's `data` is `{ last_end_km, last_date }`). Super Admin and Branch Staff get `FORBIDDEN`: only the in-charge enters the log |
| EP-VEH-04 | `POST /api/vehicle-log/:id/void` | SA ST | `{ reason }` | `{ log: VehicleLog }` | BR-VEH-06. Cancels the entry and its linked transactions in one batch. `ALREADY_VOIDED` |

### 13.2 Paperwork jobs (D-108)

All **Roles** SA ST.

| ID | Method and path | Body / query | 200 | Rules |
|---|---|---|---|---|
| EP-JOB-01 | `GET /api/jobs` | `status` (one `JobStatus`), `kind`, `from, to` (on `received_on`), `q` (name contains, phone digits, vehicle number) | list of `Job`, newest `received_on` first, plus `totals: { count, agreed_paise, paid_paise, balance_paise }` for the filter | BR-JOB-08. `agreed_paise` and `balance_paise` leave out cancelled jobs; `paid_paise` counts every job of the filter |
| EP-JOB-02 | `POST /api/jobs` · Idem | `{ customer_name, phone, kind, vehicle_no?, agreed_fee_paise?, received_on?, note?, payment?: { amount_paise, method } }` | `{ job: Job, payments: Transaction[] }` | BR-JOB-02, BR-JOB-03. `agreed_fee_paise` defaults to the kind's `fee_paise`; `received_on` defaults to today. `payment` is the optional first payment, dated `received_on`. `VALIDATION` `AMOUNT_EXCEEDS_BALANCE` |
| EP-JOB-03 | `GET /api/jobs/:id` | — | `{ job: Job, payments: Transaction[] }` | Every payment of the job, cancelled ones included, newest first. Each has `link: { kind: "job", id }` |
| EP-JOB-04 | `PATCH /api/jobs/:id` | any of `customer_name, phone, vehicle_no, kind, agreed_fee_paise, received_on, note, status, cancel_reason` | `{ job: Job }` | BR-JOB-04, BR-JOB-05. `status` `cancelled` needs `cancel_reason` (5 to 200 characters; `VALIDATION` without it). `FEE_BELOW_PAID` `WRONG_STATUS` (a move that BR-JOB-05 does not allow; any change to a cancelled job) |
| EP-JOB-05 | `POST /api/jobs/:id/payments` · Idem | `{ amount_paise, method, txn_date?, note? }` | `{ job: Job, payment: Transaction }` | BR-JOB-03. `txn_date` defaults to today and is not after today. `AMOUNT_EXCEEDS_BALANCE` `WRONG_STATUS` (a cancelled job) |
| EP-JOB-06 | `POST /api/jobs/:id/payments/:txnId/void` | `{ reason }` | `{ job: Job, payment: Transaction }` | BR-JOB-06. Allowed in every status of the job. `ALREADY_VOIDED`; `NOT_FOUND` when the transaction is not a payment of this job |

Each write is one batch with its audit row (BR-GEN-02): `job.create`, `job.update`, `job.status` (a request that changes the status, with any other changed fields in the same row), `job.payment`, `job.payment_void`. No job endpoint queues a message (BR-JOB-07).

## 14. Staff and salary (branch)

All **Roles** SA ST. Instructors may not call any staff endpoint, including `EP-STF-01` (D-064).

| ID | Method and path | Body / query | 200 | Rules |
|---|---|---|---|---|
| EP-STF-01 | `GET /api/staff` | `?active=&instructors=1` | `{ items: Staff[] }` | D-136 removed `students_assigned`: no student is assigned to an instructor |
| EP-STF-02 | `POST /api/staff` | `{ name, phone, designation, is_instructor, monthly_salary_paise, join_date?, address?, notes? }` | `Staff` | BR-STU-03 for the phone. Every new row is stored with `collect_fees` and the three `add_students` types on and `add_extra_classes` off; they count only while the row is an instructor, and `permissions` reads all off for a staff member who is not one (BR-STU-18, D-136, D-139) |
| EP-STF-03 | `GET /api/staff/:id` | — | `{ staff: Staff, login: { email, role, active } \| null }` | `login` is looked up in the central database |
| EP-STF-04 | `PATCH /api/staff/:id` | any EP-STF-02 field, `active`, `permissions` (any of `collect_fees`, `add_extra_classes`, `add_students`) | `Staff` | BR-SAL-06, BR-STU-18. `permissions` may be sent by the Super Admin only: `FORBIDDEN` for Branch Staff (D-093). A change of `is_instructor` never writes a switch: the stored switches stay, so Branch Staff cannot turn back on what the Super Admin switched off (D-139) |
| EP-STF-05 | `GET /api/staff/:id/salary?year=YYYY` | — | `{ staff: Staff, months: SalaryMonth[] }` | BR-SAL-01..03, months from joining to next month within the year |
| EP-STF-06 | `PUT /api/staff/:id/salary/:month` | `{ payable_paise, note }` | `SalaryMonth` | BR-SAL-01. `note` required when payable differs from the monthly salary |
| EP-STF-07 | `POST /api/staff/:id/salary-payments` · Idem | `{ salary_kind, salary_month, amount_paise, method, txn_date, note?, confirm? }` | `{ transaction: Transaction, month: SalaryMonth }` | BR-SAL-02..05 |
| EP-STF-08 | `GET /api/salary?month=YYYY-MM` | — | `{ month, items: { staff: Staff, payable_paise, paid_paise, pending_paise, bonus_paise }[], totals: { payable_paise, paid_paise, pending_paise, bonus_paise } }` | Active staff, plus inactive ones with a payment in that month |

## 15. Reports (branch)

### EP-REP-01 · `GET /api/reports/:kind`
**Roles** SA ST. **Query** `from`, `to` (business dates, both required except where noted), plus per-kind filters. **200** `{ kind, from, to, columns: { key, label, type: "text"|"money"|"number"|"date" }[], rows: object[], totals: object | null }`. The client renders the table, exports CSV and Excel (D-111) and prints.

| `kind` | Rows | Extra filters |
|---|---|---|
| `collections` | Payments and refunds in the period (not opening), with method | `method` |
| `dues` | Active students with a balance (no dates needed) | `group_id`, `category` |
| `income-statement` | One row per month in the period: fee income, other income, expenses, net | — |
| `expenses` | Expense totals by category, with the entries | `category_id` |
| `salary` | Per staff per month: payable, paid, pending, bonus | `staff_id` |
| `petrol` | Per vehicle: entries, litres, amount, distance between first and last odometer reading, cost per km when both are known. The fuel rows of vehicle log entries are petrol rows with a reading, so they are counted here with no change (D-110) | `vehicle_no` |
| `students` | Students enrolled in the period, with category, class, fee, paid, stage | `category` |
| `classes` | Classes marked in the period per instructor, with counts per student; a class with no instructor is counted under "No instructor" (D-139) | `instructor_id` |
| `voids` | Cancelled payments, refunds and cancelled transactions in the period, with who and why | — |
| `messages` | Outbox counts by template and status in the period | — |
| `safety-attendance` | Road Safety Classes in the period with invited, present, absent | — |
| `other-income` | The non-cancelled `income` rows with `txn_date` in the period (BR-TXN-06), newest first, the payments of paperwork jobs included (D-108). Columns: Date (`date`), Category, Note, Method, Amount (`money`), Entered by, Job (the customer's name for a paperwork payment, empty otherwise). `totals`: Amount, with the label "Total" in the Category column. In the seed's December: 5 rows, 2,800 | `category_id` |
| `vehicle-log` | The non-cancelled vehicle log entries with `log_date` in the period, newest first (BR-VEH-08). Columns: Date (`date`), Vehicle (the number), Driver, Start km, End km, Km (`number`), Fuel, Other expenses, Total, Cost per km (`money`), Litres (`number`), Note. `totals`: Km, Fuel, Litres, Other expenses, Total and Cost per km (total ÷ km), the same figures as `totals` of `EP-VEH-02`; Start km and End km empty; the label "Total" in the Vehicle column. In the seed's December: 7 rows, 300 km, total 4,200 | `vehicle_no`, `staff_id` (the driver) |
| `driver-expense` | The same entries added up for each driver and vehicle, one row for each pair, by driver name then vehicle number. Columns: Driver, Vehicle, Entries (`number`), Km (`number`), Fuel (`money`), Litres (`number`), Other expenses (`money`), Total (`money`), Cost per km (`money`). `totals`: every number and money column added up (Cost per km = total ÷ km), the label "Total" in the Driver column. In the seed's December: Ravi with `KL10AB1234` and Suresh with `KL10CD5678`, 7 entries, total 4,200 | `vehicle_no`, `staff_id` (the driver) |
| `paperwork` | The paperwork jobs with `received_on` in the period, every status, newest first. Columns: Received on (`date`), Customer, Phone, Vehicle, Kind (its label), Status, Agreed fee, Paid, Balance (`money`). A cancelled job shows Agreed fee 0 and Balance 0, as `EP-JOB-01` leaves it out of both (BR-JOB-03), so each total is the sum of its column. `totals`: Agreed fee, Paid, Balance, with the label "Total" in the Customer column; the same figures as `totals` of `EP-JOB-01` with no filter. In the seed's December: 6 rows, agreed 4,800, paid 2,800, balance 2,200 | — |

The four kinds added by D-111 have the roles of the table above (SA ST); a Vehicle In-charge and an Instructor receive `403 FORBIDDEN`. They add no endpoint and no query parameter: `category_id`, `vehicle_no` and `staff_id` are parameters that already exist, `staff_id` meaning the driver for `vehicle-log` and `driver-expense`. Cancelled vehicle log entries and cancelled payments are left out of every figure, as in the lists they come from.

**No pagination and no range cap (D-111).** Every kind answers all its rows in one response, so a whole calendar year is one request; the Excel file of a year is made from that one answer.

**Which kind feeds which page (D-111).** The Excel file of a page is made from one answer of `EP-REP-01`, with the filters the page has and the kind supports. "Total expense" is the total row of `expenses` (every expense, salary and vehicle log rows included); "driver expense" is `driver-expense`.

| Page | `kind` | Filters carried to the file |
|---|---|---|
| `SCR-MONEY`, Expenses | `expenses` | `category_id` |
| `SCR-MONEY`, Petrol | `petrol` (per vehicle, as the Petrol report) | `vehicle_no` |
| `SCR-MONEY`, Other income | `other-income` | `category_id` |
| `SCR-MONEY`, Vehicle log | `vehicle-log` | `vehicle_no`, `staff_id` |
| `SCR-MONEY`, Vehicle log, card "Driver expense" | `driver-expense` | `vehicle_no`, `staff_id` |
| `SCR-STAFF` | `salary` | — |
| `SCR-STAFF-DETAIL` | `salary` | `staff_id` of the person |
| `SCR-JOBS` | `paperwork` | — (the file holds every job received in the period) |
| `SCR-REPORTS` | the kind shown | the kind's own filters |

## 16. WhatsApp (branch)

| ID | Method and path | Roles | Body / query | 200 | Rules |
|---|---|---|---|---|---|
| EP-WA-01 | `GET /api/wa/status` | SA ST | — | `{ sender: { label, phone, status, desired /* D-148 */, paused, paused_reason, per_hour, per_day, sent_this_hour, sent_today, adds_per_day, added_today, send_from_min, send_to_min } \| null, gateway_online: boolean, queue: { pending, failed_24h, expired_24h } }` | |
| EP-WA-02 | `GET /api/wa/templates` | SA ST | — | `{ items: { kind, body, enabled, variables: string[], updated_at, updated_by_name }[] }` | BR-WA-20, BR-WA-21. The twelve kinds of `06` section 5.1 (`learners_test_reminder` and `driving_test_reminder` since D-107) |
| EP-WA-03 | `PUT /api/wa/templates/:kind` | SA | `{ body, enabled }` | the template | BR-WA-24, BR-WA-26. `TEMPLATE_UNKNOWN_VARIABLE` |
| EP-WA-04 | `POST /api/wa/templates/:kind/preview` | SA ST | `{ body?: string, student_id?: number }` | `{ text: string }` | BR-WA-25. Sample values when no student is given |
| EP-WA-06 | `GET /api/wa/outbox` | SA ST | `status, template_kind, student_id, related_type, related_id, from, to, q` | list of `OutboxItem` | Newest first. `related_type` with `related_id` lists the messages of one payment, group or Road Safety Class |
| EP-WA-07 | `POST /api/wa/outbox/:id/retry` | SA ST | — | `OutboxItem` | BR-WA-15. Only `failed` or `expired`; otherwise `WRONG_STATUS` |
| EP-WA-08 | `POST /api/wa/outbox/:id/cancel` | SA ST | — | `OutboxItem` | Only `pending`; otherwise `WRONG_STATUS` |
| EP-WA-09 | `POST /api/wa/outbox/:id/mark-sent` | SA ST | — | `OutboxItem` | BR-WA-18. Sets `sent_manual`. Allowed from `pending`, `failed` and `expired`; otherwise `WRONG_STATUS` |
| EP-WA-10 | `POST /api/wa/announce` · Idem | SA ST | `{ body, scope: "students" \| "group" \| "all_active", student_ids?, group_id?, to_group_chat?: boolean, dry_run: boolean }` | `Queued` | BR-WA-49 |
| EP-WA-11 | `POST /api/wa/send-template` · Idem | SA ST | `{ kind: "welcome" \| "group_invite", student_ids?: number[], group_id?: number, dry_run: boolean }` | `Queued` | BR-WA-40, BR-WA-46. One per student per day |
| EP-WA-12 | `GET /api/wa/estimate?count=` | SA ST | `count` 1 to 5000 | `Estimate` | BR-WA-38. How long that many new messages would take for this branch's sender now. `WA_NO_SENDER` |
| EP-WA-13 | `POST /api/wa/link` | SA ST | `{ method: "qr" \| "code", phone?: string }` | `LinkState` | BR-WA-07 (D-097). Starts linking the sender this branch uses, and creates one for the branch when it has none. `phone` (digits with country code) is required for `code`. `WRONG_STATUS` while the sender is `connected` or `disconnected` |
| EP-WA-14 | `GET /api/wa/link` | SA ST | — | `LinkState` | Polled every 2 s while the link dialog is open (D-097) |
| EP-WA-15 | `POST /api/wa/pause` | SA ST | `{ paused: boolean }` | the body of EP-WA-01 | BR-WA-07, BR-WA-36 (D-148). Pauses or resumes the sender this branch uses, as `EP-ADM-13` with only `paused` (resuming also sets `consecutive_failures` to 0); audit `sender.pause`. `WA_NO_SENDER` when the branch has none; `FORBIDDEN` for staff when another active branch uses the same sender |
| EP-WA-16 | `POST /api/wa/logout` | SA ST | — | the body of EP-WA-01 | BR-WA-06, BR-WA-07 (D-148). Sets `desired` = `logout` on the sender this branch uses, as `EP-ADM-15`; audit `sender.logout`. The same errors as EP-WA-15 |

(`EP-WA-05` is not used. Copying templates between branches is done by the browser with EP-WA-02 and EP-WA-03.)

## 17. Files and audit (branch)

| ID | Method and path | Roles | Body / query | 200 | Notes |
|---|---|---|---|---|---|
| EP-FILE-01 | `POST /api/files` | SA ST | `multipart/form-data`: `file`, `purpose` (`bill` \| `payment_qr`) | `{ key, mime, size_bytes }` | Max 5 MB, which is exactly 5 × 1024 × 1024 = 5,242,880 bytes (shown on the screens as "5 MB"; D-086). Types: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`; `payment_qr` takes pictures only (BR-FEE-16). Key: `<purpose>/<yyyy>/<mm>/<uuid>.<ext>` in the branch bucket. Not Idem (D-086): a repeat may store a second file that no row uses. `FILE_TOO_LARGE` `FILE_TYPE` |
| EP-FILE-02 | `GET /api/files/*key` | SA ST | — | the file, `Cache-Control: private, max-age=300` | Served only from the resolved branch's bucket. `NOT_FOUND` |
| EP-AUD-01 | `GET /api/audit` | SA | `from, to, action, entity, actor_id, q` | list of `AuditEntry` | The branch's full audit log |

## 18. Endpoint count and checks

- 13 sign-in and public (EP-AUTH-07 to 13: 07 to 11 since D-115, 12 and 13 since D-131), 2 push token (EP-PUSH-01 and 02, D-119), 16 central admin, 5 gateway (EP-GW-03 and 04 since D-128, EP-GW-05 since D-134), 7 settings and dashboard, 21 students (EP-STU-01 to 10, 14 to 19, 21 to 25; EP-STU-23 to 25 since D-136), 3 classes, 16 payments (EP-PAY-13 to 15 since D-133, EP-PAY-16 since D-138), 12 groups (EP-GRP-01 to 06 and 08 to 13; EP-GRP-07 is removed), 10 Road Safety, 8 money, 4 vehicle log, 6 paperwork jobs, 8 staff, 1 reports (15 kinds since D-111, which added no endpoint), 15 WhatsApp (EP-WA-15 and 16 since D-148), 3 files and audit: **150 endpoints** (148 before D-148 added EP-WA-15 and 16; 147 before D-138 added EP-PAY-16; 144 before D-136 added EP-STU-23 to 25; 140 before D-133 added EP-PAY-13 to 15 and D-134 added EP-GW-05; 138 before D-131 added EP-AUTH-12 and 13; 136 before D-129 added EP-GRP-12 and 13; 134 before D-128 added EP-GW-03 and 04; D-121 added none: a field each on EP-ADM-05 and EP-ADM-06, two on `User` and one on the answer of EP-AUTH-04, and no error code; 133 before D-120 added EP-STU-22; 131 before D-119 added EP-PUSH-01 and 02; D-117 and D-118 added none; D-116 added none: the next-step buttons, Undo and "Go back one step" use EP-STU-04, 07, 08, 18 and 21 as they are; 126 before D-115 added EP-AUTH-07 to 11; 127 before D-113 removed EP-STU-20 and EP-GRP-07 and added EP-GRP-11; 104 before D-073 added EP-SET-03, EP-CLS-03 and EP-PAY-09 to 12; 110 before D-091 to D-097 added EP-STU-16 to 19, EP-GRP-09, EP-WA-13 and EP-WA-14; 117 before D-101 removed EP-STU-11 to 13, the student documents, whose IDs are not used again; 114 before D-103 added EP-STU-20 and EP-GRP-10; 116 before D-106 added EP-STU-21; 117 before D-110 and D-108 added EP-VEH-01 to 04 and EP-JOB-01 to 06).
- Every branch endpoint has an isolation test (`T-ISO`) and a role test (`T-ROLE`) generated from `permissions.ts` (`13`). The role test runs with all four roles; `T-ROLE-18` proves that a Vehicle In-charge reaches exactly nine endpoints (D-109, D-115, D-119).
- Adding or changing an endpoint follows the `add-endpoint` skill: schema in `packages/shared`, this file, `permissions.ts`, route, tests.
