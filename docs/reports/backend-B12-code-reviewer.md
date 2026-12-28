# Code Review — Stage B12 (`P1-T22`, D-115: Password sign-in, User ID, Forgot password)

**Reviewer:** `code-reviewer`
**Final Verdict:** PASS (`must fix` 1, closed 1 · `should fix` 3, closed 3)

## Initial Findings & Closure

1. **`must fix` (CLOSED) — `apps/api/src/modules/auth/routes.ts` (`EP-AUTH-07` concurrent lockout race)**
   - Initial finding: `UPDATE users` on wrong password unconditionally set `locked_until = CASE WHEN failed_logins + 1 >= 5 THEN ? ELSE NULL END WHERE id = ?`, allowing a concurrent wrong-password request after the 5th failure to overwrite `locked_until` back to `NULL`.
   - Fix verified: guarded with `WHERE id = ? AND (locked_until IS NULL OR locked_until <= ?)`, gated audit `after_json` on `changes() = 0` vs `locked_until = ?`, returned `429 ACCOUNT_LOCKED` when `changes === 0`, and added concurrent lockout regression in `T-AUTH-18` (`apps/api/test/auth/password-auth.test.ts`).
2. **`should fix` (CLOSED) — `apps/api/src/modules/auth/routes.ts` (`EP-AUTH-09` active-user guard on `used_at`)**
   - Fix verified: Statement 0 now requires `AND EXISTS (SELECT 1 FROM users WHERE id = password_resets.user_id AND active = 1)` so a deactivated user never burns `used_at`.
3. **`should fix` (CLOSED) — `apps/api/test/auth/password-auth.test.ts` (`T-AUTH-22`, `23`, `25`, `26` assertions)**
   - Fix verified: added `password_resets.used_at`, `auth.password_set`, `auth.password_reset_requested`, changed-password login, and full `EP-AUTH-04/07/10` + `EP-ADM-04..06/08` non-leakage checks.
4. **`should fix` (CLOSED) — `e2e/real/phase-1.spec.ts` (`T-E2E-26` real-API recheck)**
   - Fix verified: added `/forgot-password`, `/reset-password` (missing token), Vehicle In-charge profile menu items, and 5-wrong-password lockout alert checks.

## Verified Sound

- No new dependencies added (Web Crypto PBKDF2-SHA-256 + plain `fetch` to Resend).
- `central/0003_password_signin.sql` and `src/db/central.schema.ts` match `docs/03 §2` word for word; `0001_init.sql` untouched.
- `RESEND_API_KEY` is never placed in `wrangler.jsonc`, tracked files, logs, or responses; `.dev.vars.example` holds empty `RESEND_API_KEY=` and `.gitignore` ignores `.dev.vars`.
- `LATER_STAGE_ENDPOINTS` excludes only `EP-PUSH-01`, `EP-PUSH-02` (B14), and `EP-STU-22` (B15); 131 endpoints active, Vehicle In-charge reaches 7 implemented endpoints (`T-ROLE-18`).
