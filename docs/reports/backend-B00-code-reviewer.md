# Code Review — Stage B00 (`P0-GATE`: `P0-T09`, `P0-T03`, `P0-T10` recheck)

**Verdict:** Pass (0 `must fix` findings · 2 `should fix` findings — both closed after review)

## Findings

### 1. Matches the documents

No findings.

### 2. No more than asked

No findings.

### 3. Structure

No findings.

### 4. Correctness and care

1. **`should fix` (closed) — `eslint.config.mjs:8-9` (`pulikkal/no-unsafe-sql-concat` misses multi-line interpolated SQL assigned to a variable)**
   - **What goes wrong:** `SQL_STATEMENT_PATTERN` and `SQL_PREFIX_PATTERN` used `.` without the `/s` (dotAll) flag, so multi-line SQL template literals or concatenations assigned to a helper variable before `db.prepare(...)` were not matched across newlines.
   - **Fix applied:** Added the `s` flag (`/is`) on `SQL_STATEMENT_PATTERN` and `SQL_PREFIX_PATTERN` in `eslint.config.mjs` and added a multi-line template test case in `ops/lint-rules.test.ts`.

2. **`should fix` (closed) — `ops/check-secrets.mjs:49` (`docs/` exemption check only matched bare `docs/` relative prefix)**
   - **What goes wrong:** `normalized.startsWith('docs/')` would not match `./docs/...` or absolute paths containing `/docs/`.
   - **Fix applied:** Stripped leading `./` and matched `/(?:^|\/)docs\//` in `ops/check-secrets.mjs`.

### 5. Readability

No findings.

---

## Checked and found sound

1. **`apps/api/wrangler.jsonc` vs `docs/02` §4.1, §12 and `docs/15` §4.3, §5**
   - Worker name (`pulikkal-erp`), entry (`src/index.ts`), `compatibility_date` (`2026-03-10` ≥ `2025-04-01`), `observability.enabled: true`, `triggers.crons: ["*/5 * * * *"]`, and `assets` (`directory: "../web/dist"`, `not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*"]`) match `docs/02` §8, §12 and `docs/15` §4.3.
   - All five required bindings are present with exact documented names: `DB_CENTRAL` (`pulikkal-central`), `DB_BRANCH_PULIKKAL` (`pulikkal-branch-pulikkal`), `DB_BRANCH_BRANCH2` (`pulikkal-branch-branch2`), `FILES_PULIKKAL` (`pulikkal-files-pulikkal`), and `FILES_BRANCH2` (`pulikkal-files-branch2`).
   - Correctly omits `migrations_dir` (no migrations in B00) and the `staging` environment block (deferred to `P1-T01`), and does not store `GATEWAY_SECRET`. Note for `P1-T01`: top-level `vars` hold local defaults (`ENV: "local"`, `APP_ORIGIN: "http://localhost:5173"`, `GOOGLE_WEB_CLIENT_ID: ""`), which `P1-T01` must update to production values (`docs/12` §9, `docs/15` §4.3).

2. **Branch binding isolation (`docs/02` §4.1, `T-ISO-06`)**
   - Among all inspected files in `apps/api/src`, only `apps/api/src/env.ts` references `DB_BRANCH_*` or `FILES_*`.
   - `eslint.config.mjs` (`pulikkal/no-direct-branch-binding`) forbids `DB_BRANCH_` and `FILES_` in all `apps/api/src/**` files except `middleware/branch.ts` and `env.ts`.

3. **Dependencies and minimalism (`docs/02` §2, `AGENTS.md` rules 8 & 11)**
   - `apps/api/package.json` uses only approved dependencies: `@pulikkal/shared`, `hono` (`^5.0.5`), `@cloudflare/vitest-pool-workers` (`0.12.21`), `@cloudflare/workers-types` (`^5.20261217.1`), and `wrangler` (`4.72.0` ≥ `4.20`).
   - Root `package.json` (`vitest` `^3.0.9`, resolved as `3.2.7`) aligns with `docs/13-testing-and-qa.md` §1 (`@cloudflare/vitest-pool-workers 0.12.21` for Vitest `3.2.x`).

4. **`EP-AUTH-06` contract (`docs/05` §4, `packages/shared/src/schemas/auth.ts`)**
   - `apps/api/src/index.ts` handles `GET /api/health`, validates `{ ok: true, time: nowISO() }` through `healthResponseSchema`, and returns HTTP 200 `{ ok: true, time }`.
   - `apps/api/src/index.test.ts` verifies `GET /api/health` in the Workers pool with `SELF.fetch`, verifies local `env.DB_CENTRAL` (`SELECT 1 AS ok`), and tests `setTestClock`/`resetTestClock`/`uid()`.

5. **CI workflow, pre-commit secret check, and `P0-T10` web skeleton (`P0-T03`, `P0-T10`, `docs/12` §9, `docs/13`)**
   - `.github/workflows/ci.yml` runs on every `push` with `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter web build`, and `node ops/check-web-build.mjs`.
   - `ops/hooks/pre-commit`, `ops/install-hooks.mjs`, and `ops/check-secrets.mjs` detect 32-byte base64 secrets, PEM private keys, `cfat_` Cloudflare tokens, and hardcoded `GATEWAY_SECRET` assignments, backed by `ops/check-secrets.test.ts`.
   - `eslint.config.mjs` enforces `pulikkal/no-secret-literals`, `pulikkal/no-dangerously-set-inner-html`, and `pulikkal/no-unsafe-sql-concat`, all covered by `ops/lint-rules.test.ts`.

---

## Scope reviewed

- `apps/api/wrangler.jsonc`, `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/vitest.config.ts`, `apps/api/src/**`
- `.github/workflows/ci.yml`, `ops/**`, `eslint.config.mjs`, `package.json`, `pnpm-workspace.yaml`, `vitest.config.ts`, `tsconfig.base.json`, `.gitignore`, `docs/13-testing-and-qa.md`
- `apps/web/vite.config.ts`, `apps/web/package.json`, `apps/web/index.html`, `apps/web/src/app/{providers,router}.tsx`, `apps/web/src/main.tsx`
- Verification commands were run by the orchestrator after the two `should fix` edits and recorded in `docs/reports/backend-B00.md`.
