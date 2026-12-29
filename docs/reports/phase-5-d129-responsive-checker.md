# Phase 5 · D-129 · responsive-checker

```
Task:        P5-T33 (the responsive-checker part)
Status:      done
Changed:     docs/reports/phase-5-d129-responsive-checker.md
             docs/reports/screens/d129-*.png (292 pictures; the folder is not committed)
Tests:       node node_modules/@playwright/test/cli.js test --config=e2e/playwright.mock.config.ts --project=screens
               --grep "SCR-STUDENTS |SCR-STUDENT-PROFILE |SCR-GROUP-DETAIL |SCR-GROUPS |SCR-WA-SETTINGS "
               → 90 passed, 0 failed (18 entries at 360, 768, 1024, 1280 and 1920 px)
             Throwaway scripts of my own on a private mock server (port 5193), outside the repository:
               every state of the list below at 360, 768, 1280 and 1920 px, with a picture and measurements
Verified:    see sections 3 and 4
Not verified: see section 5
Deviations:  none
Needs:       fixes in apps/web/src/features (web-builder) and apps/web/src/components/ui (design-system-builder);
             one question for the architect (finding M2, and note N1)
```

What was looked at: the working tree of branch `frontend-f14-checkpoint` with D-129 uncommitted, in mock mode, in the Chrome installed on this PC. No source, test or document was changed. `T-E2E-33` and `T-E2E-34` were not run again (they were handed over as passing).

**Result: 2 `must fix`, 11 `should fix`.** Both `must fix` are on the phone layout only. Three of the `should fix` are older than D-129 and sit in shared parts; they are marked "older".

One thing the orchestrator must decide: **finding S1 fails `T-UI-09` as it is written** (focus in the confirm dialogs). I marked it `should fix` because every control stays reachable with one press of Tab, which is the severity rule of my brief; `docs/13` section 12 asks for no failure of `T-UI-01` to `T-UI-19` at the gate.

## 1. Findings

Pictures are in `docs/reports/screens/`. Role is Branch Staff unless a row says otherwise; the Super Admin opens the same components.

