# Stage B02 (Phase 1 Gate) · responsive-checker report

Date: `2026-12-24` · Role: `responsive-checker` · Scope: Phase 1 screens on real local API (`wrangler dev` + D1) vs staging.

> **Verification basis:** `pnpm e2e` ran `e2e/real/responsive-phase-1.spec.ts` and `e2e/real/phase-1.spec.ts` against local `wrangler dev` + D1 (12 real-API Playwright tests passed after the responsive fixes), saving screenshots under `docs/reports/screens/real-B02-*.png`. This report is based on direct inspection of `e2e/real/responsive-phase-1.spec.ts`, `e2e/real/phase-1.spec.ts`, `e2e/support.ts`, the updated Phase 1 screen/shell source files, and the `real-B02-*.png` screenshots (including re-inspection of the 9 regenerated screenshots after fixes). Staging authenticated screens were **not** verified live (see §4).

---

## 1. Findings

### 1.1 Open findings

| Screen | Role | Width | Problem | Severity | Screenshot / Source |
|---|---|---|---|---|---|
| `SCR-ADMIN-BRANCHES` | `super_admin` | 360 px, 768 px | The single-line inline `<input>` clips the trailing characters of `"Pulikkal Motor Driving School, Branch 2"` (`"Pulikkal Motor Driving School, Brar"`). Fits in full at 1280 px and 1920 px; text remains editable/scrollable inside the field. | `should fix` | `docs/reports/screens/real-B02-SCR-ADMIN-BRANCHES-360.png`, `real-B02-SCR-ADMIN-BRANCHES-768.png` · `apps/web/src/features/admin/pages/admin-branches.page.tsx#L56-L70` |

### 1.2 Closed findings (resolved and re-verified after fixes)

| Screen | Role | Width | Previous problem | Fix & re-verification |
|---|---|---|---|---|
| `SCR-LOGIN` (admin, branch, desktop) | public | 768 px | Google Sign-in button container (`md:w-[320px]`) overflowed the right border of the card by ~40 px (`must fix`). | **Resolved:** Changed container to `mx-auto flex min-h-[44px] w-full max-w-[320px] items-center justify-center overflow-hidden` (`apps/web/src/features/auth/pages/login.page.tsx#L525-L528`). Verified inside card borders in `real-B02-SCR-LOGIN-{admin,branch,desktop}-768.png`. |
| `SCR-ADMIN-USERS` | `super_admin` | 768 px, 1280 px | 8-column table overflowed `DataTable` horizontally, clipping `Last sign-in`, `Active`, and `Edit` off-screen at 768 px and clipping `Edit` in half at 1280 px (`must fix`). | **Resolved:** Added `hideBelow` (`lg` on `branch_id`, `xl` on `last_login_at`, `2xl` on `staff_id`) and tighter email `max-w` (`apps/web/src/features/admin/pages/admin-users.page.tsx#L135,L151,L162,L175`). Verified all visible columns, `Active` switch, and `Edit` button fit cleanly in `real-B02-SCR-ADMIN-USERS-{768,1280}.png`. |
| `SCR-ADMIN-BRANCHES` | `super_admin` | 768 px | 8-column table overflowed `DataTable` horizontally, clipping `WhatsApp number`, `Active` switch, and `Open` button off the right edge (`must fix`). | **Resolved:** Added `hideBelow: 'xl'` on `code_prefix` and `hideBelow: '2xl'` on `db_binding` and `r2_binding` (`apps/web/src/features/admin/pages/admin-branches.page.tsx#L245,L252,L263`). Verified `WhatsApp number`, `Active`, and `Open` fit cleanly in `real-B02-SCR-ADMIN-BRANCHES-768.png`. |
| `SCR-ADMIN-BRANCHES` | `super_admin` | 768 px, 1280 px, 1920 px | `FILES_PULIKKAL` wrapped mid-word (`FILES_PULIKKA / L`) and `"Pulikkal Motor Driving School, Branch 2"` clipped at 1280 px (`should fix`). | **Resolved at 1280 & 1920 px:** Binding cells use `whitespace-nowrap` + `hideBelow: '2xl'`, and `BranchNameInput` uses `md:min-w-[200px]` (`admin-branches.page.tsx#L68,L254,L265`). Verified clean single-line rendering in `real-B02-SCR-ADMIN-BRANCHES-{1280,1920}.png`. |
| `SCR-ADMIN-BRANCHES`, `SCR-ADMIN-USERS` | `super_admin` | 360 px | `Active` `Switch` had only an `sr-only` label on phone cards (`should fix`). | **Resolved:** Added `<span className="text-[12px] font-medium text-text-secondary md:sr-only">Active</span>` (`admin-branches.page.tsx#L291-L296`, `admin-users.page.tsx#L188-L193`). Verified visible `"Active"` label on cards in `real-B02-SCR-ADMIN-{BRANCHES,USERS}-360.png`. |

---

## 2. Passed Checks (Real Local API)

Automated checks in `e2e/real/responsive-phase-1.spec.ts` (`T-UI-01` sideways scroll, `T-UI-02` frame layout, `T-UI-03` 44×44 px phone touch targets, `T-UI-16` initial-render axe scan) plus direct visual inspection of the screenshots below passed with **0 `must fix` findings**:

