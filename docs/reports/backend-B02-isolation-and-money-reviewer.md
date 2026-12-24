# Phase 1 (Stage B02) · Isolation & Money Reviewer Report

**Reviewer:** `isolation-and-money-reviewer`
**Scope:** Phase 1 (Stage B02) — branch separation, role & permission enforcement (`EP-AUTH-01`..`06`, `EP-ADM-01`..`06`, `EP-ADM-08`), web route/shell guards, secrets & logs, and `docs/12` §12 checklist (13 items).
**Verdict:** `0 must fix` · `1 should fix` (closed) · `1 staging R2 note` (tracked in `docs/reports/backend-B02.md`).

---

## Findings

### Should fix

1. **`should fix` (closed) · `getBottomNavItems` omitted explicit `super_admin` check in `area === 'admin'` (`apps/web/src/components/shell/nav-config.ts:221-228`)**
   - **What went wrong:** `getBottomNavItems` returned admin bottom-nav items for `area === 'admin'` without checking `role === 'super_admin'` (even though `AdminShellLayout` wrapped the tree in `RequireRole allowed={['super_admin']}`).
   - **Fix applied:** Added `if (role !== 'super_admin') return [];` in `apps/web/src/components/shell/nav-config.ts` and a regression assertion in `apps/web/src/components/shell/shell-and-login.test.tsx`.

---

## Staging caveat (tracked in `docs/reports/backend-B02.md`)

- **Staging R2 bindings omitted until B03 (`apps/api/wrangler.jsonc`):** `env.staging` temporarily omits `r2_buckets` (`FILES_PULIKKAL`, `FILES_BRANCH2`). `branchMiddleware` (`apps/api/src/middleware/branch.ts:100-104`) and `hasWorkerBindings` (`branch.ts:31-33`) require both D1 and R2 bindings, so branch-scoped endpoints (Phases 2–6) and `EP-ADM-02` on staging require restoring R2 before B03. Phase 1 staging endpoints (`EP-AUTH-*`, `EP-ADM-01`, `EP-ADM-03`..`06`, `EP-ADM-08`) are unaffected.

---

## Checked and found sound

- **Branch separation:** `apps/api/src/middleware/branch.ts` is the sole file reading `DB_BRANCH_*` or `FILES_*` bindings (`eslint.config.mjs` enforces `T-ISO-06`). `X-Branch` is honoured only for `super_admin`; mismatch by branch users logs `branch.forbidden_attempt` in central `admin_audit_log` and throws `403 BRANCH_FORBIDDEN`.
- **Roles & permissions:** `packages/shared/src/permissions.ts` and `assertAllRoutesHaveEndpointId` in `apps/api/src/middleware/role.ts` enforce endpoint roles at startup; `vehicle_incharge` reaches only `EP-AUTH-03`, `EP-AUTH-04`, and future `EP-VEH-01..03` (`D-109`). Local `/api/test/*` routes return `404 NOT_FOUND` unless `ENV === 'local'`.
- **Session revocation & last Super Admin:** `EP-ADM-06` revokes all user sessions in the same `db.batch()` when `active`, `role`, or `branch_id` changes (`T-AUTH-06`), and prevents deactivating or demoting the last active Super Admin (`409 LAST_SUPER_ADMIN`).
- **Web guards:** `router.tsx`, `guards.tsx`, `nav-config.ts`, `AppShell.tsx`, and `branch-home.page.tsx` name allowed roles explicitly (`D-109`); `login.page.tsx` restricts desktop hand-off redirects to `http://127.0.0.1:<1024..65535>/`.
- **Secrets & bundles:** `.gitignore` excludes `.env*`, `.dev.vars`, `*.pem`, `*.key`, `client_secret_*.json`; `apps/web/dist` passes `ops/check-web-build.mjs` (`T-MOCK-03`, `T-OPS-10`).

---

## `docs/12` §12 Checklist (All 13 Items)

1. `middleware/branch.ts` sole reader of branch bindings: **Yes** (verified in code + `pulikkal/no-direct-branch-binding`).
2. `T-ISO` and `T-ROLE` for every branch endpoint: **N/A for Phases 2–6**; covered for all Phase 1 routes (`EP-AUTH-01..06`, `EP-ADM-01..06`, `EP-ADM-08`, `/api/test/branch-ping`).
3. Instructor money/note restrictions: **N/A — Phase 2/3 endpoints not yet built** (`EP-AUTH-04` and `EP-ADM-*` verified for Phase 1).
4. Immutable ledgers & linked transaction guards: **N/A — Phases 2–6 endpoints not yet built** (triggers already in `branch/0002_triggers.sql`).
5. `students.paid_paise` / `completed_classes` owned by triggers only: **Yes / N/A** (no Phase 1 code writes them; triggers own them).
6. WhatsApp never blocks work: **N/A — Phase 4/5 not yet built**.
7. Single delivery / cancelled withdrawal checks: **N/A — Phase 4 not yet built**.
8. Concurrent pull caps/hours/pause: **N/A — Phase 4 not yet built**.
9. Secrets in client bundle / repository: **None** (`wrangler.jsonc`, `apps/web/.env`, `.gitignore`, `apps/web/dist`).
10. Ledger sum & multi-branch totals parity: **N/A — Phases 3 & 6 not yet built**.
11. Instructor collection / extra class / add-student switch limits: **N/A — Phase 3 not yet built**.
12. `vehicle_incharge` 5-endpoint limit & explicit role checks (`D-109`): **Sound for Phase 1 API + Web** (`EP-VEH-*` Phase 6 & Android Phase 7 N/A).
13. Vehicle log / paperwork job money single-counting: **N/A — Phase 6 not yet built**.
