# Stage B12a Review — `isolation-and-money-reviewer`

**Scope:** Stage B12a (`D-121`: `P1-T26`, `P1-T27`, `P1-T28`, commit `0ebe3a6` plus `T-E2E-31` in `e2e/real/phase-1.spec.ts`)  
**Specification checked against:** `docs/02-architecture.md` §6.7, `docs/05-api-reference.md` (`EP-AUTH-04/09/10`, `EP-ADM-04/05/06`), `docs/12-security-and-permissions.md` (§4, §5 S30, §6.2, §6.4, §12), and `docs/reports/backend-B12a.md`  
**Status:** `PASS` *(static code and specification inspection found **0 `Must Fix`** and **3 `Should Fix`** items; runtime tests, linter, typecheck, and remote production D1 checks could not be executed in this read-only agent environment — see **Not Verified** below)*

---

## Must Fix

None.

---

## Should Fix

Ordered most serious first:

1. **Central audit filter options omit D-121 (`user.password_set`) and D-115 auth actions (`Should Fix`)**
   - **Where:** `apps/web/src/features/audit/api.ts:82-99` (`ADMIN_ACTIONS`)
   - **What happens:** `ADMIN_ACTIONS` drives the action dropdown on `SCR-ADMIN-AUDIT` (`EP-ADM-08`). It still stops at the 15 pre-D-115/D-121 actions (`auth.login`, `auth.login_refused`, `branch.forbidden_attempt`, `user.create`, `user.update`, `user.deactivate`, `branch.*`, `sender.*`), omitting `user.password_set` (`docs/12` §6.2, §6.4) as well as `auth.password_login`, `auth.password_set`, `auth.password_reset_requested`, and `auth.username_set`.
   - **How to reproduce:** Open `/admin/audit`, open the Action filter dropdown, and attempt to filter for `user.password_set` or `auth.password_set`. Unfiltered ("All actions") still displays those rows from `EP-ADM-08`, so audit persistence is intact, but targeted admin filtering in the UI is unavailable.
   - **What should happen:** Add `'user.password_set'` and the D-115 central audit actions listed in `docs/12` §6.2 to `ADMIN_ACTIONS` (in `web-builder` scope).

2. **`Reset password` button guard on own row relies on `ownId !== undefined` while `useMe` is loading (`Should Fix`)**
   - **Where:** `apps/web/src/features/admin/pages/admin-users.page.tsx:81, 254`
   - **What happens:** `const ownId = useMe().data?.user.id;` is compared with `{row.id !== ownId && ...}`. If the users list renders before `useMe()` has resolved (`ownId === undefined`), `row.id !== undefined` evaluates `true`, briefly rendering the `Reset password` button on the Super Admin's own row.
   - **How to reproduce:** Load `/admin/users` with a cold cache or delayed `/api/me` response relative to `/api/admin/users`. Server enforcement remains intact (`EP-ADM-06` rejects self-reset at `apps/api/src/modules/admin/service.ts:479-481` with `400 VALIDATION` and `apps/web/src/features/admin/components/reset-password.dialog.tsx:44-45` displays `err.fields.new_password`), so this is UI polish only.
   - **What should happen:** Guard with `ownId !== undefined && row.id !== ownId` (in `web-builder` scope).

3. **Build plan checkboxes for `P1-T26`, `P1-T27`, and `P1-T28` are still unticked (`Should Fix`)**
   - **Where:** `docs/14-build-plan.md:85-87`
   - **What happens:** `P1-T26`, `P1-T27`, and `P1-T28` all remain `[ ]` in `docs/14-build-plan.md`, while `docs/reports/backend-B12a.md:3` marks `P1-T28 [x]` and keeps `P1-T27` `[ ]` pending real-API `T-E2E-31` and reviewer sign-off.
   - **What should happen:** Once the orchestrator runs `T-E2E-31` (`pnpm e2e`) and records both reviewer approvals, update `docs/14-build-plan.md` task checkboxes cleanly.