- **`SCR-LOGIN` (admin, branch, desktop) @ 360, 768 px & `SCR-LOGIN` (admin) @ 1280, 1920 px:** Clean responsive 40svh / 55-45 split, circular logo, Google button inside card, local sign-in panel, and wrapped helper text (`real-B02-SCR-LOGIN-{admin,branch,desktop}-{360,768}.png`, `admin-{1280,1920}.png`).
- **`SCR-ADMIN-BRANCHES` @ 360, 768, 1280, 1920 px:** Cards at 360 px with visible `Active` label; all active controls (`WhatsApp number`, `Active`, `Open`) visible without horizontal table overflow at 768, 1280, and 1920 px (`real-B02-SCR-ADMIN-BRANCHES-{360,768,1280,1920}.png`).
- **`SCR-ADMIN-USERS` @ 360, 768, 1280, 1920 px:** Cards at 360 px with visible `Active` label; all visible columns, `Active` switch, and `Edit` button fit cleanly at 768, 1280, and 1920 px (`real-B02-SCR-ADMIN-USERS-{360,768,1280,1920}.png`).
- **`SCR-ADMIN-AUDIT` @ 360, 768, 1280, 1920 px:** Date/action filter bar stacks on 360 px and aligns in one row from 768 px; cards on 360 px and 4-column table from 768 px fit cleanly (`real-B02-SCR-ADMIN-AUDIT-{360,768,1280,1920}.png`).
- **`SCR-NOT-FOUND` (`public` @ 360, 768, 1280 px; `in-app` as `staff.a@test` @ 360, 768, 1280, 1920 px):** Centered card, readable message, primary CTA (`Go to sign-in` / `Go to home`), and correct `SCR-SHELL` layout mode at each breakpoint (`real-B02-SCR-NOT-FOUND-public-{360,768,1280}.png`, `real-B02-SCR-NOT-FOUND-in-app-{360,768,1280,1920}.png`).
- **`DEV-COMPONENTS` (@ 360, 1280 px) & `DEV-MOTION` (@ 360 px):** Clean rendering, no sideways scroll (`real-B02-DEV-COMPONENTS-{360,1280}.png`, `real-B02-DEV-MOTION-360.png`).

---

## 3. Coverage Table (Real Local API vs Staging)

| Screen | Role | 360 px | 768 px | 1280 px | 1920 px | Staging status |
|---|---|---|---|---|---|---|
| `SCR-LOGIN` (admin) | public | Pass (visual + script) | Pass (visual + script) | Pass (visual + script) | Pass (visual + script) | Public `/admin/login` GSI button verified earlier via browser subagent (fix for 768 px verified on local real API) |
| `SCR-LOGIN` (branch) | public | Pass (visual + script) | Pass (visual + script) | Script pass (PNG not opened) | Script pass (PNG not opened) | Public `/b/branch2/login` GSI button verified earlier via browser subagent |
| `SCR-LOGIN` (desktop) | public | Pass (visual + script) | Pass (visual + script) | Script pass (PNG not opened) | Script pass (PNG not opened) | Not checked on staging |
| `SCR-NOT-FOUND` (public) | public | Pass (visual + script) | Pass (visual + script) | Pass (visual + script) | Script pass (PNG not opened) | Not checked on staging |
| `SCR-NOT-FOUND` (in-app) | `staff` (`staff.a@test`) | Pass (visual + script) | Pass (visual + script) | Pass (visual + script) | Pass (visual + script) | Not checked on staging (requires Google OAuth) |
| `SCR-ADMIN-BRANCHES` | `super_admin` (`owner@test`) | Pass (`should fix` minor input clip) | Pass (`should fix` minor input clip) | Pass (visual + script) | Pass (visual + script) | Not checked on staging (requires Google OAuth) |
| `SCR-ADMIN-USERS` | `super_admin` (`owner@test`) | Pass (visual + script) | Pass (visual + script) | Pass (visual + script) | Pass (visual + script) | Not checked on staging (requires Google OAuth) |
| `SCR-ADMIN-AUDIT` | `super_admin` (`owner@test`) | Pass (visual + script) | Pass (visual + script) | Pass (visual + script) | Pass (visual + script) | Not checked on staging (requires Google OAuth) |
| `DEV-COMPONENTS` | public (local/dev only) | Pass (visual + script) | Script pass (PNG not opened) | Pass (visual + script) | Script pass (PNG not opened) | N/A (dev-only) |
| `DEV-MOTION` | public (local/dev only) | Pass (visual + script) | Script pass (PNG not opened) | Script pass (PNG not opened) | Script pass (PNG not opened) | N/A (dev-only) |

---

## 4. Not Checked / Limitations

1. **Authenticated staging screens:** Not verified live on staging because `/api/test/session` is disabled outside `ENV=local` (`T-AUTH-14`) and staging requires owner Google OAuth.
2. **Open overlays & interactive states on real API:** `e2e/real/responsive-phase-1.spec.ts` checks initial page load only. The following were not visually inspected or axe-scanned while open on real API:
   - `Add branch` dialog & `ConfirmDialog` (`SCR-ADMIN-BRANCHES`)
   - `UserDialog` (`Add user` / `Edit` with `SegmentedControl` on tablet/desktop vs `Select` on phone) & `ConfirmDialog` (`SCR-ADMIN-USERS`)
   - Expanded `AuditTable` `DiffPanel` (`SCR-ADMIN-AUDIT`), plus empty/error states (`T-UI-13`)
   - `Sidebar` mobile/tablet drawer, `BranchSwitcher` dropdown, `ProfileMenu` (`SCR-SHELL` across `super_admin`, `staff`, `instructor`, `vehicle_incharge`)
3. **Unchecked `T-UI` criteria on real API:** `T-UI-04` (40-char names / long content), `T-UI-06` (360 × 420 on-screen keyboard open), `T-UI-07` (interactive bottom-scroll above `BottomNav`), `T-UI-09` (full keyboard Tab order, focus trap, Esc return), `T-UI-12` (reduced motion switch), `T-UI-14` (200% zoom at 1280 px), `T-UI-15` (120-char line length at 1920 px), and 4G speed check.
