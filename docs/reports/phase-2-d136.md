Task:        P2-T25, P2-T26, P2-T27 (D-136: no assigned instructor; a student an instructor adds waits for approval)
Status:      done. Not deployed: the test server still runs the code from before D-136.
Changed:     Step 1 and 2, contracts, mock and server (commit a966dee)
             - packages/shared/src/schemas/students.ts, payments.ts, dashboard.ts, staff.ts, types.ts, permissions.ts, client.ts and their tests
             - packages/mock-api/src/seed.ts, store.ts, derive.ts, routes/students.ts, classes.ts, payments.ts, dashboard.ts, staff.ts, types.ts
             - packages/mock-api/src/routes/d136.test.ts (new) and the mock tests that held the old instructor view
             - apps/api/migrations/branch/0010_d136_pending_students.sql (new), apps/api/src/db/branch.schema.ts
             - apps/api/src/modules/students/pending.service.ts (new), service.ts, routes.ts, mappers.ts, queries.ts, delete.service.ts
             - apps/api/src/modules/classes/service.ts, payments/collections.service.ts, dashboard/alerts.service.ts, queries.ts, service.ts
             - apps/api/src/modules/push/daily.ts, events.ts, receivers.ts, text.ts; apps/api/src/modules/staff/mappers.ts, queries.ts, service.ts
             - apps/api/test/students/pending-students.test.ts (new) and fourteen existing test files
             Step 3, web (commit 42cd5cb)
             - apps/web/src/features/dashboard/pages/dash.page.tsx, dash-instructor.page.tsx
             - apps/web/src/features/payments/components/to-approve.card.tsx (the student rows)
             - apps/web/src/features/students/components/student-form.dialog.tsx (approve mode, no Instructor field), reject-student.dialog.tsx (new), StaffStudentActions.tsx, api.ts
             - apps/web/src/features/students/pages/students.page.tsx, student-profile.page.tsx
             - apps/web/src/features/classes/components/add-student.dialog.tsx, MyStudentCard.tsx, MyStudentDrawer.tsx, ClassesTab.tsx, extra-class.dialog.tsx, api.ts; pages/my-students.page.tsx
             - apps/web/src/features/staff/pages/staff.page.tsx, staff-detail.page.tsx, components/staff.dialog.tsx, permissions.card.tsx
             - apps/web/src/components/shell/nav-config.ts, apps/web/src/lib/query-keys.ts
             - dash-d136.test.tsx and instructor-d136.test.tsx (new) and the component tests that held the old texts
             Flows (commit 4ad3e71)
             - e2e/flows/t-e2e-36.spec.ts (new); t-e2e-05, 16, 17, 20, 24, 30 and android-shell.spec.ts; e2e/real/phase-1 to 3
             Step 4, this report, docs/14-build-plan.md (P2-T25 to P2-T27, counts 27 and 231) and the sentence of rule 3 in AGENTS.md
Tests:       Each file was run on its own; the whole `pnpm test` was not run.
             - packages/shared: `tsc --noEmit` clean; `npx vitest run` → 35 files, 276 tests passed
             - packages/mock-api: `tsc --noEmit` clean; `npx vitest run` → 26 files, 215 tests passed (d136.test.ts: 4)
             - apps/api: `tsc --noEmit` and `eslint apps/api/src` clean; every test file one at a time, 41 files, 212 tests passed:
               students/pending-students 13 (new) · push/push 17 · groups/d129 18 · payments/pending-collections 12 · db/migrations 7 · students/delete-student 6 ·
               classes 5 · students/students 5 · payments/payments 5 · dashboard/d116 5 · matrix/roles 4 · dashboard/dashboard 3 · matrix/isolation 3 ·
               wa/wa-limits-and-flows 3 · groups/groups-and-placement 2 · students/settings 2 · students/staff 1, and the 24 other files (admin 5, vehicle-incharge 4,
               auth-guards 11, google-auth 6, login-code 7, password-auth 19, password-unit 10, reconcile 2, auto-check 3, wa-add-retry 1, jobs 2, salary 1,
               transactions 2, groups-not-joined 2, reminders 3, reports 1, safety 2, files 1, import 3, vehicle-log 2, any-hour-receipts 2, gateway-state 2,
               receipt-pdf 7, wa 3)
             - apps/web: `tsc --noEmit` and `eslint apps/web/src e2e` clean; `tsc -p e2e` clean. The 40 test files of the touched features one at a time:
               33 passed, 7 failed on the old behaviour (the label "My students", the old add dialog, the Instructor field, the old +1 body; and one CommandMenu
               timeout under load). After the changes the 18 changed or affected files, one at a time → 18 files, 109 tests passed (CommandMenu 2 of 2);
               new: dash-d136 4, instructor-d136 2
             - `pnpm e2e:mock` for t-e2e-36, 05, 16, 17, 20, 24, 30, 35 and android-shell → 30 passed, 6 skipped (the Android shell checks run at 360 px only);
               t-e2e-05 with `--repeat-each=2` → 6 passed
