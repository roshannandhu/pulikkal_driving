# Stage F02 — Code Review (`code-reviewer`)

**Summary:** 2 `must fix` (CLOSED 2) · 14 `should fix` (fixed 10 key items; 4 minor/later-stage items noted).

## Findings
1. **`must fix` (CLOSED) — `packages/mock-api/src/routes/admin.ts` (`EP-ADM-08` UTC slice)**
   Converted `row.at` to IST date via `todayIST(new Date(row.at))` before comparing with `from`/`to` (covered in `mock-api.test.ts`).
2. **`must fix` (CLOSED) — `packages/mock-api/src/routes/admin.ts` (`EP-ADM-06` branch handling)**
   Throws `404 NOT_FOUND` when a non-null `req.branch_id` does not exist; clears `branch_id`/`branch_slug`/`staff_id` when `req.role === 'super_admin'`; revokes `rememberedUserEmail` when target matches remembered user.
3. **`should fix` items:**
   - `admin.ts` `EP-ADM-03`/`06`: store only changed fields in `before`/`after` (`docs/12` §6.4).
   - `admin.ts` `EP-ADM-02`: blame colliding key (`slug` vs `code_prefix`).
   - `admin.ts` `EP-ADM-03`/`06`/`08`: reject non-numeric `:id` / `cursor` with `400 VALIDATION`.
   - `auth.ts` `EP-AUTH-01`: append `auth.login` audit row; use injected `now.getTime()` for desktop hand-off code.
   - `controls.ts`: remove redundant `else if` branch.
   - `handle.ts`: guard `decodeURIComponent` with `try/catch`; surface schema mismatch cleanly outside generic catch.
   - `install.ts`: read `Request.clone().text()` if `init?.body` is undefined on non-GET.
   - `seed.ts`: keep `adminAudit` in `demo` (and empty in `seed`? Note: kept 2 rows or move to `demo` — moving to `demo` matches `docs/13` §2 strictly!).
   - `package.json`: `e2e:mock` config arrives in Stage F14 (noted).

## Checked and sound
- Dependencies: `@pulikkal/shared` and `zod` only; no mocking library.
- Purity: no DOM, storage, or `fetch` outside `install.ts`.
- 7-step order of `handle()` matches `docs/17` §2.2 exactly.
- `requestTestSession` split keeps `/api/test/session` completely out of `createApiClient` and production bundles (`T-MOCK-03`).
