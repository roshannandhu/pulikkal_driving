# 12 · Security and permissions

## 1. Principles

1. **Two branches, never mixed.** One resolver chooses the branch database from the server-side session (`02`, section 4). No other code can name a branch database or bucket.
2. **The server decides.** Hiding a button is a convenience. Every endpoint checks the role and the record's reach again.
3. **Least data.** An instructor's responses contain no notes or messages, and no money data except, for their own students, the balance and the fee of one extra class, and the receipt of a fee they record themselves (D-073). An instructor who may add students also receives the standard fee of each licence class and allowed type (D-094). An instructor never receives a discount, a past student or a licence number. A Vehicle In-charge's responses hold the branch's vehicles and that user's own vehicle log entries, and nothing about students, fees, messages or other staff (D-109).
4. **Nothing disappears.** Money rows, class rows, vehicle log rows and audit rows cannot be edited or deleted, by constraint.
5. **Only listed people get in, and no password is kept.** Accounts are created only by the Super Admin, with a Gmail address; nobody registers themselves. A person signs in with Google, or with a Gmail address or user ID and a password they set themselves (D-115). Only a salted hash of a password is stored, never the password; a failed password sign-in never says whether the account exists.
6. **Secrets stay server-side.** No key or token is ever in the web bundle, the `.exe` or the Android app other than the user's own session.

## 2. Roles and what they can do

Per-endpoint roles are in `05` (the source for `permissions.ts`). This table is the same information grouped for people.

| Capability | Super Admin | Branch Staff | Instructor | Vehicle In-charge |
|---|---|---|---|---|
| Sign in on own branch page | yes | yes | yes | yes |
| Sign in with a password; set and change own password and own user ID (`EP-AUTH-07`, `EP-AUTH-10`, `EP-AUTH-11`; D-115) | yes | yes | yes | yes |
| Ask for a reset link and set a new password with it (`EP-AUTH-08`, `EP-AUTH-09`) | yes, without signing in | yes, without signing in | yes, without signing in | yes, without signing in |
| Set or see another person's password or user ID | no | no | no | no |
| Sign in on `/admin/login`; switch branch | yes | no | no | no |
| See both branches' overview | yes | no | no | no |
| Manage users, branches | yes | no | no | no |
| Link WhatsApp numbers, set limits (the direct adds to groups in a day included, BR-WA-52), pause all, log a number out, choose a branch's number | yes | no | no | no |
| Link or link again the branch's own number, read its link state (BR-WA-07, D-097) | yes | yes, own branch, while the number is not working | no | no |
| Switch an instructor's permissions on or off (BR-STU-18, D-093) | yes | read only | no | no |
| Edit WhatsApp templates and automation settings (`fee_reminder`, `test_reminder`, `safety_class`, `welcome`, `groups`) | yes | read and preview | no | no |
| Edit branch settings (`profile`, `class_defaults`, `licence_classes`, `payment_qr`, `vehicles`, `paperwork_kinds`) | yes | yes | no | no: reads no setting; the vehicles come from `EP-VEH-01` |
| See the branch's UPI QR picture (BR-FEE-16) | yes | yes | yes | no |
| Students: list, add, edit, archive, import | yes | yes | own students, read only, limited fields | no |
| Add a student (BR-STU-19, D-094) | through the student form | through the student form | for each type the Super Admin has switched on for them; the standard fee, no discount | no |
| Give or change a discount (BR-FEE-18, D-095) | yes | yes | no | no |
| Past students: list, search, folders (BR-STU-15, BR-STU-16) | yes | yes | no | no |
| Set a student's stage (BR-STU-17, D-092) | yes | yes | own students, a type with a licence | no |
| Mark learner's test passed, set the learner's test date (BR-STU-21) and the test date | yes | yes | no | no |
| Type a student's application number (BR-STU-20, D-105) | yes | yes | no: a change that needs it is refused with `APP_NO_REQUIRED` | no |
| A student placed in a group at enrolment (BR-GRP-03, D-113) | automatic, nothing asked | automatic, nothing asked | automatic, sees only the sentence of the result | no |
| Classes: +1 and −1 | yes | yes | own students | no |
| Classes: correction, change total classes | yes | yes | no | no |
| Classes: add extra classes with their fee (BR-CLS-11) | yes, any fee per class | yes, any fee per class | own students, at the licence class's fee, while `can_add_extra_classes` is on | no |
| Payments: record, cancel, refund, receipts, dues, reminders | yes | yes | no | no |
| Payments: record a fee taken in cash or UPI (BR-FEE-15, `EP-PAY-09`) | through the payment form | through the payment form | own students, today, up to the balance, while `can_collect_fees` is on (a payment with a student the instructor adds, BR-STU-19, is always allowed) | no |
| Cash with instructors: see it, mark it received (BR-FEE-17) | yes | yes | no | no |
| Groups: members, contacts file, mark as added, check who joined, send link, add on WhatsApp (BR-GRP-13, BR-GRP-14) | yes | yes | no | no |
| Road Safety Class and attendance | yes | yes | no | no |
| Expenses, petrol, other income, categories | yes | yes | no | no |
| Vehicle log: add the day's entry for a vehicle (BR-VEH-02, `EP-VEH-03`) | no | no | no | yes: today or yesterday, one for a vehicle and day |
| Vehicle log: read entries and totals (BR-VEH-08) | yes, with the lists by vehicle and by driver | yes, with the lists by vehicle and by driver | no | own entries and their totals only |
| Vehicle log: cancel an entry with a reason (BR-VEH-06) | yes | yes | no | no |
| Paperwork jobs: list, add, edit, status, payments, cancel a payment (BR-JOB-01 to 08) | yes | yes | no | no |
| Staff list, salary | yes | yes | no | no |
| Dashboard, reports | yes | yes (own branch) | own small dashboard, with the test lists of own students and no money (BR-DSH-08) | no: the vehicle log is the only screen |
| WhatsApp: status, message log, retry, announce, resend | yes | yes | no | no |
| Branch audit log (full) | yes | no | no | no |
| Record history on a student's profile | yes | yes | no | no |

