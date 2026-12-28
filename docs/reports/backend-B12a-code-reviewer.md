# Code Review — Stage B12a (`P1-T28`, `P1-T26`, `P1-T27`, D-121: Starting password, Admin reset & Forced password change)

**Reviewer:** `code-reviewer`
**Verdict:**
- **`P1-T28` (API half of D-121, commit `0ebe3a6`):** **PASS** (`must fix` 0 · `should fix` 0)
- **`P1-T26` (Shared contracts & mock API) and `P1-T27` / `T-E2E-31` (Web & real-API E2E):** **PASS WITH NOTES** (`must fix` 0 · `should fix` 5)

All `D-121` backend rules in `docs/02` §6.7, `docs/05`, `docs/12` §4 & §6.4, and `docs/16` D-121 match the code in `P1-T28` with zero defects found. Five `should fix` items sit in `packages/mock-api`, `apps/web`, and `e2e/` (`P1-T26` / `P1-T27` / `T-E2E-31`).

---

## Findings

### 1. Matches the documents

1. **`should fix` — `apps/web/src/features/audit/api.ts:83-99`: `ADMIN_ACTIONS` omits `user.password_set` (and D-115 `auth.*` actions)**
   - **What goes wrong:** `ADMIN_ACTIONS` feeds `ADMIN_AUDIT_ACTION_OPTIONS` on `SCR-ADMIN-AUDIT` (`/admin/audit`, `apps/web/src/features/admin/pages/admin-audit.page.tsx:81-87`). Although the comment on line 82 cites `docs/12 §6.2`, `ADMIN_ACTIONS` lists only 15 actions and omits `'user.password_set'` (D-121) as well as `'auth.password_login'`, `'auth.password_set'`, `'auth.password_reset_requested'`, and `'auth.username_set'` (D-115) from `docs/12-security-and-permissions.md` §6.2.
   - **How to reproduce:** Reset a user's password via `EP-ADM-06` (writes `user.password_set` to `admin_audit_log`), then open `/admin/audit` and open the Action filter `<Select>`: `user.password_set` cannot be selected.
   - **What to change:** Add `'user.password_set'` (along with `'auth.password_login'`, `'auth.password_set'`, `'auth.password_reset_requested'`, and `'auth.username_set'`) to `ADMIN_ACTIONS` in `apps/web/src/features/audit/api.ts:83-99`.

2. **`should fix` — `apps/web/src/features/auth/pages/login.page.tsx:591-595`: Google-account help line sits below the password form instead of under the Google button**
   - **What goes wrong:** `docs/09-web-app-screens.md` (`SCR-LOGIN`) specifies Google's button followed by `"Use the Google account the owner registered for you."`, then the `"or"` divider, then the password form ending with D-121's `"First time? Use the password the office gave you, or sign in with Google."` Currently lines 591-595 render `"Use the Google account the owner registered for you."` at the bottom of the card below `<PasswordSignInForm />` (and below `LazyLocalSignInPanel`), reversing the documented order of the two help lines.
   - **How to reproduce:** Open `/admin/login` or `/b/pulikkal/login` and read from top to bottom: `"First time? Use the password the office gave you, or sign in with Google."` (`password-sign-in.form.tsx:112-114`) appears above `"Use the Google account the owner registered for you."` (`login.page.tsx:591-595`).
   - **What to change:** Move the `<p>` block at `apps/web/src/features/auth/pages/login.page.tsx:591-595` to immediately below the Google sign-in control (above the `"or"` divider at line 556, and equivalently above line 514 in `inDesktopShell` when not in `handoffCode` state).

### 2. No more than asked

No findings. No new endpoints (`134` in `permissions.test.ts`), error codes (`59` in `errors.test.ts`), permissions rows, middleware gates on `must_change_password`, or dependencies were added.

### 3. Structure

No findings. All central database migrations, Drizzle schema updates, admin/auth service boundaries, and single-batch D1 writes (`db.batch()`) follow `docs/agents/README.md` §2 and `AGENTS.md` rule 5.

### 4. Correctness and care

