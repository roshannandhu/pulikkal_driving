# Stage F14 · fixes

Findings to close in step F14-S07. Each line starts with a mark:

- `- [ ]` open: fix it, re-check it, then mark it `- [x]` with the change in a few words.
- `- [x]` fixed (the change is written after the line).
- `- [!]` needs a document decision first. The question is written on the line. Not the fix step's to answer.

State after the fixes and architect decisions of 21 December 2026: every finding (`F14-FIX-02` to `F14-FIX-18`) is closed and all architect questions (`F14-Q-01`, `F14-Q-02`, `F14-Q-03`, `F14-FIX-09`, and content-writer A–C) are settled by `D-074` to `D-077`.

## Findings

- [x] F14-FIX-02 · T-E2E-08 at 360 px: after "Create class" the page stayed on the list. Cause, found by a probe: the dialog gives back its history entry on a phone as it closes, which undid the navigation to the new class. Fixed in `apps/web/src/features/safety/components/safety-class.dialog.tsx` (navigation runs 300 ms after the dialog closes), and the general guard is now added in `apps/web/src/components/ui/Dialog.tsx`: `pushedHrefRef` records `window.location.href` when pushing `pmDialogId`, and `queueMicrotask` skips `window.history.back()` if the URL already changed.

- [x] F14-FIX-03 · T-E2E-08 at 360 px, attendance buttons not tappable. Cause: the class header in `apps/web/src/features/safety/pages/safety-detail.page.tsx` sat in a sticky wrapper under the top bar. On a phone it stayed over the attendance rows as the page scrolled and covered the Present and Absent buttons. The wrapper is no longer sticky. The flow (`e2e/flows/t-e2e-08.spec.ts`) moves each row to the middle of the screen before a tap, because the fixed bottom navigation covers a row at the bottom edge. T-E2E-08 passes at 360, 768 and 1280 px.

- [x] F14-FIX-04 · Profile menu after scrolling: the menu was a modal Radix dropdown, which locks the page's scroll while it is open. After a save had scrolled the page, the menu opened above the screen, and "Sign out" could not be clicked. Fixed in `apps/web/src/components/shell/ProfileMenu.tsx` (`modal={false}`). The workaround in `e2e/flows/users.ts` is removed; T-E2E-14 passes at 360, 768 and 1280 px. The modal scroll lock is the likely mechanism; it was confirmed by the test, not measured step by step.

- [x] F14-FIX-05 · Bulk import, the pause line (`apps/web/src/features/students/pages/bulk-import.page.tsx`): changed to "Sending is paused. The messages will wait." (the text of `docs/09`).
- [x] F14-FIX-06 · Learner's test, not placed because of the gender (`learners-passed.dialog.tsx`): changed to "Gender is missing, so no group was chosen." The unit test that expected the old text now expects the new text (the document changed, not the behaviour).
- [x] F14-FIX-07 · Learner's test, no batch period (`learners-passed.dialog.tsx`): changed to "No batch period covers this date. Create one under Groups."
- [x] F14-FIX-08 · Learner's test, success (`learners-passed.dialog.tsx`): the toast "Marked as passed." is shown on success. The result dialog is kept.
- [x] F14-FIX-09 · Road Safety reminder card (`apps/web/src/features/safety/pages/safety-detail.page.tsx`, `labels.ts`): the row now shows the date in brackets after the time, and "Due in 3 h" while the reminder is still to come. Hours under 48 and days beyond confirmed by `D-077` (`docs/09` SCR-SAFETY-DETAIL).
- [x] F14-FIX-10 · Messages tab of the student profile: the empty text is now "No messages for this student." (`student-profile.page.tsx`).
- [x] F14-FIX-11 · Instructor list in the owner's user dialog (`user.dialog.tsx`): the key is `queryKeys.branch(slug).staffList({ instructors: '1' })`, which starts with `['b', slug, …]`.
- [x] F14-FIX-12 · Price per litre (`money.page.tsx`): the calculation is now `pricePerLitrePaise` in `packages/shared/src/money.ts`, with a unit test. The shown text is unchanged.
- [x] F14-FIX-13 · Chart values (`DashboardCharts.tsx`): paise become whole rupees with `paiseToWholeRupees` in `packages/shared/src/money.ts`, with a unit test.
- [x] F14-FIX-14 · The mock raised two rule errors on its own, and they are removed: "already voided" (`money.ts`: a second void now returns the entry as it is, and an edit no longer refuses a voided entry) and "last Super Admin" (`admin.ts`). Two more stay open for the architect (F14-Q-02): "not a learning student" (`classes.ts`, needed because a licence-only student has no progress to return) and "no sender" (`wa.ts`).
- [x] F14-FIX-15 · The barrel file `apps/web/src/components/ui/index.ts` is deleted. Nothing imported it.
- [x] F14-FIX-16 · Idempotency keys, the six sites of the isolation report (S-2): `ClassesTab.tsx`, `dash.page.tsx`, `group-detail.page.tsx`, `send-invites.dialog.tsx`, `dues.page.tsx`, `remind-many.dialog.tsx`. Each action now keeps its key until the server answers. Done with one helper, `sendWithKey` in `apps/web/src/lib/idempotency.ts`, with four unit tests in `idempotency.test.ts`.
- [x] F14-FIX-17 · Flaky tests under the parallel run: the payment-form test's long flow is split in two, so the slow request has its own test; the templates page's debounce test waits for its request (up to 4 s) instead of a fixed 650 ms. The student-form test keeps its 30-second timeout: it is one long flow and was not split. The full web suite passes (187 tests).
- [x] F14-FIX-18 · Idempotency rule beyond the six sites (`docs/05` section 1: after any answer from the server, the next submission uses a new key). The dialogs that keep one key per open did not rotate it after an answer, so a corrected second submission reused the key the server had already answered. The classes list's "−1", the student profile, Road Safety, the announcement dialog and the group move made a new key at each press. The classes list's "+1 class" keeps its 2-minute window for a retry after no answer, as `docs/09` SCR-MY-STUDENTS says (the `maxAgeMs` option of `sendWithKey`, with a unit test). Fixed in 19 files with `sendWithKey`: each form clears its keys when it opens, and each action keeps its key until the server answers. The bulk import keeps its `import_uid` body key, which `docs/09` defines for chunks. The three dialogs that already used `useIdempotencyKey` (payment, refund, student form) already complied and are unchanged.

- [x] F14-Q-01 · Settled by `D-074` (`docs/04` BR-IMP-03): applying the default licence class, enrolment date or fee keeps the row `valid` (with the defaulted values filled in `normalised`); only an empty gender or an unknown instructor marks the row `warning`. Updated `packages/mock-api/src/routes/students.ts` (`EP-STU-09`), added unit test in `students.test.ts`; `T-E2E-06` left unchanged.

- [x] F14-Q-02 · Settled by `D-075` (`docs/17` §2.3 rule 1): business-rule refusals come only through "fail next", while store look-ups and structural checks (sign-in look-ups, key uniqueness and system-category protection, `NOT_A_LEARNING_STUDENT`, `WA_NO_SENDER` on `EP-WA-12`) stay in the mock. Existing code matches `D-075`.
