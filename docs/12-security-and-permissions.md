# 12 · Security and permissions

## 1. Principles

1. **Two branches, never mixed.** One resolver chooses the branch database from the server-side session (`02`, section 4). No other code can name a branch database or bucket.
2. **The server decides.** Hiding a button is a convenience. Every endpoint checks the role and the record's reach again.
3. **Least data.** An instructor's responses contain no notes or messages, and no money data except, for the current students of their branch (D-136), the balance, the fee of one extra class and the total of their waiting collection requests, and the answer of a collection request they send themselves (D-073, D-133). An instructor who may add students also receives the standard fee of each licence class and allowed type (D-094), and, of the students they added that wait for approval, only the name, type, licence class, date sent and the money they took (D-136). An instructor never receives a discount, a past or archived student, a licence number, or another instructor's waiting student. A Vehicle In-charge's responses hold the branch's vehicles and that user's own vehicle log entries, and nothing about students, fees, messages or other staff (D-109).
4. **Nothing disappears.** Money rows, class rows, vehicle log rows and audit rows cannot be edited or deleted, by constraint. One exception, by the owner's decision (D-120): staff or the Super Admin may delete a whole student, and that student's payments, hand-over lines and class rows go with them. The constraint lets only that student's rows through, inside that one batch (`03`, section 3.3); audit rows, hand-over rows, `transactions` and vehicle log rows are never deleted, and the delete itself is an audit row that cannot be changed.
5. **Only listed people get in, and no password is kept.** Accounts are created only by the Super Admin, with a Gmail address; nobody registers themselves. A person signs in with Google, or with a Gmail address or user ID and a password (D-115). The Super Admin may give a person a starting password or reset one; the person is then asked to choose their own (D-121). Only a salted hash of a password is stored, never the password, so nobody, the Super Admin included, can read one; a failed password sign-in never says whether the account exists.
6. **Secrets stay server-side.** No key or token is ever in the web bundle, the `.exe` or the Android app other than the user's own session. Three things in the apps are not secrets: the Google web client ID, the public key of the `.exe` updater (D-118), and the Firebase client file of the Android app (D-119), which names the project and can send nothing by itself.
7. **A notification says nothing private.** A push holds a title and a count, never a name, a phone number or an amount, because it is read on a locked screen (D-119, BR-PSH-03).

## 2. Roles and what they can do

Per-endpoint roles are in `05` (the source for `permissions.ts`). This table is the same information grouped for people.

| Capability | Super Admin | Branch Staff | Instructor | Vehicle In-charge |
|---|---|---|---|---|
| Sign in on own branch page | yes | yes | yes | yes |
| Sign in with a password; set and change own password and own user ID (`EP-AUTH-07`, `EP-AUTH-10`, `EP-AUTH-11`; D-115) | yes | yes | yes | yes |
| Ask for a reset link and set a new password with it (`EP-AUTH-08`, `EP-AUTH-09`) | yes, without signing in | yes, without signing in | yes, without signing in | yes, without signing in |
| Set a starting password for another person: when adding the user, or by a reset, which also unlocks the account and signs the person out everywhere (`EP-ADM-05`, `EP-ADM-06`; D-121) | yes; never own account this way | no | no | no |
| See another person's password, or set or see another person's user ID | no | no | no | no |
| Register and remove the push token of own phone (`EP-PUSH-01`, `EP-PUSH-02`; D-119) | yes | yes | yes | yes |
| Receive a push | the Super Admin's rows of BR-PSH-02 | own branch | the answers to their own requests and the branch's tests of tomorrow, no amount (D-136) | own missing vehicle log |
| Sign in on `/admin/login`; switch branch | yes | no | no | no |
| See both branches' overview | yes | no | no | no |
| Manage users, branches | yes | no | no | no |
| Link WhatsApp numbers, set limits (the direct adds to groups in a day included, BR-WA-52), pause all, log any number out, choose a branch's number | yes | no | no | no |
| Pause, resume or disconnect the branch's own number (BR-WA-07, D-148) | yes | yes, own branch, not a number another branch also uses | no | no |
| Link or link again the branch's own number, read its link state (BR-WA-07, D-097) | yes | yes, own branch, while the number is not working | no | no |
| Switch an instructor's permissions on or off (BR-STU-18, D-093; taking fees and adding students are on by default, D-136) | yes | read only | no | no |
| Edit WhatsApp templates and automation settings (`fee_reminder`, `test_reminder`, `safety_class`, `welcome`, `groups`) | yes | read and preview | no | no |
| Edit branch settings (`profile`, `class_defaults`, `licence_classes`, `payment_qr`, `vehicles`, `paperwork_kinds`) | yes | yes | no | no: reads no setting; the vehicles come from `EP-VEH-01` |
| See the branch's UPI QR picture (BR-FEE-16) | yes | yes | yes | no |
| Students: list, add, edit, archive, import | yes | yes | every current student of the branch, read only, limited fields (D-136) | no |
| Delete a student with all their records (BR-STU-22, `EP-STU-22`; D-120) | yes: the student's code and a reason are typed; refused while an instructor holds cash from the student | the same, own branch | no | no |
| Add a student (BR-STU-19, D-094) | through the student form | through the student form | the student form without a discount, for each type whose switch is on (on by default); the student waits for approval and gets no code, group or message until staff approve (D-136) | no |
| Students added by instructors: list, approve with corrections and a discount, reject (BR-STU-23, `EP-STU-23` to `EP-STU-25`; D-136) | yes | yes | no: sees only their own waiting students, with limited fields | no |
| Give or change a discount (BR-FEE-18, D-095) | yes | yes | no | no |
| Past students: list, search, folders (BR-STU-15, BR-STU-16) | yes | yes | no | no |
| Set a student's stage (BR-STU-17, D-092) | yes | yes | current students of the branch, a type with a licence | no |
| Mark learner's test passed, set the learner's test date (BR-STU-21) and the test date | yes | yes | no | no |
| Type a student's application number (BR-STU-20, D-105) | yes | yes | no: a change that needs it is refused with `APP_NO_REQUIRED` | no |
| A student placed in a group at enrolment (BR-GRP-03, D-113) | automatic, nothing asked | automatic, nothing asked | automatic, sees only the sentence of the result | no |
| Classes: +1 and −1 | yes | yes | current students of the branch (D-136) | no |
| Classes: correction, change total classes | yes | yes | no | no |
| Classes: add extra classes with their fee (BR-CLS-11) | yes, any fee per class | yes, any fee per class | current students of the branch, at the licence class's fee, while `can_add_extra_classes` is on | no |
| Payments: record, cancel, refund, receipts, dues, reminders | yes | yes | no | no |
| Payments: send a fee taken in cash or UPI for approval (BR-FEE-15, `EP-PAY-09`; D-133) | through the payment form (the money counts at once) | through the payment form (the money counts at once) | current students of the branch, up to the balance minus the waiting requests, while `can_collect_fees` is on (on by default, D-136; money taken with a student the instructor adds, BR-STU-19, is always allowed). It is a request: it counts only when staff or the Super Admin approve it | no |
| Collections waiting for approval: list, approve, reject (BR-FEE-19, `EP-PAY-13` to `EP-PAY-15`; D-133) | yes | yes | no: sees only `pending_collection_paise` of the current students | no |
| Cash with instructors: see it, mark it received (BR-FEE-17; since D-133 only cash collected before it) | yes | yes | no | no |
| Groups: members, contacts file, mark as added, check who joined, send link, add on WhatsApp (BR-GRP-13, BR-GRP-14), place waiting students, bring in everyone not joined (BR-GRP-15, BR-GRP-16, D-129) | yes | yes | no | no |
| See a student's group chip and the "Wrong group" mark (BR-GRP-17, D-129) | yes | yes | no: `StudentLite` has no group | no |
| Switch on the daily "Check who joined" (`groups.auto_check`, BR-WA-64, D-129) | yes | read only | no | no |
| Road Safety Class and attendance | yes | yes | no | no |
| Expenses, petrol, other income, categories | yes | yes | no | no |
| Vehicle log: add the day's entry for a vehicle (BR-VEH-02, `EP-VEH-03`) | no | no | no | yes: today or yesterday, one for a vehicle and day |
| Vehicle log: read entries and totals (BR-VEH-08) | yes, with the lists by vehicle and by driver | yes, with the lists by vehicle and by driver | no | own entries and their totals only |
| Vehicle log: cancel an entry with a reason (BR-VEH-06) | yes | yes | no | no |
| Paperwork jobs: list, add, edit, status, payments, cancel a payment (BR-JOB-01 to 08) | yes | yes | no | no |
| Staff list, salary | yes | yes | no | no |
| Dashboard, reports | yes | yes (own branch) | own small dashboard, with the test lists of the branch's current students, their own waiting students and no money (BR-DSH-04, BR-DSH-08) | no: the vehicle log is the only screen |
| WhatsApp: status, message log, retry, announce, resend | yes | yes | no | no |
| Branch audit log (full) | yes | no | no | no |
| Record history on a student's profile | yes | yes | no | no |