"Own students" means `students.instructor_staff_id` equals the `staff_id` on the instructor's user. A request for any other student answers `403 FORBIDDEN`.

**Vehicle In-charge (D-109).** A user of this role belongs to one branch and is linked to an active staff row of that branch (`users.staff_id`), as an instructor is; the staff row need not be an instructor. Only the Super Admin creates one. The role may call seven endpoints: `EP-AUTH-03`, `EP-AUTH-04`, `EP-VEH-01`, `EP-VEH-02` and `EP-VEH-03`, and `EP-AUTH-10` and `EP-AUTH-11` for the person's own password and user ID (D-115). Every other endpoint that needs a session answers `403 FORBIDDEN`, so the role has no student list, no fee, no search, no alerts, no settings and no other money screen. "Own entries" means `vehicle_logs.driver_staff_id` equals the `staff_id` on the user.

**No check by exclusion.** With four roles, code never takes "not an instructor" (or "not a Super Admin") to mean Branch Staff. A check on the server, in the web app or in the Android app names the roles it allows, so that a role added later gets nothing by default (D-109).

## 3. Field-level rules

| Rule | Detail |
|---|---|
| Instructor student shape | `StudentLite` only (`05`, section 3; BR-STU-13), whose only money fields are `balance_paise` and `extra_class_fee_paise` (D-073). Built by a separate mapper function, never by deleting fields from the full shape |
| Instructor class history | Own students' `ClassEntry` rows, all fields |
| Vehicle In-charge shapes | `VehicleLog` rows of their own entries with `VehicleLogTotals`, and the vehicle list of `EP-VEH-01` (`05`, section 3). `by_vehicle` and `by_driver` are `null`. No `Transaction`, `Student` or `Staff` shape is ever returned to this role |
| Staff salary | Visible to Branch Staff of that branch. Instructors never see salary, including their own |
| Central data in branch screens | A branch user sees names of users only where the branch row stored them (`created_by_name`). `EP-STF-03` shows a staff member's login email to staff |
| Other branch | Nothing. Not names, not counts |

