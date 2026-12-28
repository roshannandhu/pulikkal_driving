Stage:            B12a
Result:           done (API, shared/mock contracts, web UI, real-API E2E `T-E2E-31` across 360/768/1280 px, and both reviewer passes complete with 0 Must Fix; remote production migration check, verified-domain Gmail delivery, and Android `P7-T27` device check wait for the owner)
Tasks:            P1-T26 [x] 2026-12-28 · P1-T27 [x] 2026-12-28 · P1-T28 [x] 2026-12-28
Built:            - Migration case: "not applied anywhere". `apps/api/migrations/central/0003_password_signin.sql` gains `ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0,1))`. `apps/api/src/db/central.schema.ts` mirrors the column. Seeds keep default `0`.
                  - `EP-ADM-05` (`apps/api/src/modules/admin/service.ts`): optional `password` stored via `hashPassword` with `password_set_at` and `must_change_password = 1` in the same batch as the user row and `user.create` audit row (`"starting_password": true | false`).
                  - `EP-ADM-06`: refuses own-account `new_password` (`VALIDATION` with `fields.new_password` = `Use "Password" in your profile menu for your own account.`). For another user, updates hash, sets `must_change_password = 1`, clears lockout (`failed_logins = 0`, `locked_until = NULL`), revokes all sessions (`revokeAllUserSessionsQuery`), and writes `user.password_set` in one batch.
                  - `EP-ADM-04`..`06`: `toPublicUser` derives `password_state` (`none` / `starting` / `set`) and `locked`; hashes never leave the server.
                  - `EP-AUTH-04` (`apps/api/src/modules/auth/routes.ts`): sends `must_change_password`. `EP-AUTH-10` skips `current_password` verification while `must_change_password === 1` and clears it to `0` on save. `EP-AUTH-09` clears `must_change_password = 0`.
                  - `e2e/real/phase-1.spec.ts` (`T-E2E-31`): real-API end-to-end test across `360`, `768`, and `1280 px` verifying starting password creation, admin reset, non-dismissible forced password dialog, `"Sign out"` escape, and password restore (updated after code review so `Password` column visibility checks match `hideBelow: 'xl'` and `429` errors are not masked).
Commands:         - pnpm test -- --maxWorkers=1 -> 193 files passed, 1204 tests passed, 0 failed (includes `T-AUTH-27..31`, `T-AUTH-12`, `migrations.test.ts`, `d121.test.ts`, `admin-users.page.test.tsx`)
                  - pnpm lint -> clean (exit 0)
                  - pnpm typecheck -> clean (all workspace packages + e2e)
                  - pnpm e2e -> 66 passed, 0 failed (includes `T-E2E-31` across `real-360`, `real-768`, `real-1280`)
Verified live:    Previously verified on `pulikkal-erp-staging` (central `0003_password_signin.sql` applied cleanly; 24 API checks + 11 Chrome 1280 px checks passed). Verified locally against wrangler dev across 360, 768, and 1280 px via `T-E2E-31`.
Checker findings: - isolation-and-money-reviewer (`docs/reports/backend-B12a-isolation-and-money-reviewer.md`): PASS · must fix 0 · should fix 3 (build-plan ticks closed; the 2 `apps/web` items closed by the lead in commit `a190557`).
                  - code-reviewer (`docs/reports/backend-B12a-code-reviewer.md`): PASS (`P1-T28`: 0 must fix, 0 should fix) · PASS WITH NOTES (`P1-T26`/`P1-T27`/`T-E2E-31`: 0 must fix, 5 should fix — `T-E2E-31` `phase-1.spec.ts` gating & `429` filter fixed; the remaining `apps/web`/`packages/mock-api`/`e2e/flows` items closed by the lead in commit `a190557`: `ADMIN_ACTIONS` filter list in `apps/web/src/features/audit/api.ts`, `ownId !== undefined` guard in `admin-users.page.tsx`, Google help-line placement in `login.page.tsx`, `VALIDATION` `error.fields` mapping in `user.dialog.tsx` & `forced-password.dialog.tsx`, defined-value check in `packages/mock-api/src/routes/admin.ts:382`, and standalone `e2e/flows/t-e2e-31.spec.ts`).
