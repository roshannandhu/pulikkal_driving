# Review · D-133 and D-136 web screens · responsive-checker

```
Task:        Layout at 360, 768, 1280 and 1920 px and accessibility basics of the web screens changed by
             D-133 (4db4a62) and D-136 (42cd5cb), on the mock API
Status:      done
Changed:     docs/reports/review-d136-responsive.md
             docs/reports/screens/d136-*.png (216 pictures; the folder is not committed)
Tests:       pnpm e2e:mock --project=screens --workers=4
               --grep "SCR-DASH |SCR-DASH-INSTRUCTOR |SCR-MY-STUDENTS |SCR-PAYMENTS |SCR-STAFF |SCR-STAFF-DETAIL |SCR-STUDENT-FORM "
               → 85 passed, 10 failed (19 entries at 360, 768, 1024, 1280 and 1920 px, 2.4 min); the 10 failures are M2
             Throwaway Playwright scripts outside the repository (scratchpad d136-responsive/) on a private mock
               server (port 5194), Chrome installed on this PC: every state of section 4, with pictures and measurements
Verified:    sections 3 and 4
Not verified: section 5
Deviations:  none
Needs:       web-builder (apps/web/src/features), design-system-builder (apps/web/src/components/ui: ConfirmDialog,
             the Dialog title, the toast position), qa-tester (e2e/screens.ts); one question for the architect (S3)
```

What was looked at: branch `frontend-f14-checkpoint` at `1c8c229` with a clean tree; the scripted check ran on that.
While I worked, four commits landed (`a74bc5f` to `6d3f562`: D-138 and the D-133 to D-137 review reports) and another
agent left uncommitted edits from 11:49 (apps/api, packages/mock-api, packages/shared, and comment lines only in
`dash-instructor.page.tsx`, `classes/api.ts`, `progress.dialog.tsx`). My mock server served the working tree, so the
later runs include them. I read those diffs: none changes the markup or styles of a component checked here (D-138 adds
a background receipt upload after an approval; the mock edits change audit texts, the approval's paid amount and the
switches shown for a non-instructor). Near the end, uncommitted D-139 edits also appeared in ten documents. The
rules cited here are those of the committed documents; the one edit in `09` (SCR-DASH Row A2: the count badge shows
the true total, each list its first 50) changes none of them. I changed no source, test or document.

**Result: 2 `must fix`, 8 `should fix`.** No page scrolls sideways in any state at any width. The new controls meet
44 px on phones and pass axe with their dialogs open. The defects are keyboard focus in the collection confirm, a stale
scripted check, toasts lying over controls, the dashboard jumping when "To approve" arrives late, a silent list
failure, and long names at 360 px.

## 1. Findings

Pictures are in `docs/reports/screens/`. SA = Super Admin, ST = Branch Staff, IN = Instructor.