| # | Screen | Width | Problem | Severity | Picture |
|---|---|---|---|---|---|
| M1 | SCR-STUDENT-PROFILE and SCR-STUDENTS, the question "Move {name} to {group}?" | 360 | The "Saved." toast lies over the whole primary button "Move to {group}". Only "Not now" can be seen and pressed | `must fix` | `d129-f-move-prompt-360.png`, `d129-f-move-prompt-list-360.png`; the same sheet once the toast has gone: `d129-x-move-prompt-after-toast-360.png` |
| M2 | SCR-GROUP-DETAIL, "Place waiting students" (and any other sheet) after "Bring in" left somebody out | 360 | The toast "{n} not brought in.", which stays until it is dismissed, lies over the primary button of the next bottom sheet and over the last name of its list | `must fix` | `d129-x-toast-over-sheet-360.png` |
| S1 | The three confirm dialogs of D-129: "Move {name} to {group}?", and `GENDER_MISMATCH` in "Add students" and in "Add to group" | all four | Keyboard focus is not moved into the dialog when it opens, and after it closes focus is on `<body>`. Fails `T-UI-09`. Older: the shared CMP-ConfirmDialog | `should fix` | `d129-f-move-prompt-1280.png`, `d129-g-gender-mismatch-1280.png`, `d129-b-add-to-group-mismatch-1280.png` |
| S2 | SCR-STUDENTS, phone cards | 360 | The group's name is cut with ordinary names: "Pulikkal Girls D…", "Pulikkal Boys…". The month and year, which tell two batches apart, are lost | `should fix` | `d129-x-card-meera-360.png`, `d129-x-card-rahul-360.png`, `d129-a-students-360.png` |
| S3 | SCR-STUDENTS, table | 768, 1280, 1920 | The group's name is under the chip, and "Wrong group" on a third line, at every table width. `09` says "beside it". A wrong-group row is 128 px tall, a no-group row 84 px | `should fix` | `d129-a-students-768.png`, `d129-a-students-1280.png`, `d129-a-students-row-wrong-1920.png` |
| S4 | The question "Move {name} to {group}?" with a long group name | 360; 768 and 1280 | 360 px, 40-character group name: the label of "Move to {group}" is cut at both ends. 768 and 1280 px, 60-character name (the limit of the field): the button is wider than the dialog and sticks out of it | `should fix` | `d129-L40-f-move-prompt-clear-360.png`, `d129-L60-f-move-prompt-clear-768.png` |
| S5 | SCR-STUDENT-PROFILE, Group card, long group name | 1280 (40 characters); 360 (60 characters) | The group's name is cut in the middle of a letter, with no "…" | `should fix` | `d129-L40-b-profile-card-1280.png`, `d129-L60-b-profile-card-360.png` |
| S6 | SCR-GROUP-DETAIL, after "Bring in {n}" with somebody left out | all four | The toast "1 link queued." is hidden behind the toast "1 not brought in." Only its edge shows, and it leaves after 3.4 s | `should fix` | `d129-d-bring-in-toasts-1280.png`, `d129-x-toasts-pointer-away-360.png` |
| S7 | SCR-GROUP-DETAIL, "To add" table, 40-character student name | 768, 1280 | The row actions are pushed out of view: "Send link" is cut, the "⋮" button and the Actions heading cannot be seen without scrolling the table sideways. Older (the name cell) | `should fix` | `d129-L40-c-group-768.png`, `d129-L40-c-group-1280.png` |
| S8 | SCR-STUDENTS, the group's name beside the chip | all four | 11 px. `09` asks for caption type, which is 12 px in `07` section 2.2 | `should fix` | `d129-a-students-row-wrong-1920.png` |
| S9 | "Bring in" dialog, the "{n} skipped" line | all four | The button that opens the list does not say whether it is open (`aria-expanded` is missing) | `should fix` | `d129-d-bring-in-1280.png` |
| S10 | "Bring in" and "Place waiting students" while "Checking…" | all four (seen at 360 and 1280) | "Cancel" is disabled during the check. The only ways out are the close button and Esc | `should fix` | `d129-d-bring-in-checking-360.png` |
| S11 | Every dialog, sheet and drawer opened in this check | all four | No `aria-modal="true"` (`07` section 11, rule 3). Older: the shared primitives | `should fix` | `d129-d-bring-in-1280.png` |

## 2. Each finding: where, how to see it, the rule

### M1 · The "Saved." toast covers "Move to {group}" · `must fix`

