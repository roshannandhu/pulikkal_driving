# Frontend Stage F08 — Students, import and branch settings

```text
Stage:            F08
Result:           done
Tasks:            P2-T01 [x] 2026-12-21 · P2-T06 [x] 2026-12-21 · P2-T09 [m] 2026-12-21 · P2-T10 [m] 2026-12-21 · P2-T11 [m] 2026-12-21 · P2-T12 [m] 2026-12-21 · P2-T13 [m] 2026-12-21
Built:            Shared schemas, CSV parser/header-mapper/exporter, balanceAfter() helper, and typed client methods for students, settings, staff records, search, and files; mock-api data sets (A01–A12 in both branches), file Blob store, and routes for settings, staff, students, and files; web readers (read-excel-file/browser lazy loader, canvas image compressor), CMP-CommandMenu (Ctrl+K/Cmd+K top-bar search), SCR-STUDENTS (URL-backed filters, 3 states, DataTable phone cards, selection bar max 200), SCR-STUDENT-FORM (add/edit dialog, Licence Only/Learning cards, DUPLICATE_PHONE soft confirm, edit reason fields), SCR-STUDENT-PROFILE (Overview, Documents, History tabs, stage update, archive/restore, Do not message switch), SCR-BULK-IMPORT (4-step Stepper, auto-mapping, 200-row validate & 50-row commit chunks with retry/Resume, skipped CSV export), and SCR-SETTINGS (3 cards with per-key EP-SET-02 save, locked saved codes, dirty-leave ConfirmDialog).
Commands:         pnpm lint → clean · pnpm typecheck → clean · pnpm test → 33 files, 148 passed, 0 failed (shared: 15 files, 41 passed · mock-api: 4 files, 13 passed) · pnpm e2e:mock → 105 passed, 0 failed (360, 768, 1024, 1280, 1920 px) · pnpm --filter @pulikkal/web build → index-BFL4xCXN.js 228.27 kB gzip + login.page-C9m11avE.js 3.68 kB gzip = 231.95 kB first load (budget 250 kB); lazy browser-BP_uzHcj.js (read-excel-file/browser) 20.31 kB gzip; lazy features-Begl1sig.js 28.27 kB gzip · T-MOCK-03 → 0 matches
Seen in browser:  Playwright scripted screen check (105/105 passed across 360×740, 768×1024, 1024×700, 1280×800, 1920×1080) + visually inspected PNGs: SCR-STUDENTS-staff-360.png, SCR-STUDENTS-staff-1280.png, SCR-STUDENT-FORM-new-1280.png, SCR-STUDENT-PROFILE-staff-1280.png, SCR-BULK-IMPORT-staff-1280.png, SCR-SETTINGS-staff-360.png, SCR-SETTINGS-staff-768.png, SCR-SETTINGS-staff-1280.png
Checker findings: must fix 0 open (closed 3 layout/overflow defects caught in F08 PNG/e2e review: SCR-SETTINGS 768/1024 horizontal overflow & CardHeader action layout, SCR-STUDENTS 1280 px table clipping Fee/Status/Actions, and SCR-STUDENTS 360 px card header truncating student names; plus Tabs/Stepper contrast & WhatsApp link 44 px phone touch target) · should fix 1 (open: React Router 7 HydrateFallback stderr warning in jsdom tests, non-blocking)
Decisions:        none (used approved deps read-excel-file, react-hook-form, @hookform/resolvers from D-072)
Not verified:     Canvas photo compression of a real camera photo in a browser (unit test verifies PDF passthrough only); reading a real .xlsx file saved from Microsoft Excel in the built app (V-4); interactive drag-and-drop upload and keyboard Tab traversal across all five screens.
Needs from owner: Try a real .xlsx file saved from Microsoft Excel on http://localhost:5173/b/pulikkal/students/import (V-4) to confirm column reading in the built app.
Look at:          http://localhost:5173/b/pulikkal/students (after `pnpm dev:mock`)
```

## responsive-checker

Checked via `pnpm e2e:mock` (`e2e/responsive.spec.ts` driving installed Chrome across **360×740, 768×1024, 1024×700, 1280×800, and 1920×1080**) and direct visual inspection of saved PNGs in `docs/reports/screens/`.