## 4. Sign-in and session controls

| Control | Value |
|---|---|
| Identity | Google ID token verified in the Worker: signature (Google JWKS, cached 1 hour), `iss`, `aud` = web client ID, `exp`, `email_verified` = true |
| Allow list | `users.email` exact match (lower case) and `active` = 1 |
| Password sign-in (D-115) | `EP-AUTH-07`: `login` is matched to `users.email` when it holds an `@`, else to `users.username`; then the password is checked; then `active` and the login page rule, as for Google |
| Password | 8 to 72 characters. Stored as PBKDF2-SHA-256 through Web Crypto, 100,000 iterations (the Workers limit), 16-byte random salt, as `pbkdf2$100000${salt_b64}${hash_b64}` in `users.password_hash`. Compared in constant time. Never logged, never in a response, never in an audit row |
| Same answer | An unknown login, an account with no password and a wrong password all answer `BAD_CREDENTIALS`. `EP-AUTH-08` always answers `{ ok: true }`. Neither tells whether an account exists |
| Lockout | 5 wrong passwords in a row lock password sign-in for that account for 15 minutes (`ACCOUNT_LOCKED`; `users.failed_logins`, `users.locked_until`). Google sign-in is not locked. A right password or a reset sets the count to 0 |
| Reset token | 32 random bytes; only its SHA-256 hash is stored (`password_resets`); single use; 30 minutes; emailed only to the account's own Gmail; at most 3 emails in an hour for one account |
| User ID | Optional, unique, lower case, 4 to 20 characters of `a-z 0-9 . _`, so it can never look like an email. Set, changed or removed only by the person |
| Login page rule | `02`, section 6.2. Wrong page gives no session |
| Session token | 32 random bytes; SHA-256 hash stored; plain value only in the cookie or the Android secure store |
| Cookie | `sid`; `HttpOnly; Secure; SameSite=Lax; Path=/`; no `Domain` attribute |
| Lifetime | Web and `.exe` 7 days idle, Android 30 days idle |
| Immediate cut-off | Deactivation, role change or branch change revokes every session of that user. A password reset revokes every session of that user; a password change revokes every other session of that user (D-115) |
| Sign-in rate | A Cloudflare rate-limiting rule on `/api/auth/*` (about 10 requests a minute per IP) where the plan and domain allow one (`15`, section 4; V-12). It slows password guessing from one address; the lockout above stops guessing against one account from many addresses (D-115) |
| Desktop hand-off | Code 32 random bytes, hash stored, 120 seconds, single use, bound to the shell's `state`; redirect only to `http://127.0.0.1:<1024–65535>` |
| Last Super Admin | Cannot be switched off or demoted (`EP-ADM-06`) |

## 5. Threats and controls

