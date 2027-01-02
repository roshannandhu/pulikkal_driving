# 17 · Frontend-first track and the mock API

The owner decided to build the interface before the backend (D-057): the web app of `09` (which the Windows `.exe` also shows) and the Android app of `10`. Until the API exists, both run on a **mock API** with sample data.

This file owns three things: the mock API, mock mode in each app, and the `[m]` mark. The order of work is in `14` section 16. The prompts are in `frontend-prompt.md` at the repository root: Part A runs a whole stage in Antigravity; Part B runs the stages from F07 on as small steps in OpenCode (D-069).

Outside development and mock mode, nothing here changes what a screen looks like or does. `07` to `10` still decide that.

Items marked **(check)** rest on an outside tool and are listed in `00` section 7.

## 1. Scope of the track

| Built in this track | Not built in this track |
|---|---|
| Workspace, shared package, design tokens, permission table, typed client, schemas for every module | The API, databases, migrations |
| The mock API | Real Google sign-in |
| Design system (`07`) and motion (`08`) | The WhatsApp gateway and any real sending |
| All 38 web screens (`09`) at every width (34 before stage F20 added SCR-PAST-STUDENTS and stage F23 added SCR-VEHICLE-LOG, SCR-JOBS and SCR-JOB-FORM) | The `.exe` shell (`11`): it loads the live site. Its screens are the web screens, checked at its minimum window of 1024 × 700 |
| All 23 Android screens (`10`) (18 before stage F20 added MOB-ENROL and MOB-PAST-STUDENTS and stage F23 added MOB-VEHICLE-LOG, MOB-JOBS and MOB-JOB) | Deploys, CI, the Android build service, backups |

## 2. The mock API

Folder `packages/mock-api`, package name `@pulikkal/mock-api`, owner `contracts-builder`. Its only dependencies are `@pulikkal/shared` and `zod`. No mocking library is used (D-058).

```
packages/mock-api/src/
├── index.ts            exports installMockApi, handle, controls, and the marker string `__PULIKKAL_MOCK_API__` (T-MOCK-03)
├── handle.ts           handle(request) → answer: the steps of section 2.2
├── install.ts          installMockApi(options): answers every fetch whose path starts with /api/
├── routes/<module>.ts  one entry per endpoint (section 2.1); modules as in 05
├── store.ts            data in memory: central (branches, users, senders) and one data set per branch
├── seed.ts             the data sets of section 2.5
├── controls.ts         the switches of section 2.4
└── *.test.ts           T-MOCK-01, T-MOCK-02, T-MOCK-04 (13, section 15)
```

```ts
type MockRequest = { method: string; path: string; query: Record<string, string>;
                     headers: Record<string, string>; body?: unknown }
type MockAnswer  = { status: number; headers?: Record<string, string>; body?: unknown }

handle(request: MockRequest): Promise<MockAnswer>            // pure: no fetch, no DOM, no storage
installMockApi(options?: { remember?: { get(): string | null; set(email: string | null): void } }): void
```

`installMockApi` replaces `globalThis.fetch` with a function that passes every request whose path starts with `/api/` to `handle` and turns the answer into a `Response`; every other request goes to the real `fetch`. The apps therefore need no mock-specific code in their screens, hooks or client.

### 2.1 Route entries

Each endpoint the web or Android app calls has one entry:

| Field | Meaning |
|---|---|
| `ep` | The endpoint ID from `05`, for example `EP-STU-01`. `null` only for the local test sign-in route |
| `method`, `path` | As written in `05`, with `:name` for path parts |
| `request` | The shared request schema (body or query), when the endpoint has one |
| `response` | The shared response schema |
| `run(context)` | Returns the answer body. `context` gives the validated request, the signed-in user, the branch's data set and the current time |

Gateway endpoints (`EP-GW-01` to `EP-GW-05`; `EP-GW-03` and `EP-GW-04` since D-128, `EP-GW-05` since D-134) have no entry: no app calls them.

### 2.2 What `handle` does for every request, in order