| # | Screen | Role | Width | Problem | Severity | Picture |
|---|---|---|---|---|---|---|
| M1 | SCR-DASH and SCR-PAYMENTS: the confirm "Approve ₹… from …?" of a collection (D-133) | SA ST | all (walked at 1280) | Keyboard focus stays on the page behind the confirm. Tab goes through 19 controls under the backdrop on the dashboard, and 55 on Payments, before it reaches "Cancel". Enter acts on them: in my walk it opened the Classes report behind the open confirm. Esc closes the confirm and leaves focus on `<body>` | `must fix` | `d136-g-confirm-focus-behind-dash-1280.png`, `d136-g-confirm-focus-behind-payments-1280.png`, `d136-g-confirm-focus-escape-1280.png` |
| M2 | Scripted check: SCR-MY-STUDENTS `empty` and SCR-DASH-INSTRUCTOR `empty` | IN | all five | `e2e/screens.ts` waits for "No students are assigned", a text D-136 removed. 10 of the 95 cases fail before anything is measured. The screens themselves are fine: I checked them by hand | `must fix` (fails `pnpm e2e:mock`) | `d136-e-home-empty-360.png`, `d136-e-students-empty-360.png` |
| S1 | SCR-DASH after "Approve student" | SA ST | all; worst at 360 | Two toasts stack. The group sentence is on top and hides "Student PLK-… saved. … ₹1,000 from Arun now waits in To approve.". At 360 px the stack also lies over "Approve" and "Reject" of the new collection row for 3.4 s | `should fix` | `d136-j-approved-360.png`, `d136-j-approved-1280.png` |
| S2 | SCR-MY-STUDENTS drawer after "Send for approval" | IN | 360 | For 3.4 s the toast covers "₹1,000 sent for approval" and "Take payment" on the Payment card, and a tap on "Take payment" lands on the toast. If the dialog is opened again in that time, the toast lies over "Send for approval" and only "Cancel" shows | `should fix` | `d136-d-drawer-pending-360.png`, `d136-d-collect-again-360.png` |
| S3 | SCR-DASH while it loads | SA ST | all | "To approve" arrives after the numbers and pushes the page down by 401 px (1280) or 679 px (360). It also grows in steps (96 px, 229 px) as its two lists answer. This happened in 6 of 8 loads at the mock's normal latency | `should fix` | `d136-i-shift-before-1280.png` → `d136-i-shift-after-1280.png`; the `-360` pair |
| S4 | SCR-DASH and SCR-PAYMENTS: one of the two lists fails | SA ST | all (seen at 1280) | "To approve" silently shows the other list only ("To approve 1"). There is no error and no "Try again". On Payments the card is simply not drawn | `should fix` | `d136-i-dash-fail-list-1280.png` |
| S5 | "Waiting for approval" (SCR-DASH-INSTRUCTOR) and "To approve" (SCR-DASH) | IN; SA ST | 360 | A 40-character name is cut with "…". In a collection row, the code breaks at its hyphen ("PLK-" / "00017") | `should fix` | `d136-d-home-waiting-360.png`, `d136-h-long-card-rows-360.png` |
| S6 | Dialog titles: approve mode, "Reject ₹… from …?", "Take payment from …" | SA ST; IN | 360 | With a 40-character name the title is clamped to two lines and the name is cut | `should fix` | `d136-h-long-approve-360.png`, `d136-h-long-reject-360.png`, `d136-h-long-collect-360.png` |
| S7 | "To approve" on SCR-DASH and SCR-PAYMENTS | SA ST | 360 | The rows are sections of one card. `09` asks for each row as a card on a phone | `should fix` | `d136-a-dash-card-360.png`, `d136-c-payments-card-360.png` |
| S8 | The instructor's "Add student" | IN | 768, 1280, 1920 | "Amount taken now", "Method" and "Reference" span the dialog's full width (776 px at 1280 and 1920). They belong in the two columns of `07` section 6 | `should fix` | `d136-d-add-money-768.png`, `d136-d-add-money-1920.png` |

## 2. Each finding: where, how to see it, the rule

### M1 · Collection confirm: focus stays on the page behind · `must fix`

