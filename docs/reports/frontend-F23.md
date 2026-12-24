```text
Stage:            F23
Result:           done on the mock API and in the web app; the Android part is built, compiles and bundles but was not seen on a phone (partial for that part). The real API holds only the role catch-up (P1-T21)
Tasks:            F23-S01 to F23-S08 and F23-S10 (docs/reports/frontend-steps.md). F23-S09 (backend-prompt.md) was not done: the file is not in the repository (see "Not verified")
Built:            RC / vehicle paperwork jobs (web and Android); a fourth login, Vehicle In-charge, that sees only the vehicle log; the daily vehicle log (date, vehicle, start and end km, fuel with litres, other expenses) counted in branch expenses at once and shown to staff and the owner by vehicle and by driver
Commands:         see "Checks run" below
Seen in browser:  the whole browser suite at 360, 768, 1024, 1280 and 1920 px; new flows T-E2E-22, T-E2E-23, T-E2E-24
Checker findings: code-reviewer: no must-fix defect, four duplication notes. isolation-and-money-reviewer: no leak; one real defect in the API catch-up, fixed
Decisions:        D-108 (paperwork jobs), D-109 (fourth role), D-110 (vehicle log), D-112 (build method, one catch-up step under apps/api)
Not verified:     see "Not verified" below
Needs from owner: see "For the owner" below
Look at:          pnpm dev:mock (web; sign in as vehicle.a@test with the local sign-in), pnpm --filter @pulikkal/mobile start (Expo Go)
```

# Stage F23 · paperwork jobs, the Vehicle In-charge login and the vehicle log

Built under D-112: each step by the agent that owns the folder, checked and committed by the orchestrator.

## What the owner asked for, and what was built

| Asked on 2026-12-23 | Built |
|---|---|
| A new thing for vehicle ownership change, RC work, HP, licence renewal, brake, fitness | A paperwork register: customer, phone, vehicle number, kind of work (a list with a standard fee, edited in Settings), agreed fee, payments, balance and a status (received, submitted at RTO, finished, delivered, or cancelled). Payments are income rows, so they show in "Other income" and in the branch totals. Web and Android |
| One more login for vehicle expenses: date, starting km, ending km, diesel or petrol, other expenses; also shown on the branch page for staff and admin | The login is called **Vehicle In-charge**. It sees only the vehicle log. One entry for each vehicle and day (today or yesterday); the entry counts in expenses at once; the in-charge cannot change or cancel it, staff and the owner cancel with a reason. A "Vehicle log" tab on the Money page shows totals, cost per km, by vehicle and by driver ("Driver expense") |

## What changed, by area

| Area | Change |
|---|---|
| Documents | D-108 to D-110; BR-VEH-01..08, BR-JOB-01..08; EP-VEH-01..04, EP-JOB-01..06 (127 endpoints); errors `LINKED_ENTRY`, `VEHICLE_LOG_EXISTS`; soft rule `START_KM_MISMATCH`; tables `vehicle_logs`, `paperwork_jobs`; test cases T-VEH, T-JOB, T-ROLE-18..21, T-ISO-11, T-E2E-22..24 |
| Shared | The fourth role; the permission lists renamed so the old three-role list `ALL` is gone (`SA_ST_IN` and `ANY_SIGNED_IN`); the vehicle log and job schemas, client methods and rules |
| API (the one catch-up, P1-T21) | The role and staff-link CHECKs, EP-ADM-05/06, test seed and role matrix. The new tables and endpoints are backend tasks P6-T18 to P6-T21 |
| Mock API | Both modules, linked money rows, the new seed (Ravi the in-charge, three vehicles, entries L01 to L08, jobs J01 to J06) |
| Web | Every "not an instructor" check rewritten as a named list; the in-charge's one screen; Money tab; two Settings lists; the paperwork register |
| Android | A `(vehicle)` route group; the Vehicle log view in Money; Paperwork screens under More |

## Checks run

| Check | Result |
|---|---|
| `pnpm typecheck` / `pnpm lint` | pass (last run before the F23 review fixes; the fixes were checked by eslint and the API tests) |
| `pnpm test` | all pass in the last full run (798 of 802 before the web steps, the four then fixed); web vitest after the register: 66 files, 309 tests |
| `pnpm --filter @pulikkal/api test` | 7 files, 30 tests, pass, with the new cases |
| `pnpm e2e:mock --workers=2` (whole suite) | 595 passed, 3 skipped, 2 failed. The two are SCR-MONEY vehicle-log-empty at 768 and 1024 px; both pass when run alone at all five widths (load flake, the machine was busy with reviewers) |
| Mobile: typecheck, 128 tests, `expo export --platform android` | pass |

## Defect found by the review, and fixed

`EP-ADM-06` checked the staff link on every change of a user. A Vehicle In-charge whose staff record had been made inactive (the person left) could not be renamed or switched off. Now the check runs only when the role, the staff record or the branch changes. An in-charge moved to another branch must also be given a staff record of that branch, instead of silently keeping an id that points at someone else there. Two tests added.

## Not verified

- No Android screen was seen on a phone or emulator.
- The real API does not have the tables, endpoints or triggers of this stage yet (P6-T18 to P6-T21). Only the role catch-up is real and tested.
- `responsive-checker` was not run. The scripted screen check at five widths with the axe check passed for every new screen.
- `backend-prompt.md` is an untracked file in the owner's checkout, not in this branch, so it was not updated (F23-S09).
- No manual walk in a browser with a keyboard only.

## Notes from the reviews, not done

- Three near-identical "reason" dialogs, a second list editor in Settings beside the licence-classes one, the payment-method list copied three times and a one-line alias in `haptics.ts`. They work; merging them is a small clean-up.
- Android edit form: emptying a set date of birth is ignored silently, the web form says "Enter the date of birth."
- The database triggers of docs/03 do not stop a row in the Paperwork category without a job. The API rule (`CATEGORY_NOT_ALLOWED`) must carry it in P6-T21.
- The in-charge's "My entries" table on web uses the scrolling table variant, which docs/07 reserves for reports; the default table has no keyboard-reachable scroll frame. The design system needs one or the document needs to allow it.
- The mock's EP-VEH-04 never answers `ALREADY_VOIDED`, and EP-SET-02 does not refuse a changed or removed vehicle number that is in use. Both are only reachable through "fail next".

## For the owner

1. Please give the real vehicle numbers (with petrol or diesel), the kinds of paperwork with their fees, and the Gmail address of each Vehicle In-charge. The sample values are placeholders.
2. Please confirm the in-charge may not cancel their own wrong entry (the office does it). If a same-day correction is wanted, it is a change to D-110.
3. The Owner creates the login on the Users screen: choose "Vehicle In-charge" and a staff record that has no login yet.