**Current students (D-136).** An instructor reaches every current student of their own branch: `status` = `active` and not a past student (BR-STU-15), of every type. A request for a past or an archived student answers `403 FORBIDDEN`, and a student who waits for approval is no student at all until approved (BR-STU-19). `students.instructor_staff_id` limits nothing. The wider view is the owner's decision: an instructor may read every current student's name, phone numbers and balance, and nothing more than before (the shape of section 3).

**Vehicle In-charge (D-109).** A user of this role belongs to one branch and is linked to an active staff row of that branch (`users.staff_id`), as an instructor is; the staff row need not be an instructor. Only the Super Admin creates one. The role may call nine endpoints: `EP-AUTH-03`, `EP-AUTH-04`, `EP-VEH-01`, `EP-VEH-02` and `EP-VEH-03`, `EP-AUTH-10` and `EP-AUTH-11` for the person's own password and user ID (D-115), and `EP-PUSH-01` and `EP-PUSH-02` for the push token of the person's own phone (D-119). Every other endpoint that needs a session answers `403 FORBIDDEN`, so the role has no student list, no fee, no search, no alerts, no settings and no other money screen. "Own entries" means `vehicle_logs.driver_staff_id` equals the `staff_id` on the user.

**Staff records of logins (D-149).** Every login for a branch, office staff included, is linked to a staff record of that branch, picked or made in "Add user" by the Super Admin (`EP-ADM-05`, `EP-ADM-06`). The link is for the salary list and, for an instructor and the Vehicle In-charge, for the checks above. It widens nothing: what a person may do follows the role alone, and no check reads `users.staff_id` for role `staff`.

**No check by exclusion.** With four roles, code never takes "not an instructor" (or "not a Super Admin") to mean Branch Staff. A check on the server, in the web app or in the Android app names the roles it allows, so that a role added later gets nothing by default (D-109).

## 3. Field-level rules

| Rule | Detail |
|---|---|
| Instructor student shape | `StudentLite` only (`05`, section 3; BR-STU-13), whose only money fields are `balance_paise`, `extra_class_fee_paise` (D-073) and `pending_collection_paise` (D-133). Built by a separate mapper function, never by deleting fields from the full shape |
| Instructor class history | The current students' `ClassEntry` rows, all fields (D-136) |
| Instructor's waiting students (D-136) | `PendingStudentLite` only (`05`, section 3), of the students this instructor added that are still `pending`: name, type, licence class, date sent and the money they took. Built by its own mapper from `pending_students`; the rest of the form (phones, address, date of birth, application number, notes) is never returned to the instructor, and another instructor's rows never |
| Vehicle In-charge shapes | `VehicleLog` rows of their own entries with `VehicleLogTotals`, and the vehicle list of `EP-VEH-01` (`05`, section 3). `by_vehicle` and `by_driver` are `null`. No `Transaction`, `Student` or `Staff` shape is ever returned to this role |
| Staff salary | Visible to Branch Staff of that branch. Instructors never see salary, including their own |
| Central data in branch screens | A branch user sees names of users only where the branch row stored them (`created_by_name`). `EP-STF-03` shows a staff member's login email to staff |
| Other branch | Nothing. Not names, not counts |

