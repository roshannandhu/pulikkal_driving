# Stage F14 · content-writer report (wording review, pass 2 of the web app)

Written by the step F14-S05 card. Nothing in the code or the documents was changed. The findings are in `frontend-F14-fixes.md`.

## Method

1. A check of the banned words (void, outbox, lease, exam, license, Pural) over every interface text of `apps/web/src` and `packages/shared/src/errors.ts`. Result: **no banned word in any visible text.** The words appear only in internal action codes and query keys (`payment.void`, `transaction.void`, the key `'outbox'`), which no screen shows.
2. Every quoted text of `docs/09` section 5 (the 34 screens) compared with the code: 452 texts, of which 389 are in the code as written. The 63 others were checked one by one:

| Kind | Count | Result |
|---|---|---|
| Templated values in the code (`Test in ${n} days`, `Balance after this payment: ₹…`, `Reduce one class for …`) | about 40 | Match in form. Not findings |
| Fragments of a sentence, or values in a sentence (`offline since 10:42`, `Outstanding ₹…`) | about 12 | Match. Not findings |
| Sample data quoted as an example (`Pulikkal Boys Dec 2026`) | 1 | Not a screen text |
| Wording that differs from `docs/09` | 8 | Listed below as must-fix |
| Wording that the documents themselves disagree on | 2 | Listed below for the architect |

## Must fix (texts that differ from `docs/09`)

| # | Where (file, line) | Text now | Text in `docs/09` | Reason |
|---|---|---|---|---|
| 1 | `features/students/pages/bulk-import.page.tsx` 687 | "Sending is paused. Messages will queue and wait until sending resumes." | "Sending is paused. The messages will wait." (time line of the welcome tick, section 5, SCR-BULK-IMPORT) | Text fixed by the document |
| 2 | `features/students/components/learners-passed.dialog.tsx` 106 | "Gender is missing" | "Gender is missing, so no group was chosen." (SCR-STUDENTS, "Mark learner's test passed") | Text fixed by the document |
| 3 | `features/students/components/learners-passed.dialog.tsx` 105 | "No batch period covers this date" | "No batch period covers this date. Create one under Groups." | Text fixed by the document |
| 4 | `features/students/components/learners-passed.dialog.tsx` 70 | Dialog title "N marked as passed" and no toast | Toast "Marked as passed." (SCR-STUDENTS, the same row) | The toast is missing |
| 5 | `features/safety/…` reminder card of SCR-SAFETY-DETAIL | No line "Due in 3 h" for an upcoming reminder | The reminder card shows "Due in 3 h" for a reminder not yet sent | Text missing |
| 6 | Messages tab of the student profile | No text "No messages for this student." found | Empty text of the Messages tab (SCR-STUDENT-PROFILE, States) | Text missing or different; the code must be checked and matched |

## For the architect (the documents disagree, or the text is not settled)

| # | Question | Where |
|---|---|---|
| A | The "Ignored" line of a reminder: the create dialog says "Ignored: this is after the class starts"; the reminder card of SCR-SAFETY-DETAIL says "Ignored: after the class starts". Which one is the text? | `docs/09` SCR-SAFETY and SCR-SAFETY-DETAIL |
| B | The button of the money screen is named "Add entry" in the table, but the same row says its label follows the tab ("Add expense", "Add petrol bill", …). The code uses the tab labels. Is the label "Add entry" or the tab label? | `docs/09` SCR-MONEY |
| C | `docs/09` SCR-DASH calls the card "Tests in the next 7 days with fees due", and the states of the same screen say "Tests soon". The card's title is the one in the code. Is "Tests soon" only a short name? | `docs/09` SCR-DASH |

## Not checked

- Progress wording of the import ("Checked 400 of 1,250", "Imported 350 of 1,180 (part 7 of 24)"): the strings are built in code with variables; the page was not run to read them.
- The formats of dates and times ("Sat 26 Dec, 6:00 pm", "Queued 14 Dec, 10:32") were not compared character by character.
- Malayalam texts: not compared; the document keeps them as they are until the owner has read them.
