# Backend Stage B15 Report (D-120 Delete a student)

```text
Stage:            B15
Result:           done on the server and the website, and checked on the test server. The Android half (P7-T26) and a real push on a phone are not checked.
Tasks:            P6-T30 [x] 2026-12-28 · P2-T23 [x] 2026-12-28 · P2-T24 [x] 2026-12-28 · P7-T26 [ ] (Android, needs a device)
Built:            By Antigravity, commit 4a33bc1: branch migration 0007_d120_delete_student.sql (students.deleting; payments_no_delete, cash_handover_items_no_delete and class_log_no_delete made again as docs/03 writes them) with the Drizzle column; EP-STU-22 (DELETE /api/students/:id) in apps/api/src/modules/students/delete.service.ts: Super Admin and staff only, the typed code, the cash block (CASH_NOT_HANDED_OVER), one batch of nine statements with the student.delete audit row; deleted_paise and a count that may be 0 on a cash hand-over; student.delete in "Recent activity"; the push item "Student deleted" for the other Super Admins. Tests T-STU-40 to T-STU-45, T-PSH-15, the role matrix with all 134 endpoints, and a lint test that keeps "deleting" in two files only.
                  By the lead, after the reviews of stages B12a and B15: the audit action filters of the website now list every action of docs/12 sections 6.1 and 6.2 (student.delete, user.password_set, the auth.password_* actions and others were missing); the Google help line of the login page sits under the Google button (docs/09 SCR-LOGIN); a VALIDATION answer shows under its field in the add-user dialog and in "Choose your own password"; no "Reset password" button is drawn before the own account is known; the mock writes no user.update row for a request whose other fields are undefined; T-E2E-31 on the mock API (e2e/flows/t-e2e-31.spec.ts), which was missing.
Commands:         Run by the lead on the tree of commit 4a33bc1 plus the fixes above:
                  - pnpm --filter @pulikkal/api typecheck -> clean
                  - npx eslint apps/api packages ops -> clean; npx eslint on the changed web folders and e2e/flows -> clean
                  - pnpm --filter @pulikkal/api test -> 32 files, 137 tests passed, 0 failed
                  - npx vitest run packages/mock-api packages/shared --maxWorkers=2 -> 57 files, 436 tests passed
                  - npx vitest run ops -> 3 files, 12 tests passed
                  - pnpm --filter @pulikkal/web typecheck -> clean
                  - npx vitest run apps/web --maxWorkers=2 -> 74 files, 387 tests passed (an earlier run, made while another test run used the machine, had one timeout in back-navigation.test.tsx; that file passes alone, 15 of 15)
                  - pnpm e2e:mock --grep T-E2E-31 --workers=1 -> 3 passed (360, 768, 1280 px)
                  - pnpm e2e:mock --grep T-E2E-30 --workers=1 -> 6 passed (one run with parallel workers had a click time out at 1280 px; it did not repeat)
Verified live:    On the test server (pulikkal-erp-staging), 2026-12-29. Central migration 0004_push_tokens.sql and branch migration 0007 were applied to both branch databases; the Worker and the website were deployed.
                  With a temporary Super Admin and two temporary students (all removed by the check; the audit rows stay), 27 of 28 checks passed:
                  - Push token (stage B14): EP-PUSH-01 saves a token and the row is in push_tokens; a token that is too short is refused; EP-PUSH-02 removes it and no row is left.
                  - Delete through the API: a student with one payment of ₹100 raised the month's income by ₹100 and the active count by 1; a wrong code and a 3-character reason are refused (VALIDATION) and the student stays; the delete answers 204; the student then answers 404 and a second delete answers 404; no row of the student is left in students, payments, class_log, wa_outbox or group_members, and no student has deleting set; one student.delete row is in the audit log with the code and the counts and no phone number; income and the active count are back at their earlier values; "Recent activity" shows the delete with student = null.
                  - Delete through the website (Chrome, 1280 px): "Delete student" is the last item of More, the button is off until the reason and the code are typed, the toast "Deleted {name}." shows, the page returns to the Students list, there are no browser errors, and the server answers 404 for the student.
                  - The one failed check was wrong, not the product: it looked for the student's name anywhere on the page and found it in the toast. The screenshot shows an empty list.
Checker findings: code-reviewer: must fix 0, should fix 4 (closed 4) · isolation-and-money-reviewer: must fix 0, should fix 3 (closed 2; open 1: the counts in the audit snapshot are read just before the batch, and the mock matches a hand-over by instructor and date). Reports: docs/reports/backend-B15-code-reviewer.md, docs/reports/backend-B15-isolation-and-money-reviewer.md. From the reviews of stage B12a (docs/reports/backend-B12a-*.md): the should-fix items in apps/web and packages/mock-api are closed by the fixes above.
Decisions:        none (builds D-120)
Not verified:     - The Android app: delete, archive and restore on a phone (P7-T26), and the forced password sheet (P7-T27).
                  - A real push arriving on a phone, including "Student deleted" (V-29). The scan ran on the test server with no token registered, so nothing was sent.
                  - The cash block and "Deleted students: ₹X" on the live test server: they need an instructor who collected cash and a hand-over; they are covered by T-STU-43, T-STU-40 and T-E2E-30 only.
                  - T-E2E-30 and T-E2E-31 on the real API (pnpm e2e): Antigravity's run was still going and its e2e/real files are not committed; the lead did not run or review them.
                  - Production: the live server is still not deployed.
Needs from owner: nothing for this stage.
Look at:          https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev : a student's page -> More -> Delete student · apps/api/src/modules/students/delete.service.ts · apps/api/test/students/delete-student.test.ts
```