| # | Threat | Control | Test |
|---|---|---|---|
| S1 | Branch user reads or changes the other branch | Resolver from session; `X-Branch` mismatch → 403 and central audit row; lint rule on bindings | `T-ISO-*` for every branch endpoint |
| S2 | Instructor calls money or other students' endpoints directly | `permissions.ts` check in `role.ts`; reach check in services. The only money endpoints an instructor may call are `EP-PAY-09` and `EP-CLS-03`, for own students, within BR-FEE-15 and BR-CLS-11 | `T-ROLE-*` |
| S3 | Stolen session cookie | `HttpOnly`, `Secure`, short idle life, revoke on deactivation, logout everywhere by switching the user off and on | `T-AUTH-*` |
| S4 | Cross-site request forgery | `SameSite=Lax` plus `Origin` and `X-Requested-With` checks on every non-GET cookie request | `T-AUTH-07` |
| S5 | Script injection | React escapes output; no `dangerouslySetInnerHTML`; template bodies and notes are plain text; strict Content-Security-Policy | `T-SEC-01` |
| S6 | Guessing record IDs | IDs are scoped to the branch database; instructor reach check | `T-ROLE-*` |
| S7 | Staff take cash and cancel the payment, or record a false refund | Student is told on WhatsApp (BR-WA-42, 43); cancellations report; audit log; rows immutable | `T-FEE-*` |
| S8 | Staff quietly change a fee, a class total or an expense | Reason required and audited with before and after | `T-STU-*`, `T-TXN-*` |
| S9 | Gateway secret leaks | It can only pull and ack; it cannot read students or money. Rotate by changing the Worker secret and the VPS variable | `T-GW-*` |
| S10 | WhatsApp session files stolen from the VPS | Dedicated user, directory mode 700, key-only SSH, firewall with no inbound ports except SSH, unlink from the phone if suspected | Runbook `15` |
| S11 | Malicious upload | Type and size checked from the bytes, random key, private bucket, served with `Content-Disposition` and `X-Content-Type-Options: nosniff` | `T-FILE-*` |
| S12 | Message sent twice or to the wrong student | Unique `dedupe_key`; lease token; gateway journal; target taken from the student row at queue time | `T-WA-*` |
| S13 | Runaway sending gets the number banned | Safety limits, automatic pause, pause-all switch | `T-WA-LIM-*` |
| S19 | Adding people to WhatsApp groups gets the number banned (D-103) | One student for each `add_member` job and only a member of that group; the limit `adds_per_day` for each number, with 0 as the switch; the hours, gap and caps of the outbox; an add that WhatsApp refused is never tried again by itself; proved on the spare number before any number of the school (V-22) | `T-GRP-24` to `T-GRP-30`, `T-WA-DEV-17`, `T-WA-DEV-18` |
| S14 | Open redirect through the desktop hand-off | Redirect host fixed to `127.0.0.1`, port numeric and ranged | `T-AUTH-09` |
| S15 | Data loss | Time Travel 7 days, weekly export 12 weeks, restore drill | `T-OPS-*` |
| S16 | Unknown field or type slips into the database | Strict Zod schemas on every route; database `CHECK` constraints | `T-VAL-*` |
| S18 | An instructor adds students, takes fees or adds classes without being allowed, or adds a student at a lower fee (D-093, D-094) | Five switches on the staff record, off at first and changed only by the Super Admin (audited); the API checks the switch on every call and answers `FORBIDDEN`; the fee of an instructor's student is always the standard fee and a discount is refused for an instructor; the office sees who added each student | `T-ROLE-14` to `T-ROLE-17` |
| S20 | A Vehicle In-charge reaches students, fees or any other screen, or code written for three roles treats the new role as staff (D-109) | `permissions.ts` lists the role on seven endpoints only (the vehicle log, sign-out, `/api/me`, and its own password and user ID, D-115); `users.role` and `audit_log.actor_role` name it; every role check names the roles it allows; the web and Android apps send the role to its one screen | `T-ROLE-18` to `T-ROLE-21`, `T-ISO-11`, `T-E2E-22` |
| S21 | The in-charge enters false kilometres or expenses, or changes an entry afterwards (D-110) | An entry is permanent, by trigger; one entry for a vehicle and day; only today or yesterday; the start km is checked against the last end km; the in-charge cannot cancel; staff and the owner see every entry by driver and by vehicle and cancel with a reason, which cancels its money rows in the same batch; audit rows | `T-VEH-02` to `T-VEH-06` |
| S22 | Staff change or cancel a payment of a paperwork job, or a money row of a vehicle log entry, from the Money page, so the job or the log no longer matches the money (D-108, D-110) | Linked rows are refused by `EP-TXN-03` and `EP-TXN-04` (`LINKED_ENTRY`) and guarded by a trigger; a job's payment is cancelled only through the job, with a reason and an audit row; a payment cannot pass the balance and the fee cannot go below what is paid | `T-TXN-09`, `T-TXN-10`, `T-JOB-03` to `T-JOB-06` |
| S23 | Someone guesses a password (D-115) | 8 characters at least; a slow salted hash; lockout of the account after 5 wrong passwords for 15 minutes; the IP rate limit on `/api/auth/*`; `auth.login_refused` rows; Google sign-in stays open so a locked person can still work | `T-AUTH-16`, `T-AUTH-18`, `T-AUTH-26` |
| S24 | Someone learns which Gmail addresses or user IDs have an account (D-115) | `BAD_CREDENTIALS` for an unknown login, no password and a wrong password alike; `EP-AUTH-08` always answers `{ ok: true }`; a wrong password on a switched-off account answers `BAD_CREDENTIALS`, not `USER_INACTIVE`. `EP-AUTH-11` tells a signed-in user that a user ID is taken, which is accepted | `T-AUTH-16`, `T-AUTH-17`, `T-AUTH-20` |
| S25 | A reset link is stolen, guessed, used twice or used late; or reset emails are used to flood a person (D-115) | 32 random bytes; only the hash stored; single use; 30 minutes; sent only to the account's own Gmail; at most 3 an hour for one account; a reset and a change of password revoke the sessions of section 4; no session is created by a reset | `T-AUTH-20` to `T-AUTH-23` |
| S17 | An instructor keeps cash taken from a student, records a wrong amount, or adds classes the student did not ask for (D-073) | The student gets a WhatsApp receipt for every collection (BR-WA-41) and a message for every extra class (BR-WA-62); cash stays listed under the instructor until the office marks it received (BR-FEE-17); amount up to the balance, today only, cash or UPI only; the fee per extra class comes from settings; audit rows; the office cancels a wrong entry | `T-FEE-22` to `T-FEE-26`, `T-CLS-14` |

