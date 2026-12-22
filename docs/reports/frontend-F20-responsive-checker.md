# Stage F20 · responsive-checker report (a person's look at the F20 screens)

One pass, written by the `responsive-checker` agent. It reports; it changed no source, test, document or configuration file.

- **Web.** I opened about 60 of the saved pictures in `docs/reports/screens/`: every screen named in the brief at 360, 768 and 1280 px, and at 1024 and 1920 px where something looked wrong. The scripted check (`pnpm e2e:mock`, 536 passed, per `frontend-F20.md`) was not re-run. Dialogs are not in the saved set, so I started a private mock server (port 5191, stopped afterwards), took 26 pictures of them in desktop Chrome at 360 x 740 and 360 x 640 (not a phone), and measured the controls inside them. Those pictures are in the session scratchpad, not in the repository.
- **Android.** Nobody can run the app on a phone here, so this is a reading of the layout code of the 15 files in the brief, and of `Sheet`, `Button`, `Field`, `Badge`, against `docs/10`. Nothing was seen on a screen.
- **Result.** 4 must fix, 15 should fix, 12 notes. The scripted check passes every screen, yet a person finds four breakages in it: three at 1024 px (the Windows app's smallest window) where text or amounts become unreadable, and one at every width where two meters carry no words.

## Must fix (4)

**M1 · Dashboard, owner and staff · 1024 px**
- Where: `SCR-DASH-owner`, `SCR-DASH-staff` · `apps/web/src/features/dashboard/pages/dash.page.tsx:203`, `:259`, `:281`, `:289-293`.
- Wrong: the four stat cards are four across from 1024 (docs/07 section 3: from 1280). The icon chip lies over the last digit of the amounts: "₹36,500" reads "₹36,50" and "₹37,800" reads "₹37,80". In the row below, the three small cards are about 140 px wide: the icon of "Salary pending" sticks out over its card's border, and "Current students" breaks "8 Learning + Licence · 1 Learning · 3 Licence Only" over 8 lines ("8 / Learning / + Licence / · 1 / ..."). The same sentence also breaks badly at 360 ("... · 3" then "Licence Only" on the next line), 768 ("Licence / Only") and 1280 ("Learning + / Licence · 1").
- Why it matters: an amount that reads 10 times too small on the owner's first screen is a money risk; the type counts, new in F20, cannot be read.
- Smallest fix: `lg:grid-cols-4` to `xl:grid-cols-4` (:203); Row C `lg:grid-cols-12` to `xl:grid-cols-12` (:259) so the gauge card has a row to itself at 1024; draw the three counts as three short lines ("Learning + Licence 8", "Learning 1", "Licence Only 3") instead of one sentence.
- Pictures: `SCR-DASH-owner-1024.png`, `-768.png`, `-1280.png`, `-360.png`.

**M2 · Group detail · 1024 px**
- Where: `SCR-GROUP-DETAIL-to-add` (any group with a waiting notice) · `apps/web/src/features/groups/pages/group-detail.page.tsx:431`, `:472`.
- Wrong: the header card becomes a row at 1024 and the four buttons (`shrink-0`, about 560 px) take most of it. The title "PULIKKAL GIRLS DEC 2026" is squeezed into a column about 100 px wide and breaks as "PULIKK / AL / GIRLS / DEC / 2026"; the date line and the amber waiting notice become a strip 14 lines tall beside a large empty area. Fine at 360, 768, 1280 and 1920.
- Why it matters: this is the screen that explains who still has to be added by hand (D-100); it cannot be read.
- Smallest fix: `lg:flex-row` to `xl:flex-row` (:431), so the buttons sit under the text below 1280.
- Picture: `SCR-GROUP-DETAIL-to-add-1024.png`.

**M3 · Student profile of every type with a licence · 1024 px (stepper also at 1280)**
- Where: `SCR-STUDENT-PROFILE-owner/-staff/-past/-discount` · `apps/web/src/features/students/pages/student-profile.page.tsx:337`, `:505-513`, `:539` · `apps/web/src/components/ui/Stepper.tsx:52` · `apps/web/src/components/ui/Card.tsx:127`, `:133-134`.
- Wrong: from 1024 the Overview has two columns, so the right column is about 345 px wide. The seven labels of "Licence progress" run into each other ("EnrolledLearner'sLearner's ... scheduledfailedpassed issued") and "Licence issued" leaves the card. "Group" and "Road Safety Class" sit side by side in cards 170 px wide: the title "Group" is drawn under its own button ("Groupd to group") because the header lets the title shrink to nothing. At 1280 (column 470 px) "Test scheduled" and "Test failed" touch ("Test Test / scheduled failed").
- Why it matters: the licence stage is the new F20 information on this screen (D-091) and it cannot be read.
- Smallest fix: let the "Licence progress" card span both columns (`lg:col-span-12`), or draw it as the vertical list the phone uses; `sm:grid-cols-2` to `xl:grid-cols-2` for the Group and Road Safety pair (:539); `flex-wrap` on `CardHeader` (`Card.tsx:127`).
- Pictures: `SCR-STUDENT-PROFILE-owner-1024.png`, `-1280.png`.

**M4 · WhatsApp page, status card · 360, 768, 1280 px (same code at every width)**
- Where: `SCR-WA-LOG-owner/-staff` · `apps/web/src/features/whatsapp/pages/wa-log.page.tsx:304-317`, `:281`, `:287` · `apps/web/src/components/ui/ProgressBar.tsx:56-69`.
- Wrong: the two bars next to (or under) the gauge have no visible words. "This hour 7 of 30" and "Today 28 of 150" exist only as `aria-label`, so a person cannot tell what the bars count. The second bar repeats the gauge ("Today 28 of 150"); docs/09 asks for the gauge plus one bar, "This hour". At 360 and 768 the tile "Expired in 24 h" breaks as "Expired in 24 / h".
- Why it matters: this card is how staff judge whether WhatsApp is about to reach its limit; two bars with no words say nothing.
- Smallest fix: print the label above each bar (the string is already built); remove the duplicate "Today" bar; `whitespace-nowrap` on the three tile labels.
- Pictures: `SCR-WA-LOG-owner-768.png`, `-1280.png`, `-360.png`.

## Should fix (15)

**S1 · Every dialog (about 40): the footer is not what docs/07 says · all widths**
- Where: `apps/web/src/components/ui/Dialog.tsx:292-301`; the callers pass `<>...</>`, for example `discount.dialog.tsx:105`, `new-batch.dialog.tsx:231`, `send-link.dialog.tsx:116`, `progress.dialog.tsx:132`, `licence-issued.dialog.tsx:65`, `add-student.dialog.tsx:189`; `student-form.dialog.tsx:548` uses `ButtonGroup` with no classes.
- Wrong: docs/07 section 5.1 rule 3 and section 5.5: right-aligned with the primary rightmost on desktop and tablet; full width, stacked, primary on top in the phone sheet. What is drawn: "Cancel" and the red button side by side at the left edge at every width (student form, batch period, discount, licence issued, send link, the instructor dialogs, and the older payment form). On a phone the main button is half width and sits in the left half. The buttons are 48 px high and stay in view, so nothing is blocked.
- Smallest fix: in `Dialog.tsx` wrap `footer` in `flex flex-col-reverse gap-2 [&>*]:w-full md:flex-row md:justify-end md:[&>*]:w-auto` (as `ConfirmDialog.tsx:186` does) and give the student form's `ButtonGroup` the same classes. One edit fixes all.

**S2 · Dialog titles are cut with an ellipsis · 360 px**
- Where: `apps/web/src/components/ui/Dialog.tsx:267` (`truncate`). Seen in my phone pictures: "Extra classes for Fathima Be...", "Send link · Pulikkal Girls Dec ...".
- Wrong: the title is one line. In the dialogs that move money or change a record ("Collect from {name}", "Discount for {name}", "Extra classes for {name}", "Progress of {name}") the name in the title is the only thing that says which student it is. With a 40-character name (the brief's longest case) about 20 characters stay visible.
- Smallest fix: `line-clamp-2` instead of `truncate`.

**S3 · Phone cards: the main figure jumps · 360 px**
- Where: `apps/web/src/components/ui/DataTable.tsx:295-296` (title block `min-w-[175px]` in a `flex-wrap` row). Seen on `SCR-DUES-owner-360.png` and `SCR-STUDENTS-owner-360.png`.
- Wrong: an amount of 5 digits (with the tick box beside it) is pushed under the code. "Aarav Nair" shows "₹10,000" in the middle of the card while every other Dues card shows the balance top right; on Students the fee block is on its own row under the name on every card. With the longest amount of the brief (₹10,00,000) it would happen on every row.
- Smallest fix: remove `min-w-[175px]` and `flex-wrap`: title `min-w-0 flex-1`, value `shrink-0`.

**S4 · Phone cards show values without a word · 360 px**
- Where: `SCR-PAST-STUDENTS-owner/-staff-360` · `apps/web/src/features/students/pages/past-students.page.tsx:157-195`; also `SCR-DUES-owner-360` ("Never") and `SCR-STUDENTS-owner-360` (test date, "—").
- Wrong: "05 Oct 2026   20 Jul 2026" (which is the licence date?), "Never" (last reminded), a bare "—". The Past students meta row wraps raggedly: type badge and class on two lines, the instructor alone on a third. Android already writes "Issued ... · Joined ...".
- Smallest fix: one `meta` line per fact with a word in front ("Issued 05 Oct 2026", "Joined 20 Jul 2026", "Reminded: never"); type as the `badge` role.

**S5 · Past students: search, licence number, table · 360 to 1920**
- Where: `past-students.page.tsx:325` (placeholder), `:154` (`break-all`), `:137`.
- Wrong: (a) the placeholder is cut at every width ("Name, phone, cc" at 360; "...licence numbe" from 768 to 1920), so the way to search by licence number, the point of the page, is hidden; (b) at 768 and 1024 the licence number breaks inside the number ("KL10202600012 / 34"); (c) at 768 and 1024 the table scrolls inside its frame, so Balance and "View" (and "Instructor" at 1024) are off screen.
- Smallest fix: search field `w-full md:max-w-[420px]` (or the placeholder "Search past students"); `whitespace-nowrap` instead of `break-all`; below `xl` hide "Joined" and "Type and class", or put the type under the name.
- Pictures: `SCR-PAST-STUDENTS-owner-768.png`, `-1024.png`, `-360.png`.

**S6 · Dues and Students tables lose their actions · 768 and 1024 px**
- Where: `SCR-DUES-owner-768/-1024`, `SCR-STUDENTS-owner-768/-1024` · `apps/web/src/features/payments/pages/dues.page.tsx`, `apps/web/src/features/students/pages/students.page.tsx` (columns).
- Wrong: the tables scroll inside their frame and the actions are off screen. On Dues "Remind" is cut in half ("Re") and "Record payment" is not visible; on Students Fee, Status, "View" and the rupee button are not visible. The sideways scrollbar sits at the foot of a 50-row table, and the Windows app's smallest window is 1024. The script cannot see it (it checks the page, not the frame).
- Smallest fix: below `xl` hide the secondary columns ("Paid of total", "Last reminded"; "Test date", "Progress") and keep Balance and the actions.

**S7 · Settings, licence classes table · 768, 1024, 1280**
- Where: `apps/web/src/features/settings/pages/settings.page.tsx:478-484`.
- Wrong: widths 11% / 16% / 15% x 4 / 7%: the Code and Label inputs are about 70 and 100 px, so "MCWG (Two-whee", "LMV + MCW", "Heavy / Trar", "LMV_MCW", "RENEV" are cut (Label still cut at 1280) while each fee box has about 40 px to spare. The owner cannot read the name he is editing.
- Smallest fix: widths 14 / 26 / 12 / 12 / 12 / 12 / 12. Picture: `SCR-SETTINGS-owner-768.png`.

**S8 · Group detail, details · 768 and 1024 (phone for the number)**
- Where: `group-detail.page.tsx:289-294` (Added), `:281` (number), `:474` (Save contacts).
- Wrong: the "Added" cell breaks into four lines ("20 Dec / 2026 / Added / by staff"). The number is shown raw ("9847011204") instead of `+91 98470 11204` (docs/07 section 12; `formatPhoneDisplay` exists). "Save contacts" is `primary`; docs/09 says secondary, and a second primary, "Mark n as added", appears when rows are ticked (docs/07 section 5.1 rule 2).
- Smallest fix: `whitespace-nowrap` on the date; `formatPhoneDisplay`; `variant="secondary"`.

**S9 · Selection bar on phones is too tall and hides the last card · 360 px**
- Where: `apps/web/src/components/ui/DataTable.tsx:211-229` (bar), `:241` and `:366` (`pb-20`). Seen with 1 row ticked on Students (244 px, four buttons on three rows: a third of the screen) and 2 rows ticked on Group detail (about 190 px).
- Wrong: the list has only 80 px of room under the bar, so the last card, with its "Send link" and "Move", is behind the bar when scrolled to the end. Staff cannot act on the last row without un-ticking.
- Smallest fix: one row of buttons that scrolls sideways, or the first action plus an "Actions" menu; bottom padding equal to the bar's height.

**S10 · Web phone sheets and the keyboard · 360 px (not verified on a phone)**
- Where: `apps/web/index.html:5`, `Dialog.tsx:257`.
- Wrong: the viewport tag has no `interactive-widget`. In Android Chrome the keyboard then does not shrink the page, and a sheet fixed to the bottom has its Save button under the keyboard while a field is typed in (the brief's check 6: field and submit button must stay reachable). Enter submits the form, so work is possible, but the button is hidden.
- Smallest fix: `content="width=device-width, initial-scale=1.0, interactive-widget=resizes-content"`, then test on a phone.

**S11 · Android: no bottom safe-area inset anywhere · 360 dp (not verified)**
- Where: `apps/mobile/src/ui/Sheet.tsx:166-172`, `src/screens/StudentFormScreen.tsx:1032-1037`, `src/screens/EnrolScreen.tsx:458-463`, `app/(staff)/money/new.tsx:987-992`, `app/(staff)/groups/[id].tsx:744-754`.
- Wrong: no file uses `useSafeAreaInsets`; only `app/_layout.tsx:59` handles the top. The app is Expo SDK 58 / React Native 0.88, which draws edge to edge on Android 15 and later, so "Save student", "Add student", the group action bar and the sheet footers may sit under the gesture bar or the 3-button bar.
- Smallest fix: pad each by `useSafeAreaInsets().bottom`; check on a phone with 3-button navigation.

**S12 · Android student profile: "Record payment" is nearly two screens down · 360 dp**
- Where: `apps/mobile/app/(staff)/students/[id]/index.tsx:668-737`.
- Wrong: seven full-width buttons (about 384 dp) come after four cards, so "Record payment", the most used action, starts about 900 dp down. F20 added "Give discount" and "Change stage" to that stack.
- Smallest fix: "Record payment" and "Send balance reminder" right under the money card; the rest below the details, or in a "More actions" sheet.

**S13 · Android permission switches say nothing in words · 360 dp**
- Where: `apps/mobile/app/(staff)/staff/[id].tsx:702-730`.
- Wrong: the owner's switches show no "On" or "Off" (the web does, docs/07 section 5.2), and the off track `#D1D5DB` on white is 1.5:1, so the state rests on the thumb position, for switches that decide who may take money.
- Smallest fix: show "On" / "Off" beside each switch, as `OnOffRow` (:732-743) already does for staff.

**S14 · Android Boys and Girls badges use status colours · 360 dp**
- Where: `apps/mobile/app/(staff)/groups/index.tsx:371-374`, `groups/[id].tsx:359-362`.
- Wrong: "Girls" is in the warning tone (amber) and "Boys" in the info tone; docs/07 section 8 says neutral. Amber means "warning" everywhere else.
- Smallest fix: `tone="neutral"` for both.

**S15 · Android long sheets with the keyboard open · 360 x 640 dp (counted, not seen)**
- Where: `apps/mobile/src/ui/Sheet.tsx:68-70`, `:124`, `:166-172`.
- Wrong: the panel is at most 88% of the height and a two-button footer takes about 140 dp. With the keyboard open on a 640 dp phone, the body of the longest sheets ("New batch period" with two link fields, "Collect" with the UPI picture) has about 150 to 180 dp. `KeyboardAvoidingView behavior="height"` inside a `Modal` on an edge-to-edge app is a combination that needs a check on a device.
- Smallest fix: try both sheets on a 640 dp phone with the keyboard open; if tight, one button in the footer and "Go back" as the close of the sheet.

## Notes (12)

| # | Where | What and why |
|---|---|---|
| N1 | Top bar, owner, 360 | The "Mock data" chip lies over the branch pill ("Viewing: Pulikka"). Mock mode only (T-MOCK-03 keeps it out of the build). No action |
| N2 | Wording, not layout | Web profile Fee card says "Fee before discount" (`student-profile.page.tsx:423`); docs/09 SCR-STUDENT-PROFILE and Android say "Standard fee". `SCR-GROUPS-empty` (`groups.page.tsx:215`) lacks the "or you paste the link of an existing one" of docs/09. For `web-builder` or `content-writer` |
| N3 | `SCR-GROUPS-empty-360`, `SCR-WA-LOG-empty-360` | Two buttons with one job on one screen: "New batch period" in the header and in the empty state (both red); "Connect WhatsApp" in the header (three stacked buttons before the message at 360) and in the empty card. docs/09 asks for both, docs/07 section 5.1 rule 2 asks for one primary per view. A decision for the architect |
| N4 | Connect WhatsApp dialog · `features/admin/components/link-sender.dialog.tsx:57` | Opens on "Scan QR" even on a phone, where the phone cannot scan itself (docs/10 says so for Android). Start on "Use a code" below 768 px |
| N5 | Instructor drawer "Update" (`MyStudentDrawer.tsx:154-161`); profile "Discount" at 360 | Faint ghost buttons beside a badge or a heading; easy to take for a label. Android has an outline "Update progress" button. Use `secondary` |
| N6 | `SCR-STAFF-DETAIL-switches-owner-768` | The three nested switch rows are 24 px apart. The 44 px rule is for phones, but 768 is a touch tablet |
| N7 | `SCR-STUDENT-PROFILE-past-360` | "Licence progress" ticks "Test failed" for a student who passed first time, so a tick reads as a failure. A product choice, not a layout fault |
| N8 | Android stage pickers · `ClassTapScreen.tsx:847-856`, `:1029-1034`; `students/[id]/index.tsx:865-877` | Seven stages are centred wrapping chips; docs/10 says a list of radio rows. Ragged and harder to scan ("Test failed" next to "Test passed"). The discount sheet (`students/[id]/index.tsx:817-848`) has no "Fee to pay" line that docs/10 asks for. Past students chips read "Arun 2" with no separator (`past-students.tsx:139-144`) and a row is 5 to 7 lines (`:46-83`) |
| N9 | Android instructor home · `app/(instructor)/(tabs)/index.tsx:169-177` | A full-width red "Add student" sits above the figures and the search, so the first student starts about 270 dp down on a 640 dp phone; docs/10 puts a button at the right of the title. This is the screen where +1 must be two taps away |
| N10 | Android shared parts | `Chip`, `TypeCard`, `GroupLabel`, `ErrorText` live in `StudentFormScreen.tsx` and are imported by `past-students.tsx` and `EnrolScreen.tsx`; `ClassTapScreen.tsx:120` has a second `Chip` with other padding (16 vs 12). Move to `src/ui` so every chip looks the same |
| N11 | Android contrast | `textMuted` straight on the screen background is 4.47:1 (docs/07 section 2.1 asks `textSecondary` there): `ClassTapScreen.tsx:1001-1005` and `:1023-1028` (the +1 screen), `MoreScreen.tsx:494-499` |
| N12 | Android connect code · `app/(staff)/whatsapp.tsx:521-524`, `:733-737` | The steps "Open WhatsApp ... Linked devices ..." are 12 sp muted grey and there is no "Copy" for the 8-character code, on the one flow a new staff member does alone. The code itself (36 sp, wide spacing) is fine |

## Looked at and sound

- **Phone sheets (web).** At 360 x 740 and 360 x 640 these scroll inside, keep the header and footer in view and wrap long content: New batch period (both link fields), student form (three type cards, standard fee, discount with its reason, first payment), Discount, Licence issued, Send link, instructor Add student, Progress, Collect (UPI picture), Add extra class, Connect WhatsApp (both tabs), Past students filters. The filter sheet already has the right footer (full width, stacked); see S1.
- **Phone layouts that are real phone layouts.** Past students (folder chips scroll sideways, search and a Filters button), Group detail (two tabs "To add" and "In the group", member cards), Groups (tiles stacked), instructor My students (cards with +1 and -1 at 48 px, COMPLETED ring, "Add extra class" in place of +1), instructor drawer, the permission card (rows 56 px apart, "On" and "Off" in words; staff see text and "Only the owner changes these."), Settings (one card per licence class), Dues type filter (now a select).
- **States.** Past students empty, Groups empty, WhatsApp no-sender and My students empty are clear and name the next step. Status is always a word beside a colour ("Link sent 20 Dec, 10:00 am", "To add", "In the group", "Waiting").
- **Wide screens.** At 1280 Past students, Group detail, Students, Settings and the Dashboard layout hold (apart from the "Current students" sentence, M1). At 1920 I looked at Past students and Group detail only: content column centred, nothing stretched.
- **Android code (read, not seen).** Type cards are radio rows 64 dp high with hints and a disabled state; chips 44 dp; fields 48 dp and 16 sp; buttons 44 / 48 / 52 / 64 dp; sheet close 44 x 44; +1 is 64 dp; switch rows 48 dp; group member rows 60 dp with a 52 x 60 dp tick area; text is capped at 130% (`maxFontSizeMultiplier={1.3}`); the student form scrolls the field into view (`StudentFormScreen.tsx:307-316`); the connect code (36 sp, 8 characters, about 200 dp at 130%) should fit; "Save contacts" and "Share link" are stacked full width.

## Not verified

- **Android on any screen.** Nothing was seen on a phone or emulator (the only virtual device is a TV). Everything under S11 to S15 and N8 to N12 is from code. Not run: keyboard avoidance in `Sheet`, edge-to-edge insets, font scale 130%, the contacts file and share sheet, the 8-character code.
- **A real on-screen keyboard** on the web (S10 is a risk read from the viewport tag, not a measurement). 200% zoom, keyboard order and focus, reduced motion, interface speed, the Windows app window.
- **Loading and error pictures of the new screens.** Not seen. The code uses the shared empty state with "Try again" on Past students and Group detail.
- **Touch targets.** I rely on the scripted T-UI-03 (passed) for pages. My measurement of the dialogs found every control 44 px or more except the segmented control items (40 px high), the "Full balance" chip (36 px) and "sm" buttons in cards (32 px); the script accepts those as 44 px hit areas and I did not re-measure that. The student form dialog is in the script and passed; the instructor Add student dialog and the batch dialog are not in the script.
- **1024 and 1920 pictures** were looked at for the screens in the brief only where something looked wrong. The phone "More" drawer (entry "Past students") was not opened.

## Pictures for the owner

Look at these first, in `docs/reports/screens/`: `SCR-DASH-owner-1024.png`, `SCR-GROUP-DETAIL-to-add-1024.png`, `SCR-STUDENT-PROFILE-owner-1024.png`, `SCR-WA-LOG-owner-768.png`, `SCR-DUES-owner-360.png`, `SCR-PAST-STUDENTS-owner-360.png`, `SCR-PAST-STUDENTS-owner-768.png`, `SCR-SETTINGS-owner-768.png`.

To see M1 to M3 in a browser: run `pnpm dev:mock`, sign in as the owner, make the window 1024 px wide, and open Dashboard, Groups (the Girls group) and a student with a licence.
