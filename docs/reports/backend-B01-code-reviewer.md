# Code Review — Stage B01 (`P1-T02`, `P1-T03`, `P1-T04`, `P1-T06`, `P1-T07`, `P1-T08`, `P1-T13`, `P1-T14`)

**Verdict:** Pass after fixes (`1 must fix` closed · `5 should fix` closed)

---

## Findings (all closed after review)

### 1. Matches the documents

1. **`must fix` (closed) — `apps/api/src/middleware/headers.ts` & `error.ts` (Security headers and `Cache-Control: no-store` omitted on `403 CSRF` responses)**
   - **What went wrong:** `securityHeadersMiddleware` threw `new AppError('CSRF')` before `await next()`, bypassing lines that set security headers because Hono routes thrown errors directly to `app.onError(handleAppError)`.
   - **Fix applied:** Extracted `applySecurityHeaders(path, headers)`, wrapped `securityHeadersMiddleware` in `try { await next(); } finally { ... }`, and called `applySecurityHeaders(c.req.path, res.headers)` inside `handleAppError` (`apps/api/src/middleware/error.ts`). Extended `T-SEC-02` in `apps/api/test/auth/auth-guards.test.ts` to assert all headers on `200`, `404`, and `403 CSRF`.

2. **`should fix` (closed) — `apps/api/src/modules/admin/service.ts` (`EP-ADM-06` `staff.user_id` uniqueness & sync; `staff.active` check)**
   - **What went wrong:** `updateAdminUser` (`EP-ADM-06`) did not verify `staff.user_id` uniqueness or sync `staff.user_id` when instructor role/branch/staff changed, and neither `EP-ADM-05` nor `EP-ADM-06` checked `staff.active === 1`.
   - **Fix applied:** Enforced `staff.active === 1 && staff.is_instructor === 1`, rejected `staff.user_id` collisions with `409 EXISTS` in `EP-ADM-06`, cleared/updated `staff.user_id` on branch `staff` records when instructor links change, and added a `409 EXISTS` regression assertion in `apps/api/test/admin/admin.test.ts`.

### 2. No more than asked

No findings.

### 3. Structure

3. **`should fix` (closed) — `apps/api/src/middleware/role.ts` & `apps/api/test/matrix/roles.test.ts` (`ALL`-method routes bypassed endpoint ID check)**
   - **Fix applied:** Removed `method === 'ALL' ||` and `r.method.toUpperCase() !== 'ALL' &&` so only wildcard paths (`*`) and `/api/test/` routes are excluded.

### 4. Correctness and care

4. **`should fix` (closed) — `apps/api/src/lib/session.ts` (`revokeAllUserSessionsQuery` overwrote `revoked_at` on already-revoked sessions)**
   - **Fix applied:** Added `isNull(sessions.revoked_at)` to the `WHERE` clause.

5. **`should fix` (closed) — `apps/api/src/middleware/error.ts` (`matchDbErrorCode` raw substring match)**
   - **Fix applied:** Restricted matching to database error messages (`/D1_ERROR|SQLITE_|RAISE/i`) with word-boundary regexes (`\bCODE\b`).

6. **`should fix` (closed) — `apps/api/test/matrix/isolation.test.ts` (parameter substitution and `Content-Type` header)**
   - **Fix applied:** Added `samplePath(target.path)` and `'Content-Type': 'application/json'` for non-GET branch requests.

### 5. Readability

No findings.

---

## Checked and found sound

- **Branch binding isolation (`docs/02` §4.1, `T-ISO-06`):** Only `apps/api/src/env.ts` and `apps/api/src/middleware/branch.ts` reference `DB_BRANCH_*` or `FILES_*`, enforced by `eslint.config.mjs`.
- **Central admin batching & session revocation (`P1-T13`):** Every write in `modules/admin/` uses one `db.batch()` with its `admin_audit_log` row (and session revocation on `EP-ADM-06` when `role`, `branch_id`, or `active` changes).
- **Migrations, triggers, seeds, and Drizzle parity (`P1-T02`, `P1-T03`):** All SQL tables, constraints, triggers, and seeds match `docs/03` §§2–7 (with D-073 and D-090..D-103 folded into `0001_init.sql` / `0002_triggers.sql` / `0003_seed.sql`).
- **Sessions, auth routes, role guard, idempotency, and matrix suites (`P1-T04`, `P1-T06`, `P1-T08`, `P1-T14`):** All match `docs/02`, `docs/05`, `docs/12`, and `docs/13`.