3. **`should fix` — `apps/web/src/features/admin/components/user.dialog.tsx:246-254` & `apps/web/src/features/auth/components/forced-password.dialog.tsx:53-57`: server `400 VALIDATION` field errors are dropped**
   - **What goes wrong:** `docs/09-web-app-screens.md` §2.3 requires mapping `VALIDATION` `error.fields` messages under their inputs. In `user.dialog.tsx:246-254`, `catch (err)` checks only `EXISTS` and `LAST_SUPER_ADMIN`, falling through to `setFormError('Could not save user. Try again.')` on `VALIDATION` (or other API errors such as `NOT_FOUND` / `RATE_LIMITED`). In `forced-password.dialog.tsx:53-57`, `handleApiError(err)` is called without `onFieldErrors`, so a `400 VALIDATION` with `fields.new_password` shows a generic `"Check the form."` toast (`error-handler.ts:36`) instead of placing the server error under `"New password"` (contrast `ResetPasswordDialog` at `reset-password.dialog.tsx:44-48`).
   - **How to reproduce:** Mock or return a `400 VALIDATION` response with `fields.password` (or `fields.staff_id`) from `EP-ADM-05`, or `fields.new_password` from `EP-AUTH-10` while `ForcedPasswordDialog` is open.
   - **What to change:** Map `err.code === 'VALIDATION' && err.fields` into `setFieldErrors(...)` in `user.dialog.tsx:246-254` (and delegate unhandled errors via `handleApiError`), and pass `onFieldErrors: (fields) => setErrors((prev) => ({ ...prev, password: fields.new_password }))` to `handleApiError` in `forced-password.dialog.tsx:54`.

4. **`should fix` — `e2e/real/phase-1.spec.ts:402-406, 429, 496-498` & `521-524`, plus missing `P1-T27` mock/component tests**
   - **What goes wrong (three parts):**
     1. At lines `402-406`, `429`, and `496-498`, `T-E2E-31` calls `.toContainText('Starting password')` / `.toContainText('Set')` across all three viewport projects (`360`, `768`, `1280`). On `768 px`, `admin-users.page.tsx:165` sets `hideBelow: 'xl'` (`hidden xl:table-cell` per `docs/09` `SCR-ADMIN-USERS`), so the `Password` `<td>` has CSS `display: none`; `.toContainText` passes only because Playwright reads `textContent` on hidden DOM nodes rather than verifying visible UI.
     2. At line `522`, `errors.filter((e) => !e.includes('status of 401') && !e.includes('status of 429'))` ignores HTTP `429` responses even though `T-E2E-31` never triggers a `429` lockout or rate limit (copied from `T-E2E-26` at line `351`, masking real `RATE_LIMITED` failures).
     3. `docs/14-build-plan.md` (`P1-T27`, currently `[ ]`) and `docs/13-testing-and-qa.md` §10 (`T-E2E-31`) specify `T-E2E-31` on the mock API (`pnpm e2e:mock`) and component tests for the changed screens (`SCR-SHELL` / `SCR-LOGIN`). Currently `e2e/flows/` has no `T-E2E-31` spec, and `apps/web` has no unit test covering `ForcedPasswordDialog` or the D-121 help line on `PasswordSignInForm` (whereas `admin-users.page.test.tsx:167-320` thoroughly covers `SCR-ADMIN-USERS`).
   - **How to reproduce:** Inspect `e2e/real/phase-1.spec.ts:402-525` at `real-768`, check `e2e/flows/` (no `t-e2e-31` spec), and inspect `apps/web/src/features/auth/` (no test files for `forced-password.dialog.tsx` or `password-sign-in.form.tsx`).
   - **What to change:** Gate the `Password` cell assertion in `e2e/real/phase-1.spec.ts:406, 429, 496-498` to `width < 768 || width >= 1280` (or verify visibility at those widths), remove `!e.includes('status of 429')` at line `522`, add unit tests for `ForcedPasswordDialog` and `PasswordSignInForm`'s D-121 help line under `apps/web`, and add `T-E2E-31` in `e2e/flows/` before ticking `P1-T27` `[x]`.

5. **`should fix` — `packages/mock-api/src/routes/admin.ts:382`: `user.update` skip check tests key presence rather than defined values**
   - **What goes wrong:** `packages/mock-api/src/routes/admin.ts:382` uses `if (Object.keys(req).some((key) => key !== 'new_password'))`, whereas the real API in `apps/api/src/modules/admin/service.ts:484-486` checks `Object.entries(req).every(([key, value]) => key === 'new_password' || value === undefined)`. Direct JS calls to `handle()` passing `{ new_password: '...', name: undefined }` will write an extra `user.update` audit row in the mock store that the real API omits.
   - **How to reproduce:** Call mock `handle()` for `EP-ADM-06` with `{ new_password: 'office-3456', name: undefined }`.
   - **What to change:** Replace `Object.keys(req).some((key) => key !== 'new_password')` at `packages/mock-api/src/routes/admin.ts:382` with `Object.entries(req).some(([key, value]) => key !== 'new_password' && value !== undefined)`.

