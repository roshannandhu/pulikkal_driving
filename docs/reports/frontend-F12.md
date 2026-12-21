# Frontend Stage F12 — Money, staff, the full dashboard and reports

```text
Stage:            F12
Result:           done
Tasks:            P6-T01 [x] 2026-12-21 · P6-T09 [m] 2026-12-21 · P6-T10 [m] 2026-12-21 · P6-T11 [m] 2026-12-21 · P6-T13 [m] 2026-12-21
Built:            Schemas, client methods and mock routes for transactions and categories (EP-TXN-01 to 08), salary (EP-STF-05 to 08), alerts (EP-DASH-03), owner overview (EP-ADM-07), branch audit (EP-AUD-01) and all eleven reports (EP-REP-01). Screens: SCR-MONEY (Expenses, Petrol and Other income tabs, API totals, category drawer), SCR-TXN-FORM (Petrol-only fields, vehicle lookup, ODOMETER_LOWER confirm), SCR-STAFF (monthly payable/paid/pending/bonus totals, Pay salary dialog pre-filling pending amount for Salary and clearing for Advance), SCR-STAFF-DETAIL (yearly ledger with inline payable override and expandable payments with cancel reason), SCR-DASH in full (four month figures matching API, Collection gauge, lazy Recharts 6-month trend and expense breakdown charts, salary pending, tests soon with Remind, recent activity), Alerts bell + AlertsDrawer (counting only warning and danger, hidden from instructors) and Add expense shortcut in CommandMenu, SCR-REPORTS (11-card grid, IST date range presets, kind-specific filters, scroll table with bold API totals row, client-side UTF-8 BOM CSV export with 2-decimal rupees, browser Print view using existing print.css).
Commands:         pnpm typecheck → clean · pnpm lint → clean · pnpm test (by package; web with --maxWorkers=4) → shared 27 files 93 passed, mock-api 14 files 45 passed, web 47 files 172 passed, ops 1 file 4 passed (89 files, 314 passed, 0 failed) · pnpm e2e:mock → 335 passed, 0 failed · pnpm --filter @pulikkal/web build → index 236.41 kB gzip + login.page 3.49 kB gzip = 239.90 kB first load (budget 250 kB) · T-MOCK-03 → 0 matches
Seen in browser:  Playwright scripted check at 360, 768, 1024, 1280, 1920 px for SCR-MONEY (owner, staff, empty), SCR-TXN-FORM (new), SCR-STAFF (owner, staff, empty), SCR-STAFF-DETAIL (owner), SCR-DASH (owner, staff, empty), SCR-SHELL (owner, staff, instructor), SCR-REPORTS (grid-owner, grid-staff, collections, income-statement), plus all prior screens (335 checks). PNGs inspected: SCR-MONEY-owner-1280, SCR-MONEY-staff-360, SCR-TXN-FORM-new-360, SCR-STAFF-owner-1280, SCR-STAFF-DETAIL-owner-1280, SCR-DASH-staff-1280, SCR-DASH-staff-360, SCR-REPORTS-grid-staff-1280, SCR-REPORTS-collections-360, SCR-REPORTS-income-statement-1280.
Checker findings: must fix 0 open (closed during F12: axe label-content-name-mismatch on TopBar Alerts bell button; StaffDetailPage View link 44 px touch target at 360 px) · should fix 3 open (minor polish for F14: narrow Month select text truncation "De..."/"20..." on SCR-MONEY and SCR-DASH, "Other inco..." label and "-" wrapping above ₹2,300 on SCR-DASH 360 px Net card, Net delta green tone wording when Net goes negative; React Router HydrateFallback warning in jsdom tests)
Decisions:        none.
Not verified:     Printed A4 landscape page on physical/virtual printer; opening exported CSV in a spreadsheet program (Excel/LibreOffice); real backend persistence and nightly reconcile job (mock only).
Needs from owner: nothing for F12.
Look at:          http://localhost:5173/b/pulikkal · /b/pulikkal/money · /b/pulikkal/staff · /b/pulikkal/reports (after `pnpm dev:mock`)
```

