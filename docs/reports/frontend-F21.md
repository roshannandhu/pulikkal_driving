```text
Stage:            F21
Result:           done on the mock API and in the web app; the Android part is built, compiles and bundles but was not seen on a phone (partial for that part)
Tasks:            F21-S01 to F21-S09 (docs/reports/frontend-steps.md). P5-T20 (web) and P7-T17 (Android) are marked [m]. The backend tasks for the new rules (P5-T04, P5-T17, P5-T19, P5-T21) are written into docs/14 and are not built
Built:            The WhatsApp group is shown to the person who marks "Learner's passed", and the school's number adds the student to it; the link goes when WhatsApp does not allow the add; at the day's limit office staff take over and are told by the alert; "Add on WhatsApp" for office staff; "Direct adds a day" for the owner; a batch period has no longest length. Web and Android.
Commands:         see "Checks run" below
Seen in browser:  the three changed flows and the whole browser suite at 360, 768 and 1280 px; the changed dialogs photographed at the same widths with a script and looked at by the orchestrator
Checker findings: no checker agent in this stage (D-104)
Decisions:        D-102 (no longest batch period), D-103 (added to the group at the learner's test), D-104 (this stage is built without sub-agents)
Not verified:     see "Not verified" below
Needs from owner: see "For the owner" below
Look at:          pnpm dev:mock (web), pnpm --filter @pulikkal/mobile start (Expo Go), docs/reports/frontend-F18-qa-tester.md rows F12 to F16
```

# Stage F21 · the group at the learner's test: added on WhatsApp, with the group shown first

Built by the orchestrator itself (D-104), in the order documents, shared rules, mock API, web, Android, the backend prompt, checks. No sub-agent was used.

## What the owner asked for, and what was built

| Asked on 2026-12-23 | Built |
|---|---|
| Remove "A batch period can be at most 120 days" | Removed from the rule, the two batch forms and the test case (D-102). The end date must still not be before the start date, and periods must not overlap |
| When someone marks a student as passed, ask for confirmation and show the group, filled in by gender | The dialog of office staff shows the WhatsApp group before the pass is saved, on the group of the student's gender and pass date. Staff and the owner may choose another group of the same gender. An instructor sees the group and cannot change it (the owner's answer) |
| On Yes the student goes into the group | The school's number adds the student directly (the owner's answer), through a new gateway job. No link is sent then |
| If WhatsApp has reached its limit, show that staff can add, and notify staff | A limit for each number, "Direct adds a day" (20 at first, owner only). At the limit nothing is sent: the person marking reads "Office staff will add {name} to {group}", the student is "To add", and the existing alert (the bell on the web, Home on Android) counts them |
| Do it on the frontend, change the plan, edit the backend prompt | Documents, shared rules, mock API, web app, Android app; `docs/14`, `plan.md`; `backend-prompt.md` |

## What changed, by area

| Area | Change |
|---|---|
| Documents | D-102 to D-104. BR-GRP-04 rewritten as one rule for bringing a member into the group; BR-GRP-12 (the group shown first) and BR-GRP-13 ("Add on WhatsApp") new; BR-WA-52 rewritten from "never adds" to the conditions for adding; BR-WA-54 (the `add_member` job) new. `EP-STU-20` and `EP-GRP-10` new, so 116 endpoints. V-22 rewritten (prove direct adding on the spare number first), V-23 new (a group whose link was pasted). Two agent briefs that said the gateway never adds students were corrected |
| Shared rules | The step of a placed student (`adding`, `link_sent`, `waiting_for_group`, `limit_reached`, `needs_staff`, `in_group`); the fields `direct_add`, `added_count`, `add_queued_at`, `add_error`, `adds_per_day`, `added_today`; `learners_passed_on` in the instructor's student shape. Every word the two apps show for these is in `group-rules.ts` |
| Mock API | One helper, `bringIntoGroup()`, used wherever a member comes into a usable group. The daily limit is counted on the sample number. A queued add is settled 5 seconds later. PLK-00012 is the sample student whom WhatsApp does not let be added: he gets the link |
| Web | The staff dialog with a group field for the boys and one for the girls; the result with the step of each student; the instructor's dialog with the group as text and the outcome after saving; "Change stage" to Learner's passed opens the same dialog; the group page with "Add on WhatsApp", "Adding" and the reason; the owner's limits dialog; the adds count on the number card and the WhatsApp page |
| Android | The same on the staff sheet (chips), the instructor's sheet (text), the group screen and the WhatsApp screen |
| `backend-prompt.md` | Stage B07 gains the task P5-T19, the reading list, the checks and the rules for the test on the spare number; B04, B05 and B10 name the new fields |

