```text
Stage:            F20
Result:           done on the mock API and in the web app; the Android part is built, compiles and bundles but was not seen on a phone (partial for that part)
Tasks:            F20-S01 to F20-S12 (docs/reports/frontend-steps.md). The backend tasks for the new rules are written into docs/14 and are not built
Built:            Three student types with the standard fee and a discount; Past students (a folder per instructor); instructors set the stage of their own students, add students, take fees and add extra classes, each switched by the owner per instructor; groups filled by gender with the link sent by itself (D-100); branch staff connect their own WhatsApp number. Web and Android.
Commands:         see "Checks run" below
Seen in browser:  every changed screen was run at 360, 768, 1024, 1280 and 1920 px as owner, staff and (where it applies) instructor by the scripted screen check (no sideways scroll, 44 px touch targets, axe); the saved pictures were looked at by the responsive-checker agent, and by the orchestrator for the Dues screen at 360 px after its fix
Checker findings: see "Responsive checker" below
Decisions:        D-090 to D-099 (written in F20-S01), D-100 (groups fill themselves by gender, 2026-12-23). D-101 (student documents removed) was done in a separate session in the same working tree and is in the same commits
Not verified:     see "Not verified" below
Needs from owner: see "For the owner" below
Look at:          pnpm dev:mock (web), pnpm --filter @pulikkal/mobile start (Expo Go), docs/reports/frontend-F18-qa-tester.md rows F1 to F11
```

# Stage F20 · student types, past students, instructor permissions, discount, groups filled by gender, WhatsApp for branch staff

Built by the orchestrator itself (D-099), in the order documents, shared rules, mock API, web, Android, checks. No builder sub-agents; one `responsive-checker` agent at the end.

## What changed, by area