- **Where:** `apps/web/src/components/ui/ConfirmDialog.tsx:128-134`: `AlertDialog.Content` has no `onOpenAutoFocus` and no `onCloseAutoFocus`. At `:191-210` the buttons are plain `Button`s, not `AlertDialog.Cancel`, so Radix has nothing to focus when the confirm opens. D-133 uses it at `apps/web/src/features/payments/components/to-approve.card.tsx:263-288`, on the dashboard and on Payments.
- **Measured at 1280 px with the keyboard** (Tab to the row's "Approve", then Enter):
  - Focus stays on that row's "Approve", outside the `alertdialog` and under the backdrop.
  - One Tab moves to the row's "Reject" behind the confirm, where the focus ring shows through the blur.
  - It takes 20 Tabs to reach the confirm's "Cancel" on the dashboard and 56 on Payments, because every row action of the payments table comes first. Once focus is inside, Tab stays inside.
  - Esc closes the confirm, from inside or outside, and focus then lands on `<body>`, not on "Approve".
  - With the mouse, focus also stays on the row's "Approve".
- **Consequence seen:** with the confirm open, four Tabs and then Enter pressed "Classes this month" behind it. The Reports page opened and the confirm vanished (`d136-g-confirm-focus-escape-1280.png`).
- **How to see it:** mock mode, data set `demo`, `staff.a@test`, 1280 px, `/b/pulikkal`. Tab to "Approve" of the ₹1,000 row, press Enter, then press Tab.
- **Rule:** `13` `T-UI-09` (focus inside, kept inside, returned to the opener); `07` section 11, rules 2 and 3; `07` section 5.5 CMP-Dialog.
- **Same root cause as D-129 finding S1, which is still open.** It is worse here. In D-129 the opener sat inside another dialog and one Tab got into the confirm. Here the opener is on the page, so Tab walks the page. The "Discard changes?" confirm of the approve form also leaves focus on the form's "Reject" behind it. I rated it `must fix` because on Payments the confirm's buttons are 56 presses away, through controls the user cannot see. D-129 rated the milder form `should fix`; if the orchestrator follows that rating, the `T-UI-09` failure still stands.

### M2 · Scripted check: stale ready text · `must fix` (it fails `pnpm e2e:mock`)

- **Where:** `e2e/screens.ts:222` and `:239`, `ready: 'text=/No students are assigned/i'`. The screens now say "No current students in this branch yet." (`my-students.page.tsx:268`, `dash-instructor.page.tsx:179`, as `09` SCR-DASH-INSTRUCTOR "States" asks).
- **Result:** both entries fail at all five widths after 10 s ("element(s) not found"). No picture is saved and no `T-UI-01/02/03/16` is measured for them.
- **By hand** (data set `empty`, four widths, `d136-e-*`): no sideways scroll, touch targets pass, axe finds nothing, the text shows, and "Add student" stays.
- **Rule:** `13` section 8 (scripted part), D-070; AGENTS rule 9. Owner: `qa-tester` (`e2e/**`). D-070 also lets the screen's builder edit its entries.

### S1 · "Approve student": the main toast is hidden, and at 360 px the stack covers the next buttons · `should fix`

- **Where:** `apps/web/src/features/students/components/student-form.dialog.tsx:389-390` calls `toast.success(...)` and `toastEnrolOutcome(...)` in the same step. The toaster stacks them collapsed with the newest in front.
- **Measured at 360 px:**
  - The front toast "Nikhil Raj is being added to Pulikkal Boys Dec 2026." is at 16,597, 328 × 63.
  - The saved toast is behind it at 24,590, 312 × 60; only its green edge shows (`data-expanded="false"`).
  - The stack covers "Approve" (37,618) and "Reject" (184,618) of the new ₹1,000 collection row. That is the row the hidden toast tells staff to approve.
  - At 768, 1280 and 1920 px it is the same stack at the bottom right, with nothing covered.
- **How to see it:** data set `demo`, staff, `/b/pulikkal`. Press "Approve" on Nikhil Raj, give a discount of 500 with a reason, press "Approve student".
- **Rule:** `09` SCR-STUDENT-FORM, "Approve student" success (toast "Student {code} saved." … "₹2,000 from {instructor} now waits in To approve."); `13` `T-E2E-36` ("the toast gives the new code and …"); `07` section 5.5 CMP-Toast; my brief, check 3. This is the stacking pattern of D-129 finding S6. "Save student" does the same (older, D-113).

### S2 · Collect dialog: at 360 px the toast lies over the drawer's Payment card · `should fix`

- **Where:** `apps/web/src/features/classes/components/collect.dialog.tsx:91-94` (the success toast), together with the phone position of every toast (`apps/web/src/components/ui/Toast.tsx:89-92`, 16 px above the bottom navigation). After the dialog closes, the drawer's Payment card sits at that height.
- **Measured at 360 px:**
  - The toast is at 16,577, 328 × 83. For 3.4 s it hides "₹1,000 sent for approval" (y 577) and "Take payment" (41,608, 278 × 48).
  - A tap on "Take payment" in that time lands on the toast: a forced click at its centre did not open the dialog.
  - If the dialog is opened again before the toast has gone, the toast lies over "Send for approval", and only "Cancel" can be seen.
  - At 768 px and up the toast is at the bottom right and the drawer stays clear (`d136-d-drawer-pending-1280.png`).
- **Rule:** my brief, check 3 (every button visible, not covered); `07` section 5.5. This is the toast-versus-sheet conflict raised in D-129 finding M2, which is still with the architect.

### S3 · The dashboard jumps when "To approve" arrives · `should fix`

- **Where:** `apps/web/src/features/dashboard/pages/dash.page.tsx:105-106` and `:218-223`. EP-STU-23 is read by the page and EP-PAY-13 inside `ToApproveCard` (`to-approve.card.tsx:56`, `:74-75`). Each part draws when it answers, and the numbers (EP-DASH-01) draw on their own (`dash.page.tsx:225-236`).
- **Measured at 1280 px, mock speed "normal"** (150 to 400 ms a request), 8 loads:
  - In 3 loads the stat cards first drew at y 196 and then moved to 597 (+401 px). In 2 loads they moved 229 px, in 1 load 96 px, and 2 loads did not move.
  - Each move came 190 to 290 ms after the cards appeared.
  - With the two lists held back 1.5 s (fetch wrapped in the page): 196 → 597 at 1280 px, and 416 → 1095 at 360 px.
- **Effect:** a "Remind" button or a stat card under the pointer or finger moves away, and the first look shows a dashboard with nothing to approve.
- **The loading itself is right:** nothing shows under 400 ms, the skeleton shows after that (`d136-i-dash-slow-250ms-1280.png`, `d136-i-dash-slow-650ms-1280.png`), and there is no "Loading…" text and no spinner. This matches D-135 and the owner's wish.
- **Rule:** `13` `T-UI-13` (this list has no loading state of its own); `09` SCR-DASH with BR-DSH-09 (the list stands above every other card); `07` section 9.
- **Question for the architect:** may the dashboard hold its first paint until both lists have answered, or should "To approve" get a placeholder? The documents do not say.

### S4 · A failed list is silent · `should fix`

- **Where:** `to-approve.card.tsx:56`, `:74-75`: `query.isError` is never read, and with no items the card returns `null`. `dash.page.tsx:105-106` never reads `pendingQuery.isError`.
- **Seen:** I set the mock's "fail next" for the first load after moving to the dashboard, and it hit EP-PAY-13. The card read "To approve 1" with the student only. The two collections, an error message, "Try again" and any toast were all missing. If both lists fail, nothing is drawn at all.
- **Rule:** `07` section 9 ("Request failed: in place of the content: an alert icon, the error message, 'Try again'"); `13` `T-UI-13`.

### S5 · Long names at 360 px · `should fix`

- **(a)** `dash-instructor.page.tsx:116` (`truncate`): only 286 of 380 px of "Muhammed Aflah Kunjumuhammed Parambath K" shows.
- **(b)** `to-approve.card.tsx:169` (`truncate`): the same cut in the student row.
- **(c)** `to-approve.card.tsx:219-226`: the name link (44 px tall on phones) and the code share the line. With "Sreelakshmi Unnikrishnan Pillai Valappil" the code wraps at its hyphen, with a gap under the link.
- At 768, 1280 and 1920 px everything fits (`d136-h-long-card-768.png`, `d136-d-home-waiting-1920.png`). `₹10,00,000` fits at every width.
- **Rule:** `13` `T-UI-04`; my brief ("360 px with the longest realistic content").

### S6 · Dialog titles cut at 360 px · `should fix`

- **Where:** `apps/web/src/components/ui/Dialog.tsx:201` (`line-clamp-2`). The titles come from `student-form.dialog.tsx:668-673`, `to-approve.card.tsx:297-301` and `collect.dialog.tsx:120`.
- **Measured at 360 px:** in all three, the title box is 256 px wide and shows 46 of its 69 px. For example: "Reject ₹10,00,000 from Sreelakshmi Unnikrishnan…". At 768 px and up the titles take two lines and nothing is cut. The collection confirm's title wraps in full, because ConfirmDialog has no clamp. "Reject {name}?" of a waiting student fits.
- **Rule:** `13` `T-UI-04`. The clamp is older; the long-name titles are new with D-133 and D-136.

### S7 · "To approve" rows on a phone are not cards · `should fix`

- **Where:** `to-approve.card.tsx:157`: one `CardBody` with `divide-y` at every width.
- **Rule:** `09` SCR-DASH phone layout ("each row a card, 'Approve' and 'Reject' full width side by side"); `09` SCR-PAYMENTS phone layout ("The 'To approve' rows are cards"); `07` section 7 (cards on phones: radius 12 px, 8 px apart).
- The buttons are right: full width side by side, 139 × 48 px. If one card is preferred, `09` should say so.

### S8 · The instructor's "Add student": the money fields leave the two columns · `should fix`

- **Where:** `apps/web/src/features/classes/components/add-student.dialog.tsx:331-362`, outside the two-column grid of `:236-329`.
- **Seen:** at 1920 px the amount field and the Cash / UPI control are 776 px wide. The office form puts Amount and Method side by side (`student-form.dialog.tsx:1117`).
- **Rule:** `07` section 6, rule 3 ("Two columns with a 16 px gap from 768 px … Address, notes and reasons span the full width"); `09` SCR-MY-STUDENTS, "Add student" ("the fields of the add form of SCR-STUDENT-FORM").

## 3. Checked and found sound

- **No sideways scroll** in any state at any width, including the long-content runs and the 640 × 400 window (200% zoom).
- **Scripted check:** `T-UI-01`, `T-UI-02`, `T-UI-03` and `T-UI-16` pass on first render for SCR-DASH (owner, staff, empty), SCR-DASH-INSTRUCTOR (instructor), SCR-MY-STUDENTS (instructor), SCR-PAYMENTS (owner, staff, empty), SCR-STAFF (owner, staff, empty), SCR-STAFF-DETAIL (owner, staff, switches-owner, switches-staff) and SCR-STUDENT-FORM (staff, owner), at 360, 768, 1024, 1280 and 1920 px. The owner's dashboard shows "To approve" (`d136-n-owner-dash-top-1280.png`).
- **axe with the state open** (the script scans first render only): no violation of any impact in any of these, at all four widths:
  - the dashboard with "To approve"; the approve form with discount; both reject dialogs with their error; the collection confirm;
  - the collect dialog with UPI; "Add student" with a payment; the drawer;
  - the staff list, the staff dialog, staff detail and the permissions card;
  - the empty states and the alerts drawer.
- **Touch targets at 360 px:**
  - Approve and Reject: 139 × 48 px, full width side by side.
  - Sheet buttons: 316 × 48 px; Close: 48 × 48 px.
  - The collection's name link: 44 px tall. The permission switches sit in 44 px rows on phones.
  - "Full balance" (95 × 36 px drawn) and the switches pass the script's hit test through their invisible padding.
- **Bottom sheets at 360 px:** the approve form, both reject dialogs, the confirm, the collect dialog, "Add student", the staff dialog and the filter sheet.
  - Each is at most 92% of the height (681 of 740 px), with stacked footers and the primary button on top. In the approve form: "Approve student", then "Cancel", then "Reject".
  - With the window at 360 × 420 (keyboard open), the focused field and the submit button stay in view: approve form (Discount reason, Name), reject reason, "Add student" (Amount taken now, Name), collect (Amount).
- **Stacked dialogs:** a reject dialog opened from the approve form closes alone on Esc, and focus returns to the form's "Reject". An edited form asks "Discard changes?" on Esc and on Back.
- **Keyboard at 1280 px:**
  - Tab order on the dashboard: skip link, sidebar, top bar, month, the three quick actions, then "To approve" row by row (Approve, Reject; then the student link, Approve, Reject …), then the stat links. This is the reading order.
  - Every button and link shows a 2 px outline (white on the black frame).
  - The approve form, the reject dialog, "Add student" and the collect dialog take focus (on Close) and keep it. Esc closes them and focus returns to "Approve", "Reject", "Add student" or "Take payment".
- **Labels and errors:** the reject reason's error is tied to the field (`aria-invalid`, `aria-describedby`). The staff dialog's hint sits inside the switch's label. Contrast passes axe.
- **Content as `09` says:**
  - "To approve" stands above the stat cards at every width, oldest first, with its count badge. The row texts match.
  - The approve mode has the title and the "Added by Arun on 19 Dec 2026, 2:45 pm" line, the filled fields, Discount with its reason field, "Fee to pay ₹9,000", the read-only line of the money taken, and no first-payment section.
  - On Payments, "To approve" comes first, above "Cash with instructors".
  - The instructor's navigation reads "Home · Students · More" (car icon) and the sidebar "Home · Students".
  - The instructor's list holds all 12 current students; the 3 Licence Only cards have no ring and no class buttons.
  - "Add student" has no Discount and no Instructor field. UPI shows the 220 px QR with "Scan to pay". The toasts match.
  - "Waiting for approval" sits above the stat cards. The collect dialog has "Balance after approval" and "… already sent for approval". The drawer shows the "Pending approval" badge and line.
  - The staff list columns are Staff, Phone, Monthly salary, Payable, Paid, Pending, Actions. Staff detail has no "Students assigned".
  - The owner sees the switches with On / Off, and switching one gives a toast. Staff see the values as text with "Only the owner changes these.".
  - SCR-STUDENTS has no Instructor filter (table and phone sheet), the edit form has no Instructor field, and the profile names no instructor.
- **Empty states:** the instructor's empty home and list, and a search with no match ('No student matches "zzzz".'). The dashboard with nothing waiting (data set `seed`) has no card and no gap.
- **Loading:** see S3 (D-135 behaviour holds). The app-start spinner stays at opacity 0 until 3 s (`boot-late`).
- **Offline:** Approve, Reject and "Add student" are disabled, with the strip "No internet. Changes cannot be saved." (`d136-i-dash-offline-360.png`, `d136-i-inst-offline-1280.png`).
- **`T-UI-07` at 360 px:** the last control is clear of the bottom navigation when scrolled to the end, on the dashboard, Payments, the instructor's home and list, the staff list and staff detail.
- **200% zoom of 1280 px** (640 × 400): the card buttons pass the hit test, and the sheets keep their buttons in view; see note N2.
- **Alerts drawer:** "2 collections are waiting for your approval." and "1 student added by an instructor is waiting for your approval." wrap inside their rows at 360 and 1280 px.

## 4. Coverage

"4" means 360, 768, 1280 and 1920 px, each with a picture I looked at, measurements, or both.

| State | Role | Data | Widths |
|---|---|---|---|
| Dashboard with a waiting student and two collections | ST (SA: script) | `demo` | 4 (+1024 script) |
| Dashboard with nothing waiting | ST | `seed`; `empty` (script) | 4 |
| "To approve" with 40-character names and ₹10,00,000 | ST | `demo` plus added rows | 4 |
| Approve mode with discount; "Discard changes?"; Back | ST | `demo` | 4; Back at 360 and 1280 |
| Reject a waiting student, from the row and from the form, with the 5-character error | ST | `demo` | 4, and 360 × 420 |
| "Approve student" to the end (toasts, the new collection row) | ST | `demo` | 4 |
| Collection: confirm, approve, toast; reject with the error | ST | `demo` | 4 |
| Payments "To approve" | ST (SA: script) | `demo` | 4 |
| Instructor's Students (12 students, 3 Licence Only) | IN | `demo` | 4 |
| "Add student" with UPI and a 40-character name; a second with no money; a third Licence Only with cash | IN | `demo` | 4, and 360 × 420 |
| Home with four "Waiting for approval" rows | IN | `demo` plus added rows | 4 |
| Collect dialog (cash, UPI with QR, "already sent"); drawer "Pending approval" | IN | `demo` | 4, and 360 × 420 |
| Instructor's empty home and list; search with no match | IN | `empty`; `demo` | 4 |
| Staff list; "Add staff" with the hint | ST | `demo` | 4 |
| Staff detail, permissions as text | ST | `demo` | 4 |
| Permissions switches, one switched | SA | `demo` | 4 |
| No Instructor filter, field or profile line | ST | `demo` | 4 |
| Keyboard walk | ST, IN | `demo` | 1280 |
| 200% zoom | ST, IN | `demo` | 640 × 400 |
| Loading (slow, normal), a failed list, offline | ST, IN | `demo` | 1280; 360 for offline and the shift |
| Alerts drawer rows | ST | `demo` | 360, 1280 |

Every state the task named was reached at all four widths.

## 5. Not checked

- **A real phone.** 360 px was a Chrome window, and the on-screen keyboard was the 360 × 420 window of `T-UI-06`.
- **A screen reader.** Roles, names and focus were read from the page; nothing was listened to.
- **Movement.** Everything ran with "reduce motion" on, as the test configuration does; M-dialog, M-sheet and M-drawer were not watched (`T-UI-12`).
- **Speed** (throttled 4G, the size of the initial JavaScript): not measured on the mock.
- **1024 px:** the script only (first render).
- **The Super Admin inside the dialogs:** I walked them as staff. They are the same components, and the Super Admin was seen on first render and on the permission switches.
- **More than 50 students in the instructor's list:** the sample data has 12. Finding 1 of the D-133 to D-137 code review covers the limit.
- **More than 5 rows in "To approve".**
- **`T-E2E-35` and `T-E2E-36`:** not run again. My scripts reuse their steps, and every step worked.
- **Malayalam text:** none appears on these screens.
- **The Android app and the Windows app:** not part of this task.

## 6. Notes (not counted)

- **N1.** Approving or rejecting removes the row that opened the dialog, so focus falls to `<body>`. At 1280 px a keyboard user needs 27 Tabs to get back to the card (`to-approve.card.tsx:111`, `:128`; `reject-student.dialog.tsx:59-61`). `07` says focus returns to the opener but not where it goes when the opener is gone. Moving it to the next row's "Approve" or to the card heading would help.
- **N2.** At 200% zoom the approve form's body shows only 94 px between its header and the three stacked footer buttons (188 px). "Add student" shows 150 px. Nothing is lost, so `T-UI-14` passes, but it is tight (`d136-g-zoom-approve-reason-640.png`).
- **N3.** Licence Only cards, which instructors see since D-136, stretch to the height of the Learning card beside them and leave about 100 px blank (`d136-d-students-1280.png`). Cosmetic.
- **N4. Older defects, already reported, seen in passing:**
  - StatCard labels are cut at 360 px ("Other inco…", "Marked to…", "Marked thi…"; backend-B04).
  - The month select on SCR-STAFF shows "De…" and "20…" at 360 px (frontend-F12).
  - The dashboard's quick actions at 360 px are three stacked buttons, not the row of three icon buttons that `09` describes.
  - The instructor's Students header puts search on its own row, and the class-date control is not full width on the instructor's home at 360 px; both differ from `09`.
  - The "COMPLETED" stamp in a completed student's ring is 9 px (`07` section 2.2 sets 11 px as the minimum).
  - The "Mock data" badge overlaps the branch switcher at 360 px (mock mode only).
- **N5. For the code reviewer (wording, not layout):**
  - The permission toast reads "Adding extra classes is now off for Arun."; `09` says "{name} may no longer {action}.".
  - The instructor's type cards read "Classes and the licence" and "Classes"; the office form reads "25 classes × 4 hours and the licence".
  - The "Instructor" badge uses tone `info`; `07` section 8 gives neutral.
  - The comment at `permissions.card.tsx:26` still says "all off for a new instructor".
  - When a dialog has no description, the hidden description repeats the title, so a screen reader hears it twice (`Dialog.tsx:204-208`).