- **Where:** `apps/web/src/features/students/components/student-form.dialog.tsx:535-542` shows the toast "Saved." and, in the same step, opens the question (`onGroupMismatch`). On a phone the toast sits 16 px above the bottom navigation (`apps/web/src/components/ui/Toast.tsx:89-92`), which is where the first button of a bottom sheet is.
- **Measured at 360 × 740:** toast at x 16, y 612, 328 × 48 px; button "Move to Pulikkal Girls Dec 2026" at x 22, y 622, 316 × 48 px. Five points across the button all hit the toast. With no pointer on it the toast leaves after 3.4 s and the button is free.
- **With Chrome's touch emulation** (not a real phone): one tap at the place of the button lands on the toast, the question stays open, and the toast is still there 10.5 s later, still over the button.
- **How to see it:** mock mode, data set `seed`, staff, 360 px. Put A01 in the Boys group (`POST /api/groups/1/members` with `{ student_ids: [1] }`), open `/b/pulikkal/students/1`, More → Edit details → Female → "Save changes". The same from the list with `/b/pulikkal/students?edit=1`.
- **Rule:** `13` `T-UI-06` (action buttons reachable); `07` section 5.5 CMP-Dialog (the sheet's footer buttons); my brief, check 3 (every button visible, not covered).
- At 768, 1280 and 1920 px the toast is at the bottom right and the dialog in the middle: no overlap (`d129-f-move-prompt-768.png`, `-1280`, `-1920`).

### M2 · The toast that stays covers the button of the next sheet · `must fix`

- **Where:** `apps/web/src/features/groups/components/bring-in.dialog.tsx:99` (`toast.error`, which stays until dismissed) and the phone position of every toast (`Toast.tsx:89-92`).
- **Measured at 360 × 740:** toast at x 16, y 564, 328 × 96 px; button "Place 2" at x 22, y 622, 316 × 48 px. Three points across the button all hit the toast. The sheet then shows only "Cancel".
- **How to see it:** the order of `T-E2E-33`. Data set `seed`, staff, "Direct adds a day" 0, `/b/pulikkal/groups/2`, "Bring in 2 not joined" → "Bring in 1"; do not dismiss the red toast; press "Place waiting students". (`T-E2E-33` presses "Dismiss" before it goes on.)
- **Rule:** as M1.
- **A question for the architect:** the toast is where `07` section 5.5 puts it ("Phone: bottom … above the bottom navigation"; "an error stays until dismissed"), and so is the sheet's footer. The two rules meet at the same place. M1 can be closed in the feature (no "Saved." toast while the question is open); M2 needs the toast rule or the sheet rule to move. It is not special to D-129: any toast that stays does this.

### S1 · Confirm dialogs: focus is not inside, and is lost on closing · `should fix` (fails `T-UI-09`)

- **Where:** `apps/web/src/components/ui/ConfirmDialog.tsx:128-213`. The content has no `AlertDialog.Cancel` and no `onOpenAutoFocus` or `onCloseAutoFocus`; `Dialog.tsx:154` and `Drawer.tsx:78` have a close handler, this file has none.
- **Measured (360, 768, 1280 and 1920 px):** when "Move {name} to {group}?" opens, `document.activeElement` is `<body>`. When a `GENDER_MISMATCH` confirm opens over "Add students" or "Add to group", it is the "Add" button of the dialog underneath, which is hidden from screen readers at that moment. One Tab moves focus to "Not now" or "Go back", and Tab then stays inside (walked at 1280 px). After Esc, "Not now" or "Go back", focus is on `<body>`. Pressing Enter right after the question opens does nothing.
- **Older than D-129:** "Remove {name} from this group?" does the same (focus stays on "Remove"; after Esc it is on `<body>`).
- **Rule:** `13` `T-UI-09`; `07` section 11, rule 3; `07` section 5.5.
- For comparison, sound: "Bring in", "Place waiting students", "Add students", "Add to group" and the alerts drawer take focus, keep it, close with Esc and give it back to the button that opened them.

### S2 · Phone card: the group's name is cut · `should fix`

- **Where:** `apps/web/src/features/students/pages/students.page.tsx:230-252` (the chip lives in the title cell, which shares its row with the fee) and `apps/web/src/features/groups/components/GroupChip.tsx:29` (`truncate`).
- **Measured at 360 px, data set `demo`:** "Pulikkal Girls Dec 2026" shows 91 of 123 px; "Pulikkal Boys Dec 2026" shows 83 of 125 px on A02 and 118 of 125 px on A13. The width left depends on the length of the fee text at the top right of the card. There is free room under the fee.
- **Rule:** `13` `T-UI-04` (no clipping); `09` SCR-STUDENTS phone layout.
- Seen beside it, older and already open since the B03 report: the student's name is cut the same way ("Rahul M…", "Meera V…").

### S3 · Table: the group's name is under the chip, not beside it · `should fix`

- **Where:** `students.page.tsx:230`: the cell is at most 148 px wide from 768 px and 200 px from 1536 px. A chip (about 70 px) and the name (about 125 px) need about 201 px, so `flex-wrap` (`GroupChip.tsx:26`) always breaks the line, at 1920 px too, where the column has 273 px.
- **Rule:** `09` SCR-STUDENTS ("with the group's name beside it in caption type, and the red CMP-Badge "Wrong group" after it"); `13` `T-E2E-34` ("the group's name beside it").
- Nothing is cut and nothing overlaps; the list is longer.

### S4 · "Move to {group}" with a long group name · `should fix`

- **Where:** `apps/web/src/features/students/components/move-to-group.prompt.tsx:64` puts the group's name in the button; `apps/web/src/components/ui/Button.tsx:25` is `whitespace-nowrap`.
- **Measured:** 360 px, 40-character name: the button is 316 px, its text 374 px (from −7 to 367 px of a 360 px window). 768 and 1280 px, 60-character name: the button is 512 px in a 440 px dialog and starts 94 px left of it. With a 40-character name at 768 px the two buttons stand on two lines and fit. The ordinary 23-character name fits at every width.
- **Rule:** `13` `T-UI-04`. The name field allows 60 characters (`09` SCR-GROUP-DETAIL).
- The title of the question names the group in full at every width, so the meaning is not lost.

### S5 · Group card: a long name is cut with no "…" · `should fix`

- **Where:** `apps/web/src/features/students/pages/student-profile.page.tsx:392-397`: the link is `inline-flex` inside the `truncate` span of `GroupChip.tsx:29`, so the text is clipped, not shortened with "…".
- **Seen:** 1280 px with a 40-character name (the card is 229 px wide there, narrower than on a phone); 360 px with a 60-character name. The 40-character name fits at 360 px.
- **Rule:** `13` `T-UI-04`.

### S6 · The two toasts of "Bring in" lie on top of each other · `should fix`

- **Where:** `bring-in.dialog.tsx:96-100`: a success toast, then an error toast. The toaster shows them as a stack, the newest in front, and spreads them only under a pointer.
- **Measured:** 1280 px: error toast at 900, 680, 356 × 96; success toast at 1003, 674, 247 × 91, behind it. 360 px with the pointer off the page: the same, `data-expanded="false"`.
- **Rule:** `09` SCR-GROUP-DETAIL, "Bring in" success ("… and … a second toast that stays until dismissed"): both are meant to be read. The same pattern is used by "Add on WhatsApp" (D-103).

### S7 · A 40-character name pushes the row actions out of view · `should fix` (older)

- **Where:** `apps/web/src/features/groups/pages/group-detail.page.tsx:398-412` (the name does not wrap and is not shortened in the table).
- **Measured:** 768 px: table 805 px in a box of 718 px. 1280 px: 1029 px in 966 px. The row has "Add on WhatsApp", "Send link" and "⋮". The table scrolls inside its own box; the page does not scroll sideways.
- **Rule:** `09` SCR-GROUP-DETAIL ("so that the row actions stay in view"); `13` `T-UI-04`.
- The Status cell of D-129 does not add to the width: the red mark goes to a second line.

### S8 to S11 · small

- **S8** `GroupChip.tsx:29`: `text-[11px]`. `07` section 2.2: caption is 12 px; 11 px is the bottom-navigation label, "smallest text in the system". Contrast is fine (4.83 : 1).
- **S9** `bring-in.dialog.tsx:174-185`: a plain button; read in the browser: `aria-expanded` null before and after Enter. Enter and Space open the list, and it is reached by Tab.
- **S10** `bring-in.dialog.tsx:119` and `place-waiting.dialog.tsx:125`: `disabled={mutation.isPending}` is also true during the dry run.
- **S11** Read in the browser on every dialog, sheet and drawer: `role` is right (`dialog`, `alertdialog`), the title names it, `aria-modal` is null. The rest of the page is hidden from screen readers by `aria-hidden` while one is open, so the effect is small. `07` section 11, rule 3 asks for the attribute.

## 3. Checked and found sound

- **No sideways scroll of the page** in any state at any width, the long-content runs included.
- **Scripted check:** `T-UI-01`, `T-UI-02`, `T-UI-03` and `T-UI-16` pass on first render for SCR-STUDENTS (owner, staff, empty), SCR-STUDENT-PROFILE (owner, staff, classes, messages, history, past, discount = the wrong-group student, no-gender), SCR-GROUPS (owner, staff, empty), SCR-GROUP-DETAIL (staff, owner, to-add) and SCR-WA-SETTINGS (owner) at 360, 768, 1024, 1280 and 1920 px.
- **axe with the state open** (the script scans first render only): 0 violations of any level on the list, the five Group cards, both group pages, "Bring in" with the skipped list open, its toasts, "Place waiting students", "Add students" with "Set gender first", the `GENDER_MISMATCH` confirm, `GENDER_REQUIRED` in both dialogs, the question "Move…", the alerts drawer and the Groups card, at all four widths.
- **Chip and mark carry words** at every width: "In group", "Link sent", "To add", "Adding", "No group", "Set gender", "Wrong group". Contrast, from the computed colours: In group 4.57, To add and Set gender 4.84, Link sent and Adding 6.16, Wrong group 5.91, No group 9.37, the group's name 4.83 (all to 1).
- **Columns by width:** Students 768 px: Student, Class & stage, Fee, Status, Actions; 1280 px adds WhatsApp and Test date; 1920 px adds Progress. Group members 768 px: Student, Status, Actions; 1280 and 1920 px add WhatsApp and Added. "View" and the rupee button stay in view at every width with ordinary names.
- **Group page header:** at 1280 and 1920 px the buttons are beside the text, at 768 px under it. "Bring in {n} not joined" is the red button and "Check who joined" is not; an archived group shows neither "Bring in" nor "Place waiting students". At 360 px every header button is 48 px tall.
- **Dialogs as bottom sheets at 360 px:** "Bring in", "Place waiting students", "Add students", "Add to group" and the three confirms are sheets, at most 92% of the height, with their buttons in view at 360 × 740. At 360 × 420 (keyboard open) the body scrolls and both buttons stay in view; in "Add students" the search field and "Add" stay in view. Every control in them is at least 44 px (the "{n} skipped" line included).
- **200% zoom of 1280 px** (a 640 × 400 window): list, Group card, group page, both dialogs and the alerts drawer; nothing lost, buttons in view.
- **Dialog states:** "Checking…", the result with links, a skipped student and the time line, "Nobody can be brought in now." with "Bring in 0" disabled, an error in the dialog (`GROUP_NOT_READY`, `WRONG_STATUS`), "Nobody is waiting for this group." with "Close".
- **Keyboard at 1280 px:** "Bring in", "Place waiting students", "Add students", "Add to group" (list and profile) and the alerts drawer: opened with Enter, Tab stays inside, Esc closes, focus returns to the opener, a focus mark on every stop. The switch "Check who joined every day" toggles with Space and shows the focus outline. The group link of the Group card shows the outline.
- **Alerts drawer:** the rows "{n} students have not joined their WhatsApp group.", "1 student is in a group of the other gender." and "… 1 needs their gender set first." wrap inside their rows at every width; full width at 360 px, 390 px from 768 px.
- **Groups card of WhatsApp settings (Super Admin):** off, on, and on again after "Save" and a return, at four widths; the help line and the note do not clip.
- **Instructor:** "My students" at 360 and 1280 px shows no chip, no group name and no "Wrong group".
- **Offline:** "Bring in", "Place waiting students", "Check who joined", "Add students" are disabled; "Save contacts" is not.
- **Last card of the group page** is clear of the bottom navigation when scrolled to the end (`T-UI-07`).

Three alarms of my own scripts that are **not** defects, so nobody chases them: "View" buttons measured under the open selection bar of the list; row buttons measured while a 3.4 s toast was still up; the search field of "Add students" (its focus mark is the black border and ring of `07` section 5.2, not an outline).

## 4. Coverage

"4" means 360, 768, 1280 and 1920 px, each with a picture I looked at or measurements, usually both.

| State | Role | Data | Widths |
|---|---|---|---|
| (a) Students list: "In group", "Link sent", "To add", "Adding", "No group", "Set gender", and "Wrong group" (A13) | Staff | `demo`, A05 held in "Adding" | 4 |
| (a) the same, first render only | Super Admin | `demo` | script, 5 widths |
| (b) Group card: wrong group, in group, adding, no group, no gender; and after "Not now" | Staff | `demo`, `seed` | 4 |
| (c) Group page: header with all seven buttons; rows with chip and mark; phone tabs | Staff | `demo` (Boys), `seed` (Girls, before and after the walk) | 4 |
| (c) Archived group | Staff | `seed` | 4 |
| (c) Offline | Staff | `seed` | 360, 1280 |
| (d) "Bring in": links, skipped student, time line | Staff | `seed`, direct adds 0 | 4, and 360 × 420 |
| (d) "Bring in": "Checking…"; error in the dialog | Staff | `seed` | 360, 1280 |
| (d) "Bring in": nobody, four skipped | Staff | `seed` | 4, and 360 × 420 |
| (d) "Bring in": "1 will be added on WhatsApp." | Staff | `demo` | 360, 768, 1280, 640 × 400 |
| (d) the toasts after "Bring in 1" | Staff | `seed` | 4 |
| (e) "Place waiting students" with names | Staff | `seed` | 4, and 360 × 420 |
| (e) "Place waiting students": nobody; error | Staff | `seed` | 360, 1280 |
| (f) "Move {name} to {group}?" from the profile and from the list | Staff | `seed` | 4 |
| (f) the toasts "Moved to …" and "Saved. … stays in …" | Staff | `seed` | 4 |
| (g) `GENDER_REQUIRED` in "Add to group" of the list (the server's text with the name) | Staff | `demo` | 4 |
| (g) `GENDER_REQUIRED` in "Add students" (forced with the mock's fail-next: the short text, no names) | Staff | `seed` | 4 |
| (g) "Set gender first" row in "Add students" | Staff | `seed` | 4, and 360 × 420 |
| (g) `GENDER_MISMATCH` confirm in "Add students" and in "Add to group" of the profile | Staff | `seed` | 4 |
| (h) Groups card: switch off, on, saved | Super Admin | `seed` | 4 |
| (i) Alerts drawer with `GROUP_TO_ADD`, `GROUP_WRONG_GENDER` and the second sentence of `STUDENT_NO_GROUP` | Staff | `demo`; `seed` after the walk | 4 |
| Longest content: 40-character student names, 40-character group names | Staff | `demo`, `seed` | 360, 768, 1280 |
| Longest content: 60-character group names | Staff | `demo`, `seed` | 360, 768, 1280 |
| 200% zoom of 1280 px | Staff | `demo` | 640 × 400 |
| "My students" | Instructor | `demo` | 360, 1280 |

Every state the task named was reached at all four widths.

## 5. Not checked

- **A real phone.** 360 px was a Chrome window; the on-screen keyboard was the 360 × 420 window of `T-UI-06`; the touch result under M1 is Chrome's touch emulation.
- **A screen reader.** Roles, names, `aria` attributes and focus were read from the page; nothing was listened to.
- **Movement.** Every picture was taken with "reduce motion" on, as the test configuration does. M-dialog, M-sheet, M-list-stagger and M-row-highlight were not watched (`T-UI-12`).
- **The `GENDER_MISMATCH` confirm of "Move" on a member row** of the group page: not opened. It is the same component as the two that were.
- **The sentence for a student added with no gender** ("{name}'s gender is not recorded. …", `09` SCR-STUDENTS, the group at enrolment): not opened.
- **Long lists in the dialogs:** "and {n} more" above 200 names, `remaining`, and a skipped list of dozens. The sample data has 16 students; the scrolling of the sheet was exercised only through the 360 × 420 window.
- **`GENDER_REQUIRED` with five names and "and {k} more":** the sample data has one student with no gender. Seen with one 40-character name at 360, 768 and 1280 px.
- **Super Admin inside the dialogs:** walked as staff only; the Super Admin was seen on first render (script) and on WhatsApp settings.
- **Staff sent away from WhatsApp settings, and the Vehicle In-charge:** not opened (`T-E2E-34` covers the first).
- **1024 px:** the script only (first render).
- **Speed** (throttled 4G, bundle size), **the Android app** and **the Windows app window:** not part of this task.
- **`T-E2E-33` and `T-E2E-34`:** not run again.

## 6. Notes for the documents

- **N1.** `09` SCR-GROUP-DETAIL says "buttons in a grid of two columns" and `13` `T-E2E-33` says "At 360 px the buttons sit in two columns". On the screen "Bring in {n} not joined", "Place waiting students" and "Check who joined" each take the full width, and the other four sit two by two (`group-detail.page.tsx:647-673`, `d129-c-group-girls-360.png`). The long labels would not fit half a row, so the screen looks right; the wording of the two documents does not say it.
- **N2.** "Never checked" stands under the text of the header, not under the "Check who joined" button as `09` words it. Older (D-113); `d129-c-group-boys-1280.png`.
- **N3.** The title "Place waiting students · Pulikkal Girls Dec 2026" takes two lines in the 440 px dialog at 768 px and up, with "2026" alone on the second (`d129-e-place-1920.png`). Readable; not counted.
