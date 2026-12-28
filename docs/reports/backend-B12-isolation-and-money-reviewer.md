# Isolation & Security Review — Stage B12 (`P1-T22`, D-115: Password sign-in, User ID, Forgot password)

**Reviewer:** `isolation-and-money-reviewer`
**Final Verdict:** PASS (`must fix` 1, closed 1 · `should fix` 4, closed 4)

## Initial Findings & Closure

1. **`must fix` (CLOSED) — `EP-AUTH-07` concurrent lockout self-clearing race** (`apps/api/src/modules/auth/routes.ts`): guarded `UPDATE users` with `WHERE id = ? AND (locked_until IS NULL OR locked_until <= ?)`, branched audit `after_json` on `changes() = 0` to avoid duplicate `{ "locked": true }` rows, threw `429 ACCOUNT_LOCKED` on `changes === 0`, and verified with concurrent `Promise.all` regression in `T-AUTH-18`.
2. **`should fix` (CLOSED) — `EP-AUTH-08` concurrent 3/hour cap race** (`apps/api/src/modules/auth/routes.ts`): moved `< 3` and `active = 1` check atomically inside `DB_CENTRAL.batch()`, gated audit insert on `changes() = 1`, gated `sendMail` on `changes === 1`, and verified with a 5-request concurrent burst in `T-AUTH-21`.
3. **`should fix` (CLOSED) — `EP-AUTH-09` concurrent deactivation token burn**: added `AND EXISTS (SELECT 1 FROM users WHERE id = password_resets.user_id AND active = 1)` to Statement 0.
4. **`should fix` (CLOSED) — `EP-AUTH-10` concurrent password-change / revoked-session race**: guarded `UPDATE users` with `WHERE id = ? AND active = 1 AND password_hash IS ? AND EXISTS (SELECT 1 FROM sessions WHERE id = ? AND revoked_at IS NULL)` and gated session revocation and audit on matching `nextHash`.
5. **`should fix` (CLOSED) — `EP-AUTH-07` unknown-login raw input in `admin_audit_log`**: replaced raw `req.login` with `'Unknown'` / `'Refused password sign-in for unknown login'` when no user matches.

## `docs/12-security-and-permissions.md` §12 Checklist Answers

- **Item 9 (Secrets):** Clean across `wrangler.jsonc`, `.dev.vars.example`, `vitest.config.ts`, `apps/api/src/`, and `.gitignore` (`.dev.vars` ignored; `RESEND_API_KEY` never committed).
- **Item 12 (Vehicle In-charge reach):** Restricted to exactly the 7 implemented endpoints (`EP-AUTH-03`, `04`, `10`, `11`, `EP-VEH-01..03`; `EP-PUSH-01/02` arrive in B14); zero branch DB bindings referenced outside `middleware/branch.ts` and `env.ts`.
- **Item 14 (Password sign-in, D-115):**
  - No password, hash, or reset token in any response, audit row, or log.
  - Zero account enumeration in `EP-AUTH-07` (identical `BAD_CREDENTIALS` + dummy PBKDF2) and `EP-AUTH-08` (identical `200 { ok: true }`).
  - `EP-AUTH-10` / `EP-AUTH-11` operate strictly on `c.var.user!.id`; no admin password endpoint exists.
  - `EP-AUTH-09` revokes all sessions and creates none; `EP-AUTH-10` revokes other sessions and keeps the caller's session.
  - `sendMail` catches all errors and never fails a request.