## Two choices made while building

1. **The button is called "Add on WhatsApp", not "Add to group".** The Students list already has an action "Add to group", which puts a student in a group's list in the software. Two different actions with one name would be confusing, so the new one says what it does.
2. **The outcome stays on the screen with "Done".** A toast on the web and on Android disappears after about 3.5 seconds. The sentence "Today's limit for adding on WhatsApp is reached. Office staff will add Rahul to Pulikkal Boys Dec 2026." must not be missed, so after a pass is saved the instructor's dialog, and both Android sheets, show the outcome and wait for "Done".

## Checks run

| Check | Result |
|---|---|
| `pnpm typecheck` (shared, mock API, web, Android, browser tests) | clean |
| `pnpm lint` | clean |
| `pnpm test` (the whole unit suite) | 121 files, 620 tests, all passed. In stage F20 four web files timed out when the PC was busy; in this run none did. An earlier run of the web tests alone, before the last fixes, had `CommandMenu` time out; it passed when run alone |
| Of these: shared rules | 30 files, 180 tests |
| Of these: mock API | 15 files, 102 tests (12 new, for the new flow) |
| Of these: Android logic | 12 files, 79 tests |
| `pnpm --filter @pulikkal/web build` | passes. First load 239.9 kB gzip (entry 236,418 + login chunk 3,508 bytes) against the limit of 250 kB; it was 239.6 kB. No mock code in the production output |
| `expo export --platform android` (mock mode) | succeeded, also after the last change; one 5.3 MB bundle |
| `pnpm e2e:mock`, the whole suite | 542 passed, 0 failed, 3 skipped (they need the real API), in 6.6 minutes. This run was before the three small fixes found from the pictures |
| `pnpm e2e:mock`, after those fixes: the screen cases of Students, My students, Groups, the group page, the owner's WhatsApp numbers and the WhatsApp page at five widths, and the flows T-E2E-05, 07, 17, 18, 19 at three widths | 95 passed, 0 failed |
| Pictures by a separate script (not part of the project) | The staff dialog and its result, the group page with rows ticked and after "Add on WhatsApp", the limits dialog, the instructor's dialog and its result, and the WhatsApp page. Measured at 360, 768, 1024 and 1280 px: nothing in them is wider than the screen; no table frame scrolls sideways; on a phone the last card clears the bar. Looked at: 360, 768 and 1280 px |

The scripted screen check ran inside the browser suite: no sideways scroll, 44 px touch areas and the accessibility scan, for every page at 360, 768, 1024, 1280 and 1920 px. It opens pages by address, so it covers the changed pages but not the dialogs.

## Defects found by the checks and fixed