## 4. Sign-in and session controls

| Control | Value |
|---|---|
| Identity | Google ID token verified in the Worker: signature (Google JWKS, cached 1 hour), `iss`, `aud` = web client ID, `exp`, `email_verified` = true |
| Allow list | `users.email` exact match (lower case) and `active` = 1 |
| Password sign-in (D-115) | `EP-AUTH-07`: `login` is matched to `users.email` when it holds an `@`, else to `users.username`; then the password is checked; then `active`, as for Google |
| Password | 8 to 72 characters. Stored as PBKDF2-SHA-256 through Web Crypto, 100,000 iterations (the Workers limit), 16-byte random salt, as `pbkdf2$100000${salt_b64}${hash_b64}` in `users.password_hash`. Compared in constant time. Never logged, never in a response, never in an audit row |
| Starting password (D-121) | Set only by the Super Admin, for another person: when adding the user (`EP-ADM-05`, `password`) or by a reset (`EP-ADM-06`, `new_password`). It follows the rule of every password and is hashed in the same way; the Super Admin types it and tells the person, and nothing ever shows it again. Setting one puts `users.must_change_password` to 1. A reset also sets `failed_logins` to 0, clears `locked_until` and revokes every session of that person. `EP-ADM-06` refuses it for the caller's own account (`VALIDATION`) |
| Forced change (D-121) | While `must_change_password` is 1, `EP-AUTH-04` says so, and the web app and the Android app show "Choose your own password", which cannot be closed, whichever way the person signed in. `EP-AUTH-10` then asks for no current password. A success, or a reset by the emailed link (`EP-AUTH-09`), puts the flag back to 0 |
| Why the server does not gate (D-121) | No endpoint is refused while the flag is 1. The Super Admin knows the starting password anyway and already holds every power of that account, so refusing calls would protect nothing in the system. The forced change protects the person's privacy: after it nobody else knows their password. So the apps ask, and the API does not block |
| Same answer | An unknown login, an account with no password and a wrong password all answer `BAD_CREDENTIALS`. `EP-AUTH-08` always answers `{ ok: true }`. Neither tells whether an account exists |
| Lockout | 5 wrong passwords in a row lock password sign-in for that account for 15 minutes (`ACCOUNT_LOCKED`; `users.failed_logins`, `users.locked_until`). Google sign-in is not locked. A right password or a reset sets the count to 0; a reset by the Super Admin (D-121) also clears the lock at once |
| Reset token | 32 random bytes; only its SHA-256 hash is stored (`password_resets`); single use; 30 minutes; emailed only to the account's own Gmail; at most 3 emails in an hour for one account |
| User ID | Optional, unique, lower case, 4 to 20 characters of `a-z 0-9 . _`, so it can never look like an email. Set, changed or removed only by the person, never by the Super Admin (D-121 does not change this) |
| Login page | `02`, section 6.2. No page refuses a listed, active person (D-145); the page only decides where a Super Admin lands. What a person can reach comes from their own role and branch on every request (section 2, `02` section 4.2), never from the page they signed in on |
| Session token | 32 random bytes; SHA-256 hash stored; plain value only in the cookie or the Android secure store |
| Cookie | `sid`; `HttpOnly; Secure; SameSite=Lax; Path=/`; no `Domain` attribute |
| Lifetime | Web and `.exe` 7 days idle, Android 30 days idle |
| Immediate cut-off | Deactivation, role change or branch change revokes every session of that user. A password reset revokes every session of that user; a password change revokes every other session of that user (D-115). A password set by the Super Admin for another person revokes every session of that person (D-121) |
| Sign-in rate | A Cloudflare rate-limiting rule on `/api/auth/*` (about 10 requests a minute per IP) where the plan and domain allow one (`15`, section 4; V-12). It slows password guessing from one address; the lockout above stops guessing against one account from many addresses (D-115) |
| Desktop hand-off | Code 32 random bytes, hash stored, 120 seconds, single use, bound to the shell's `state`; redirect only to `http://127.0.0.1:<1024–65535>` |
| Password in the `.exe` (D-117) | The password form of the `.exe` is the site's own login page in the app's window and sends `client: "web"`: the cookie is set there, under the cookie and cross-site rules of the web. No hand-off code is made, so none can be caught on the way |
| Google on Android (D-117) | One Android OAuth client for each signing key's SHA-1 (EAS upload key, Play App Signing key, debug key) with the package `in.pulikkalmotor.erp`. The audience stays the web client ID, so the API's check does not change. A wrong setup fails on the phone (`DEVELOPER_ERROR`) and never reaches the API |
| Push token (D-119) | An Expo push token is the address of one installed app on one phone. It is not a session: it signs nobody in and reads nothing. Only a signed-in user registers one, for themselves (`EP-PUSH-01`); a token moves to the user who last sent it; signing out deletes it (`EP-PUSH-02`); Expo's `DeviceNotRegistered` switches it off |
| Last Super Admin | Cannot be switched off or demoted (`EP-ADM-06`) |

## 5. Threats and controls

