# Frontend Stage F13 — The owner's area

```text
Stage:            F13
Result:           done
Tasks:            P1-T17 [m] 2026-12-21 · P6-T12 [m] 2026-12-21
Built:            All remaining owner screens so all 34 web screens of docs/09 exist. SCR-ADMIN-BRANCHES (/admin/branches): inline name rename, slug/prefix/bindings, WhatsApp number assignment, Active switch with confirm, Open (clears query cache), Add branch dialog with EXISTS and UNKNOWN_BINDING handling. SCR-ADMIN-USERS (/admin/users): URL-synced branch/role/status filters, Gmail truncation with title, Active switch with LAST_SUPER_ADMIN handling, UserDialog (Branch hidden for Owner, Staff record only for Instructor calling EP-STF-01 with chosen branch in X-Branch). SCR-ADMIN-AUDIT (/admin/audit) and SCR-AUDIT (/b/:slug/audit): shared AuditTable with expandable before/after diff panel, URL-synced date/action/search filters, LoadMore, owner-only guards. SCR-ADMIN-OVERVIEW (/admin): combined figures read straight from EP-ADM-07, side-by-side branch cards with Collection gauge and alerts, RECONCILE_MISMATCH red banner, WhatsApp numbers usage bars with visible This hour/Today labels, Cancelled payments this month with short branch links, Pause all switch, Open branch clears cache; unused home-placeholder.page.tsx removed.
Commands:         pnpm typecheck → clean · pnpm lint → clean · pnpm test (by package; web with --maxWorkers=4) → shared 27 files 93 passed, mock-api 14 files 45 passed, web 52 files 182 passed, ops 1 file 4 passed (94 files, 324 passed, 0 failed) · pnpm e2e:mock → 360 passed, 0 failed · pnpm --filter @pulikkal/web build → index 235.98 kB gzip + login.page 3.50 kB gzip = 239.48 kB first load (budget 250 kB) · T-MOCK-03 → 0 matches
Seen in browser:  Playwright scripted check at 360, 768, 1024, 1280, 1920 px for SCR-ADMIN-BRANCHES (owner), SCR-ADMIN-USERS (owner), SCR-ADMIN-AUDIT (owner), SCR-AUDIT (owner), SCR-ADMIN-OVERVIEW (owner), plus all prior screens (360 checks). PNGs inspected: SCR-ADMIN-BRANCHES-owner-{768,1024,1280}, SCR-ADMIN-USERS-owner-1280, SCR-ADMIN-AUDIT-owner-1280, SCR-AUDIT-owner-1280, SCR-ADMIN-OVERVIEW-owner-{360,1280}.
Checker findings: must fix 0 open (closed during F13: added relative positioning to Switch.tsx and DataTable.tsx scroll container so .sr-only switch labels stay clipped inside overflow-x-auto at 768/1024 px; added visible This hour/Today labels with variant="usage" and short branch names on SCR-ADMIN-OVERVIEW voids buttons at 360 px) · should fix 2 open (minor polish for F14: narrow Month select text truncation on overview; React Router HydrateFallback warning in jsdom tests)
Decisions:        none.
Not verified:     Multi-tab session revocation when switching off an active user on the real API (mock is single-tab); real nightly reconcile job generating RECONCILE_MISMATCH.
Needs from owner: nothing for F13.
Look at:          http://localhost:5173/admin · /admin/branches · /admin/users · /admin/audit · /b/pulikkal/audit (after `pnpm dev:mock`)
```

## responsive-checker
`pnpm e2e:mock`: **360 passed, 0 failed** across `360`, `768`, `1024`, `1280`, and `1920` px (T-UI-01 no sideways scroll, T-UI-02 layout, T-UI-03 44 px touch targets on phones, T-UI-16 axe).
- Closed `must fix`: `Switch.tsx` and `DataTable.tsx` now set `relative` so `.sr-only` switch labels never escape `overflow-x-auto` (fixed T-UI-01 overflow on `SCR-ADMIN-BRANCHES` at 768 px and 1024 px).
- Polished `SCR-ADMIN-OVERVIEW` after inspecting PNGs: added visible `This hour X of Y` / `Today X of Y` labels with `variant="usage"` on WhatsApp usage bars and used `getBranchShortName` on the Cancelled payments buttons so they fit cleanly inside the card at 360 px. Re-verified `SCR-ADMIN-OVERVIEW` **5/5** passed.

## isolation-and-money-reviewer
- `git grep -n "branch:" -- apps/web/src/features/admin`:
  - Production code: **1 match only** — `apps/web/src/features/admin/components/user.dialog.tsx:82` (`api.epStf01({ instructors: '1' }, { branch: selectedBranchSlug })`), which targets strictly the branch selected inside the dialog.
  - Test fixture only: `apps/web/src/features/admin/pages/admin-overview.page.test.tsx:16,49` (mock `EP-ADM-07` response data).
- `git grep -nE "queryClient\.clear\(\)" -- apps/web/src`: confirmed present in `BranchSwitcher.tsx`, `admin-branches.page.tsx` (`Open`), `admin-overview.page.tsx` (`Open branch`), `auth/api.ts` (sign-out), `guards.tsx`, `router.tsx`, `Sidebar.tsx`, `login.page.tsx`, and `mock-controls.page.tsx`.
- `git grep -nE "db_binding|r2_binding" -- apps/web/src/features`: **only** inside `apps/web/src/features/admin/pages/admin-branches.page.tsx`.
- `SCR-ADMIN-OVERVIEW` reads `data.combined` directly from `EP-ADM-07` and never sums branch totals in the browser (verified with deliberately distinct combined figures in `admin-overview.page.test.tsx`).

## code-reviewer
- All 34 screens of `docs/09` §5 now exist; unused `home-placeholder.page.tsx` deleted.
- Screen coverage check against `docs/09` §5: `e2e/screens.ts` covers **33 of 34** screen IDs. Missing: **`SCR-ERROR`** (error boundary, daily limit view, and offline strip have no static URL; covered in `shell-and-login.test.tsx`).
- Build size: `index-v0BCrFqj.js` (772.10 kB / **235.98 kB gzip**) + `login.page-D-JsQ_kJ.js` (9.41 kB / **3.50 kB gzip**) = **239.48 kB gzip** (≤ 250 kB budget). `T-MOCK-03`: **0 matches**.
- Required tests present and passing:
  1. Staff-record field only for an instructor: `apps/web/src/features/admin/pages/admin-users.page.test.tsx` → `hides Branch for Owner, shows Staff record only for Instructor, and sends X-Branch for chosen branch`
  2. Branch hidden for Owner: `apps/web/src/features/admin/pages/admin-users.page.test.tsx` → `hides Branch for Owner, shows Staff record only for Instructor, and sends X-Branch for chosen branch`
  3. Audit row opens to its old and new values: `apps/web/src/features/admin/pages/admin-audit.page.test.tsx` → `expands a central audit row to show old and new values and updates URL on filter change` and `apps/web/src/features/audit/pages/audit.page.test.tsx` → `expands a row to show old and new values, writes filters to URL, and redirects staff away`
  4. Staff typing an `/admin` address come back to `/b/pulikkal`: `apps/web/src/features/admin/pages/admin-users.page.test.tsx` → `redirects staff typing /admin/users back to /b/pulikkal` and `apps/web/src/features/admin/pages/admin-wa.page.test.tsx` → `redirects staff from /admin/whatsapp back to their branch`