*(Non-blocking code note, not a finding: `ADMIN_USER_SELECT` at `apps/api/src/modules/admin/queries.ts:43-57` reads `users.password_hash` and `EP-ADM-05/06` call `.returning()` on `users`, passing the row through `toPublicUser` (`service.ts:63-92`) and `.strict()` `userSchema.parse` (`routes.ts:83, 91, 104`). Nothing leaks; optionally projecting a SQL boolean `password_hash IS NOT NULL` in `ADMIN_USER_SELECT` would avoid bringing hash strings into admin query memory at all.)*

---

## Verified Checks (Checked and Sound by Code & Spec Inspection)

### 1. Central migration `0003_password_signin.sql` & Drizzle schema
- `apps/api/migrations/central/0003_password_signin.sql:8-9` adds `ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0,1));`. Default `0` ensures pre-existing and seed accounts are never locked into forced password change, and the SQLite `CHECK` rejects non-boolean values and `NULL`.
- `apps/api/src/db/central.schema.ts:55-60` mirrors `username`, `password_hash`, `password_set_at`, `failed_logins` (`notNull().default(0)`), `locked_until`, and `must_change_password: integer('must_change_password').notNull().default(0)`.
- *(Migration safety note per `docs/reports/backend-B12a.md:21, 33`: putting the column in `0003` rather than `0005` assumes production has not yet applied an earlier `0003`. `backend-B12a.md:33` reports `0003` applied cleanly to staging; production state must still be confirmed with `wrangler d1 migrations list --remote` before deploy.)*

### 2. `apps/api/src/modules/admin/{queries.ts,service.ts,routes.ts}` & shared admin contracts
- **No leakage in `toPublicUser` / route serialization:** `toPublicUser` (`service.ts:63-92`) constructs a new 11-field object (`id`, `email`, `name`, `role`, `branch_slug`, `staff_id`, `picture_url`, `active`, `last_login_at`, `password_state`, `locked`). `password_state` is `'none' | 'starting' | 'set'`, `locked` is `row.locked_until !== null && row.locked_until > nowISO()`. No `password_hash`, `password_set_at`, `failed_logins`, `reset_token`, or raw password is included. Every admin response (`routes.ts:83, 91, 104`) runs through strict Zod `userSchema` / `adminUsersListResponseSchema` (`packages/shared/src/schemas/common.ts:55-71`), which rejects unknown keys.
- **Role enforcement:** `packages/shared/src/permissions.ts:41-43` restricts `EP-ADM-04`, `EP-ADM-05`, and `EP-ADM-06` to `SA` (`['super_admin']`). `apps/api/src/modules/admin/routes.ts:80, 88, 96` mounts `sessionMiddleware` and `requireRole(...)` on all three routes, with strict Zod request schemas (`adminCreateUserRequestSchema`, `adminUpdateUserRequestSchema` in `packages/shared/src/schemas/admin.ts:73-126`).
- **`EP-ADM-05` starting password (`service.ts:274-380`):** Validates `password` against `newPasswordSchema` (`packages/shared/src/schemas/auth.ts:41-44`, 8–72 chars, untrimmed), resolves branch and checks cross-branch `staff_id` via `openBranchDbByBinding(env, targetBranch.db_binding)` + `checkLinkedStaffRow` (`service.ts:305-322`), hashes via `hashPassword`, writes `password_hash`, `password_set_at`, `must_change_password: passwordHash === null ? 0 : 1` and the `user.create` audit row (`after: { ..., starting_password: passwordHash !== null }`) in one `db.batch()` (`330-366`), with no password or hash in audit or response.
- **`EP-ADM-06` admin reset (`service.ts:382-616`):**
  - Refuses own-account password reset (`if (req.new_password !== undefined && actor.id === userId)` at `479-481`, throwing `400 VALIDATION` with `fields.new_password = 'Use "Password" in your profile menu for your own account.'`) before hashing or writing anything.
  - Validates `LAST_SUPER_ADMIN` (`397-404`), destination branch (`406-432`), and cross-branch `staff_id` rules (`436-476`: clears carryover across branch change or switch into `vehicle_incharge`, opens `nextBranchDb` via `openBranchDbByBinding`, and runs `checkLinkedStaffRow` when `linkChanged`).
  - Inside one central `db.batch()` (`527-584`): updates `password_hash`, `password_set_at`, `must_change_password: 1`, `failed_logins: 0`, `locked_until: null` (`536-544`), pushes `revokeAllUserSessionsQuery(db, userId, at)` (`551-553`, verified at `apps/api/src/lib/session.ts:106-111` to set `revoked_at` on all active sessions of `userId`), and pushes `insertAdminAuditQuery` with `action: 'user.password_set'`, `entity: 'users'`, `entityId: userId`, `summary: \`Set a starting password for \${existing.name} (\${existing.email})\``, and no `before`/`after` (`554-567`). Requests carrying only `new_password` skip `user.update` (`484-486, 568-582`); mixed requests put both `user.password_set` and `user.update`/`user.deactivate` in the same batch.
  - Validation order (`LAST_SUPER_ADMIN` / `branch_id` / `staff_id` checks at `397-476` precede own-account `new_password` refusal at `479-481`) prevents bypass of either rule and matches `docs/reports/backend-B12a.md:6`.