## 6. Audit log

Every write in a branch adds one `audit_log` row in the same batch (BR-GEN-02). `summary` is one plain sentence, for example "Recorded payment ₹3,000 (PLK-R-000123) for Rahul Kumar". A `student.stage` row names the new stage by its label from `STAGE_LABELS` of `packages/shared`, never by the stored value: "Arun set the stage of Rahul Kumar (PLK-00042) to Learner's passed" (D-116). An Undo and a "Go back one step" are ordinary stage changes and write the same kind of row.

### 6.1 Actions (branch database)

| Area | Actions |
|---|---|
| Students | `student.create` `student.update` `student.fee_change` `student.classes_total_change` `student.extra_classes` `student.category_change` `student.stage` `student.discount` `student.archive` `student.restore` `student.learners_passed` `student.learners_test_date` `student.test_date` `student.wa_blocked` |
| Classes | `class.complete` `class.reduce` `class.correct` `class.course_completed` |
| Fees | `payment.create` `payment.collect` `payment.void` `refund.create` `cash.handover` |
| Groups | `group.batch_create` `group.update` `group.member_add` `group.member_move` `group.member_remove` `group.wa_ready` `group.wa_failed` `group.invites_sent` |
| Road Safety | `safety.create` `safety.update` `safety.cancel` `safety.copy` `safety.invitees_add` `safety.invitee_remove` `safety.attendance` |
| Money | `transaction.create` `transaction.update` `transaction.void` `category.create` `category.update` |
| Vehicle log | `vehicle_log.create` `vehicle_log.void` |
| Paperwork jobs | `job.create` `job.update` `job.status` `job.payment` `job.payment_void` |
| Staff | `staff.create` `staff.update` `staff.permissions` `salary.payable_set` `salary.payment` |
| Settings | `settings.update` `template.update` |
| WhatsApp | `wa.remind` `wa.remind_bulk` `wa.announce` `wa.send_template` `wa.retry` `wa.cancel` `wa.mark_sent` `wa.number_invalid` |
| Groups | `group.members_marked` `group.members_add_queued` `group.members_checked` |
| Other | `import.commit` `reconcile.mismatch` |

### 6.2 Actions (central `admin_audit_log`)