- **Result:** **105 passed, 0 failed** (`T-UI-01` zero sideways scroll, `T-UI-02` layout mode per width, `T-UI-03` 44×44 px touch targets on phones, `T-UI-16` axe-core zero serious/critical issues).
- **Fixed before close-out:**
  1. `SCR-SETTINGS` (`apps/web/src/features/settings/pages/settings.page.tsx`): moved `"Add class"` into `<CardHeader action={...}>`; switched the desktop licence-classes table to `table-fixed` with `<colgroup>` (`18%` Code, `26%` Label, `22%` Licence Only, `22%` Learning, `12%` Active) and `wrapperClassName="w-full min-w-0"` on `Input`/`MoneyField`. Closed `T-UI-01` horizontal overflow at 768 px (`976 px` → `768 px`) and 1024 px (`1236 px` → `1024 px`).
  2. `SCR-STUDENTS` & `CMP-DataTable` (`apps/web/src/features/students/pages/students.page.tsx`, `apps/web/src/components/ui/DataTable.tsx`):
     - At **360 px**, phone card header row changed to `flex-wrap` with `min-w-[175px] flex-1` on title and `ml-auto` on value so full student names (`Roshan Kumar`, `Fathima Beevi`, `Ananya Krishnan`, etc.) render without truncating to 4 letters beside the fee text.
     - At **1280 px**, tightened `DataTable` cell padding to `px-2 2xl:px-3`, stacked `ProgressRing` above count, and constrained `Student` (`max-w-[155px]`) and `Class & stage` (`max-w-[112px]`) so all 7 columns plus checkbox and `Actions`/`View` sit cleanly inside the card border with zero horizontal clipping (re-verified in `SCR-STUDENTS-staff-1280.png`).
  3. Contrast & touch targets: updated `Tabs.tsx` and `Stepper.tsx` muted labels to `text-text-secondary` on `#F5F6F8`; added `min-h-[44px] py-2 md:min-h-0 md:py-0` to the WhatsApp link on `SCR-STUDENT-PROFILE`.
- **Deferred controls (intentionally left out per Stage F08 scope):** Group filter and bulk actions (`Mark learner's test passed`, `Set test date`, `Add to group`, `Remind`) on `SCR-STUDENTS` (F11); row rupee button on `SCR-STUDENTS` (F09); Payments/Classes/Messages tabs and `Record payment`/`Refund`/`Open classes` on `SCR-STUDENT-PROFILE` (F09/F10); welcome message time estimate on `SCR-BULK-IMPORT` (F10); `Record payment` (F09) and `Add expense` (F12) command menu shortcuts.

## code-reviewer

Checked `apps/web/src/features/{students,settings}`, `apps/web/src/components/shell/CommandMenu.tsx`, `apps/web/src/lib/image-compress.ts`, `packages/shared`, and `packages/mock-api` against `docs/05`, `docs/07`, `docs/09`, `docs/12`, `docs/17`, and `AGENTS.md`.

- **Static checks (`R-CHECK` + `F08-S19`):**
  - `git grep -n "'/api/" -- apps/web/src/features` (plus untracked F08 files) → **0** non-test matches (only test assertions in `bulk-import.page.test.tsx`, `students.page.test.tsx`, `settings.page.test.tsx`).
  - `git grep -n "@pulikkal/mock-api" -- apps/web/src` → ONLY `main.tsx`, `dev/mock-controls.page.tsx`, `test-utils.tsx`.
  - `git grep -nE "#[0-9a-fA-F]{6}\b" -- apps/web/src/features apps/web/src/components/shell` (plus untracked F08 files) → **0 matches**.
  - `git grep -nE "<motion\.|\bmotion\.(div|span|button|li|ul|svg|path|circle|p|g|section)" -- apps/web/src` → **0 matches**; `motion/react` in F08 files → **0 matches**.
  - `git grep -nE "_paise\s*[-+*/]|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/web/src` → **0 matches**.
  - `git grep -nE "balance_paise\s*=|payment_status\s*=|class_status\s*=" -- apps/web/src` → **0 matches**.
  - `useState` in `students.page.tsx` → ONLY `selectedIds` (line 65); zero filter values stored in component state.
  - `localStorage` → ONLY `MotionProvider.tsx`, `lib/storage.ts`, `test-utils.tsx`, tests.
  - `.skip`/`.only` → **0 matches**; `console.log`/`debugger` → **0 matches**; `Pural` → **0 matches**.
  - `T-MOCK-03` on fresh `apps/web/dist` → `__PULIKKAL_MOCK_API__=0`, `/api/test/session=0`, `Pural=0`.