### 3. `apps/api/src/modules/auth/routes.ts` & `apps/api/src/lib/password.ts`
- **`lib/password.ts:1-115`:** Uses Web Crypto `PBKDF2` + `SHA-256`, `100_000` iterations, `crypto.getRandomValues` 16-byte salt, 32-byte output, `constantTimeEqual` bitwise XOR compare, bounded iteration checks (`1..100_000`), and `DUMMY_PASSWORD_HASH` for unknown/passwordless login timing parity. No secret logging anywhere in `lib/password.ts`.
- **`EP-AUTH-04` (`routes.ts:889-977`):** Reads `username`, `password_hash`, and `must_change_password` fresh from central `users` (`895-903`), filters `branches` to own branch for non-Super-Admin (`918-923`), reads instructor flags via `openBranchDbByBinding` (`929`), and returns `meResponseSchema.parse({ ..., has_password: Boolean(meAuth?.password_hash), must_change_password: meAuth?.must_change_password === 1 })` (`966-974`), reliably sending `boolean` `must_change_password` on every `/api/me` call.
- **`EP-AUTH-10` (`routes.ts:693-755`):**
  - Reads `password_hash` and `must_change_password` from `users` (`701-708`).
  - Sets `choosingOwn = rows[0]?.must_change_password === 1` (`713`) and skips `req.current_password` / `verifyPassword` strictly when `existingHash === null || choosingOwn` (`715-723`). Once `must_change_password` is `0` and a hash exists, missing or wrong `current_password` throws `WRONG_PASSWORD`.
  - In one `c.env.DB_CENTRAL.batch()` (`730-748`): updates `password_hash`, `password_set_at`, and `must_change_password = 0` guarded by `id = ? AND active = 1 AND password_hash IS ? AND EXISTS (SELECT 1 FROM sessions WHERE id = ? AND revoked_at IS NULL)` (`731-736`, closing TOCTOU races with concurrent password changes or admin session revocation); revokes all other sessions (`id <> ?`) conditioned on `password_hash = ?` (`737-742`); writes `auth.password_set` audit row with secret-free `summary` and `NULL, NULL` for `before_json, after_json` (`743-747`). Throws `UNAUTHENTICATED` if statement 0 matches 0 rows (`750-752`).
