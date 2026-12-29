Task:        P3-T25, P3-T26, P3-T27 (D-133: an instructor's collection waits for approval)
Status:      done. Not deployed: the test server still runs the code from before D-133.
Changed:     Step 1, contracts and mock (commit 830272f)
             - packages/shared/src/schemas/payments.ts, students.ts, gateway.ts, errors.ts, permissions.ts, types.ts, client.ts and their tests
             - packages/mock-api/src/seed.ts, store.ts, derive.ts, routes/payments.ts, routes/students.ts, routes/dashboard.ts, routes/types.ts
             - packages/mock-api/src/routes/d133.test.ts (new) and the mock tests that held the old collect answer
             Step 2, server (commit 9815624)
             - apps/api/migrations/branch/0008_pending_collections.sql (new), apps/api/src/db/branch.schema.ts
             - apps/api/src/modules/payments/collections.service.ts (new), routes.ts, service.ts (the old collectInstructorFee is gone)
             - apps/api/src/modules/students/service.ts (EP-STU-19), delete.service.ts (EP-STU-22), mappers.ts, queries.ts
             - apps/api/src/modules/dashboard/alerts.service.ts, queries.ts; apps/api/src/modules/push/events.ts, text.ts
             - apps/api/src/wa/gateway.routes.ts (EP-GW-05 registered, answers 404)
             - apps/api/test/payments/pending-collections.test.ts (new) and seven existing test files
             Step 3, web (commit 4db4a62)
             - apps/web/src/features/classes/components/collect.dialog.tsx, add-student.dialog.tsx, MyStudentDrawer.tsx, api.ts
             - apps/web/src/features/students/components/StudentActionCards.tsx
             - apps/web/src/features/payments/components/to-approve.card.tsx (new), pages/payments.page.tsx, api.ts
             - apps/web/src/lib/query-keys.ts
             - e2e/flows/t-e2e-35.spec.ts (new), t-e2e-15.spec.ts, t-e2e-17.spec.ts
             Step 4, this report and docs/14-build-plan.md (P3-T25 to P3-T27, counts 27 and 227)
Tests:       Each file was run on its own or with its folder; the whole `pnpm test` was not run (it times out under load on this PC).
             - `pnpm typecheck` and `pnpm lint` (whole workspace) → clean
             - packages/shared `npx vitest run` → 35 files, 270 tests passed
             - packages/mock-api `npx vitest run` → 25 files, 211 tests passed (d133.test.ts: 6)
             - apps/api, one file at a time: payments/pending-collections 12 · payments/payments 5 · push/push 15 · students/delete-student 6 · students/students 5 · dashboard/dashboard 3 · wa/wa-limits-and-flows 3 · matrix (roles and isolation) 7 · and the 24 other files outside test/auth (test/auth belongs to the D-132 task and was not run), all passed
             - apps/web `npx vitest run src/features/classes src/features/payments src/features/students src/features/dashboard/pages/dash-instructor` → 34 files, 176 tests passed (to-approve.card 4, collect.dialog 3)
             - `npx playwright test --config=e2e/playwright.mock.config.ts` for t-e2e-15, t-e2e-17 and t-e2e-35 → 9 passed (three flows at 360, 768 and 1280 px)
Verified:    In the Workers test pool, on real D1 with the migrations applied:
             - A request writes one `pending_collections` row and one audit row, and nothing else: the payment count, the receipt counter, `wa_outbox` and `paid_paise` are read before and after (T-FEE-29).
             - An approval of cash writes the payment, its hand-over and item, the audit row, one `payment_received` row and the status in one batch; a replay with the same key changes nothing; with a failing last statement nothing at all is written and the request stays `pending` (T-FEE-31).
             - Two decisions at the same moment: one answers 200, the other `409 WRONG_STATUS`, and only one payment and one message exist (T-FEE-33).
             - The balance is checked again at approval; an archived student is refused (T-FEE-30, 34).
             - A rejection writes no money (T-FEE-35). The guard triggers refuse every other change and every delete (T-FEE-38).
             - `EP-STU-22` answers `COLLECTION_PENDING`, also when a request arrives between the check and the batch; the decided requests go with the student and another student's stay (T-FEE-37).
             - An instructor and a Vehicle In-charge get 403 on the three new endpoints; staff of the other branch get 404 for a foreign id; an approval writes only in its own branch (T-ROLE-23, T-ISO-12). The role matrix walks all 144 IDs.
             - The pushes: "Collection to approve" to both staff of the branch and the owner, not to the other branch or the instructor; "Collection approved" and "Collection rejected" to the instructor who asked; no name, amount or reason in any push (T-PSH-17, 18).
             On the mock in Chrome at 360, 768 and 1280 px: the instructor's dialog and Payment card, the "To approve" card, the confirm of Approve, the reason rule of Reject, no sideways scroll (T-E2E-35).
Not verified: - Nothing was deployed, and migration 0008 was not applied to the test server. It must be applied BEFORE the Worker is deployed: the student list of an instructor reads `pending_collections` in its query.
             - The Android app and the Windows app were not opened. They load the website, so they need no rebuild, but nothing was seen in them.
             - No push was sent to a real phone; the scan was run with a stub for Expo.
             - T-FEE-31 asks for `attachment_kind` = `receipt` on the outbox row. That column is D-134 (migration 0009) and is not built, so the test does not assert it.
             - Screens at 1920 px, a screen reader and the keyboard order of the new card were not checked (no responsive-checker run).
             - The reviewers of a phase gate (isolation and money, code, responsive) have not read this work.
Deviations:  - The three commits were pushed together. Commit 830272f alone does not typecheck in apps/api and apps/web, because the changed contract needs the server and the two dialogs; the branch head was never in that state.
             - Approval batch: statements 1 to 4 carry the guard `status = 'pending'` as `03` §3.4 says. The message row comes from `enqueue()` and cannot carry it, so the status update (statement 6) has no such guard: for a request that is no longer pending the trigger `pending_collections_guard` refuses it and the whole batch rolls back. The result is the one `03` asks for (a second approval writes nothing, the answer is `WRONG_STATUS`).
             - `EP-PAY-13` is a paged list (`limit`, `cursor`, `next_cursor`) with `totals`, by the list convention of `05` §1. Its row in `05` names only `status` and `instructor_staff_id`.
             - "Balance after approval" in the instructor's dialog is the balance minus what already waits minus the typed amount. `09` gives the words, not the sum.
             - `EP-GW-05` is only registered (gateway secret, 404), so that the role matrix finds a route for each of the 144 IDs. Its PDF, migration 0009, the attachment in `enqueue()` and in the pull answer, and `sendDocument` in the gateway are D-134 and are not built.
             Questions for the architect (nothing was guessed beyond what is listed above):
             1. `13` T-STU-30 calls the field of `EP-STU-19` `pending`; `05` calls it `pending_collection`. The code follows `05`.
             2. `13` T-E2E-17 still says "the cash is listed for the office". It now is, as a request in "To approve"; the row was not reworded for D-133.
             3. `09` and `12` section 6 give no summary text for the three audit rows. The code writes "{instructor} sent {amount} from {student} for approval", "{approver} approved {amount} ({receipt}) collected by {instructor} from {student}" and "{approver} rejected {amount} collected by {instructor} from {student}".
             4. The `demo` data: `17` §2.5 says "two of his students whose balance is at least the amount" and names none. The mock takes the first two own students of Arun that fit.
Needs:       - `devops-release`: deploy from the clean copy with branch migration 0008 first (`ops/deploy.mjs` applies migrations before the Worker).
             - `architect`: the four questions above; the counts table of `14` §15 does not count P1-T29 and P7-T31, which other tasks added.
             - `mobile-builder`: nothing for the WebView shell. `docs/10` describes the same screens for a native app that no longer exists (D-127).
             - D-134 is the next task and starts from the contract already in `packages/shared` (`attachment` on the gateway job, `EP-GW-05` in `permissions.ts`).