`auth.login` `auth.login_refused` `auth.password_login` `auth.password_set` `auth.password_reset_requested` `auth.username_set` `branch.forbidden_attempt` `user.create` `user.update` `user.deactivate` `branch.create` `branch.update` `sender.create` `sender.update` `sender.link` `sender.logout` `sender.pause` `sender.pause_all` `sender.delete`

### 6.3 Visible activity (dashboard "Recent activity", BR-DSH-03)

`student.create` `student.archive` `student.learners_passed` `student.stage` `student.discount` `student.extra_classes` `class.complete` `class.course_completed` `payment.create` `payment.collect` `payment.void` `refund.create` `cash.handover` `transaction.create` `salary.payment` `group.batch_create` `safety.create` `import.commit`

### 6.4 What is stored

- `before_json` and `after_json` hold only the fields that changed.
- Message bodies are not copied into the audit log (they are in `wa_outbox`).
- Audit rows cannot be changed or deleted (trigger in `03`, section 3.10).
- No password, password hash or reset token is ever written to an audit row or a log (D-115). `auth.password_set` is written for a first password, a change and a reset; `auth.username_set` for a user ID set, changed or removed.

## 7. Input validation

| Rule | Detail |
|---|---|
| One schema per request | Zod, in `packages/shared/src/schemas`, strict mode. Used by the API to validate and by the forms to show errors |
| Text | Trimmed. Names up to 80 characters, notes up to 500, reasons 5 to 200, addresses up to 200 |
| Email | Trimmed, lower-cased on creation, 3 to 200 characters matching `/^[^\s@]+@[^\s@]+$/` (allows single-label local test addresses such as `owner@test` from `13` §2; D-062) |
| User ID and password (D-115) | User ID: trimmed, lower-cased, `/^[a-z0-9._]{4,20}$/`. New password: 8 to 72 characters, not trimmed. `login` on sign-in: trimmed, lower-cased, 1 to 254 characters |
| Labels | Sender label, category name, licence class label, vehicle label and paperwork kind label 2 to 40 characters; Road Safety Class name 2 to 60; place up to 120; payment reference up to 60 |
| Settings | Ranges in `03`, section 3.1 |
| Numbers | Integers only for money, counts and IDs. Upper bounds on every amount (100,000,000 paise) |
| Dates | Must parse as real calendar dates; range rules from `04` |
| Lists | Maximum sizes stated in `05` (200 IDs, 50 or 200 import rows) |
| SQL | Parameters only. No string-built SQL anywhere |

## 8. Files

| Rule | Value |
|---|---|
| Who uploads | Staff and Super Admin |
| Size | Up to 5 MB (5,242,880 bytes, the limit of `EP-FILE-01` in `05` section 17) after the client compresses images to at most 1600 px on the long side, JPEG quality 80 |
| Types | JPEG, PNG, WebP, PDF, checked from the first bytes, not the name |
| Storage key | `<purpose>/<yyyy>/<mm>/<uuid>.<ext>` in the branch's own bucket |
| Download | Only through `EP-FILE-02`, and the branch's UPI QR picture through `EP-SET-03` (D-073); both read only the resolved branch's bucket. No public links |

## 9. Secrets and configuration

| Name | Where | Notes |
|---|---|---|
| `GATEWAY_SECRET` | Worker secret and VPS environment | 32 random bytes. Rotate together |
| `GOOGLE_WEB_CLIENT_ID` | Worker variable, web build variable, Android config | Not secret, but must match everywhere |
| `RESEND_API_KEY` | Worker secret (`wrangler secret put`); `.dev.vars` locally | The key of the Resend account that sends the reset email (D-115). Never in the repository, a client bundle or a log. Without it no email is sent and the request still succeeds |
| `MAIL_FROM` | Worker variable | The sender of the reset email. Resend's test sender until a domain is verified (`15`, section 4) |
| `ENV` | Worker variable: `local`, `staging` or `production` | The test sign-in route (`05`, section 4) exists only when it is `local`. A test proves it is absent in the other two |
| `SESSION_COOKIE_NAME`, `APP_ORIGIN` | Worker variables | |
| Cloudflare API token | GitHub Actions secret | Scoped to this account's Workers, D1 and R2 |
| Android signing keystore | EAS | Managed by Expo's build service |