- **`EP-AUTH-09` (`routes.ts:645-688`):** In one `c.env.DB_CENTRAL.batch()`, claims unused, unexpired reset row for an active user, updates `users` with `must_change_password = 0`, `failed_logins = 0`, `locked_until = NULL` guarded by `active = 1 AND changes() = 1`, revokes all active sessions (`661-666`), and writes `auth.password_set` with `NULL, NULL` before/after (`667-679`). Fails closed with `RESET_LINK_INVALID` if `!tokenClaimed || !userUpdated` (`682-686`).
- **D-121 no-API-gating rule (`docs/02` §6.7, `docs/12` §4):** Confirmed neither `session.ts`, `role.ts`, `branch.ts`, nor endpoints block calls when `must_change_password = 1`.

### 4. Test Coverage Inspected
- `apps/api/test/db/migrations.test.ts:77-97` asserts `users.must_change_password` defaults to `0`, accepts `1`, and rejects `2` and `NULL`.
- `apps/api/test/auth/password-auth.test.ts`:
  - `T-AUTH-12` (`152-182`) asserts `must_change_password: false` for seeded users on `GET /api/me`.
  - `T-AUTH-27` (`1282-1344`) covers `EP-ADM-05` with/without starting password, PBKDF2 format, `must_change_password`, `EP-AUTH-04`, 7/73-char `VALIDATION`, `user.create` `starting_password` audit flag, and zero password/hash leakage.
  - `T-AUTH-28` (`1346-1417`) covers `EP-ADM-06` unlocking a 5-attempt lockout, revoking both `web` and `android` sessions (`401 UNAUTHENTICATED`), setting `must_change_password = 1`, writing `user.password_set` with/without `user.update`, and length validation.
  - `T-AUTH-29` (`1419-1457`) covers `EP-ADM-06` self-reset refusal (`400 VALIDATION` with `OWN_PASSWORD_TEXT`, zero DB/session/audit side effects) and `403 FORBIDDEN` for `staff`, `instructor`, and `vehicle_incharge` on `EP-ADM-05/06`.
  - `T-AUTH-30` (`1459-1533`) covers `EP-AUTH-04` across password & Google sign-in, non-gating of `EP-AUTH-11`, `EP-AUTH-10` without `current_password` (and ignoring a submitted `current_password` while flagged), other-session revocation, re-enforced `WRONG_PASSWORD`, and `EP-AUTH-09` clearing `must_change_password` to `0`.
  - `T-AUTH-31` (`1535-1621`) inspects full HTTP responses (`EP-ADM-04/05/06`, `EP-AUTH-04/07`, `EP-AUTH-10`), `admin_audit_log` rows, and `console.{log,info,warn,error}` spies for plaintext passwords, stored PBKDF2 hash keys, `'pbkdf2$'`, and `'password_hash'`, plus `password_state` and expiry-aware `locked`.
- `e2e/real/phase-1.spec.ts:356-525` (`T-E2E-31`) & `e2e/playwright.config.ts:17-37`: `T-E2E-31` runs across `real-360`, `real-768`, and `real-1280` sequentially (`workers: 1`, `fullyParallel: false`, avoiding parallel mutations of `staff.a@test`), checking own-row lack of Reset button, validation, toast, `Starting password` / `Set` badges, mobile touch heights (`>= 44 px`), login help text, non-dismissible forced dialog (no Close button, Escape/outside click/route navigation keep it open), repeat mismatch, `Current password` reappearance after saving, `"Sign out"` escape hatch, and console/5xx error watch.

---

## Not Verified / Not Checked (Tooling & Scope Limits)

1. **Test, lint, and typecheck execution by this reviewer:** This agent environment has no command execution tool (`read_file` / `send_message` only), so none of the following were executed by me:
   - `pnpm --filter @pulikkal/api test` (`T-AUTH-27..31`, `migrations.test.ts`, `T-ISO-*`, `T-ROLE-*`, `T-FEE-*`, `T-WA-*`)
   - `pnpm e2e` (`T-E2E-31` across 360 / 768 / 1280 px)
   - `npx vitest run packages/shared packages/mock-api`
   - `pnpm lint`, `pnpm typecheck`, nightly SQL reconciliation queries
   *(Reference only — unverified by me: `docs/reports/backend-B12a.md:13-17, 31-38` reports that on merged commit `0ebe3a6` + `4be5ace`, `@pulikkal/api` typecheck, `eslint apps/api`, 30 API test files / 114 tests, 57 mock/shared test files / 436 tests, and 24 API + 11 browser staging checks passed, with `T-E2E-31`, Android forced sheet, V-25 Worker CPU measurement, and real-domain Gmail delivery unverified.)*