## responsive-checker
`pnpm e2e:mock`: **335 passed, 0 failed** across `360`, `768`, `1024`, `1280`, and `1920` px (T-UI-01 no sideways scroll, T-UI-02 layout, T-UI-03 44 px touch targets on phones, T-UI-16 axe).
- Visual inspection of PNGs confirmed exact matching figures (`₹33,000` fee income, `₹2,500` other income, `₹37,800` expenses, `-₹2,300` net) across `SCR-DASH`, `SCR-MONEY`, and `SCR-REPORTS-income-statement`.
- On 360 px, `SCR-REPORTS` `collections` keeps its table columns inside a horizontal scroll box with stacked date fields above it; `SCR-MONEY` renders clean stacked expense cards.
- Closed `must fix`: `TopBar.tsx` Alerts bell changed from `aria-label="Alerts (2)"` to `<span className="sr-only">Alerts</span>` to resolve axe `label-content-name-mismatch` on `SCR-SHELL staff` across all 5 widths.
- Noted `should fix` items for F14: narrow Month select truncation (`De...` / `20...`), `-` sign wrapping above `₹2,300` on the 360 px Net stat card, and `Other inco...` label truncation on 360 px.

## isolation-and-money-reviewer
- Instructor blocked from every F12 screen (`/b/pulikkal/reports`, `/b/pulikkal/reports/collections`, `/b/pulikkal/money`, `/b/pulikkal/staff`, `/b/pulikkal/staff/1` all redirect to `/b/pulikkal/my-students`).
- Alerts bell and `AlertsDrawer` are not rendered for instructors or in the `/admin` owner area.
- `git grep -nE "reduce\(|\.sum\(" -- apps/web/src/features/dashboard apps/web/src/features/money apps/web/src/features/staff apps/web/src/features/reports` → **0 matches**. No screen adds up totals client-side.
- CSV export uses pure integer paise-to-rupees conversion (`paiseToCsvRupees`) with no floating-point arithmetic and sends zero network requests.

## code-reviewer
- `packages/mock-api/src/mock-api.test.ts`: `NOT_YET_IMPLEMENTED` is now an **empty** `Set<string>()`; **T-MOCK-02 passes with 0 pending endpoints**.
- Production build lazy chunks verified outside `index-Bv7qOawn.js` (773.62 kB / **236.41 kB gzip**; + `login.page-DsYJjKC8.js` 9.37 kB / **3.49 kB gzip** = **239.90 kB gzip**, budget 250 kB):
  - Recharts → `DashboardCharts-C_4cXtPu.js` (436.71 kB / **126.47 kB gzip**)
  - `qrcode` → `browser-oRsynmyb.js` (25.78 kB / **10.13 kB gzip**)
  - `read-excel-file` → `browser-BP_uzHcj.js` (67.66 kB / **20.31 kB gzip**)
- `git grep -niE "jspdf|pdfmake|xlsx|exceljs|chart\.js|d3|dayjs|moment|date-fns" -- apps/web/package.json` → **0 matches**.
- `git grep -niE "\bexam\b" -- apps/web/src` → **0 matches**.
- `T-MOCK-03` (`__PULIKKAL_MOCK_API__` / `/api/test/session` in `apps/web/dist`) → **0 matches**.
- Required tests present and passing:
  1. Petrol fields only for Petrol: `apps/web/src/features/money/components/txn-form.dialog.test.tsx` → `omits Salary category, shows petrol fields only for Petrol, and normalizes vehicle number`
  2. Pay dialog pre-filled amount: `apps/web/src/features/staff/pages/staff.page.test.tsx` → `shows API totals strip, pre-fills Salary amount with pending, clears for Advance, and confirms SALARY_EXCEEDS_PAYABLE`
  3. CSV text: `apps/web/src/lib/csv-export.test.ts` → `starts with a UTF-8 BOM, formats money as 2-decimal rupees with no symbol, and keeps YYYY-MM-DD dates`
  4. Dashboard figures equal API answer: `apps/web/src/features/dashboard/pages/dash.page.test.tsx` → `renders the four month figures matching the API, gauge, charts, salary pending, and writes month changes to URL`
  5. No animation replays on refetch: `apps/web/src/features/dashboard/pages/dash.page.test.tsx` → `renders the four month figures matching the API, gauge, charts, salary pending, and writes month changes to URL` (asserts Gauge DOM element identity across `refetchQueries`) and `apps/web/src/components/motion/motion.test.tsx` → `DashboardProbe` / `useDashboardAnimationKey`
  6. Instructor reaches none of these screens: `apps/web/src/features/reports/pages/reports.page.test.tsx` → `redirects an instructor away from %s to my-students` (`/b/pulikkal/reports`, `/b/pulikkal/reports/collections`, `/b/pulikkal/money`, `/b/pulikkal/staff`, `/b/pulikkal/staff/1`) and `apps/web/src/components/shell/AlertsDrawer.test.tsx` → `hides the alerts bell from instructors`