- **Bundle budget (`docs/08` §5):**
  - `dist/assets/index-BFL4xCXN.js`: **228.27 kB gzipped** (736.83 kB raw)
  - `dist/assets/login.page-C9m11avE.js`: **3.68 kB gzipped** (9.67 kB raw)
  - **First load total: 231.95 kB gzipped** (**18.05 kB under** the 250 kB budget)
  - `dist/assets/browser-BP_uzHcj.js` (`read-excel-file/browser`, lazy): **20.31 kB gzipped**
  - `dist/assets/features-Begl1sig.js` (lazy): **28.27 kB gzipped**
- **Named passing tests required by `F08-S19`:**
  - Filters and three list states of `SCR-STUDENTS`: `writes category=learning to the URL when Learning is selected and reloads with filter active`, `shows the filter-empty state when a URL filter matches no student` (`students.page.test.tsx`).
  - Selection & XSS plain text (`T-SEC-01`): `renders a student named <script>alert(1)</script> as plain text (T-SEC-01)`, `supports ticking rows, Select all loaded, Clear, and clears selection on filter change` (`students.page.test.tsx`).
  - Duplicate-phone confirm flow & classes with 0 Learning fee: `hides classes with 0 Learning fee, validates missing name, and handles DUPLICATE_PHONE confirm` (`student-form.dialog.test.tsx`).
  - Edit form reason fields & rule errors: `fills fields in edit mode, requires fee reason, and shows FEE_BELOW_PAID error inside dialog` (`student-form.dialog.test.tsx`).
  - Import column step and 8/1/1 counts (`T-E2E-06`) & chunking: `auto-maps CSV headers, rejects wrong file type, and shows 8 / 1 / 1 validation counts (T-E2E-06)`, `commits 120 valid rows as 3 chunks (50, 50, 20) with the same import_uid and offers Resume on failure` (`bulk-import.page.test.tsx`).
  - Instructor blocked from `/b/pulikkal/students`: `redirects instructor.a@test from /payments, /dues, and /students to /b/pulikkal/my-students` (`shell-and-login.test.tsx`).
  - Command menu, profile, documents, history, settings: `CommandMenu.test.tsx` (2 passed), `student-profile.page.test.tsx` (5 passed), `settings.page.test.tsx` (2 passed), `read-import-file.test.ts` (4 passed), `image-compress.test.ts` (1 passed).
- **Findings:** `0 must fix` open · `1 should fix` (non-blocking React Router 7 `HydrateFallback` stderr warning in jsdom tests).

## Pictures to look at

Saved in `docs/reports/screens/` (45 new F08 PNGs, each at `360`, `768`, `1024`, `1280`, and `1920` px):

- `SCR-STUDENTS-owner-{360,768,1024,1280,1920}.png`
- `SCR-STUDENTS-staff-{360,768,1024,1280,1920}.png`
- `SCR-STUDENTS-empty-{360,768,1024,1280,1920}.png`
- `SCR-STUDENT-FORM-new-{360,768,1024,1280,1920}.png`
- `SCR-STUDENT-PROFILE-owner-{360,768,1024,1280,1920}.png`
- `SCR-STUDENT-PROFILE-staff-{360,768,1024,1280,1920}.png`
- `SCR-BULK-IMPORT-staff-{360,768,1024,1280,1920}.png`
- `SCR-SETTINGS-owner-{360,768,1024,1280,1920}.png`
- `SCR-SETTINGS-staff-{360,768,1024,1280,1920}.png`

## Nobody has looked yet

Run `pnpm dev:mock`, then walk through this checklist from `frontend-prompt.md` Part A:

- Sign in as staff and open Students. Twelve sample students appear. Learning students carry a small red "L" plate.
- Type part of a name in the search box, then choose "Learning": the address bar changes, and reloading the page keeps the same list.
- Press "Add student", choose "Learning", fill the form with a first payment and save. The new student's profile opens.
- Open Import and try a small spreadsheet of your own students (including a real `.xlsx` saved from Microsoft Excel for `V-4`): the preview shows which rows are valid.
- Make the window phone-narrow: the table becomes cards and the form slides up from the bottom.