2. **Remote D1 migration state on production:** `wrangler d1 migrations list --remote` could not be run. Production deploy must confirm whether central `0003_password_signin.sql` was already applied earlier (if yes, `must_change_password` must be split into `0005` per `docs/03` §2 / `docs/reports/backend-B12a.md:21`).
3. **Full-repo grep / modules outside Stage B12a:** Without shell grep, repo-wide scanning of `DB_BRANCH_`, `FILES_`, `c.env`, secrets, branch payment/class/handover/vehicle/job/WhatsApp services, and Android (`apps/mobile`) D-121 UI (`P7-T27`) was not performed in this targeted B12a review.

---

## `docs/12` Section 12 Checklist (1–16)

1. **Is `middleware/branch.ts` still the only file that reads a branch binding?**
   - *Within Stage B12a files inspected:* Yes — `apps/api/src/modules/admin/service.ts:23, 305, 449, 596` and `apps/api/src/modules/auth/routes.ts:929` obtain branch DB instances only via `openBranchDbByBinding(...)` imported from `apps/api/src/middleware/branch.ts`. *Full-repo lint/grep across all other modules was not run by this agent.*
2. **Does every branch endpoint in `05` have a passing `T-ISO` and `T-ROLE` test?**
   - *Outside B12a's changed central endpoints / unrun:* `EP-ADM-04/05/06` and `EP-AUTH-04/09/10` are central/auth routes (`T-AUTH-29` covers all 4 roles on `EP-ADM-05/06` by inspection); full `T-ISO`/`T-ROLE` execution across all branch endpoints was not run here.
3. **Can an instructor obtain forbidden fee, payment, note, message, past student, discount, or licence number fields?**
   - *Outside Stage B12a scope / not audited or run in this targeted review.* (Confirmed `EP-ADM-04/05/06` reject `instructor` via `requireRole` + `SA`.)
4. **Any `UPDATE` or `DELETE` on `payments`, `class_log`, `cash_handovers`, `cash_handover_items`, `vehicle_logs`, `audit_log` (except void / `EP-STU-22`), or linked `transactions` edit/void?**
   - *Outside Stage B12a scope / not audited or run.* Stage B12a writes only central `users`, `sessions`, `password_resets`, `admin_audit_log`, and branch `staff.user_id` (on staff link change).
5. **Does any code write `students.paid_paise` or `students.completed_classes`?**
   - *Not in any Stage B12a file inspected.* Other modules not audited in this targeted review.
6. **Can a business action fail because WhatsApp is unavailable?**
   - *Outside Stage B12a scope* (Stage B12a does not enqueue WhatsApp).
7. **Can one message be sent twice, or after its cause was withdrawn?**
   - *Outside Stage B12a scope / not audited.*
8. **Do caps, sending hours, and pause switch hold when two pulls arrive at once?**
   - *Outside Stage B12a scope / not audited.*
9. **Is any secret present in a client bundle or in the repository?**
   - *By inspection of B12a/web auth/admin/shared/mock files read:* No secrets or real credentials found (`DUMMY_PASSWORD_HASH` uses zero-byte arrays in `apps/api/src/lib/password.ts:9`). Full-repo secret scan and production web build inspection were not run.
10. **Do month totals equal the sum of their rows, and do both-branch totals equal the sum of the branches?**
    - *Outside Stage B12a scope / not audited or run.*
