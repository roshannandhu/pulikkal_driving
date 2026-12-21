# Frontend Stage F07 — Login, app frame and navigation

```text
Stage:            F07
Result:           done
Tasks:            P1-T05 [m] 2026-12-21 (page only) · P1-T16 [m] 2026-12-21 · P1-T19 [m] 2026-12-21
Built:            SCR-LOGIN (/admin/login, /b/:slug/login, /desktop-login, desktop .exe hand-off + paste-code UI, dev/mock local sign-in panel), SCR-SHELL (CMP-Sidebar fixed/drawer, CMP-TopBar, CMP-BottomNav with sliding bar & keyboard hide, CMP-BranchSwitcher, ProfileMenu with Reduce animations and dev-only Developer pages link, OfflineBanner), guards (RequireSession, BranchGate, RequireRole) in exact docs/09 §3 order, SCR-NOT-FOUND, SCR-ERROR (RouteErrorBoundary, ServiceLimitScreen, OfflineBanner), temporary home placeholders for /admin and /b/:slug, /dev/mock controls page with dev-only MockBadge, foundations (lib/api.ts, branch-url.ts, storage.ts, desktop.ts, app-status.tsx, query-keys.ts, idempotency.ts, error-handler.ts, features/auth/api.ts & labels.ts), shared screen test helper (test-utils.tsx), LazyMotion + motion/react-m code splitting (F07-S05), and 44 px phone touch-target fixes (F07-S04).
Commands:         pnpm lint → clean · pnpm typecheck → clean · pnpm test → 17 files, 103 passed, 0 failed · pnpm e2e:mock → 60 passed, 0 failed (360, 768, 1024, 1280, 1920 px) · pnpm --filter @pulikkal/web build → index-Cy68f9a2.js 222.95 kB gzip + login.page-D0HPXp8i.js 4.92 kB gzip = 227.87 kB first load (budget 250 kB); lazy features-BoJUQZRr.js 28.25 kB gzip; index-CMXOrvt1.css 11.79 kB gzip · T-MOCK-03 → 0 matches
Seen in browser:  Playwright scripted screen check (60/60 passed across 360×740, 768×1024, 1024×700, 1280×800, 1920×1080) + visually inspected updated PNGs: SCR-LOGIN-branch-1280.png, SCR-SHELL-staff-360.png, SCR-SHELL-owner-1280.png, DEV-MOCK-controls-1280.png (plus earlier SCR-SHELL-instructor-1280.png)
Checker findings: must fix 0 open (closed 6 from initial e2e screen check in F07-S02..S04 + 2 visual card-padding/avatar-ring fixes in F07-S07 + 1 T-MOCK-03 skip-list cleanup in lib/api.ts) · should fix 1 (open: React Router 7 HydrateFallback stderr warning in jsdom test run, non-blocking)
Decisions:        D-069 (small-step workflow) · D-070 (scripted Playwright screen check) · D-071 (Select placeholder text-text-muted & scroll DataTable region keyboard access) · D-072 (@hookform/resolvers approved)
Not verified:     Real Google Identity Services button loading (mock mode suppresses Google script); real Tauri .exe hand-off IPC (window.__TAURI__); interactive live clicking of Offline/SERVICE_LIMIT/branch-switch in an interactive browser agent (covered by unit tests in shell-and-login.test.tsx; browser subagent hit 429 quota twice earlier)
Needs from owner: nothing (optional visual review of the checklist under "Nobody has looked yet")
Look at:          http://localhost:5173/b/pulikkal/login (after `pnpm dev:mock`)
```

## responsive-checker

Checked via `pnpm e2e:mock` (`e2e/responsive.spec.ts` driving installed Chrome across **360×740, 768×1024, 1024×700, 1280×800, and 1920×1080**) and direct inspection of saved PNGs in `docs/reports/screens/`.

- **Result:** **60 passed, 0 failed** (`T-UI-01` no sideways scroll, `T-UI-02` layout mode per width, `T-UI-03` 44×44 px touch targets on phones, `T-UI-16` axe-core zero serious/critical issues).
- **Fixed during Stage F07:**
  1. `F07-S02` (`b33efa7`): `useMe()` `retryOnMount: false` so signed-out visitors reach `SCR-NOT-FOUND`; `TopBar` avatar accessible name derived from content (`sr-only` `"Profile menu for "`); `HomePlaceholderPage` branch subtitle changed from `text-text-muted` to `text-text-secondary` for WCAG contrast on page background.
  2. `F07-S03` (`88e981a`, `D-071`): `Select.tsx` placeholder changed to `text-text-muted` (3 places); `DataTable.tsx` `variant="scroll"` frame given `tabIndex={0}`, `role="region"`, and `aria-label`.
  3. `F07-S04` (`5a25a87`): Phone touch areas brought to ≥ 44×44 px on `Button.tsx` compact `sm`, `Badge.tsx` chip, `SegmentedControl.tsx` options, `Checkbox.tsx` wrapper, `gallery.page.tsx` link, and `gallery-part2.section.tsx` QR-state chip gap (`gap-2`).
  4. `F07-S07`: Visual inspection of `SCR-LOGIN-branch-1280.png`, `SCR-SHELL-staff-360.png`, `SCR-SHELL-owner-1280.png`, and `DEV-MOCK-controls-1280.png` caught missing card padding caused by raw `<Card title="...">` (HTML tooltip attribute) instead of `<CardHeader><CardTitle>…</CardTitle></CardHeader><CardBody>…</CardBody>` in `login.page.tsx`, `home-placeholder.page.tsx`, and `mock-controls.page.tsx`, plus the black `TopBar` avatar blending into the black top bar. All 4 files were fixed, rebuilt, re-tested (`60/60`), and re-inspected visually: card headers, padding, bottom navigation, lane-striped login hero, `"Mock data"` badge, `BranchSwitcher` pill, and `ring-1 ring-white/25` avatar ring render cleanly.