| Found by | Defect | Fix |
|---|---|---|
| The new instructor test | After saving, the student was read again, which reset the dialog and wiped the outcome before it could be read | The outcome is cleared only when the dialog opens |
| The new staff dialog test | "Save" stayed disabled for a student who is in a group already, because the dialog waited for groups it would not show | The groups are read only when a group field is shown |
| The full web unit run | A hand-made group in the announcement test lacked the two new fields, so the strict schema refused it | The fixture was completed |
| The type check | The new browser test chose a select option by a pattern; an exact value is needed | Chosen by value |
| Reading the agent briefs | `docs/agents/gateway-builder.md` and `.agents/rules/gateway.md` still said the gateway never adds students to a group. The backend's gateway builder would have stopped on the contradiction | Both now give the conditions of BR-WA-52 and BR-WA-54 |
| Pictures at 768 px, then measured at 768 and 1024 px | On the group page the new row action "Add on WhatsApp" made the To-add table wider than its frame, so the menu with "Move" and "Remove" was pushed out of view | Below 1280 px the two member tables leave out the WhatsApp number (the phone card shows it). Measured afterwards: no table frame scrolls sideways at 768, 1024 or 1280 px |
| Pictures at 360 px | After a pass was saved, the toast lay over the outcome sentence in the instructor's dialog, and over the result list in the staff dialog, for about 3 seconds | No toast when the dialog shows the outcome: its title confirms the save. The same on the two Android sheets |
| Measuring at 360 px | The selection bar of the group page now holds three buttons and is taller than the room left under the list | More room under the list while rows are ticked (`CMP-DataTable`, phone cards). Measured afterwards: the last card ends 60 px above the bar |

## Not verified

- **Real WhatsApp.** Whether adding students directly is safe for a number cannot be tested until the gateway exists. `backend-prompt.md` makes it a test on the spare number, over seven days, before any number of the school (V-22). Until that test passes the school's numbers keep "Direct adds a day" at 0. Adding to a group whose link was pasted is a second open check (V-23).
- **Android on a phone.** Nothing of this stage was seen on a phone. Rows F12 to F16 of the owner's sheet cover it. Row F15 matters most: the group bar now holds three buttons.
- **The real API.** It is not built. The mock settles an add after 5 seconds; the real gateway will take its gap times.
- **The case "the number is not an admin of the group".** The mock does not play it. The screens show its text from the answer, and only the refused case is played and tested.
- **Screen check of the dialogs.** The scripted screen check opens pages by address, so it cannot open a dialog. The changed dialogs, the group page with rows ticked and the limits dialog were photographed by a separate script at 360, 768, 1024 and 1280 px, measured for sideways overflow, and the pictures at 360, 768 and 1280 px were looked at. They were not checked at 1920 px, and no accessibility scan was run on the open dialogs.

## For the owner

1. Walk rows F12 to F16 of `docs/reports/frontend-F18-qa-tester.md` on a small and a large Android phone.
2. The number 20 for "Direct adds a day" is my choice. Say so if another number fits the school better; the owner can also change it for each number in the limits dialog.
3. At the limit nothing is sent, not even the link, because you asked that office staff take over there. If you would rather have the link go by itself at the limit, say so.
4. An instructor cannot choose the group, as you answered. When no batch period covers the pass date, the instructor reads that the office will place the student.
5. The real test of direct adding needs the spare number and two test phones in backend stage B07. One phone must be set to let only its contacts add it to groups.

## Notes for the backend track

- The count of direct adds is in the central database, outside the branch's batch. Read it, queue the job in the branch batch, then raise the count. Two saves at the same moment can pass the limit by a few; the documents accept that.
- `EP-STU-18` is built in stage B04, before groups exist. Its answer must already carry `placement: null` and `unplaced: null`: the shared schema is strict and the apps read both fields.
- The cases T-GRP-01 to 22 prove the link path and run with `adds_per_day` = 0. T-GRP-23 to 31 run with 20.
- `backend-prompt.md` is still not in git. It was edited in place and left uncommitted, as it was.

## Follow-up, 2026-12-23: the backend prompt checked against the documents (F21-S09)

The owner asked whether `backend-prompt.md` is right. I had edited the parts that this stage touches and had not checked the whole file. It was then checked with a script against `05`, `13` and `14`.