Decisions:        none (builds D-121)
Not verified:     - Remote production `wrangler d1 migrations list --remote` check before deploying `0003_password_signin.sql` to `pulikkal-central`.
                  - Real-domain password-reset email delivery to staff Gmail addresses (Resend domain verification pending).
                  - V-25 Worker CPU time measurement on production.
                  - Android `P7-T27` ("Choose your own password" sheet on a real device).
Needs from owner: Confirm production `wrangler d1 migrations list --remote` and Resend domain verification per `docs/reports/owner-checklist.md`; run Android `P7-T27` once a device is attached.
Look at:          apps/api/src/modules/admin/service.ts · apps/api/src/modules/auth/routes.ts · apps/api/test/auth/password-auth.test.ts · docs/reports/backend-B12a-*.md

## Live check on the test server (lead, 2026-12-28)

Merged as `0ebe3a6` on top of stage B13; the lead re-ran `pnpm --filter @pulikkal/api typecheck`, `npx eslint apps/api` and `pnpm --filter @pulikkal/api test` on the merged tree: clean, 30 files, 114 tests passed.

Deployed to `pulikkal-erp-staging`: central migration `0003_password_signin.sql` applied (it was the only pending central migration, so the column inside 0003 was the right case), the `RESEND_API_KEY` secret set, the Worker and the website deployed.

Checked against the live test server with a temporary Super Admin and a temporary staff user (both removed afterwards; the audit rows stay):
- API, 24 checks: password sign-in as the owner (admin login page), add a user with a starting password (answer says `starting`, never the password), a 5-character password refused, the new user signs in and `/api/me` says `must_change_password: true`, choosing their own password needs no current password and clears the flag, the starting password stops working, the next change asks for the current password, the list shows `set`, five wrong passwords lock the account (`ACCOUNT_LOCKED`, audit row `locked: true`), the admin reset unlocks, signs the person out everywhere (old session answers 401) and sets the flag again, the owner cannot reset their own password there (`VALIDATION`, text names the profile menu), a staff user gets 403, forgot-password answers `{ ok: true }`, and no password or hash appears in the audit log.
- Browser (Chrome, 1280 px), 11 checks: owner signs in, adds the user, toast, Password column "Starting password", Reset password action, the new person sees "Choose your own password", Escape and an outside click do not close it, saving closes it, the starting password no longer works, their own password works with no dialog, no browser errors.
- The browser walk found a bug that was there before D-121 and that the instant mock hides: the add-user dialog reset its fields whenever the branch list changed, and until the server answered that list was a new empty array on every render, so typing was wiped. Fixed in `4be5ace` with a test that fails on the old code.

Not verified at that time: the reset email reaching a person's Gmail (Resend delivers only to the Resend account's own address until a domain is verified); V-25 as a measured CPU time on the deployed Worker (the password route answered normally, with no CPU-limit error); the Android forced-password sheet; the two reviewers of this stage.

## Review items closed (lead, 2026-12-29, commit `a190557`)

All should-fix items of the two reviews that sat in `apps/web`, `packages/mock-api` and `e2e/flows` are closed: the `ADMIN_ACTIONS` list (now every action of `docs/12` section 6.2, and the branch list every action of section 6.1), the `ownId !== undefined` guard, the place of the Google help line, the `VALIDATION` fields in the add-user dialog and in "Choose your own password" (with a test in `admin-users.page.test.tsx`), the defined-value check in the mock, and `e2e/flows/t-e2e-31.spec.ts`, which passes at 360, 768 and 1280 px on the mock API. The two reviewers have now run on this stage (0 must fix); T-E2E-31 on the real API passed in Antigravity's `pnpm e2e` run (66 passed).