1. **Controls.** Offline on → the request fails as a dropped connection does. Otherwise wait for the chosen speed. If "fail next" matches the request, answer with that error once and stop.
2. **Route.** Match method and path. No match → `404 NOT_FOUND`.
3. **Session.** Public routes (`EP-AUTH-01`, `EP-AUTH-02`, `EP-AUTH-05` to `EP-AUTH-09`, the test route) skip this. Otherwise the user comes from `Authorization: Bearer mock.<email>` (Android) or from the user remembered for this browser tab (web). No user, or a user switched off → `401 UNAUTHENTICATED`.
4. **Role.** The user's role must be listed for `ep` in `packages/shared/src/permissions.ts`. If not → `403 FORBIDDEN`. A Vehicle In-charge is listed on nine endpoints only (`EP-AUTH-03`, `EP-AUTH-04`, `EP-AUTH-10`, `EP-AUTH-11`, `EP-PUSH-01`, `EP-PUSH-02`, `EP-VEH-01` to `EP-VEH-03`; D-115, D-119), so the mock refuses that role everywhere else, as the API does (D-109).
5. **Branch.** On branch routes (`05` sections 7 to 17): Branch Staff, Instructors and the Vehicle In-charge use their own branch, and an `X-Branch` naming another gives `403 BRANCH_FORBIDDEN`; a Super Admin without a valid `X-Branch` gets `400 BRANCH_REQUIRED`.
6. **Request.** Parse with `request`. A failure → `400 VALIDATION` with `fields`.
7. **Run** the entry and return its answer in the shape of `05`. An Instructor gets the instructor's shape (`12` section 3): every current student of the branch (D-136), no notes, and no money field except `balance_paise`, `extra_class_fee_paise` and `pending_collection_paise` (D-073, D-133). A Vehicle In-charge gets only their own vehicle log entries from `EP-VEH-02`, with `by_vehicle` and `by_driver` `null` (D-109).

### 2.3 Boundaries: the mock is not a second backend