`.env` files, `.dev.vars`, `data/` on the VPS and any key file are in `.gitignore`. A pre-commit check refuses a commit that contains a string matching the gateway secret format. `apps/api/.dev.vars.example` is committed and holds the names only.

## 10. Response headers

On every response from the Worker:

```
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
X-Frame-Options: DENY
Permissions-Policy: camera=(self), microphone=(), geolocation=()
Content-Security-Policy: default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client;
  frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/;
  style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style;
  img-src 'self' data: blob: https://lh3.googleusercontent.com; font-src 'self'; object-src 'none'; base-uri 'self'
```

The Google lines are checked against Google's current Identity Services guidance when sign-in is built (`P1-T05`). API responses add `Cache-Control: no-store`.

## 11. Personal data

The system stores names, phone numbers, addresses, dates of birth of students and staff, and photos of expense bills. No identity paper of a student is stored (D-101).

- Collected only for running the school; not shared with anyone else.
- A student who leaves is archived, not deleted, because fee history must be kept.
- "Do not message" stops all WhatsApp to a student.
- Backups contain personal data and are kept in a private bucket.
- The owner is responsible for telling students that their number will receive WhatsApp messages from the school.

## 12. Reviewer checklist

The `isolation-and-money-reviewer` agent answers each of these with evidence after every phase.

1. Is `middleware/branch.ts` still the only file that reads a branch binding?
2. Does every branch endpoint in `05` have a passing `T-ISO` and `T-ROLE` test?
3. Can an instructor obtain any fee, payment, note or message field, by any endpoint, beyond their own students' `balance_paise` and `extra_class_fee_paise`, the answer of `EP-PAY-09` (D-073) and the standard fees of `enrol_options` (D-094), or any past student, discount or licence number?
4. Is there any `UPDATE` or `DELETE` on `payments`, `class_log`, `cash_handovers`, `cash_handover_items`, `vehicle_logs` or `audit_log` other than the void update? Can a linked `transactions` row (one with `vehicle_log_id` or `job_id`) be edited, or cancelled through `EP-TXN-03` or `EP-TXN-04`?
5. Does any code write `students.paid_paise` or `students.completed_classes`?
6. Can a business action fail because WhatsApp is unavailable?
7. Can one message be sent twice, or after its cause was withdrawn?
8. Do the caps, sending hours and pause switch hold when two pulls arrive at once?
9. Is any secret present in a client bundle or in the repository?
10. Do month totals equal the sum of their rows, and do both-branch totals equal the sum of the branches?
11. Can an instructor record a fee for another instructor's student, above the balance, on another date or by a method other than cash or UPI; add extra classes at a fee they type; see the cash list or the hand-overs (D-073); or do any of collecting, adding extra classes or adding a student while its switch is off (D-093)?
12. Can a Vehicle In-charge call any endpoint other than `EP-AUTH-03`, `EP-AUTH-04`, `EP-AUTH-10`, `EP-AUTH-11` (own password and user ID, D-115) and `EP-VEH-01` to `EP-VEH-03`, read an entry that is not their own, or open any screen but the vehicle log? Does any check, on the server or in either app, treat "not an instructor" as staff (D-109)?
13. Does the money of a vehicle log entry and of a paperwork job appear exactly once in `transactions`, and do the month's expenses and other income move by exactly that money when an entry or a payment is saved and when it is cancelled (D-108, D-110)?
14. Password sign-in (D-115): is a password, a hash or a reset token present in any response, audit row or log? Does any answer of `EP-AUTH-07` or `EP-AUTH-08` tell whether an account exists? Can `EP-AUTH-10` or `EP-AUTH-11` change another user's row? Do a reset and a change of password revoke the sessions of section 4? Can a failed email fail a request?