| Area | Change |
|---|---|
| Documents | D-090 to D-099 (F20-S01), then D-100 (groups fill themselves by gender, replacing the "no automatic link" clause of D-096). Rules, data model, endpoints, screens, permissions and test cases in `docs/01`, `03` to `06`, `09` to `14`, `16`, `17` |
| Shared (`packages/shared`) | `student-rules.ts` (types, labels, standard fee, "is a past student"), `vcard.ts` (contacts file), discount helpers in `money.ts`, `group-rules.ts` (member state, counts line, waiting notice), schemas, client functions, permission rows |
| Mock API | New and changed routes (`EP-STU-01`, `02`, `04`, `07`, `16` to `19`, `EP-GRP-02`, `04`, `05`, `09`, `EP-WA-13`, `14`, `EP-STF-04`, `EP-PAY-09`, `EP-CLS-03`), the instructor guard, sample students of all three types, past students with licence numbers, instructors with different switches, a girl waiting for her group |
| Web | Student form (three type cards, standard fee, discount with reason, licence fields), list and filters, profile ("Give discount", "Licence issued", stage change), settings (third fee), import, dues, receipt, dashboard, command menu; **Past students** page and sidebar item; instructors: progress dialog, add-student dialog, gated Collect and Add extra buttons, a card of switches on the staff page; groups: source choice per group when making a batch period, member states, send link, mark as added, contacts file; "Connect WhatsApp" for branch staff |
| Android | The same, in `apps/mobile`: student form with type cards and discount, profile, Past students screen, instructor enrol screen and progress sheet, gated buttons, switches on the staff screen, groups with the contacts file (new package `expo-file-system`, approved in D-098, with `expo-sharing`), "Connect with a code" |
| Tests | Shared (`student-rules`, `vcard`, `group-rules`, money, schemas, client), mock API (routes and the instructor guard), web (past students, discount, instructor, permission card, groups, student form, WhatsApp connect), Android logic (`student-form`, `progress`, `enrol`, `permissions`, `contacts`, `past-filters`, `wa-link`, `receipt`), browser flows `T-E2E-16` (discount, licence, Past students), `T-E2E-17` (an instructor's switch off), `T-E2E-18` (a batch with one existing link and one created group), and eight new screen entries |

## Checks run

| Command | Result |
|---|---|
| `pnpm typecheck` | clean (shared, mock API, web, Android, `e2e`) |
| `pnpm lint` | clean |
| `pnpm test` | before the review fixes: 119 files, 579 tests, 0 failed. After them: 575 passed and 4 timed out under load, the four known load-sensitive web tests of this PC (CommandMenu, shell-and-login, add-extra-classes dialog, dashboard); run alone they pass (4 files, 26 of 26). The group, student, payment, WhatsApp and component tests were run again after the last change: 30 files, 153 tests, 0 failed |
| Android logic tests (`pnpm exec vitest run --project node apps/mobile/src/lib`) | 11 files, 76 tests, 0 failed |
| `pnpm --filter @pulikkal/web build` | built; first load 239.6 kB gzip (entry 236.1 kB + login page 3.5 kB, measured with gzip level 9) against the 250 kB limit; the mock-API marker `__PULIKKAL_MOCK_API__` is not in the production output (T-MOCK-03) |
| `expo export --platform android` (mock mode) | succeeded; one 5.3 MB bundle containing `assets/logo.png` |
| `pnpm e2e:mock` (all screens at five widths, all flows at 360, 768 and 1280 px) | First run: 536 passed, 3 failed, 3 skipped. The 3 skipped are `T-E2E-10 (real API)`, which only runs against a real API. The 3 failures were `SCR-DUES` at 360 px (the four-choice type filter was 40 px high, under the 44 px minimum of T-UI-03); the filter is now a select on phones (as on the Students page). After the review fixes: **539 passed, 0 failed, 3 skipped** |

## Defects found by the checks and fixed

- "Open Boys group" and "Open Girls group" in the "Students placed in these groups" dialog did nothing on a phone: closing the phone dialog runs a browser Back (Back-button support of `Dialog`) that undid the navigation. Found by `T-E2E-18` at 360 px. The buttons now navigate without closing first.
- The student form showed its type cards and a disabled Save before the settings (fees) had loaded. It now shows a skeleton until they have.
- Old code still sent the removed fields `send_invites` and `resend` (the type system cannot flag extra fields on a variable): fixed in the add-students dialog, the group move, and the Android groups screen.
- `SCR-DUES` at 360 px, see above.

## Responsive checker

One `responsive-checker` agent looked at about 60 saved pictures, took 26 more of the dialogs at 360 px in desktop Chrome, and read the Android layout code. Full report: `frontend-F20-responsive-checker.md` (4 must fix, 15 should fix, 12 notes). It changed no file except its report. The scripted check had passed every one of these screens; a person found what it cannot see (text under an icon, a table whose actions are off screen inside its frame, dialog footers).

| Finding | What was done |
|---|---|
| M1 Dashboard at 1024 px: icon over the last digit of amounts, type counts over 8 lines | Fixed. Stat cards are four across from 1280 px, as `docs/07` §3 says (they were at 1024); the three type counts are three short lines; the number now shrinks to fit its column. The owner overview and Staff and salary had the same defect (seen in their pictures) and got the same fix, plus the inside of an owner-overview branch panel stacks at 1024 |
| M2 Group detail header at 1024 px (title in a 100 px column) | Fixed: header is a row from 1280 px |
| M3 Student profile at 1024 and 1280 px: seven stage labels run together, "Group" title under its button | Fixed: the stepper chooses a row or a list by the width of its own card (640 px); Group and Road Safety Class are one under the other while the column is narrow |
| M4 WhatsApp status card: two bars with no words | Fixed: "This hour 7 of 30" is printed above the bar, the duplicate "Today" bar is gone (the gauge has it, `docs/09`), "24 h" no longer breaks |
| S1 dialog footers | Fixed in `Dialog`: right-aligned with the main button rightmost on desktop and tablet; full width, stacked, main button on top in a phone sheet (`docs/07` §5.1 rule 3). One edit, about 40 dialogs |
| S2 dialog titles cut with "…" | Fixed: up to two lines |
| S3 phone card amount drops under the name | Fixed |
| S4 phone cards show values without a word | Fixed on Past students ("Issued …", "Joined …", "Instructor …"), Dues ("Paid …", "Reminded …" / "Not reminded yet") and Students ("Test …" / "No test date") |
| S5 Past students search, licence number, table | Fixed: search field 400 px, licence number never broken, table fits at 768 and 1024. The phone search box is still narrower than the placeholder text of `docs/09` |
| S6 Dues and Students tables lose their actions at 768 and 1024 px | Fixed with a `hideBelow` option on table columns (documented in `docs/07` and the three screens of `docs/09`); measured: no table frame scrolls sideways on Dues or Past students at 768, 1024 or 1280 px, and Students fits too |
| S7 Settings licence-class table | Fixed: wider Code and Label |
| S8 Group detail details | Fixed: phone number as `+91 98470 11204`, date on one line, "Save contacts" is secondary (`docs/09`) |
| S9 selection bar hides the last phone card | Partly: room for a tall bar is left under the last card; the bar itself is as tall as before |
| S10 keyboard hides the button of a web sheet on a phone | Applied `interactive-widget=resizes-content` to the viewport tag; not verified on a phone |
| S13, S14 Android switches without words, Boys and Girls in amber | Fixed (On/Off beside each switch; neutral badges) |
| S11 Android: no bottom inset code; S15 Android sheets with the keyboard | **Open.** They can only be judged on a phone: rows F10 and F11 of the owner's sheet. Not a change of F20: the app has had this since F15 |
| S12 Android profile: "Record payment" is far down | Open (a layout choice, not a rule of the documents; to be judged on the phone) |
| Notes | Fixed: N2 (the profile says "Standard fee"; the empty Groups text is the one of `docs/09`), N8 in part (the "Fee to pay" line of the discount sheet that `docs/10` asks for; "·" between a folder name and its count), N11 (small text on the screen background is the secondary grey), N12 (steps of the connect code in body size). Left open, with their reasons in the checker report: N1 (mock-mode chip), N3 (two buttons with one job: a decision for the architect), N4, N5, N6, N7, N8 (stage pickers as chips), N9, N10 |

After the fixes the full browser suite was run again: **539 passed, 0 failed, 3 skipped** (the same three `T-E2E-10 (real API)` cases), 6.3 minutes; the group screens and flows `T-E2E-07` and `T-E2E-18` were run once more after the last change (36 passed). Beyond the script, measured with a probe in Chrome: no stat value runs under its icon at 360, 768, 1024 and 1280 px (owner overview, dashboard, Staff and salary), no table frame of Students, Dues, Past students or the two Group detail tables scrolls sideways at 768, 1024 or 1280 px, and the looks of the dashboard and student profile at 1024 px, the WhatsApp card at 768 px and the discount dialog at 1280 and 360 px were looked at in pictures.

**Found, not changed (before F20, not part of it).** The same probe, run over every screen, found table frames that scroll sideways inside their frame, so that the right-hand columns and actions are out of sight: Payments (at 768, 1024 and 1280 px), the WhatsApp message log (768, 1024 and 1280), Money (768 and 1024; the staff view also at 1280), Admin branches and Admin users (768 and 1024), and Staff and salary (4 px at 1024). The scripted check cannot see these (it measures the page, not the frame). The new `hideBelow` option of table columns can fix each with one line per column; which columns to drop is a design choice, so it is left for you or the architect.

## Not verified

- **Android on a phone.** Nobody on this PC can see a phone screen (the only virtual device is a TV). The Android code compiles, type-checks, lints and bundles, and its logic is tested, but no F20 screen was seen. In particular "Save contacts" (writing the file with `expo-file-system` and opening the share sheet) and the 8-character connect code were never run on a device.
- **The real WhatsApp gateway.** That a created group appears, that the link works, and that links are sent at the pace of the limits are open checks V-21 (creating groups) and V-22 (adding people directly, not built: D-100 and BR-WA-52 keep adding by a person).
- **The real API.** It is not built. Everything above ran on the mock API, which by D-075 does not enforce business refusals other than roles, "own student" and structure.
- **Dialogs after the footer change.** `Dialog` now lays out the footer of about 40 dialogs. Only the discount dialog was looked at in pictures (desktop and phone); the others have the same structure (plain buttons), and the unit tests and the browser flows that open them pass. Dialogs are not part of the scripted screen check.
- **Wording.** The new English screen texts were written by the orchestrator and not reviewed by the `content-writer`; no `code-reviewer` or `isolation-and-money-reviewer` agent was run on F20 (the owner asked for one agent only).

## For the owner

1. Walk rows F1 to F11 of the phone sheet in `docs/reports/frontend-F18-qa-tester.md` on a small and a large Android phone in Expo Go.
2. Fees: the sample fee for "Learning" alone is a made-up number. Type the real default fee of each licence class for each of the three types in Settings (it is already on the list of things you must supply, `docs/14` section 14).
3. The alert "students waiting to be added to a WhatsApp group" now counts students who have no link sent and are not marked added (D-100), not "everyone not added". Say if you wanted the old meaning.
4. A "Learning"-only student who finishes all classes counts as a past student, so the instructor no longer sees them and can no longer add extra classes for them; the office can. Say if instructors should keep that power.
5. If you want the software to try adding people to a WhatsApp group by itself (V-22), say so; it is a risk to the number and needs the real gateway to test.
6. The new logo is black and cream with red only on the "L"; the interface palette (red, black, white) was left as it is (D-089). Say if the palette should follow the logo. Also look at the app icon on a phone's home screen: Android's icon mask may crop the edge of the round logo.

## Notes for the backend track

The new endpoints, fields, triggers and rules are in `docs/03`, `04`, `05`, `06` and the tasks in `docs/14` (for example `P5-T04`, `P5-T17`). The real server must build the instructor switches (`can_collect_fees`, `can_add_extra_classes`, add-student types) as server checks, the discount record, the past-student filters, the automatic link queue of D-100 (BR-WA-46) and the member state fields `invite_sent_at` and `wa_added_at`. Student documents are no longer part of the backend (D-101).