1. It enforces no rule of `04` or `06` beyond what the shared request schema already checks. Soft rules, rule errors and limits appear only through "fail next" (section 2.4). Store look-ups and structural checks required to keep the store and response shapes valid stay in the mock (D-075): sign-in look-ups (`NOT_REGISTERED`, `USER_INACTIVE`; the person is placed in their own area whichever login page was used, D-145), key uniqueness (`EXISTS` for branch slug/prefix, email and category name, plus system-category protection), `NOT_A_LEARNING_STUDENT` on class routes (no `ClassProgress` exists for Licence Only), and `WA_NO_SENDER` on `EP-WA-12`. One limit is also kept, because the screens must show what the person marking a pass reads: the steps of BR-GRP-04, with the daily limit of direct adds (`limit_reached`, BR-WA-52), counted on the sample sender as `added_today` against `adds_per_day` (D-103). One rule is kept for the same reason (D-105): the application number rule BR-STU-20. The mock answers it as the real API will: the skip reason `no_app_no` in `EP-STU-07`, `EP-STU-08` and `EP-STU-21`, and the error `APP_NO_REQUIRED` in `EP-STU-04` and `EP-STU-18`. A missing `dob` in `EP-STU-02` or `EP-STU-19` needs no rule in the mock: the shared request schema refuses it as `VALIDATION`. `dob: null` for a student who has a date of birth is refused by a look-up in `EP-STU-04`. `EP-STU-21` saves the date and moves the stage as BR-STU-21 says. Three more answers are kept (D-108 to D-110), because the screens of the vehicle log and of the money lists must show them: `VEHICLE_LOG_EXISTS` when the vehicle has an entry for that day that is not cancelled (BR-VEH-04, a look-up); the soft rule `START_KM_MISMATCH`, asked when the start km is not the vehicle's last end km and passed when the repeat carries it in `confirm` (BR-VEH-05); and `LINKED_ENTRY` from `EP-TXN-03` and `EP-TXN-04` for a row whose `link` is set (BR-VEH-07, BR-JOB-06). The other rules of `04` sections 11 and 12 (the two days, the balance of a job, the status moves) are checked by the forms and appear in the mock only through "fail next".
2. A write does the least that makes the screen's visible result right: it adds or changes the row, recalculates `paid_paise` and `completed_classes` by adding up, appends an activity entry (a vehicle log entry also adds its linked Petrol and Vehicle maintenance rows, and cancelling it cancels them; a job payment adds its linked income row), and, where the real endpoint would queue a message, appends a message row with status `pending` and returns the documented `message` result. That result is found by plain look-ups: `blocked` or `invalid_number` from the student's flags, `no_sender` when the branch has no sender, `off` when the template is switched off, `already_today` when a balance reminder for that student is already stored for today, otherwise `queued`.
3. Reads are filters, sorts, pages and sums over the store. Dashboard, dues, salary, report and overview figures are sums, so they move when the user adds data. Import validation uses the shared row schema and a phone look-up. The four report kinds of D-111 (`other-income`, `vehicle-log`, `driver-expense`, `paperwork`) are sums over the store like the other eleven, built from the money, vehicle log and job rows, so in `seed` they show the figures of `13` section 5.10. The mock stores no file and runs no scheduler: the Excel file is made in the browser from the answer (D-111). Alerts are returned for the kinds of `04` section 9 that are a plain filter over stored rows.
4. Nothing happens by itself: no scheduler, no reminders, no sending. So no test reminder (BR-WA-63, D-107) is ever queued in mock mode: the Templates page previews both new kinds, the setting `test_reminder` is saved and read back, and the `demo` data set holds one stored message of each of the two kinds (section 2.5). Three timed changes exist so that screens can be seen completing: a sender being linked goes to `connected` 8 seconds after the link request; a group being created goes to `ready` 5 seconds after its batch period is saved, at which moment the members waiting for it are brought in (BR-GRP-04); and a direct add is settled 5 seconds after it was queued (D-103). A settled add puts the member in the group. For the one sample student whom WhatsApp does not let be added (PLK-00012) it sets `add_error` to `refused` and queues the link instead, so that the case can be seen. The case of a number that is not an admin of a pasted-link group is not played by the mock; the screens show its text from `add_error`.
5. Estimates (`EP-WA-12` and every dry run) use 20 seconds per message from now. They say nothing about the real limits.
6. Files: on the web, an uploaded file is kept in memory and returned by `EP-FILE-02`. On Android the mock does not read the uploaded picture: it answers with a key and returns a built-in placeholder picture.
7. Data returns to the chosen data set when the app reloads. The signed-in user survives a reload: on the web through `options.remember` (session storage key `pm.mock.user`), on Android because the stored token `mock.<email>` still names the user.
8. The mock never ships. A production web build and an Android release build contain none of it (T-MOCK-03).
9. Every answer is typed with the shared response type, and the web client parses answers with the shared schema in development builds (`09` section 2). A mock answer that leaves the contract fails at once.
10. **Password sign-in (D-115).** Every sample user, in every data set, has the sample password `pulikkal123` and, as user ID, the part of the email before `@` (`owner`, `staff.a`, `instructor.a`, `vehicle.a` and so on). The mock keeps the answers the screens must show: `BAD_CREDENTIALS`, `ACCOUNT_LOCKED` after 5 wrong passwords in a row (for 15 minutes), `WRONG_PASSWORD`, `USERNAME_TAKEN` and `RESET_LINK_INVALID`, and the sign-in look-ups of rule 1. It hashes nothing and sends no email: `EP-AUTH-08` prints the reset link to the browser console as `[mock mail] …`, so the flow can be clicked through, and always answers `{ ok: true }`. The limit of 3 emails an hour and the revoking of other sessions are not played.
11. **Push and updates (D-118, D-119; stage F28).** The mock has the two push routes, `EP-PUSH-01` and `EP-PUSH-02`: they check the body with the shared schema and the role as every route does, answer `{ ok: true }` and keep nothing. **The mock sends no push**, and the Android app in mock mode makes no native call: it asks no permission, gets no token and checks for no update, so the alerts question, the "Notifications" row and the update rows of `MOB-MORE` do not show there. What a push looks like, and whether an update arrives, is seen only on a real phone (`13` section 9, steps 38 and 39). Case T-MOCK-06.
12. **Deleting a student (D-120; stage F29).** The mock has `EP-STU-22`. It checks the body with the shared schema and the role as every route does, and keeps two answers the screens must show, both plain look-ups: `VALIDATION` on `code` when the typed code is not the student's code (letter case ignored), and `CASH_NOT_HANDED_OVER` while a cash payment of the student taken by an instructor is not cancelled and not handed in. Then it removes from the store the student with their payments, class entries, group membership, Road Safety Class attendance rows and messages, leaves every other student and the other branch as they are, appends the activity entry `student.delete` ("Deleted {name} ({code}): {reason}") and answers `204` with no body; a second call answers `404 NOT_FOUND`. A stored hand-over keeps its amount, and its `deleted_paise` and `count` follow `05` section 3. The mock runs no trigger and sends no push. Case T-MOCK-07.
13. **Starting password (D-121).** The mock keeps what the screens must show, all of it plain look-ups on the stored user. `EP-ADM-05` with a `password` stores it and marks the user `must_change_password`. `EP-ADM-06` with `new_password` stores it, marks the flag, clears the count of wrong passwords and the lock, drops the tab's remembered user when it is that person, and appends the activity row `user.password_set` ("Set a starting password for {name} ({email})"), with no `user.update` row when nothing else was sent; for the caller's own account it answers `VALIDATION` with `fields.new_password`. The answers of `EP-ADM-04` to `EP-ADM-06` carry `password_state` and `locked`. `EP-AUTH-04` answers `must_change_password`; while it is true `EP-AUTH-10` checks no current password, and a success there, or `EP-AUTH-09`, clears it. The mock hashes nothing (rule 10), and it does not revoke an Android token (`mock.<email>`). No sample user of any data set has a starting password: the forced dialog is seen by adding a user with one or by "Reset password", and it is gone when the data is reset. Case T-MOCK-08.
14. **Groups: who has joined (D-129; stage F30).** The mock keeps what the screens must show, all of it plain look-ups and filters over the stored members and students. `group.state` and `group.wrong_gender` on `EP-STU-03` and on the rows of `EP-STU-01`, and `state` and `wrong_gender` on `GroupMember`, are derived by the one shared function of BR-GRP-17 (an instructor's `StudentLite` has none). `EP-GRP-05` answers `GENDER_REQUIRED` for a named student with no gender, and `EP-STU-04` answers `group_mismatch` as `05` says. `EP-GRP-12` filters the stored students (current, not archived, no group, the group's gender, oldest first, 200 at most) and `EP-GRP-13` walks the members in the order of BR-GRP-16, with the sample sender's `adds_per_day` and `added_today` as `limit_reached` already uses them (rule 1), so that both dialogs show adds, links, skipped students and `remaining`; their real answers write members, `add_member` and `group_invite` messages and an activity entry (`group.place_waiting`, `group.bring_in`). The alerts `GROUP_TO_ADD` and `GROUP_WRONG_GENDER` and the second sentence of `STUDENT_NO_GROUP` are plain filters (rule 3). The setting `groups.auto_check` is saved and read back. **Nothing runs by itself** (rule 4): no daily check is queued and no push is sent. Case T-MOCK-09.
15. **Sign in with an emailed code (D-131).** `EP-AUTH-12` answers `{ ok: true }` for everyone and, for a listed active user, keeps a code on the stored user and prints `[mock mail] to {email}: sign-in code 123456` (the code is always 123456, so the screen can be clicked through; it lives 10 minutes, works once, dies after five wrong tries). `EP-AUTH-13` answers like `EP-AUTH-07` (the same `finishSignIn`) and `CODE_INVALID` otherwise. The 30-second and 5-an-hour limits are not kept in the mock. Case T-MOCK-10.

