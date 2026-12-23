```text
Stage:            F22
Result:           done on the mock API and in the web app; the Android part is built, compiles and bundles but was not seen on a phone (partial for that part)
Tasks:            F22-S01 to F22-S06 and F22-S08 (docs/reports/frontend-steps.md). F22-S07 is half done: the backend tasks are in docs/14, but backend-prompt.md was not changed (see "Not verified")
Built:            Date of birth is compulsory when a student is added; the application number is compulsory before the learner's test and the driving test; a learner's test date; two test lists on the dashboards; two test reminder messages and their setting. Web and Android.
Commands:         see "Checks run" below
Seen in browser:  the whole browser suite at 360, 768 and 1280 px, with two new flows (T-E2E-20, T-E2E-21); the dashboard cards photographed at 360 and 1280 px by the web builder
Checker findings: no checker agent in this stage; the reviewers run at the end of F23 (D-112)
Decisions:        D-105 (compulsory fields), D-106 (learner's test date), D-107 (test lists and test reminders), D-112 (how F22 to F24 are built)
Not verified:     see "Not verified" below
Needs from owner: see "For the owner" below
Look at:          pnpm dev:mock (web), pnpm --filter @pulikkal/mobile start (Expo Go)
```

# Stage F22 · compulsory student fields, learner's test date, test lists and test reminders

Built under D-112: the orchestrator gave each step to the agent that owns the folder (architect, contracts-builder, web-builder, mobile-builder), checked the result and committed it.

## What the owner asked for, and what was built

| Asked on 2026-12-23 | Built |
|---|---|
| A student must have the application number, date of birth and name | Name was already compulsory. Date of birth is now compulsory when a student is added, in the office form and in the instructor's short form. The application number is compulsory before a learner's test date, the learner's pass, a driving test date or any later stage, for the types with a licence (the owner's answer: a new student often has no number on the first day). Students added before, or imported, can still be edited without a date of birth |
| The staff dashboard must remind about learner's tests and licence tests | A new learner's test date for each student, set for one student or many. The dashboard shows two lists, "Learner's tests" and "Driving tests", for every student with a test today, tomorrow or in the next 7 days. Instructors see the same two lists for their own students, with no amounts |
| (owner's answer) WhatsApp too | Two new Malayalam messages go to the student the day before the test, at 18:00 by default. The Super Admin can switch them off or change the time |

## What changed, by area

| Area | Change |
|---|---|
| Documents | 17 files. D-105 to D-112; BR-STU-20, BR-STU-21, BR-DSH-08, BR-WA-63; EP-STU-21 (117 endpoints); error `APP_NO_REQUIRED`; skip reason `no_app_no`; setting `test_reminder`; 13 new test cases |
| Shared | Schemas, `needsAppNo`, `testDayBucket`, `upcomingTests`, `client.epStu21`, two template kinds with their default texts |
| Mock API | The rules above, EP-STU-21, the two dashboard lists, the new seed (every student has a date of birth except A08; every licence student has an application number except A11) |
| Web | Student forms, "Set learner's test date" (list and profile), the two dashboard cards on both dashboards, the "Test reminders" card, the two templates |
| Android | The same, on the staff and instructor screens |

## Choices made while building

1. A change that does not alter the stored stage or pass date is not checked for the application number, so an imported student already at "Test scheduled" with no number can still be edited. The real API needs the same reading.
2. The removed card "Tests in the next 7 days with fees due" is fully replaced: the Driving list shows the balance and "Remind" on rows that owe money.
3. On the phone the test lists come after the charts block, not before "Expenses by category" as docs/09 says, because the charts and the expenses are one block. The architect was asked to settle the three small document points found here in F23-S01.

## Checks run

| Check | Result |
|---|---|
| `pnpm typecheck` | pass |
| `pnpm lint` | pass |
| `pnpm test` | 716 passed, 1 failed of 717 (see below) |
| `pnpm --filter @pulikkal/web build` | pass |
| `pnpm e2e:mock` | 548 passed, 3 skipped, 0 failed |
| `pnpm --filter @pulikkal/mobile typecheck`, mobile tests (90), `npx expo export --platform android` | pass |

The one failing test is `apps/api/test/db/migrations.test.ts` (T-OPS-01). It compares the Malayalam text in the SQL seed with the shared default byte for byte; on this Windows checkout git gives the SQL file CRLF line ends (`core.autocrlf=true`), so the comparison fails on a template this stage did not touch. Nothing under `apps/api` changed in this stage except one line in the role matrix list. It is to be fixed in F23-S03.

## Not verified

- No Android screen was seen on a phone or an emulator. Only the rules in `src/lib` have tests.
- Real WhatsApp sending and the scheduler: the mock has none. The two reminders exist as templates, a setting and two stored sample messages.
- The two Malayalam texts were not read by a Malayalam speaker.
- `backend-prompt.md` is not in the repository (it is an untracked file in the owner's checkout), so it was not updated with the new IDs. The backend tasks themselves are in docs/14 (P2-T21, P5-T22, P5-T23, P6-T16).
- 1920 px and keyboard-only use.

## For the owner

1. Please read the two new Malayalam messages on the Templates page ("Learner's test reminder", "Driving test reminder") and correct the wording.
2. With five bulk actions, the selection bar of the students list is tall on a small phone (about 300 px at 360 px width) and covers the lower half of the list until the selection is cleared. It works, but it may need a tidier layout.
3. A reminder already queued is not cancelled when the test date is moved afterwards; a new one is queued for the new date. Say if the old one should be cancelled.

## Notes for the backend track

- New: `students.learners_test_date` and its index, EP-STU-21, BR-STU-20, the `test_reminder` setting, two template kinds, scheduler step 5 (BR-WA-63).
- `apps/api/test/db/migrations.test.ts` expects 10 templates and will need 12 and the ninth settings key when P2-T21 is built.