Verified:    In the Workers test pool, on real D1 with the migrations applied:
             - An instructor's request writes one `pending_students` row, its audit row and the idempotency row, and nothing else (the row count of every table and
               the student counter read before and after); a replay writes nothing; EP-DASH-02 `pending` holds only the name, type, class, time and the money taken,
               and the student is in no staff list, search or dues list (T-STU-47).
             - The approval: the discount needs its reason; then one batch writes the student with the next code, the fee after the discount, no instructor, the
               group, one `welcome:{uid}` row, the pending collection dated when Arun asked, the decided row and one `student.create` naming Arun and the group;
               a replay answers the same (T-STU-48). `DUPLICATE_PHONE` asks; a fee below the money taken answers `AMOUNT_EXCEEDS_BALANCE` (T-STU-49).
             - Reject needs 5 characters and writes nothing else; a second decision, and an approval racing a rejection, end in one 200 and one `WRONG_STATUS`,
               with the counter and the welcome moved at most once (T-STU-50, 51). The guard triggers refuse every change but the one decision, and every delete
               (T-STU-52); `EP-STU-22` takes the approved row and leaves a rejected one and the audit rows (T-STU-53).
             - Branch separation and roles of EP-STU-23 to 25 (T-ISO-13, T-ROLE-24); the wider view: A05 and A07 read, A05 `classes` null and fee 0, a request for
               Licence Only, a class and its reduce with Arun's staff id, 403 for A09 and A14 with no row (T-ROLE-25); two instructors share the cap (T-FEE-39);
               the switch defaults (T-ROLE-26); `STUDENTS_TO_APPROVE` 2, 1, gone, and no `NO_INSTRUCTOR` (T-DSH-20); "Student to approve" to both staff and the
               owner, "Student rejected" to the instructor only, "Test tomorrow" to every instructor (T-PSH-19, 20, 09, 11, 12).
             On the mock in Chrome at 360, 768 and 1280 px: the whole T-E2E-36 (Arun's list with the Licence Only card, both requests, Home, "To approve" above the
             stat cards, the reject rule, the approve form with the cash line and the discount, the collection and its receipt, Arun's list afterwards), no sideways scroll.
Not verified: - Nothing was deployed, and migration 0010 was not applied to the test server. It must be applied BEFORE the Worker is deployed: the alerts, the
               instructor's dashboard and EP-STU-19, 23 to 25 read or write `pending_students`.
             - The Android app and the Windows app load the website (D-127), so they need no rebuild, but neither was opened.
             - e2e/real phase-1 to 3 were edited (label, "Take fees", no Instructor select) but not run: they need the deployed server.
             - Not tested: T-STU-48 on a database that fails the last statement; the nightly check of T-DSH-20; the EP-GRP-12 and EP-WA-12 reads of T-STU-47.
               T-ROLE-26 ran the data step of 0010 as one statement on the seeded database (Suresh reset to all off), not 0010 on a fresh database, and the
               "switched off" call used Arun, not a new instructor with a login. T-FEE-39 inserted the second instructor's user as push.test.ts does, not through EP-ADM-05.
             - No push was sent to a real phone; the scans ran with a stub for Expo.
Deviations:  None from the documents. Tests: T-E2E-20's row says "Change step by hand" for the student the instructor added, but that student now waits, so the
             refusal is shown on A11 (current, no application number). T-E2E-16 and T-E2E-20 also had steps broken before D-136 (the "WhatsApp group" field gone with
             D-113, the "Change stage" select and the drawer's "Update" gone with D-116); fixed so the flows run.
Needs:       - architect: the wording of the T-E2E-20 row (above); whether the switch defaults written by EP-STF-02 and EP-STF-04 need their own `staff.permissions`
               audit row (none is written; the documents name that row only for a change by the Super Admin); the approval audit row carries `added_by` in
               `after_json` (the documents ask only that the summary names the instructor); `form_json` keeps the body as the schema parsed it.
             - Noticed, not checked: on SCR-STAFF the Active select only fed the "Students assigned" numbers, so it does not filter the rows.