16. **Collections that wait for approval (D-133).** The mock has `EP-PAY-13` to `EP-PAY-15` and the changed `EP-PAY-09` and `EP-STU-19`. A request from an instructor stores one pending record and changes no payment, no receipt counter, no message and no `paid_paise` (under ₹1 it answers `VALIDATION` as the server does; the cap of BR-FEE-15 appears only through "fail next", rule 1; D-139); the student's balance stays; `StudentLite.pending_collection_paise` is the sum of that student's pending records. Approve checks the role (only staff and the Super Admin), checks the balance again (`AMOUNT_EXCEEDS_BALANCE`), then in one step stores the payment with `collected_by` = the instructor, the next receipt number, a `payment_received` message (`message: "queued"`), for cash one hand-over, and marks the record approved; a second approve answers `WRONG_STATUS`. Reject stores the reason and nothing else. `EP-STU-22` answers `COLLECTION_PENDING` while a record waits. The push events of BR-PSH-02 are not mocked (no push in mock mode).

17. **No assigned instructor; students added by instructors wait (D-136).** An instructor's `EP-STU-01`, `EP-STU-03`, `EP-DASH-02` and `EP-DASH-04` cover every current student of the branch (active and not past, of every type; `classes` null for Licence Only), and the class, stage and collection routes accept any of them; a past or archived student answers `FORBIDDEN` (a look-up). The mock has `EP-STU-23` to `EP-STU-25` and the changed `EP-STU-19`. `EP-STU-19` stores one pending record with the form as sent and changes nothing else: no student, no code, no group, no message, no collection request. `EP-DASH-02` answers `pending` from the records of that instructor. `EP-STU-23` lists them for staff. `EP-STU-24` checks the role, then in one step does what the mock's `EP-STU-02` does (the next code, the student with the discount, the group placement, the welcome message row with `message: "queued"`), stores one pending collection (rule 16) when the form has a payment, and marks the record approved; a second approve or reject answers `WRONG_STATUS` (a look-up, as in rule 16). `EP-STU-25` stores the reason and nothing else. The alert `STUDENTS_TO_APPROVE` is a plain filter (rule 3); `NO_INSTRUCTOR` is never answered. Soft rules and `AMOUNT_EXCEEDS_BALANCE` at approval appear only through "fail next" (rule 1). No push is sent (rule 11). A new instructor added with `EP-STF-02` gets `collect_fees` and the three `add_students` types on. Case T-MOCK-12.
18. **The receipt PDF for WhatsApp (D-138).** `EP-PAY-16` checks the role (staff and the Super Admin), that the payment is a `payment` of the branch and not cancelled, and that the file's type is `application/pdf` and it is at most 2 MB (the mock does not read the bytes); it remembers the first file per payment in memory and answers 204 (a second upload changes nothing). Nothing else reads it: the mock has no gateway.
19. **Road Safety messages go to groups (D-143).** `EP-SAF-02`, `EP-SAF-06` and `EP-SAF-09` keep the class's groups (`groups` in `SafetyClass`; an unknown or archived group is ignored) and add one `safety_class_reminder` outbox row for each group that has a link, with `target_type` `group`, no student and `group_name`. `EP-SAF-04` and `EP-SAF-05` with `notify` add the changed or cancelled row for each group and none to a phone; `EP-SAF-04` rewrites the text of a first message still `pending`, and `EP-SAF-05` cancels it. The mock has no scheduler and no gateway: a reminder is never queued and a row never changes status by itself.
20. **Road and ground classes (D-147).** The mock keeps `ground_total` on the stored student and `class_type` on each class entry (default `road`), derives `ground_completed` from the entries, and gives `ClassProgress` both numbers. `EP-CLS-02` and `EP-CLS-03` take `class_type`; `EP-STU-04` takes `ground_total`; the settings hold `road_classes` and `ground_classes`, and a new student starts from them. The caps of each kind are not enforced (rule 1); the screens disable the buttons themselves.
21. **Staff pause and disconnect (D-148).** The mock has `EP-WA-15` and `EP-WA-16` for the branch's sender: pausing sets `paused` with reason `manual`, resuming clears it, and disconnecting sets the sender `unlinked` at once, as its `EP-ADM-15` does (the mock has no gateway). `desired` is in the `EP-WA-01` sender.
22. **Staff records of logins (D-149).** `EP-ADM-05` and `EP-ADM-06` take `phone` and `monthly_salary_paise`: the mock adds a staff record to that branch's store as its `EP-STF-02` does (the user's name, the designation by role, an instructor only for an instructor, joining date today) and links it both ways; `staff_id` links a chosen record as before, for office staff too. The mock checks no more than the schemas (rule 1).
23. **Retest and reissue prices (D-150).** The seed's licence classes carry `retest_fee_paise` and `reissue_fee_paise`; `EP-SET-02 licence_classes` keeps the two prices stored for a code when an item leaves them out, as the server does. Adding either fee is the fee change of `EP-STU-04`, already in the mock.