### 5. Readability

No findings. Naming, short single-purpose helpers (`toPublicUser`, `onlyPassword`, `choosingOwn`), and explanatory comments on why-not-what match project standards.

---

## Scope Reviewed & What Was Verified Sound

- **Tasks & docs inspected:** `P1-T26`, `P1-T27`, `P1-T28`; `docs/02` §6.7, `docs/03` §2, `docs/05` §2–§5, `docs/09` §2–§4, `SCR-LOGIN`, `SCR-SHELL`, `SCR-ADMIN-USERS`, `SCR-ADMIN-AUDIT`, `docs/12` §4 & §6.2 & §6.4 & §7, `docs/13` (`T-AUTH-12`, `T-AUTH-27..31`, `T-MOCK-08`, `T-E2E-31`, §8), `docs/14` (`P1-T26..28`), `docs/16` (`D-121`), `docs/17` §2.3 rule 13, `docs/reports/backend-B12a.md`.
- **Files inspected (~4,900 lines across API, shared, mock, web, and E2E):**
  - **API migration, schema & seeds (`apps/api`):**
    - `apps/api/migrations/central/0003_password_signin.sql` (`1–21`) & `0002_seed.sql` (`1–6`) & `0001_init.sql` (`1–80`): `must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0,1))` matches `docs/03` §2; no seed row overrides the default `0` (`test/seed.ts:434-451`, `scripts/seed-e2e-local.mjs:59-67`).
    - `apps/api/src/db/central.schema.ts` (`40–95`, line `60`): Drizzle column matches SQL exactly.
  - **Admin module (`apps/api/src/modules/admin/`):**
    - `queries.ts` (`1–85`): `ADMIN_USER_SELECT` selects `password_hash`, `must_change_password`, `locked_until`, `branch_slug`; hash never leaves the server.
    - `routes.ts` (`1–122`): boundary parsing with shared strict Zod schemas (`adminCreateUserRequestSchema`, `adminUpdateUserRequestSchema`, `userSchema`).
    - `service.ts` (`1–658`):
      - `toPublicUser` (`63–92`) maps `password_state` (`'none'` | `'starting'` | `'set'`) and `locked` (`locked_until !== null && locked_until > nowISO()`), used across `getAdminUsers`, `createAdminUser`, and `updateAdminUser` (`EP-ADM-04`, `05`, `06`).
      - `createAdminUser` (`274–380`): optional `req.password` hashed via `hashPassword` sets `password_hash`, `password_set_at`, `must_change_password = 1` in the single central `db.batch()`, and writes `"starting_password": true | false` in `user.create` `after_json`.
      - `updateAdminUser` (`382–616`): refuses `actor.id === userId` with `400 VALIDATION` `fields.new_password = 'Use "Password" in your profile menu for your own account.'` before any write; for another user, atomically writes in one `db.batch()` the new hash, `password_set_at`, `must_change_password = 1`, `failed_logins = 0`, `locked_until = null`, revokes all user sessions (`revokeAllUserSessionsQuery`), writes `user.password_set` (`entity: 'users'`, `entityId: userId`, `"Set a starting password for {name} ({email})"`, `null` `before_json`/`after_json`), and omits `user.update` when only `new_password` is sent while emitting both rows in the same batch when other fields change.
  - **Auth & push modules (`apps/api/src/modules/auth/routes.ts` & `push/events.ts`):**
    - `auth/routes.ts` (`1–250`, `420–520`, `545–985`): `EP-AUTH-04` (`889–977`) always returns `must_change_password: meAuth?.must_change_password === 1`; `EP-AUTH-09` (`609–689`) clears `must_change_password = 0` inside its 4-statement atomic `db.batch()`; `EP-AUTH-10` (`693–755`) skips `current_password` when `must_change_password === 1`, clears `must_change_password = 0` inside a 3-statement `db.batch()` guarded by `password_hash IS ?` and active session, revokes other sessions, and writes `auth.password_set`. Neither middleware nor other endpoints gate on `must_change_password`.
    - `push/events.ts` (`1–100`, `250–350`): central push scan handles `row.entity === 'user' || row.entity === 'users'` cleanly and does not trigger unintended pushes on `user.password_set`.
  - **API tests (`apps/api/test/`):**
    - `apps/api/test/auth/password-auth.test.ts` (`60–190`, `440–520`, `1220–1622`): `T-AUTH-12` and `T-AUTH-27..31` thoroughly verify DB columns (`password_hash`, `password_set_at`, `must_change_password`, `failed_logins`, `locked_until`), `user.create` `starting_password` boolean, `user.password_set` summary/`null` JSONs, conditional `user.update`, session revocation (web + Android + Google), own-account & role refusals, Google + password sign-in behavior, `EP-AUTH-10` ignoring `current_password` once and enforcing it afterwards, `EP-AUTH-09` clearing `must_change_password`, no plaintext/hash leakage across responses/`admin_audit_log`/console logs, and lock expiry.
    - `apps/api/test/db/migrations.test.ts` (`1–110`, `230–541`): lines `77–97` verify `users.must_change_password` defaults to `0` and `CHECK` rejects `2` and `NULL`.
  - **Shared & Mock (`packages/shared`, `packages/mock-api`):**
    - `packages/shared/src/schemas/{common.ts,admin.ts,auth.ts}`, `errors.test.ts` (`59` codes), `permissions.test.ts` (`134` endpoints), `admin.test.ts`, `auth.test.ts`, `packages/mock-api/src/routes/{admin.ts,d121.test.ts}` (`T-MOCK-08`): contracts and mock D-121 behaviour align with `docs/05` and `docs/17` §2.3 rule 13 (aside from finding #5).
  - **Web & E2E (`apps/web`, `e2e/`):**
    - `apps/web/src/features/admin/{pages/admin-users.page.tsx,pages/admin-users.page.test.tsx,components/user.dialog.tsx,components/reset-password.dialog.tsx}`, `apps/web/src/features/auth/{api.ts,labels.ts,pages/login.page.tsx,components/password-sign-in.form.tsx,components/forced-password.dialog.tsx,components/password.dialog.tsx}`, `apps/web/src/components/shell/{AppShell.tsx,ProfileMenu.tsx}`, `apps/web/src/components/ui/{DataTable.tsx,Button.tsx,IconButton.tsx,Dialog.tsx}`, `apps/web/src/styles/tokens.css`, `apps/web/src/features/audit/api.ts`, and `e2e/real/phase-1.spec.ts` (`T-E2E-31`). Confirmed `IconButton` sets `title={title ?? ariaLabel}` (`IconButton.tsx:72`), phone buttons/icon buttons meet `h-12` (`48 px >= 44 px`), `tokens.css` puts `--z-toast: 110` above `--z-confirm: 95`, and `ForcedPasswordDialog` cannot be dismissed via Escape, outside click, or route navigation (`AppShell.tsx:181`).

---

## What Was Left Out / Not Verified

- **No commands were run in this review session** (`code-reviewer` has read-only access here): `pnpm test`, `pnpm --filter @pulikkal/api test`, `pnpm --filter @pulikkal/shared test`, `pnpm --filter @pulikkal/mock-api test`, `pnpm --filter @pulikkal/web test`, `pnpm e2e`, `pnpm e2e:mock`, `pnpm lint`, `pnpm typecheck`, and `pnpm --filter web build` were **not** executed by this reviewer. Test/lint/staging numbers reported in `docs/reports/backend-B12a.md` are accepted as the builder's report, not independently re-run.
- **Not built or checked in this stage:** `T-E2E-31` real-API execution (`pnpm e2e` noted as open in `docs/reports/backend-B12a.md:2-3`), Android `P7-T27` ("Choose your own password" sheet on a real device), and `isolation-and-money-reviewer` review.

---

## Orchestrator Follow-up Resolution (2026-12-28)

- **Finding #4 (`T-E2E-31` in `e2e/real/phase-1.spec.ts`):** Updated `e2e/real/phase-1.spec.ts` so `Starting password` / `Set` visibility checks are gated to `width < 768 || width >= 1280` (matching the `hideBelow: 'xl'` column rule rather than matching hidden DOM text at `768 px`), and removed `!e.includes('status of 429')` from the console error allowlist.
- **Remaining non-blocking `Should Fix` items in `apps/web`, `packages/mock-api`, and `e2e/flows/`:** Left untouched per backend-track folder boundaries and `backend-prompt.md` §5 Rule 8; documented as open `should fix` items in `docs/reports/backend-B12a.md` (`web-builder` / `contracts-builder` follow-up).
