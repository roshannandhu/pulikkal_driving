Stage:            B15
Result:           done (all local API, migration, matrix, mock, web, and real-API E2E checks pass; the test server has both migrations and this stage since 2026-12-29 and was checked live by the lead, see the section at the end; production and the real-device Android and push checks are open)
Tasks:            P2-T23 [x] 2026-12-28 · P2-T24 [x] 2026-12-28 · P6-T30 [x] 2026-12-28 · P7-T26 [ ] (Android device script step 40 waits for owner/Android stage)
Built:            - Branch migration `apps/api/migrations/branch/0007_d120_delete_student.sql` (adds `students.deleting INTEGER NOT NULL DEFAULT 0 CHECK (deleting IN (0,1))` and updates `payments_no_delete`, `cash_handover_items_no_delete`, `class_log_no_delete` per `docs/03` §§3.3–3.5) and Drizzle mirror in `apps/api/src/db/branch.schema.ts`.
                  - `EP-STU-22` (`DELETE /api/students/:id`) in `apps/api/src/modules/students/{routes.ts,delete.service.ts}`: Super Admin and Branch Staff only (`SA_ST`), branch-isolated via `c.var.d1`, no `Idempotency-Key`, active/archived/past students permitted, trimmed case-insensitive `code` confirmation check, `409 CASH_NOT_HANDED_OVER` precheck + concurrent batch trigger race catch, single 9-statement `d1.batch()` in `docs/03` §3.3 order, `student.delete` audit row (`WHERE changes() = 1`, no phone/address/dob), and `204` empty response.
                  - `CashHandover` (`apps/api/src/modules/payments/queries.ts`): keeps `cash_handovers.amount_paise` immutable while deriving `count` (`0` permitted) and `deleted_paise` from surviving `cash_handover_items` joined with `payments`.
                  - Audit & Recent Activity (`apps/api/src/modules/audit/service.ts`, `apps/api/src/modules/dashboard/queries.ts`): `LEFT JOIN students` returns `student: null` for deleted students; `'student.delete'` included in `VISIBLE_ACTIVITY_ACTIONS`.
                  - Push (`apps/api/src/modules/push/{text.ts,events.ts}`): `student_deleted` (`'Student deleted'`, `'{n} student/students. Open the app.'`, channel `'system'`, path `'/(staff)/(tabs)/students'`) delivered asynchronously to active Super Admins excluding `row.actor_id` with quiet hours and 07:00 summary support.
                  - Gateway tolerance (`apps/api/src/wa/gateway.routes.ts`): `EP-GW-01` receipts and `EP-GW-02` ack return `200 { ok: true }` cleanly when a deleted student's outbox row is gone without touching sender counters.
                  - Tests & static guards: `apps/api/test/students/delete-student.test.ts` (`T-STU-40..45`, `T-PSH-15`, `T-MOCK-07`), `apps/api/test/db/migrations.test.ts` (trigger & 10-statement batch immutability checks), `apps/api/test/matrix/roles.test.ts` (`LATER_STAGE_ENDPOINTS` cleared — all 134 endpoints covered), `ops/lint-rules.test.ts` (`deleting` column and student cache column guards), and `e2e/real/phase-2.spec.ts` (`T-E2E-30`).
Commands:         - pnpm --filter @pulikkal/api test test/db/migrations.test.ts test/students/delete-student.test.ts -> 2 files passed, 13 tests passed, 0 failed
                  - pnpm --filter @pulikkal/api test test/matrix/roles.test.ts test/matrix/isolation.test.ts -> 2 files passed, 7 tests passed, 0 failed (134 endpoints x 4 roles, 22-table isolation)
                  - pnpm vitest run ops/lint-rules.test.ts -> 1 file passed, 7 tests passed, 0 failed
                  - pnpm test -- --maxWorkers=1 -> 193 files passed, 1204 tests passed, 0 failed
                  - pnpm --filter @pulikkal/wa-gateway test -> 2 files passed, 8 tests passed, 0 failed
                  - pnpm --filter @pulikkal/wa-gateway build -> clean
                  - pnpm lint -> clean (exit 0)
                  - pnpm typecheck -> clean (all workspace packages + e2e)
                  - pnpm e2e -> 66 passed, 0 failed (all real-API specs & responsive specs across 360, 768, and 1280 px, including T-E2E-30 and T-E2E-31)