- **Note:** Search box (`CMP-CommandMenu`, F08) and alerts bell (`CMP-AlertsDrawer`, F12) are intentionally left out per Stage F07 scope.

## isolation-and-money-reviewer

Checked via static scans and `apps/web/src/components/shell/shell-and-login.test.tsx` + `apps/web/src/features/errors/components/RouteErrorBoundary.test.tsx`.

- `git grep -n "X-Branch" -- apps/web/src` → comments only (`lib/branch-url.ts:3`, `shell-and-login.test.tsx:18`). `X-Branch` is set exclusively in `packages/shared/src/client.ts` from `getBranch`, which `lib/api.ts` reads solely from `/b/:slug` pathname (excluded on `/b/:slug/login` and absent on `/admin/*`).
- `git grep -nE "branch(_slug|_id)?\s*:" -- apps/web/src/features` → **0 matches** (no request body or query carries a branch).
- `git grep -nE "_paise\s*[-+*/]|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/web/src` → **0 matches** (no money math in web code).
- `apps/web/src/components/shell/nav-config.ts` → instructor sidebar holds ONLY `Home` (`/b/:slug`) and `My students` (`/b/:slug/my-students`); bottom nav holds ONLY `Home`, `My students`, and `More`. Zero items for payments, dues, money, staff, WhatsApp, reports, or settings.
- `T-MOCK-03` scan of `apps/web/dist/assets/*.js` and `apps/web/dist/index.html` → **0 matches** for `__PULIKKAL_MOCK_API__`, `/api/test/session`, `Local sign-in`, `Mock data`, `Developer pages`, and `Pural`. (Initial scan caught `/api/test/session` in `lib/api.ts`'s `SKIP_UNAUTH_REDIRECT_PREFIXES`; removed immediately.)
- `localStorage` scan → ONLY `lib/storage.ts` (`pm.lastLogin` validated against login-path regex, `pm.lastMethod`), `MotionProvider.tsx` (`pm.reduceMotion`), `test-utils.tsx`, and test files. Zero session tokens in `localStorage`.
- `queryClient.clear()` executes before navigating in `BranchSwitcher`, cache-clearing `Sidebar` links (`Owner view` & owner branch links), `BranchGate` URL slug changes, `useLogout`, and `registerUnauthenticatedRedirect` (`401 UNAUTHENTICATED`).
- Open-redirect protection: `isPathInsideHome()` rejects `//`, `\`, control characters, and cross-branch `?next=` values.
- Desktop hand-off validation: `/desktop-login` validates integer `port` in `1024..65535` and `state.length >= 43`.
- Passing Stage F07 tests covering every required rule:
  - Instructor menu holds only Home and My students: `gives instructor ONLY Home and My students (no money, WA, reports, or settings)`
  - Staff do not see owner-only items: `hides owner-only branch items from staff`
  - No session → area login with `?next=`: `redirects unauthenticated branch route to branch login with ?next= and shows session notice`, `redirects unauthenticated admin route to /admin/login with ?next=`
  - `pulikkal` staff typing `/b/branch2` returns to `/b/pulikkal`: `redirects staff.a@test from /b/branch2 back to /b/pulikkal`
  - Staff owner-only branch redirects: `redirects staff.a@test from /b/pulikkal/whatsapp/settings to /b/pulikkal/whatsapp and /b/pulikkal/audit to /b/pulikkal`
  - Instructor typing `/payments`, `/dues`, `/students` sent to My students: `redirects instructor.a@test from /payments, /dues, and /students to /b/pulikkal/my-students`
  - Owner switching branch clears query cache: `clears query cache when owner@test switches branch via BranchSwitcher`
  - Offline strip and `"Back online."`: `shows OfflineBanner when offline and recovers cleanly`
  - `SERVICE_LIMIT` full-page view: `swaps the whole app to the daily limit screen on SERVICE_LIMIT`
  - `SCR-ERROR` boundary view: `shows the error message with Reload and Go to home, and calls onGoHome` (`RouteErrorBoundary.test.tsx`)
  - Signed-out unknown URL & accessible profile button: `shows SCR-NOT-FOUND with sign-in action to a signed-out visitor at an unknown address`, `gives the profile button its accessible name from its content`

- **Findings:** `0 must fix` open.

## code-reviewer

Checked against `docs/09` §§1–4 & `SCR-LOGIN`, `SCR-SHELL`, `SCR-NOT-FOUND`, `SCR-ERROR`, `docs/07` §§3, 5.6, 9, `docs/08` §§4.5–4.6 & §5, `docs/11` §§5–6, `docs/17` §§2.4 & 3, and `AGENTS.md`.

- `R-CHECK` static searches (all clean):
  - `git grep -n "'/api/" -- apps/web/src/features` → 0 matches
  - `git grep -n "@pulikkal/mock-api" -- apps/web/src` → ONLY `main.tsx`, `dev/mock-controls.page.tsx`, and `test-utils.tsx`
  - `git grep -nE "#[0-9a-fA-F]{6}\b" -- apps/web/src/features apps/web/src/components/shell` → 0 matches
  - `git grep -nE "<motion\.|\bmotion\.(div|span|button|li|ul|svg|path|circle|p|g|section)" -- apps/web/src` → 0 matches (all 24 components migrated to `LazyMotion` + `motion/react-m` in `F07-S05`)
  - `git grep -nE "components/ui'|components/ui/index" -- apps/web/src` → 0 code imports (only test description string)
  - `git grep -nE "\.(skip|only)\(" -- apps packages e2e` → 0 matches
  - `git grep -nE "console\.log|debugger" -- apps/web/src packages` → 0 matches
- **First-load JS bundle (after `F07-S05` `LazyMotion` + `F07-S07` card fixes):**
  - `dist/assets/index-Cy68f9a2.js`: **222.95 kB gzipped** (716.59 kB raw)
  - `dist/assets/login.page-D0HPXp8i.js`: **4.92 kB gzipped** (14.43 kB raw)
  - **First load total: 227.87 kB gzipped** (down from 254.1 kB; **22.13 kB under** the 250 kB budget in `docs/08` §5)
  - `dist/assets/features-BoJUQZRr.js` (lazy-loaded): **28.25 kB gzipped** (85.87 kB raw)
  - `dist/assets/index-CMXOrvt1.css`: **11.79 kB gzipped** (62.85 kB raw)
- **Findings:**
  - `must fix`: none open (visual `<CardHeader>`/`<CardTitle>`/`<CardBody>` misuse in `login.page.tsx`, `home-placeholder.page.tsx`, and `mock-controls.page.tsx` found and closed in `F07-S07`).
  - `should fix` (non-blocking): `shell-and-login.test.tsx` prints React Router 7 stderr warning `No HydrateFallback element provided to render during initial hydration` when testing lazy routes in `createMemoryRouter`.

## Pictures to look at

Saved in `docs/reports/screens/` (60 PNGs total, each at `360`, `768`, `1024`, `1280`, and `1920` px):

- `SCR-LOGIN-admin-{360,768,1024,1280,1920}.png`
- `SCR-LOGIN-branch-{360,768,1024,1280,1920}.png`
- `SCR-LOGIN-desktop-{360,768,1024,1280,1920}.png`
- `SCR-LOGIN-desktop-bad-address-{360,768,1024,1280,1920}.png`
- `SCR-SHELL-owner-{360,768,1024,1280,1920}.png`
- `SCR-SHELL-staff-{360,768,1024,1280,1920}.png`
- `SCR-SHELL-instructor-{360,768,1024,1280,1920}.png`
- `SCR-NOT-FOUND-signed-in-{360,768,1024,1280,1920}.png`
- `SCR-NOT-FOUND-signed-out-{360,768,1024,1280,1920}.png`
- `DEV-MOCK-controls-{360,768,1024,1280,1920}.png`
- `DEV-COMPONENTS-gallery-{360,768,1024,1280,1920}.png`
- `DEV-MOTION-gallery-{360,768,1024,1280,1920}.png`

## Nobody has looked yet

Run `pnpm dev:mock`, then walk through this checklist from `frontend-prompt.md` Part A:

- Open `http://localhost:5173/b/pulikkal/login`. The logo turns into place, the title appears word by word, and dashed lanes move slowly on the black side.
- Choose "Priya (staff, Pulikkal)" in the local sign-in list and sign in. You see the black sidebar with Students, Payments and the rest.
- Sign out, then sign in as "Arun (instructor)". The menu now has only Home and My students.
- Sign in at `/admin/login` as the owner. A branch switcher appears in the top bar.
- Make the window narrow: the sidebar disappears and a bottom bar with four or five buttons appears.
- Optional: open `/dev/mock` to toggle **Offline** (red banner + disabled action buttons → `"Back online."` toast) and arm **Next load → `SERVICE_LIMIT`** to see the daily-limit screen.