11. **Instructor money/enrolment switches (`D-073`, `D-093`)?**
    - *Outside Stage B12a scope / not audited.* (`EP-AUTH-04` at `auth/routes.ts:926-963` reads those 5 `staff` switches read-only for the instructor's own `EP-AUTH-04` payload.)
12. **Vehicle In-charge endpoint/screen containment & explicit role checks (`D-109`)?**
    - *Partially verified for B12a:* `permissions.ts:41-43` restricts `EP-ADM-04/05/06` to `super_admin` (`SA`, not `!isInstructor`), `T-AUTH-29` (`password-auth.test.ts:1445-1453`) tests `vehicle.a@test` receiving `403 FORBIDDEN` on `EP-ADM-05/06`, and `service.ts:440-443` prevents stale `staff_id` carryover when switching roles into `vehicle_incharge`. Remaining Vehicle In-charge endpoints/screens were outside B12a and not audited.
13. **Vehicle log & paperwork job `transactions` linkage (`D-108`, `D-110`)?**
    - *Outside Stage B12a scope / not audited.*
14. **Password sign-in (`D-115`): no password/hash/reset token in response, audit row, or log; no account existence leak in `EP-AUTH-07/08`; `EP-AUTH-10/11` scope to own user; reset & change session revocation; failed email handling?**
    - *Sound by code inspection of B12a paths:* `toPublicUser`, `EP-ADM-05/06`, `EP-AUTH-04/07/09/10`, and `admin_audit_log` never include passwords, hashes, or reset tokens (`T-AUTH-31` checks responses, audit table, and `console.*` spies). `EP-AUTH-10` scopes `WHERE id = ?` to `c.var.user!.id`, revokes all other sessions (`id <> ?`), and `EP-AUTH-09` revokes all active sessions. *(Note: `EP-AUTH-07` lines 420-471 and `EP-AUTH-08` mail error handling were not re-audited line-by-line in this B12a delta check beyond B12a's touch points.)*
15. **Deleting a student (`D-120`)?**
    - *Outside Stage B12a scope / not audited.*
16. **Starting passwords (`D-121`): Super Admin only, `EP-ADM-06` refuses caller's own account, no starting password/hash in answer/audit/log, reset revokes all sessions, clears lock, writes `user.password_set`, keeps `must_change_password = 1` until `EP-AUTH-10`/`09`, and no one can set another person's user ID?**
    - **Yes — Sound by inspection across code, schemas, and tests:**
      - Only `super_admin` (`SA` in `packages/shared/src/permissions.ts:42-43` + `requireRole` in `admin/routes.ts:88, 96`) can call `EP-ADM-05`/`EP-ADM-06`.
      - `EP-ADM-06` rejects `actor.id === userId` with `400 VALIDATION` before hashing or DB writes (`admin/service.ts:479-481`).
      - Neither starting passwords nor hashes leave `EP-ADM-04/05/06`, `EP-AUTH-04/07/10`, or `admin_audit_log` (`toPublicUser` + strict `userSchema`, audit `after.starting_password` boolean on `user.create`, `before=null`/`after=null` on `user.password_set`).
      - `EP-ADM-06` resets set `must_change_password: 1`, `failed_logins: 0`, `locked_until: null`, call `revokeAllUserSessionsQuery`, and write `user.password_set` in one `db.batch()` (`admin/service.ts:536-584`).
      - `EP-AUTH-04` returns `must_change_password`; `EP-AUTH-10` skips current password check strictly while `must_change_password === 1` and sets it back to `0` (`auth/routes.ts:713-736`), and `EP-AUTH-09` sets it to `0` (`auth/routes.ts:658`).
      - `EP-AUTH-11` (`auth/routes.ts:759-760`) scopes user ID updates strictly to `c.var.user!.id`, and `adminUpdateUserRequestSchema` / `adminCreateUserRequestSchema` reject any `username` field via `.strict()`.
      - **Caveat:** `T-AUTH-27..31`, `migrations.test.ts`, and `T-E2E-31` were verified by reading test code, not executed by this agent.