If a screen cannot be shown properly within these limits, the builder reports it. The `architect` decides whether the mock grows or the check waits for the real API.

### 2.4 Mock controls

Exported as `controls` (`get()`, `set(values)`, `reset()`). On the web also available as `window.__mock` for the end-to-end tests.

| Control | Values | Effect |
|---|---|---|
| Data | `demo` (default), `seed`, `empty` | Which data set of section 2.5 is loaded. Changing it reloads the store |
| Speed | `normal` (default, 150 to 400 ms), `slow` (2,000 ms), `instant` (0 ms) | Delay before each answer |
| Offline | off (default), on | On: every request fails as with no internet |
| Fail next | off (default), or `{ on: "save" \| "load", code, soft? }` | The next request that changes data (`save`) or reads data (`load`) is answered with `code` from `05` section 2, using its status and its message from `errors.ts`. Once only. With `CONFIRM_REQUIRED`, `soft` lists the soft-rule codes returned in `confirm`; the repeat that carries those codes in `confirm` succeeds |
| Reset data | action | Reloads the chosen data set |

### 2.5 Data sets

| Data set | Contents | Used for |
|---|---|---|
| `seed` | Exactly the seed of `13` section 2 (A01 to A16, the instructor permissions, the dates of birth, application numbers and learner's test dates of D-105 and D-106; the Vehicle In-charge `vehicle.a@test`, the three vehicles, the vehicle log entries L01 to L08 and the paperwork jobs J01 to J06 of D-108 to D-110), with settings, categories and templates as `03` section 4 seeds them | End-to-end tests, so the same expectations hold later on the real API |
| `demo` | `seed` plus the rows below | Looking at the app; the responsive check |
| `empty` | Branches, users, staff with logins, settings, categories and templates only. `settings.vehicles` is empty, so the Vehicle In-charge reads "No vehicles yet" | Empty states |

Rows added by `demo`, in each branch:

| Area | Rows |
|---|---|
| Expenses, this month | One entry in each seeded expense category except Salary and Petrol; two Petrol entries for vehicle `KL10AB1234` with litres and rising odometer readings |
| Other income, this month | One entry |
| Salary | An advance to Arun in the current month; a full salary to Suresh for the previous month |
| Fees taken by instructors (D-073, before D-133) | Arun took ₹2,000 in cash from A02 three days ago, handed in yesterday (one hand-over); ₹1,000 in cash from A02 yesterday, still with him; ₹500 by UPI from A04 today. Each is a payment with a receipt number and `collected_by_staff_id` = Arun, and a `payment_received` message. `branch2` gets the same with its own instructor |
| Collections waiting (D-133) | Arun has two requests waiting in `pulikkal`, for two current students whose balance is at least the amount: ₹1,000 in cash requested yesterday, and ₹500 by UPI requested today, so "To approve", Approve and Reject can be tried. Those balances do not include them. `branch2` has none |
| Students waiting (D-136) | Arun has added one student in `pulikkal` who waits for approval, sent yesterday: a Learning + Licence boy, licence class `LMV`, with ₹1,000 taken in cash. So the dashboard's "To approve" list shows him together with the two collections, and Arun's Home shows "Waiting for approval". `branch2` has none |
| UPI QR (D-073) | `pulikkal` only: a sample picture (a plain square with the words "Sample UPI QR"), so the shown case and the not-shown case can both be seen |
| Vehicle log and paperwork (D-108, D-110) | Nothing beyond the seed: its week of entries and its six jobs are dated from the device's clock, and no vehicle has an entry for today, so the in-charge can add one. `branch2` has none |
| Messages | For students of the seed, one message in each status of `03` section 3.9, across at least four template kinds, with Malayalam bodies rendered from `template-defaults.ts`; and one `learners_test_reminder` and one `driving_test_reminder` (D-107), because the mock has no scheduler to queue them |
| Dashboard trend | A fixed series for the five months before the current one. The current month is always added up from the store |
| Groups (D-129) | One girl, A13, is a member of the Boys group, link sent and not joined: the "Wrong group" student of the screens (the seed itself has none, `13` section 2) |
| Senders (central) | A second sender, "Spare number", `unlinked`. A link request for it returns to `unlinked` after 10 seconds, so the "timed out" state can be seen |

Dates written as "today + n" in `13` section 2 are worked out from the device's clock. The end-to-end tests fix the browser clock to the test clock of `13` section 1.

### 2.6 Local test sign-in

`POST /api/test/session` (`05` section 4) is answered by the mock exactly as the local API answers it. It is the only way to sign in during this track.

## 3. Mock mode in the web app

| Topic | Rule |
|---|---|
| Start | `pnpm dev:mock` at the root runs `vite --mode mock` in `apps/web`. `apps/web/.env.mock` holds `VITE_API_MODE=mock` and nothing else; it is committed (the ignore rule for `.env*` files gets an exception for it). To open the app from a phone on the same Wi-Fi: `pnpm --filter web dev:mock --host` |
| Install | `apps/web/src/main.tsx`, before the first render: when `import.meta.env.VITE_API_MODE === 'mock'`, import `@pulikkal/mock-api` with a dynamic `import()` and call `installMockApi({ remember })` |
| Imports | No other file in `apps/web` imports the mock package, except `src/dev/mock-controls.page.tsx` and test files |
| Mark | In mock mode a CMP-Badge with tone `warning` and the text "Mock data" sits beside the logo in CMP-TopBar and on the login card, so a screenshot is never taken for real data |
| Developer pages | Registered only when `import.meta.env.DEV` is true or the app is in mock mode; each is a lazy route; none is in the sidebar. In those modes the profile menu shows the item "Developer pages", which opens `/dev/mock` |

| Path | Page file | Owner | Shows |
|---|---|---|---|
| `/dev/mock` | `apps/web/src/dev/mock-controls.page.tsx` | `web-builder` | The controls of section 2.4, the signed-in user, links to the two galleries |
| `/dev/components` | `apps/web/src/components/ui/gallery.page.tsx` | `design-system-builder` | Every `CMP-` component in every variant, size and state |
| `/dev/motion` | `apps/web/src/components/motion/gallery.page.tsx` | `motion-builder` | Every `M-` pattern with a replay button and a reduced-motion switch |

**Local sign-in panel** on SCR-LOGIN, shown when `import.meta.env.DEV` is true or the app is in mock mode, under the heading "Local sign-in (not on the live site)":

- CMP-Select "Sign in as" listing the users of `13` section 2 by name, role and branch (the Vehicle In-charge `vehicle.a@test` among them, D-109), and a CMP-Input for any other email.
- CMP-Button primary "Sign in". It calls the test route with `{ email, client: "web" }`. Success is handled exactly like a successful `EP-AUTH-01`. Errors use the text table of SCR-LOGIN.
- In mock mode Google's script is not loaded and Google's button is not drawn; the panel takes its place. In local development against the real local API both are shown.

**Scripted screen check (D-070).** `pnpm e2e:mock` also runs `e2e/responsive.spec.ts`. It opens every entry of `e2e/screens.ts` (screen ID, address, signed-in user, data set) at 360, 768, 1024, 1280 and 1920 px, checks T-UI-01, T-UI-02, T-UI-03 and T-UI-16 of `13` section 8, and saves a picture of each case as `docs/reports/screens/<screen ID>-<name>-<width>.png` (the folder is not committed). The builder of a screen adds its entries: one for each role that may open it, and one with the `empty` data set for a list screen. One screen is run with `pnpm e2e:mock --grep SCR-DUES`. The check starts its own dev server on port 5183 and drives the Chrome installed on the computer.

**End-to-end tests on the mock.** `pnpm e2e:mock` runs the Playwright projects of `13` section 1 against `pnpm dev:mock` with data `seed`, speed `instant` and the browser clock fixed. The specs are the ones that later run against the real API with `pnpm e2e`; only the address they open differs. They sign in by calling the test route from the page.

## 4. Mock mode in the Android app

| Topic | Rule |
|---|---|
| Switch | The app is in mock mode when `EXPO_PUBLIC_API_MODE` is `mock`. During this track `apps/mobile/.env.development` sets it, so `pnpm --filter mobile start` opens in mock mode **(check)**. The file holds only that line and is committed |
| Install | `apps/mobile/src/api.ts`, before the first request, under the same condition: load `@pulikkal/mock-api` and call `installMockApi()` |
| Google library | `@react-native-google-signin/google-signin` is loaded inside the function that starts a real sign-in, never at the top of a file. Mock mode therefore runs in Expo Go, with no development build (D-059) **(check)**. While this track is open the library is not installed at all: the function that starts a real sign-in is a stub, and the library is added with real sign-in in the backend track |
| Local sign-in | MOB-LOGIN, in mock mode or when `__DEV__` is true: under the Google button, a list of the users of `13` section 2, the Vehicle In-charge among them (D-109). In mock mode the Google button is shown but disabled. Tapping one calls the test route with `{ email, client: "android" }`; the returned `token` goes to secure storage and the app continues as in `10` section 4, step 5 |
| Mark | "Mock data" badge in every tab header |
| Controls | MOB-MORE shows a "Mock controls" group in mock mode: Data, Speed, Offline, Fail next (code from a list), Reset data |
| Running it | Expo Go on a phone on the same Wi-Fi as the computer, or an Android emulator |
| Screenshots for the checker | With the phone or emulator connected by USB debugging: `adb exec-out screencap -p > shot.png`. Screen size and font size are changed with `adb shell wm size`, `adb shell wm density` and `adb shell settings put system font_scale 1.3`, and put back afterwards **(check)** |
| Not used in this track | Expo's build service, an Expo account, a local Gradle build. A local Android build can fail in a folder whose path contains spaces; if one is ever needed, build from a copy in a path without spaces |

## 5. The `[m]` mark

A task box in `14` has three states: `[ ]` open, `[m] date` done on the mock API, `[x] date` done.

| Kind of task | Mark it gets in this track |
|---|---|
| Its acceptance line does not need the API: workspace, shared helpers, schemas, tokens, permission table, design system, motion, the mock itself | `[x]` when the acceptance line is met |
| A web or Android screen task, or any task whose acceptance names the real API, staging or a device build | `[m]` when the evidence below is in the report |

Evidence for `[m]`:

1. The component tests named in the task pass. `pnpm lint`, `pnpm typecheck` and `pnpm test` pass for the workspace.
2. Every row of the Actions table of each screen in the task was carried out on the mock API: the success feedback was seen, and each failure text in the screen's table was seen by using "fail next".
3. The loading, empty and error states of each list were seen (Speed `slow`, Data `empty`, Fail next on `load`, Offline).
4. Web: the screens were walked as every role that may open them at 360 and 1280 px. Android: on a small and a large screen size.
5. The report lists what could not be seen on the mock and why.

Where the tool that runs the task has no browser (the OpenCode steps of D-069), the evidence is given this way instead:

| Point | Evidence without a browser |
|---|---|
| 2 and 3 | Component tests that carry out each Actions row and show each failure text and each list state on the mock API, using its controls. A row or text no test reaches is listed in the report as not seen |
| 4 | The scripted screen check of section 3 passes for every entry of the task's screens, and the report names the saved pictures for the owner to look at |
| What a script cannot judge | Whether the screen looks right, long content, keyboard order, and every Android screen: the owner looks, using the "Look at it yourself" list of the stage. The report says plainly that nobody has looked yet |

Rules:

- Inside this track, a dependency on an API task counts as met when the mock routes for its endpoints exist, and a dependency on a phase gate is ignored. Dependencies on other tasks of the track count as met by `[m]` or `[x]`.
- For a phase gate, `[m]` counts as open.
- Stage reports are `docs/reports/frontend-F##.md` (written by the `orchestrator`); a checker's report for a stage is `docs/reports/frontend-F##-<agent>.md`. When a stage is run in steps (D-069), its last step writes the checker findings as sections of the stage report, one section per checker role, and no separate checker files.
- The list of steps, with a tick for each finished one, is `docs/reports/frontend-steps.md`.

## 6. From `[m]` to `[x]`

This happens in the backend track, phase by phase:

1. When the API tasks a screen task depends on are ticked, its owner runs the app against the local API (`pnpm dev`) and repeats the task's acceptance line from `14`.
2. A difference between mock and API is fixed in the screen or in the mock. The contract in `05` changes only through the `doc-change` skill.
3. `qa-tester` runs the same end-to-end specs with `pnpm e2e`.
4. The `orchestrator` changes `[m]` to `[x]` with the new date.

The mock package stays in the repository afterwards as the data source for web component tests (`13` section 1).