What the check covered: every task of `14` that is still open is named in a stage, and no stage names a task that does not exist; the agent named for a task is its owner in `14`; all 116 endpoints of `05` are named in a stage; every rule, decision, open check and test case the prompt names exists; all 151 section numbers it cites are real headings; and, for each stage, its list of test cases was compared with the "Acceptance" column of that stage's tasks.

| Found | Corrected |
|---|---|
| **In the documents of this stage.** The Android screens had no step in the device script and no task in Phase 7. `P5-T20` covered both apps, but the Android app is first run on the real API in Phase 7, so the task could never have been ticked at the Phase 5 gate | Steps 26 to 28 in `13` §9; the new task `P7-T17`, as `P7-T16` is for stage F20; `P5-T20` is the web app |
| **In the documents of this stage.** The seven days of direct adding on the spare number were part of T-WA-DEV-17 and so of the Phase 5 gate. Every later phase would have waited a week. And nothing said how the phase closes when WhatsApp does not allow the add: the plan would have stopped there | T-WA-DEV-17 is the first day. The seven days are the new case T-WA-DEV-18 and the new task `P5-T21`, which is outside the gate and is closed in whichever stage is open on the seventh day. `13` §7 says what is done when direct adding does not work: the fallback of V-22, recorded, and the work goes on with the link. Go-live items 4 and 12 follow |
| **In the documents.** `14` §15 did not count `P5-T19` and `P5-T20`. T-CLS-15 and T-FEE-27 (stage F20) belonged to no task. `15` did not name "Direct adds a day" in the go-live order, nor the spare number in the owner's list. V-22 did not say that a new number must start at 0 once direct adding is found unsafe | Counts are 165 tasks; the two cases are in the acceptance of `P3-T20`; `15` §1 row 13 and §12 item 6; the fallback of V-22 |
| **In the prompt.** Six check lists asked for cases before their endpoints exist: B03 for T-STU-11, 12, 16, 29, 30 and T-IMP-07; B04 for T-FEE-09 and 15 to 17; B05 for T-WA-24 to 26 and T-GW-09. An agent told to make them pass would have built endpoints of a later stage, or stopped | Each list now equals the acceptance of the stage's tasks in `14`, and says which cases are not run yet and where they are. A standing rule (section 5, rule 15) says that `14` decides, and that no endpoint is built early for a case |
| **In the prompt.** Cases left out of the lists: B01 (T-AUTH-06, 11, 13, T-ISO-10, T-ROLE-09, T-VAL-05, T-OPS-07), B07 (T-STU-11, 12, T-GW-09, T-ISO-09, T-E2E-08), B08 (T-DSH-11), B10 (T-UI-01 to 17, T-OPS-08, 10 to 14) | Added |
| **In the prompt.** B09 said "all 18 steps" three times; the device script has 28. `P7-T16` was in no task list | B09 runs steps 1 to 18, 19 to 25 and 26 to 28 under their three tasks |
| **In the prompt.** B06 spoke of "the default (30)" for the daily limit. The default in `03` is 150; 30 is the warm-up value of `15` §12 | B06 sets the limit to 30 when a number is linked |
| **In the prompt.** B04 re-checks the instructor's dialog, which reads `EP-STU-20`, an endpoint of B07 | A note in B04 and in B03: this is expected, what the dialog shows, and that nothing is built early. The dialog itself already saves when the groups cannot be read |
| **In the prompt.** B05 ticked the Phase 4 test task `P4-T19`, which `14` makes wait for two tasks of B06 | B05 writes and runs the part that needs no real provider and leaves the mark open; B06 adds T-GW-06 and closes it |
| **In the prompt.** Section 1 pointed to rule 12 for "never invent an account" (it is rule 6). The agents table named the wrong stages for three agents. The B07 row of the track table left out the reminder days | Corrected |

Not verified: the prompt has not been run in Antigravity. The check proves that what the prompt names exists and agrees with the documents. It cannot prove that an agent will follow it, and it does not check the wording of the stages that this stage did not touch beyond their references.