Verified live:    All 134 endpoints and D1 triggers exercised locally inside Cloudflare Workers vitest pool against real SQLite D1 migrations; T-E2E-30 (active, archived, past delete, CASH_NOT_HANDED_OVER block, handover unlock, and Cash handed in Deleted students) verified in browser across 360, 768, and 1280 px against local wrangler dev.
Checker findings: - isolation-and-money-reviewer (`docs/reports/backend-B15-isolation-and-money-reviewer.md`): PASS · must fix 0 · should fix 3 (2 test coverage gaps closed and re-run; 1 minor pre-batch audit count / mock same-day note retained).
                  - code-reviewer (`docs/reports/backend-B15-code-reviewer.md`): CONDITIONAL PASS · must fix 0 · should fix 4 (all 4 closed: `entity: 'students'` fix in `delete.service.ts`, plus `T-STU-40`, `T-STU-42`, `T-STU-44`, `T-STU-45` test additions).
Decisions:        none (builds D-120)
Not verified:     - Applying `branch/0007_d120_delete_student.sql` to the production branch databases: the live server is not deployed. The test server has it (see the section at the end).
                  - Real `Student deleted` Expo push delivery on an Android phone (`V-29`) and manual removal of a deleted student from a live WhatsApp group.
                  - `P7-T26` (Android `Delete student` device script step 40; requires connected phone / emulator).
Needs from owner: Run the live device and push checks listed in `docs/reports/owner-checklist.md`. Nothing is left to apply on the test server.
Look at:          apps/api/migrations/branch/0007_d120_delete_student.sql · apps/api/src/modules/students/delete.service.ts · apps/api/test/students/delete-student.test.ts · docs/reports/backend-B15-*.md

## Live check on the test server (lead, 2026-12-29)

The lead re-ran, on the tree of commit `4a33bc1`: `pnpm --filter @pulikkal/api typecheck` (clean), `npx eslint apps/api packages ops` (clean), `pnpm --filter @pulikkal/api test` (32 files, 137 tests passed).

Deployed to `pulikkal-erp-staging`: central migration `0004_push_tokens.sql` and branch migration `0007_d120_delete_student.sql` (both branch databases) were the only pending migrations and applied cleanly; the Worker and the website were deployed.

Checked with a temporary Super Admin and two temporary students (all removed by the check; the audit rows, two student codes and one receipt number stay). 27 of 28 checks passed:
- Push token (stage B14): `EP-PUSH-01` saves a token and the row is in `push_tokens`; a token that is too short is refused; `EP-PUSH-02` removes it and no row is left.
- Delete through the API: a student with one payment of ₹100 raised the month's income by ₹100 and the active count by 1; a wrong code and a 3-character reason are refused (`VALIDATION`) and the student stays; the delete answers 204; the student then answers 404 and a second delete answers 404; no row of the student is left in `students`, `payments`, `class_log`, `wa_outbox` or `group_members`, and no student has `deleting` set; one `student.delete` row is in the audit log with the code and the counts and no phone number; income and the active count are back at their earlier values; "Recent activity" shows the delete with `student` = `null`.
- Delete through the website (Chrome, 1280 px): "Delete student" is the last item of More, the button is off until the reason and the code are typed, the toast "Deleted {name}." shows, the page returns to the Students list, no browser errors, and the server answers 404 for the student.
- The one failed check was wrong, not the product: it looked for the student's name anywhere on the page and found it in the toast. The screenshot shows an empty list.

Not verified on the test server: the cash block and "Deleted students: ₹X" (they need an instructor who collected cash and a hand-over; covered by T-STU-43, T-STU-40 and T-E2E-30); the push scan itself, which does nothing between 21:00 and 07:00 IST and had no token to send to; anything on a phone.

## Review fixes by the lead (commit `a190557`)

In `apps/web`, `packages/mock-api` and `e2e/flows`, from the reviews of stages B12a and B15: the audit action filters list every action of `docs/12` sections 6.1 and 6.2 (`student.delete`, `user.password_set`, the `auth.password_*` actions and others were missing); a `VALIDATION` answer shows under its field in the add-user dialog and in "Choose your own password"; no "Reset password" button is drawn before the own account is known; the Google help line of the login page sits under the Google button; the mock writes no `user.update` row for a request whose other fields are undefined; `e2e/flows/t-e2e-31.spec.ts` (T-E2E-31 on the mock API) was added.

Run by the lead after these fixes: `pnpm --filter @pulikkal/web typecheck` (clean); `npx vitest run apps/web --maxWorkers=2` (74 files, 387 tests passed); `npx vitest run packages/mock-api packages/shared --maxWorkers=2` (57 files, 436 tests passed); `pnpm e2e:mock --grep T-E2E-31 --workers=1` (3 passed: 360, 768, 1280 px); `pnpm e2e:mock --grep T-E2E-30 --workers=1` (6 passed). The website with these fixes is on the test server.