| # | Threat | Control | Test |
|---|---|---|---|
| S1 | Branch user reads or changes the other branch | Resolver from session; `X-Branch` mismatch → 403 and central audit row; lint rule on bindings | `T-ISO-*` for every branch endpoint |
| S2 | Instructor calls money endpoints, or reaches past or archived students, directly | `permissions.ts` check in `role.ts`; reach check in services (a current student of the branch, D-136). The only money endpoints an instructor may call are `EP-PAY-09` and `EP-CLS-03`, for current students, within BR-FEE-15 and BR-CLS-11 | `T-ROLE-*` |
| S3 | Stolen session cookie | `HttpOnly`, `Secure`, short idle life, revoke on deactivation, logout everywhere by switching the user off and on | `T-AUTH-*` |
| S4 | Cross-site request forgery | `SameSite=Lax` plus `Origin` and `X-Requested-With` checks on every non-GET cookie request | `T-AUTH-07` |
| S5 | Script injection | React escapes output; no `dangerouslySetInnerHTML`; template bodies and notes are plain text; strict Content-Security-Policy | `T-SEC-01` |
| S6 | Guessing record IDs | IDs are scoped to the branch database; instructor reach check | `T-ROLE-*` |
| S7 | Staff take cash and cancel the payment, or record a false refund | Student is told on WhatsApp (BR-WA-42, 43); cancellations report; audit log; rows immutable | `T-FEE-*` |
| S8 | Staff quietly change a fee, a class total or an expense | Reason required and audited with before and after | `T-STU-*`, `T-TXN-*` |
| S9 | Gateway secret leaks | It can only pull and ack, and (D-134) fetch the receipt PDF of a message it holds a lease for (`EP-GW-05`); it cannot read students or money. Since D-128 it can also read and overwrite the stored login-key rows (`EP-GW-03`, `EP-GW-04`), which are ciphertext: it cannot read the WhatsApp keys, but it can force a relink by wiping or corrupting them. Rotate by changing the Worker secret and the gateway's variable (the VPS file, or the Render environment; `15` section 11.8) | `T-GW-*`, `T-GW-18` |
| S10 | WhatsApp session files stolen from the VPS, or the login keys read from the central database (Render, D-128) | VPS: dedicated user, directory mode 700, key-only SSH, firewall with no inbound ports except SSH, unlink from the phone if suspected. Render: the keys at rest in D1 (`gateway_auth_state`), in Time Travel and in the weekly export are AES-256-GCM ciphertext and useless without `GATEWAY_STATE_KEY`, which exists only in the Render environment and never in the Worker; each row is bound to its sender and key by the authenticated data, and a wrong key or an altered row fails closed; the health route tells nothing; unlink from the phone if suspected | Runbook `15` · `T-GW-16`, `T-GW-17` |
| S11 | Malicious upload | Type and size checked from the bytes, random key, private bucket, served with `Content-Disposition` and `X-Content-Type-Options: nosniff` | `T-FILE-*` |
| S12 | Message sent twice or to the wrong student | Unique `dedupe_key`; lease token; gateway journal; target taken from the student row at queue time | `T-WA-*` |
| S13 | Runaway sending gets the number banned | Safety limits, automatic pause, pause-all switch | `T-WA-LIM-*` |
| S19 | Adding people to WhatsApp groups gets the number banned (D-103) | One student for each `add_member` job and only a member of that group; the limit `adds_per_day` for each number, with 0 as the switch; the hours, gap and caps of the outbox; an add that WhatsApp refused is never tried again by itself; proved on the spare number before any number of the school (V-22); the button "Bring in" (D-129) adds only under the same limits, at most 200 members a call, and sends the link where adding is off or the day's adds are used up | `T-GRP-24` to `T-GRP-30`, `T-GRP-45` to `T-GRP-48`, `T-WA-DEV-17`, `T-WA-DEV-18` |
| S14 | Open redirect through the desktop hand-off | Redirect host fixed to `127.0.0.1`, port numeric and ranged | `T-AUTH-09` |
| S15 | Data loss | Time Travel 7 days, weekly export 12 weeks, restore drill | `T-OPS-*` |
| S16 | Unknown field or type slips into the database | Strict Zod schemas on every route; database `CHECK` constraints | `T-VAL-*` |
| S18 | An instructor adds students, takes fees or adds classes without being allowed, or adds a student at a lower fee (D-093, D-094, D-136) | Five switches on the staff record, changed only by the Super Admin (audited); taking fees and adding students are on by default and the Super Admin can switch them off for one instructor; the API checks the switch on every call and answers `FORBIDDEN`; a discount is refused in the instructor's form and is given only by staff at approval; the office sees who added each student | `T-ROLE-14` to `T-ROLE-17`, `T-ROLE-26` |
| S33 | An instructor adds a false student, adds a person twice, or gets a message sent to someone who never joined (D-136) | A student added by an instructor is only a waiting row: no code, no group, no message, and nothing in any list, count or report until staff or the Super Admin approve it (BR-STU-19); only they approve or reject (`permissions.ts`); the approval checks the form as staff's own addition, the duplicate number included, and is one batch that cannot run twice (`WRONG_STATUS`, the guard trigger of `03` 3.3, an idempotency key); a waiting or decided row is never changed or deleted; audit rows `student.request`, `student.create` and `student.reject` name each person; the push to staff holds no name (BR-PSH-03) | `T-STU-47` to `T-STU-51`, `T-ROLE-24` |
| S34 | The wider instructor view lets one instructor copy the branch's student list, or act on a student another instructor teaches (D-136) | The owner chose it. The shape is unchanged (`StudentLite`: no notes, discount, payments, messages, history, past or archived students, licence number); branch separation is unchanged; every class row, stage change and collection request carries the instructor who made it and an audit row, so the office sees who did what | `T-ROLE-25`, `T-ISO-02` |
| S20 | A Vehicle In-charge reaches students, fees or any other screen, or code written for three roles treats the new role as staff (D-109) | `permissions.ts` lists the role on nine endpoints only (the vehicle log, sign-out, `/api/me`, its own password and user ID, D-115, and its own phone's push token, D-119); `users.role` and `audit_log.actor_role` name it; every role check names the roles it allows; the web and Android apps send the role to its one screen | `T-ROLE-18` to `T-ROLE-21`, `T-ISO-11`, `T-E2E-22` |
| S21 | The in-charge enters false kilometres or expenses, or changes an entry afterwards (D-110) | An entry is permanent, by trigger; one entry for a vehicle and day; only today or yesterday; the start km is checked against the last end km; the in-charge cannot cancel; staff and the owner see every entry by driver and by vehicle and cancel with a reason, which cancels its money rows in the same batch; audit rows | `T-VEH-02` to `T-VEH-06` |
| S22 | Staff change or cancel a payment of a paperwork job, or a money row of a vehicle log entry, from the Money page, so the job or the log no longer matches the money (D-108, D-110) | Linked rows are refused by `EP-TXN-03` and `EP-TXN-04` (`LINKED_ENTRY`) and guarded by a trigger; a job's payment is cancelled only through the job, with a reason and an audit row; a payment cannot pass the balance and the fee cannot go below what is paid | `T-TXN-09`, `T-TXN-10`, `T-JOB-03` to `T-JOB-06` |
| S23 | Someone guesses a password (D-115) | 8 characters at least; a slow salted hash; lockout of the account after 5 wrong passwords for 15 minutes; the IP rate limit on `/api/auth/*`; `auth.login_refused` rows; Google sign-in stays open so a locked person can still work | `T-AUTH-16`, `T-AUTH-18`, `T-AUTH-26` |
| S24 | Someone learns which Gmail addresses or user IDs have an account (D-115) | `BAD_CREDENTIALS` for an unknown login, no password and a wrong password alike; `EP-AUTH-08` always answers `{ ok: true }`; a wrong password on a switched-off account answers `BAD_CREDENTIALS`, not `USER_INACTIVE`. `EP-AUTH-11` tells a signed-in user that a user ID is taken, which is accepted | `T-AUTH-16`, `T-AUTH-17`, `T-AUTH-20` |
| S25 | A reset link is stolen, guessed, used twice or used late; or reset emails are used to flood a person (D-115) | 32 random bytes; only the hash stored; single use; 30 minutes; sent only to the account's own Gmail; at most 3 an hour for one account; a reset and a change of password revoke the sessions of section 4; no session is created by a reset | `T-AUTH-20` to `T-AUTH-23` |
| S26 | A notification shows a student's name or a sum on a locked screen, or reaches the other branch, a switched-off user or the phone's next owner (D-119) | The text is a title and a count only (BR-PSH-03), and the data is a path, a branch slug and a channel (BR-PSH-04); receivers are found at send time among active users by role and branch (BR-PSH-05, BR-PSH-12); a token moves to the user who last registered it and is deleted at sign-out (BR-PSH-11) | `T-PSH-01` to `T-PSH-05`, `T-PSH-09` |
| S27 | A push opens a screen the person may not see, or a link made by someone else (D-119) | The app opens `data.path` only when it is an in-app route allowed for the signed-in role (`isSafePushPath`, the rule of D-114); anything else opens the role's home; signed out, the path is dropped and the login screen is shown | `T-APP-05`, `T-APP-06` |
| S28 | Someone puts a false update in front of the apps (D-118) | The `.exe` installs only a file whose signature matches the public key built into it; the private key and its password are GitHub secrets only. An Android screen update comes only from the Expo project of `EAS_PROJECT_ID`, over HTTPS, signed in to by the owner's Expo account, and can change no native code or permission | `T-OPS-16`; `11` section 10 |
| S29 | Staff delete a student to hide money: cash taken and not handed in, or payments that should stay on record (D-120) | The student's code must be typed and a reason of 5 to 200 characters given, and the server checks both, so a delete is never a slip or a single tap; the audit row `student.delete` is written in the same batch and cannot be changed or deleted: who, when, why, the code and name, the fee, the amount paid and the numbers of payments, refunds and class entries; a student whose cash an instructor still holds cannot be deleted (`CASH_NOT_HANDED_OVER`), and the condition is repeated inside the batch; a hand-over keeps its amount and shows "Deleted students: ₹X"; every Super Admin but the actor gets the push "Student deleted" within 5 minutes; the row shows in "Recent activity" and in the full audit log; an instructor and a Vehicle In-charge cannot call the endpoint; only the rows of that one student pass the triggers | `T-STU-40` to `T-STU-45`, `T-PSH-15` |
| S30 | An admin sets a person's password to get into that person's account, or a starting password stays in use and is known to two people (D-121) | Only a Super Admin can set one, and never sees one that the person chose; a reset writes the audit row `user.password_set` with the Super Admin as actor, and a starting password given at creation is marked on the `user.create` row; the reset signs the person out everywhere, so they notice at once, and the next sign-in asks them for a new password that only they know; the Super Admin already holds every power of that account (both branches, every user, every setting), so signing in as the person gains nothing that the role does not have, and what is done under the person's name is still an audit row; `EP-ADM-06` refuses a reset of one's own account, so the current-password check of `EP-AUTH-10` cannot be walked around | `T-AUTH-27` to `T-AUTH-31` |
| S31 | An instructor claims money that was never taken, or the money is counted twice, or two people decide one request (D-133) | A request is not a payment: it changes no total (BR-FEE-15), so a false request does no harm until someone approves it. Only staff and the Super Admin approve or reject (`permissions.ts`); the approval is one batch that checks the balance again and cannot run twice (`WRONG_STATUS`, an idempotency key, the guard trigger of `03` 3.4); a decided request is never changed or deleted; audit rows `payment.collect_request`, `payment.collect` and `payment.collect_reject` name the person who did each step; the push to staff holds no name or amount (BR-PSH-03) | `T-FEE-29` to `T-FEE-37`, `T-ROLE-23` |
| S32 | The gateway secret is used to download receipts, or a receipt PDF is kept where others can read it (D-134) | `EP-GW-05` answers only for a message the gateway holds a lease for (the row's `lease_token`), in the branch named by the row, with the gateway secret and no user session; since D-138 it serves the receipt the browser uploaded with `EP-PAY-16` (Super Admin and Branch Staff only, a payment of their branch that is not cancelled, a PDF of at most 2 MB by its first bytes, first upload wins, kept at `receipts/<payment uid>.pdf` in that branch's bucket, not reachable through `EP-FILE-02`, deleted with the student), else draws the D-134 PDF and stores it nowhere (`Cache-Control: no-store`); either holds the receipt's own content: the figures of the WhatsApp text plus the payment's note and reference, the licence class and "Received by {staff name}" (D-139 corrects the wording) | `T-GW-19`, `T-PDF-01` to `T-PDF-08` |
| S17 | An instructor keeps cash taken from a student, records a wrong amount, or adds classes the student did not ask for (D-073) | Since D-133 a collection is only a request that staff or the Super Admin approve (S31): the student's balance and the receipt follow the approval, and the student gets the WhatsApp receipt only then (BR-WA-41); a message goes for every extra class (BR-WA-62); cash taken before D-133 stays listed under the instructor until the office marks it received (BR-FEE-17); amount up to the balance, today only, cash or UPI only; the fee per extra class comes from settings; audit rows; the office cancels a wrong entry | `T-FEE-22` to `T-FEE-26`, `T-CLS-14` |

## 6. Audit log

Every write in a branch adds one `audit_log` row in the same batch (BR-GEN-02). `summary` is one plain sentence, for example "Recorded payment ₹3,000 (PLK-R-000123) for Rahul Kumar". A `student.stage` row names the new stage by its label from `STAGE_LABELS` of `packages/shared`, never by the stored value: "Arun set the stage of Rahul Kumar (PLK-00042) to Learner's passed" (D-116). An Undo and a "Go back one step" are ordinary stage changes and write the same kind of row.

### 6.1 Actions (branch database)

| Area | Actions |
|---|---|
| Students | `student.create` `student.update` `student.fee_change` `student.classes_total_change` `student.extra_classes` `student.category_change` `student.stage` `student.discount` `student.archive` `student.restore` `student.delete` `student.learners_passed` `student.learners_test_date` `student.test_date` `student.wa_blocked` `student.request` `student.reject` (D-136) |
| Classes | `class.complete` `class.reduce` `class.correct` `class.course_completed` |
| Fees | `payment.create` `payment.collect_request` `payment.collect` `payment.collect_reject` `payment.void` `refund.create` `cash.handover` |
| Groups | `group.batch_create` `group.update` `group.member_add` `group.member_move` `group.member_remove` `group.wa_ready` `group.wa_failed` `group.invites_sent` |
| Road Safety | `safety.create` `safety.update` `safety.cancel` `safety.copy` `safety.invitees_add` `safety.invitee_remove` `safety.attendance` |
| Money | `transaction.create` `transaction.update` `transaction.void` `category.create` `category.update` |
| Vehicle log | `vehicle_log.create` `vehicle_log.void` |
| Paperwork jobs | `job.create` `job.update` `job.status` `job.payment` `job.payment_void` |
| Staff | `staff.create` `staff.update` `staff.permissions` `salary.payable_set` `salary.payment` |
| Settings | `settings.update` `template.update` |
| WhatsApp | `wa.remind` `wa.remind_bulk` `wa.announce` `wa.send_template` `wa.retry` `wa.cancel` `wa.mark_sent` `wa.number_invalid` |
| Groups | `group.members_marked` `group.members_add_queued` `group.members_checked` `group.place_waiting` `group.bring_in` (D-129; `group.member_add` and `group.member_move` also carry `after.gender_mismatch`) |
| Other | `import.commit` `reconcile.mismatch` |

### 6.2 Actions (central `admin_audit_log`)

`auth.login` `auth.login_refused` `auth.password_login` `auth.password_set` `auth.password_reset_requested` `auth.code_requested` `auth.code_login` `auth.username_set` `branch.forbidden_attempt` `user.create` `user.update` `user.deactivate` `user.password_set` `branch.create` `branch.update` `sender.create` `sender.update` `sender.link` `sender.logout` `sender.pause` `sender.pause_all` `sender.delete`

### 6.3 Visible activity (dashboard "Recent activity", BR-DSH-03)

`student.create` `student.request` `student.reject` `student.archive` `student.delete` `student.learners_passed` `student.stage` `student.discount` `student.extra_classes` `class.complete` `class.course_completed` `payment.create` `payment.collect_request` `payment.collect` `payment.collect_reject` `payment.void` `refund.create` `cash.handover` `transaction.create` `salary.payment` `group.batch_create` `safety.create` `import.commit`

### 6.4 What is stored

- `before_json` and `after_json` hold only the fields that changed.
- Message bodies are not copied into the audit log (they are in `wa_outbox`).
- Audit rows cannot be changed or deleted (trigger in `03`, section 3.10).
- **`student.delete` (D-120).** `entity` = `students`, `entity_id` and `student_id` = the deleted student's `id`, which no longer exists in `students`. `summary`: "Deleted {name} ({code}): {reason}". `before_json`: `{ code, name, category, total_fee_paise, paid_paise, payments, refunds, class_entries }`, where the last three are counts (`payments` and `refunds` count cancelled rows too). `after_json`: `{ reason }`. No phone number, address or date of birth is written. The older audit rows of the student stay as they are; in `AuditEntry` their `student` is `null` from then on (`05`, section 3).
- **`student.request`, `student.create` of an approval, `student.reject` (D-136).** `student.request`: actor the instructor, `entity` = `pending_students`, `entity_id` = the waiting row, no `student_id`; `summary` "{instructor} added {name} ({type}) for approval", with ", ₹{amount} taken in {cash|UPI}" when they took money; `after_json` `{ category, licence_class, payment_amount_paise, payment_method }`, with no phone number, address or date of birth (those stay in `pending_students.form_json`). The approval writes `student.create`: actor the approver, `entity` = `students`, the new student's `id`; `summary` "Approved {name} ({code}), added by {instructor}", with the group; `after_json` holds the form fields staff changed from the instructor's form, the discount, `pending_student_id` and `collection_uid`, the `uid` of the collection request it made (`null` when none). `student.reject`: actor the approver, `entity` = `pending_students`; `summary` "Rejected {name}, added by {instructor}: {reason}"; `after_json` `{ reason }` (the push of BR-PSH-05 finds the instructor through the `pending_students` row).
- **`payment.collect_request`, `payment.collect`, `payment.collect_reject` (D-133, texts settled by D-139).** `payment.collect_request`: actor the instructor, `entity` = `pending_collection`; `summary` "{instructor} sent {amount} from {student} for approval"; `after_json` `{ amount_paise, method, collected_by_staff_id }`. `payment.collect` (the approval): actor the approver, `entity` = `payments`; `summary` "{approver} approved {amount} ({receipt_no}) collected by {instructor} from {student}". `payment.collect_reject`: actor the approver, `entity` = `pending_collection`; `summary` "{approver} rejected {amount} collected by {instructor} from {student}".
- No password, password hash or reset token is ever written to an audit row or a log (D-115). `auth.password_set` is written for a first password, a change and a reset; `auth.username_set` for a user ID set, changed or removed.
- **`user.password_set` (D-121).** Written in `admin_audit_log` when the Super Admin sets a new starting password for another person with `EP-ADM-06`. Actor: the Super Admin. `entity` = `users`, `entity_id` = that person's `id`. `summary`: "Set a starting password for {name} ({email})". No `before_json` and no `after_json`. A request that carries only `new_password` writes this row and no `user.update` row. A starting password given when the user is added is not a second row: the `user.create` row holds `"starting_password": true` in `after_json` (`false` when none was given). The person's own later change writes `auth.password_set`, as before.

## 7. Input validation

| Rule | Detail |
|---|---|
| One schema per request | Zod, in `packages/shared/src/schemas`, strict mode. Used by the API to validate and by the forms to show errors |
| Text | Trimmed. Names up to 80 characters, notes up to 500, reasons 5 to 200, addresses up to 200 |
| Email | Trimmed, lower-cased on creation, 3 to 200 characters matching `/^[^\s@]+@[^\s@]+$/` (allows single-label local test addresses such as `owner@test` from `13` §2; D-062) |
| User ID and password (D-115) | User ID: trimmed, lower-cased, `/^[a-z0-9._]{4,20}$/`. New password: 8 to 72 characters, not trimmed; the starting password of `EP-ADM-05` (`password`) and of `EP-ADM-06` (`new_password`) follows the same rule (D-121). `login` on sign-in: trimmed, lower-cased, 1 to 254 characters |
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
| `GATEWAY_SECRET` | Worker secret, and the gateway's environment (the VPS file `/etc/wa-gateway.env`, or the Render service) | 32 random bytes. Rotate together |
| `GATEWAY_STATE_KEY` | Render environment only (D-128) | 32 random bytes in base64, made with `openssl rand -base64 32`. Encrypts the login keys mirrored to `gateway_auth_state`. Never in the Worker, the repository or a message. If it is lost, the numbers are linked again by QR |
| `RENDER_API_KEY`, `UPTIMEROBOT_API_KEY` | The root `.env` on the operator's PC, which is in `.gitignore` | Operator keys for `ops/render/deploy.mjs` and `ops/render/uptimerobot.mjs` (D-128). Never in the repository, the Worker, the Render service or a message |
| `GOOGLE_WEB_CLIENT_ID` | Worker variable, web build variable, Android config | Not secret, but must match everywhere |
| `GMAIL_CLIENT_SECRET` | Worker secret (`wrangler secret put`); `.dev.vars` locally | The client secret of the Google Web client, used with `GOOGLE_WEB_CLIENT_ID` to get a Gmail access token (D-132). Never in the repository, a client bundle or a log |
| `GMAIL_REFRESH_TOKEN` | Worker secret (`wrangler secret put`); `.dev.vars` locally | The refresh token of `pulikkalmotors@gmail.com` for the scope `gmail.send`, minted once (`15`, section 3). Never in the repository, a client bundle, a message or a log. Without it, or with a dead token, no email is sent and the request still succeeds (D-132) |
| `MAIL_FROM` | Worker variable | The sender of the emails: `Pulikkal Motor Driving School <pulikkalmotors@gmail.com>`, the Gmail address that owns the refresh token (`15`, section 4). `RESEND_API_KEY` is removed (D-132): delete the secret from both environments |
| `ENV` | Worker variable: `local`, `staging` or `production` | The test sign-in route (`05`, section 4) exists only when it is `local`. A test proves it is absent in the other two |
| `SESSION_COOKIE_NAME`, `APP_ORIGIN` | Worker variables | |
| Cloudflare API token | GitHub Actions secret | Scoped to this account's Workers, D1 and R2 |
| Android signing keystore | EAS | Managed by Expo's build service |
| `EAS_PROJECT_ID` | EAS build variable | Not secret. Names the Expo project for screen updates and push tokens (D-118, D-119). Without it both are off |
| Firebase service-account key (FCM V1) | Uploaded by the owner to the Expo account (`eas credentials`) | Secret. It lets Expo's push service send to the app. Never in the repository, never in a message, never in the app (D-119) |
| `google-services.json` | An EAS file variable, used only while building | The Firebase client file of the Android app. Never committed: it is in `.gitignore` |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | GitHub Actions secrets only | The updater's own signing key, made with `tauri signer generate` and free (D-118). It signs the update files of the `.exe`. If it is lost, installed copies can no longer be updated by themselves and a new installer must be run by hand; keep a copy outside GitHub, in the owner's password manager |
| Updater public key | `plugins.updater.pubkey` in `tauri.conf.json` | Not secret. Already written in `tauri.conf.json` |
| Windows code-signing certificate | GitHub Actions secrets, when bought | Not bought (D-117). The release workflow signs the installer only when the secrets exist. It is a different thing from the updater key |

`.env` files, `.dev.vars`, `data/` on the VPS, the local gateway folder `.data/` (the local `DATA_DIR`, D-128) and any key file are in `.gitignore`. A pre-commit check refuses a commit that contains a string matching the gateway secret format. `apps/api/.dev.vars.example` is committed and holds the names only.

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
- A student who leaves is archived, so that the fee history is kept. A student entered by mistake, entered twice, or whom the owner wants removed is deleted with all their records (BR-STU-22, D-120): name, phones, address and date of birth go with the student row, and so do their messages. What stays is the audit log: the row of the delete (code, name and totals, no phone number) and the older rows about the student, whose summaries name them and whose changed fields may hold an old phone number or address. Backups made before the delete still hold the student until they expire (`15`).
- "Do not message" stops all WhatsApp to a student.
- Backups contain personal data and are kept in a private bucket.
- The owner is responsible for telling students that their number will receive WhatsApp messages from the school.
- **Push (D-119).** The only thing stored for push is the phone's token with the phone's name (`push_tokens`), for the people who sign in. Nothing about a student leaves the system in a push: Expo's service and Google's receive a title, a count, a path and a branch slug. The Android permission to show notifications is asked once, after sign-in, with "Turn on" and "Not now"; refusing changes nothing else in the app, and each of the four kinds can be switched off in the Android settings.

## 12. Reviewer checklist

The `isolation-and-money-reviewer` agent answers each of these with evidence after every phase.

1. Is `middleware/branch.ts` still the only file that reads a branch binding?
2. Does every branch endpoint in `05` have a passing `T-ISO` and `T-ROLE` test?
3. Can an instructor obtain any fee, payment, note or message field, by any endpoint, beyond the `balance_paise` and `extra_class_fee_paise` of the branch's current students, the answer of `EP-PAY-09` (D-073, D-133), `pending_collection_paise` of `StudentLite`, the standard fees of `enrol_options` (D-094) and the `payment` of their own `PendingStudentLite` (D-136), or any past or archived student, discount, licence number, or another instructor's waiting student?
4. Is there any `UPDATE` or `DELETE` on `payments`, `class_log`, `cash_handovers`, `cash_handover_items`, `vehicle_logs` or `audit_log` other than the void update and the delete batch of `EP-STU-22` (D-120)? In that batch, can a row of any other student, a `cash_handovers` row or an `audit_log` row be deleted, and is `students.deleting` set anywhere else? Can a linked `transactions` row (one with `vehicle_log_id` or `job_id`) be edited, or cancelled through `EP-TXN-03` or `EP-TXN-04`?
5. Does any code write `students.paid_paise` or `students.completed_classes`?
6. Can a business action fail because WhatsApp is unavailable?
7. Can one message be sent twice, or after its cause was withdrawn?
8. Do the caps, sending hours and pause switch hold when two pulls arrive at once?
9. Is any secret present in a client bundle or in the repository?
10. Do month totals equal the sum of their rows, and do both-branch totals equal the sum of the branches?
11. Can an instructor send a collection request for a past or archived student, above the balance, on another date or by a method other than cash or UPI; add extra classes at a fee they type; see the cash list, the hand-overs or the list of requests (D-073, D-133), or approve or reject one; or do any of collecting, adding extra classes or adding a student while its switch is off (D-093)?
12. Can a Vehicle In-charge call any endpoint other than `EP-AUTH-03`, `EP-AUTH-04`, `EP-AUTH-10`, `EP-AUTH-11` (own password and user ID, D-115), `EP-PUSH-01`, `EP-PUSH-02` (own phone's push token, D-119) and `EP-VEH-01` to `EP-VEH-03`, read an entry that is not their own, or open any screen but the vehicle log? Does any check, on the server or in either app, treat "not an instructor" as staff (D-109)?
13. Does the money of a vehicle log entry and of a paperwork job appear exactly once in `transactions`, and do the month's expenses and other income move by exactly that money when an entry or a payment is saved and when it is cancelled (D-108, D-110)?
14. Password sign-in (D-115): is a password, a hash or a reset token present in any response, audit row or log? Does any answer of `EP-AUTH-07` or `EP-AUTH-08` tell whether an account exists? Can `EP-AUTH-10` or `EP-AUTH-11` change another user's row? Do a reset and a change of password revoke the sessions of section 4? Can a failed email fail a request?
15. Deleting a student (D-120): can an instructor or a Vehicle In-charge call `EP-STU-22`, or staff of the other branch reach the student? Is a delete possible without the right code and a reason, or while an instructor holds cash from the student? Is the `student.delete` audit row in the same batch, with its snapshot and without a phone number? After a delete, does the nightly check return no row, and do both branches' other rows count the same as before?
16. Starting passwords (D-121): can anyone but a Super Admin set another person's password, and can `EP-ADM-06` set the caller's own? Is a starting password, or its hash, present in any answer, audit row or log? Does a reset revoke every session of that person, clear the lock, write `user.password_set`, and leave `must_change_password` at 1 until the person chooses their own? Can anyone set another person's user ID?
17. Collections (D-133): can anything but `EP-PAY-14` create a `payments` row with `collected_by_staff_id`? Does `EP-PAY-09` write a payment, a receipt number, a counter, an outbox row or a change of `paid_paise`? Does an approval write the payment, its audit row, its message, its hand-over (cash) and the status change in one batch, and does a second approval write nothing? Can an instructor, or staff of another branch, list, approve or reject a request? Can a decided request be changed or deleted, or a student with a waiting request be deleted?
18. Receipt PDF (D-134): does `EP-GW-05` answer without the gateway secret, for a row that is not leased, for another branch's row, or with a stale token? Is a PDF written to any store? Does a failed render or fetch still let the text go?
19. Students added by instructors (D-136): can a waiting student appear in any list, count, report, alert other than `STUDENTS_TO_APPROVE`, search, dues list, group, message or class before approval? Does anything but `EP-STU-24` turn a waiting row into a student, and does the approval write the code, the student, the group, the welcome, the collection request, the status and the audit row in one batch, and write nothing on a second try? Can a waiting row be changed, deleted or decided twice, or a rejected one ever be messaged? Can an instructor or a Vehicle In-charge list, approve or reject one, or an instructor read another instructor's waiting students, or read back the notes, phones, address or date of birth they sent? Does an instructor reach a past or archived student by any endpoint?
