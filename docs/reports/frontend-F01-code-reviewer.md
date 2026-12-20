# Stage F01 · Code Review Report

**Reviewer:** `code-reviewer` (read-only)  
**Tasks covered:** `P0-T01`, `P0-T02`, `P0-T04`, `P0-T05`, `P0-T06`, `P0-T07`, `P0-T08`, `P0-T11`, `P0-T10` (skeleton; health check deferred to F02 per `docs/14` §16)  
**Initial verdict:** 1 `must fix` · 9 `should fix` · 4 document discrepancies flagged for `architect`  
**Post-fix status:** All 1 `must fix` and 6 code-level `should fix` findings closed and re-verified by `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm --filter @pulikkal/web build`.

---

## Findings

### 1. Matches the documents

- **`must fix` (CLOSED) — `packages/shared/src/schemas/common.ts:48`, `packages/shared/src/schemas/auth.ts:58`, `packages/shared/src/schemas/admin.ts:67-71` (Zod `.email()` rejects `docs/13` §2 seed emails)**  
  Zod 3's `.email()` requires a dot and at least a 2-character TLD. Every seed user in `docs/13` §2 (`owner@test`, `staff.a@test`, `instructor.a@test`, `staff.b@test`, `instructor.b@test`, `inactive@test`) lacks a dot.  
  *Fix applied:* Added `emailSchema` (`/^[^\s@]+@[^\s@]+$/`) in `schemas/common.ts` used by `userSchema`, `testSessionRequestSchema`, and `adminCreateUserRequestSchema`, and added positive unit tests for `owner@test` and `staff.a@test` in `schemas/auth.test.ts` and `schemas/admin.test.ts`. Document discrepancy logged for `architect`.

- **`should fix` (CLOSED via D-063) — `packages/shared/src/schemas/admin.ts:34-37` (`code_prefix` rule conflicts with seed data `PM2`)**  
  Resolved by D-063: `docs/03` §2 and `docs/05` §5 updated to `/^[A-Z][A-Z0-9]{1,3}$/`, along with `admin.ts` and `admin.test.ts`.

- **`should fix` (open — minor) — `packages/shared/src/tokens.ts:74,79` (`typeScale` active/bold weights)**  
  `bottomNavLabel` records `weight: 500` (doc notes `600` active) and `malayalam` records `weight: 400` (doc notes `600` bold). All 48 colours, fonts, space, radii, shadows, layers, durations, and easings match exactly.

- **`should fix` (CLOSED) — `.gitignore` (missing key-file patterns)**  
  Added `*.pem` and `*.key` per `docs/12` §9 line 155.

### 2. No more than asked

- **`should fix` (CLOSED via D-065) — `package.json` (ESLint/Prettier/TypeScript node types dev tooling)**  
  Approved and recorded in `docs/02` §2 and `docs/16` (`D-065`).

### 3. Structure

No ownership violations found. No barrel `index.ts` in `apps/web/src`. No files under `apps/api`, `apps/wa-gateway`, or `apps/desktop`.

### 4. Correctness and care

- **`should fix` (CLOSED) — `eslint.config.mjs` (`no-dangerously-set-inner-html` misses string literals)**  
  Added `Literal` visitor and test case in `ops/lint-rules.test.ts`.
- **`should fix` (CLOSED) — `eslint.config.mjs` (unanchored path check & `TemplateElement.cooked`)**  
  Anchored `/(?:^|\/)apps\/api\/src\//` and checked both `raw` and `cooked`.
- **`should fix` (CLOSED) — `packages/shared/src/dates.ts` (`formatDate` naive timestamp handling)**  
  Added explicit timezone check (`/(?:Z|[+-]\d{2}:\d{2})$/`) on non-`YYYY-MM-DD` inputs so local TZ is never implicitly used.
- **`should fix` (CLOSED) — `packages/shared/src/client.ts` (non-JSON error fallback status mapping)**  
  Mapped `401` → `UNAUTHENTICATED`, `403` → `FORBIDDEN`, `404` → `NOT_FOUND`, `429` → `RATE_LIMITED`, `503` → `SERVICE_LIMIT`, else `INTERNAL`; removed redundant `isErrorCode` check.
- **`should fix` (CLOSED) — `packages/shared/src/tokens.test.ts` (weak colour assertions)**  
  Updated to assert key-to-value equality parsed from `docs/07` §2.1 and added `fonts` check.
- **`should fix` (CLOSED) — `packages/shared/src/schemas/admin.ts` (`branch_id` accepts `'0'`)**  
  Updated regex to `/^[1-9]\d*$/`.

### 5. Readability

Clean, concise, no `any`, no debug output, no dead code.

---

## Document discrepancies found (for `architect` / `doc-change`)

1. `docs/05-api-reference.md:211` (`code_prefix`: "2 to 4 capital letters") vs `docs/03-data-model.md:149` and `docs/13-testing-and-qa.md:32` (`PM2`).
2. `docs/13-testing-and-qa.md:36-40` seed emails (`owner@test`, etc.) lack a dot/TLD.
3. `docs/05-api-reference.md:395` (`EP-STF-01` phrasing contradicts/duplicates `SA ST`).
4. `docs/02-architecture.md:136-137` vs `docs/13-testing-and-qa.md:78` (`T-ISO-06`) & `docs/14-build-plan.md:38` (`P0-T02`) (`env.ts` exception).
