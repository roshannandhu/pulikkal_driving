# Stage B02 · Code review (`code-reviewer`)

**Verdict:** Pass after fixes (`2 must fix` closed · `4 should fix`: `3 closed`, `1 noted`)

---

## Findings

### 1. Matches the documents

- **`must fix` (closed) · `e2e/real/phase-1.spec.ts:22`** — `T-AUTH-09` asserted `/This page is only for signing in from the desktop app/i`, which disagreed with `docs/09-web-app-screens.md` (`SCR-LOGIN`: `"This page must be opened from the desktop app."`) and `apps/web/src/features/auth/labels.ts:25` (`DESKTOP_ONLY_TEXT`).
  - **Fix applied:** Updated `e2e/real/phase-1.spec.ts` to assert `/This page must be opened from the desktop app/i`.

- **`should fix` (closed) · `apps/api/wrangler.jsonc`** — `env.staging` configured `ratelimits` (`AUTH_RATE_LIMIT`, 10 requests / 60 s), while top-level (production, also `workers.dev`) omitted `ratelimits` (`docs/15` §4.8, `docs/12` §4).
  - **Fix applied:** Added the `AUTH_RATE_LIMIT` `ratelimits` binding to top-level production in `apps/api/wrangler.jsonc`.

### 2. No more than asked

No findings. No unasked features, endpoints, tables, or dependencies were added in the inspected B02 files.

### 3. Structure

No findings. File placement respects folder ownership (`docs/agents/README.md` §2). `EP-AUTH-01` batches the `users` update, `sessions` / `desktop_handoffs` insert, and `admin_audit_log` insert in a single `centralDb.batch(...)`. `DB_BRANCH_*` and `FILES_*` appear only in `apps/api/src/middleware/branch.ts` and `apps/api/src/env.ts` (`T-ISO-06`).

### 4. Correctness and care

- **`must fix` (closed) · `apps/api/scripts/seed-e2e-local.mjs`** — `apiDir` used `URL.pathname`, keeping `%20` in `e:\IMP PROJECT 2\driving` and causing `ENOENT` in `pnpm e2e`.
  - **Fix applied:** Replaced with `fileURLToPath(import.meta.url)` and invoked Wrangler via `process.execPath` directly without `cmd.exe`.

- **`should fix` (closed) · `e2e/playwright.config.ts`** — `wrangler dev` relied on uncommitted `.dev.vars` to override `ENV: "production"` and `APP_ORIGIN`.
  - **Fix applied:** Passed `--var "ENV:local" --var "APP_ORIGIN:http://localhost:5184"` explicitly to `wrangler dev`.

- **`should fix` (closed) · `apps/api/src/lib/session.ts`** — `parseCookie` called `decodeURIComponent(...)` without a `try/catch`, which could turn a malformed percent-encoded cookie into `500 INTERNAL`.
  - **Fix applied:** Wrapped `decodeURIComponent` in `try/catch` returning `null` on `URIError`.

- **`should fix` (closed) · `ops/deploy.mjs`** — `readGoogleClientIdFromWrangler` stripped only full-line `//` comments before `JSON.parse`.
  - **Fix applied:** Added a string-aware `stripJsoncComments` scanner handling line and block comments cleanly.

### 5. Readability

No findings.

---

## Checked and found sound

- **`T-ISO-06` (`DB_BRANCH_*` / `FILES_*` isolation):** References exist only in `apps/api/src/middleware/branch.ts` and `apps/api/src/env.ts`.
- **Auth, hand-off, batching, CSRF & CSP (`lib/google.ts`, `modules/auth/routes.ts`, `middleware/headers.ts`):** RS256 JWKS verification (1h cache, `iss`, `aud`, `exp`, `nbf`, `email_verified`), single-use 120s desktop hand-off with `state_hash`, `login_slug` checks, security headers & CSP match `docs/02`, `docs/05`, `docs/12`.
- **Secrets & staging R2 postponement:** No secrets committed; `client_secret_*.json` ignored in `.gitignore`; staging `r2_buckets` omission documented in `docs/reports/backend-B02.md` under `Not done`.
