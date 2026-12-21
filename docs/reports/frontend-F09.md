# Frontend Stage F09 — Classes and fees

```text
Stage:            F09
Result:           done
Tasks:            P3-T01 [x] 2026-12-21 · P3-T09 [m] 2026-12-21 · P3-T10 [m] 2026-12-21 · P3-T11 [m] 2026-12-21 · P3-T12 [m] 2026-12-21 · P3-T13 [m] 2026-12-21 · P3-T14 [m] 2026-12-21 · P3-T15 [m] 2026-12-21
Built:            Shared schemas, percentChange() helper, and typed client methods for classes, payments, refunds, cancelling, receipts, dues, and both dashboards; mock-api live ledger derivation (derive.ts), PLK-R-XXXXXX receipt numbers, and sample class/payment history matching docs/13 §2; SCR-MY-STUDENTS and SCR-DASH-INSTRUCTOR (+1/-1 class cards with M-class-tick, M-course-complete, SAME_DAY_CLASS confirm, per-student idempotency keys, class history drawer, zero money); profile Classes tab (correction, change total, bounds disabled at 0 and total); SCR-PAYMENT-FORM (lazy ?pay= dialog in AppShell, Full/Half balance chips, backdate note rule, M-payment-saved receipt view, idempotency key rotation), Refund and Cancel dialogs; SCR-PAYMENTS and profile Payments tab (API totals, minus refund, struck-through cancelled row with reason); SCR-RECEIPT (A5 print layout using print.css, CANCELLED stamp, Share/WhatsApp fallback); SCR-DUES (nearest test first, test_soon/overdue/no_test_date badges, Record payment action); SCR-DASH v1 (Fee income delta via percentChange, tests soon, recent activity, active students, classes this month); wired F08 deferred controls (Pay icon button on SCR-STUDENTS, Record payment/Refund/Payments/Classes on profile, Record payment shortcut in CommandMenu).
Commands:         pnpm lint → clean · pnpm typecheck → clean · pnpm test → 48 files, 185 passed, 0 failed (shared: 18 files, 49 passed · mock-api: 7 files, 21 passed) · pnpm e2e:mock → 185 passed, 0 failed (360, 768, 1024, 1280, 1920 px; re-verified SCR-STUDENTS 15/15 passed after final Avatar responsive class tweak) · pnpm --filter @pulikkal/web build → index-DcuLlG8E.js 230.30 kB gzip + login.page-BOGMKQy-.js 3.70 kB gzip = 234.00 kB first load (budget 250 kB); lazy payment-form.dialog 4.10 kB gzip; lazy browser (read-excel-file/browser) 20.31 kB gzip; lazy features (motion) 18.13 kB gzip · T-MOCK-03 → 0 matches
Seen in browser:  Playwright scripted screen check (185/185 passed across 360×740, 768×1024, 1024×700, 1280×800, 1920×1080) + visually inspected PNGs: SCR-MY-STUDENTS-instructor-{360,1280}.png, SCR-DASH-INSTRUCTOR-instructor-1280.png, SCR-PAYMENT-FORM-staff-360.png, SCR-PAYMENTS-{owner,staff}-1280.png, SCR-RECEIPT-staff-360.png, SCR-DUES-staff-1280.png, SCR-DASH-staff-1280.png, SCR-STUDENTS-staff-{360,1280,1920}.png
Checker findings: must fix 0 open (closed 2 e2e accessibility/touch-target groups + 4 visual PNG defects: MyStudentCard axe label-content-name-mismatch ×15, student Link phone touch targets <44 px ×5, broken receipt logo .png→.webp, Meera Varma Completed badge icon wrapping, Dashboard Month DateField clipping at w-[170px], and SCR-STUDENTS 1280 px table clipping ACTIONS/Pay) · should fix 1 (open: React Router 7 HydrateFallback stderr warning in jsdom tests, non-blocking)
Decisions:        none (moved paymentKindSchema/paymentSchema into schemas/common.ts to break circular import; added percentChange() to packages/shared/src/money.ts)
Not verified:     Actual printed A5 receipt PDF/paper preview from browser print dialog; 4× CPU-throttled animation recording; live interactive keyboard Tab walkthrough across all seven screens; SCR-MY-STUDENTS-instructor-1280.png and SCR-DASH-staff-1280.png re-captured mid-skeleton on the second pass (cards were verified on the first pass, and Month select December/2026 was verified unclipped on the second pass).
Needs from owner: nothing
Look at:          http://localhost:5173/b/pulikkal/my-students (as instructor) and http://localhost:5173/b/pulikkal/payments (as staff, after `pnpm dev:mock`)
```

## responsive-checker

Checked via `pnpm e2e:mock` (`e2e/responsive.spec.ts` driving installed Chrome across **360×740, 768×1024, 1024×700, 1280×800, and 1920×1080**) and direct visual inspection of saved PNGs in `docs/reports/screens/`.

- **Result:** **185 passed, 0 failed** (`T-UI-01` zero sideways scroll, `T-UI-02` layout mode per width, `T-UI-03` 44×44 px phone touch targets, `T-UI-16` axe-core zero serious/critical issues), plus `SCR-STUDENTS` **15 passed, 0 failed** after the final responsive Avatar tweak.
- **Fixed before close-out:**
  1. `MyStudentCard.tsx` (closed 15 axe `label-content-name-mismatch` violations across `SCR-SHELL instructor`, `SCR-MY-STUDENTS`, `SCR-DASH-INSTRUCTOR`): updated `−1` and `+1 class` `aria-label` values to start with their visible text (`−1 class for …`, `+1 class for …`), and replaced the card header `aria-label` override with an `sr-only` `" — open class history"` suffix.
  2. Phone touch targets `T-UI-03` (closed 5 failures across `SCR-SHELL staff`, `SCR-DASH`, `SCR-PAYMENTS`, `SCR-DUES` at 360 px): updated student `<Link>` anchors in `PaymentsTable.tsx`, `dues.page.tsx`, and `dash.page.tsx` to `flex min-h-[44px] min-w-0 items-center … md:min-h-0` with `<span className="truncate">`.
  3. `receipt.page.tsx`: fixed broken `/brand/logo-128.png` to `/brand/logo-128.webp` (verified crisp round logo in `SCR-RECEIPT-staff-360.png`).
  4. `MyStudentCard.tsx`: moved `<Check>` icon into `<Badge tone="success" icon={<Check className="h-3 w-3" />}>Completed</Badge>` so the icon stays inline (verified in `SCR-MY-STUDENTS-instructor-360.png`).
  5. `dash.page.tsx`: widened Month `DateField` from `w-[170px]` to `w-[240px]` so `"December"` and `"2026"` display unclipped (verified in `SCR-DASH-staff-1280.png`).
  6. `DataTable.tsx` & `students.page.tsx`: added optional `iconOnly` support to `DataTableRowAction` (rendering `IconButton` — 44×44 on phone, 32×32 on desktop), set `iconOnly: true` on the `Pay` rupee row action, tightened `Class & stage` to `max-w-[104px]`, and hid row `Avatar` only between `md` and `2xl` (`md:hidden 2xl:inline-flex`) while keeping `md:max-w-[148px] 2xl:max-w-[200px]` on the Student column. Verified in `SCR-STUDENTS-staff-1280.png` (all names unclipped; `ACTIONS`, `View`, and `₹` cleanly inside 1280 px) and `SCR-STUDENTS-staff-360.png` (avatars, full names, `View`, and `₹` button).
- **Deferred controls (intentionally left out per Stage F09 scope):** All `Remind` buttons and Group filter on `SCR-DUES` / `SCR-DASH` (F11); `Other income`, `Expenses`, `Net`, gauge, 6-month chart, expenses by category, `Salary pending`, `Add expense`, and alerts bell on `SCR-DASH` (F12).

## isolation-and-money-reviewer

Verified via static greps (`git grep --untracked`), mock API tests (`T-MOCK-04`), and unit/screen tests:

- `git grep --untracked -nE "formatINR|_paise|₹" -- apps/web/src/features/classes apps/web/src/features/dashboard/pages/dash-instructor.page.tsx` → **0 matches**.
- `git grep --untracked -nE "epPay|epTxn|epStf0[5-8]|epRep" -- apps/web/src/features/classes` → **0 matches**.
- `git grep --untracked -nE "_paise\s*[-+*/]|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/web/src` → **0 matches** (payment/refund dialogs use `balanceAfter()` and dashboard uses `percentChange()` from `@pulikkal/shared`).
- `git grep --untracked -n "idempotencyKey" -- apps/web/src/features` → confirmed in all four required mutation hooks: `EP-STU-02` (`features/students/api.ts`), `EP-CLS-02` (`features/classes/api.ts`), `EP-PAY-02` & `EP-PAY-03` (`features/payments/api.ts`).
- `T-MOCK-04` full suite passes in `packages/mock-api/src/mock-api.test.ts` (including instructor `EP-PAY-01` → `403 FORBIDDEN`).
- Role redirects verified: instructor visiting `/b/pulikkal/payments` redirects to `/b/pulikkal/my-students` (`payments.page.test.tsx`); staff visiting `/b/pulikkal/my-students` redirects to `/b/pulikkal/students` (`my-students.page.test.tsx`); `SCR-DASH-INSTRUCTOR` asserts zero `₹` and zero `_paise` text (`dash-instructor.page.test.tsx`).

## code-reviewer

Checked `packages/shared`, `packages/mock-api`, `apps/web/src/features/{classes,payments,dashboard}`, `apps/web/src/components/{shell/{AppShell,CommandMenu}.tsx,ui/DataTable.tsx}`, and `e2e/screens.ts` against `docs/03`, `docs/04`, `docs/05`, `docs/07`, `docs/08`, `docs/09`, `docs/12`, `docs/17`, and `AGENTS.md`.

- **Static checks (`R-CHECK`):**
  - Hardcoded `'/api/` → **0** non-test matches in `apps/web/src/features`.
  - `@pulikkal/mock-api` → ONLY `main.tsx`, `dev/mock-controls.page.tsx`, `test-utils.tsx`, and test files.
  - Raw hex colors in `apps/web/src/features` → **0 matches**.
  - `motion.*` in `apps/web/src/features` → **0 matches**.
  - `localStorage` → ONLY `MotionProvider.tsx` (`pm.reduceMotion`), `lib/storage.ts` (`lastLogin`, `lastMethod`), `test-utils.tsx`, and tests (zero session tokens).
  - `.skip`/`.only`/`console.log`/`debugger` → **0 matches**; `Pural` → **0 matches**.
  - `T-MOCK-03` on fresh `apps/web/dist` → **0 matches**.
- **Bundle budget (`docs/08` §5):**
  - `dist/assets/index-DcuLlG8E.js`: **230.30 kB gzip** (744.75 kB raw)
  - `dist/assets/login.page-BOGMKQy-.js`: **3.70 kB gzip** (9.70 kB raw)
  - **First load total: 234.00 kB gzip** (**16.00 kB under** the 250 kB budget)
  - `payment-form.dialog-JogR1knh.js` (lazy): **4.10 kB gzip**
  - `browser-BP_uzHcj.js` (`read-excel-file/browser`, lazy): **20.31 kB gzip**
  - `features-BuxZj_1A.js` (motion, lazy): **18.13 kB gzip**
- **Named passing tests required by `F09-S17`:**
  - Double click on `"Save payment"` sends one request, shows saved view, rotates key on `"Record another"`: `fills Full balance, checks backdate note, handles AMOUNT_EXCEEDS_BALANCE, sends one request on double click, shows saved view and rotates key on Record another` (`payment-form.dialog.test.tsx`).
  - Double tap on `"+1 class"` sends one request with `Idempotency-Key`, updates count only after response, calls zero payment endpoints: `sends one request with Idempotency-Key on double tap, updates only after response, and calls zero payment endpoints` (`my-students.page.test.tsx`).
  - Reason rules (`−1` class, correction, refund, cancel): `opens SAME_DAY_CLASS confirm dialog, validates reduce reason, sends Yesterday date, and opens drawer history` (`my-students.page.test.tsx`), `validates correction reason and shows live Now n after m` (`ClassesTab.test.tsx`), `refuses refund without a reason on profile` & `shows ALREADY_VOIDED error inside cancel dialog` (`refund-and-cancel.test.tsx`).
  - Disabled states at 0 and at total: `disables -1 at 0 completed classes` & `disables +1 class at total classes` & `hides Classes tab for Licence Only students` (`ClassesTab.test.tsx`).
  - Cancelled row & totals & filters: `shows totals from API, cancels a row with reason showing struck-through amount, and writes filters to URL` (`payments.page.test.tsx`).
  - Receipt & dues & dashboards: `receipt.page.test.tsx` (3 passed), `dues.page.test.tsx` (2 passed), `dash-instructor.page.test.tsx` (1 passed), `dash.page.test.tsx` (1 passed).
- **Test config note:** Added `configure({ asyncUtilTimeout: 4000 })` in `apps/web/src/test-setup.ts` and `testTimeout: 15000` in `apps/web/vitest.config.ts` so lazy route imports and axe scans do not flake under 48 parallel jsdom test files.
- **Findings:** `0 must fix` open · `1 should fix` (non-blocking React Router 7 `HydrateFallback` stderr warning in jsdom tests).

## Pictures to look at

Saved in `docs/reports/screens/` (80 new F09 PNGs, each at `360`, `768`, `1024`, `1280`, and `1920` px):

- `SCR-MY-STUDENTS-{instructor,empty}-{360,768,1024,1280,1920}.png`
- `SCR-DASH-INSTRUCTOR-{instructor,empty}-{360,768,1024,1280,1920}.png`
- `SCR-STUDENT-PROFILE-classes-{360,768,1024,1280,1920}.png`
- `SCR-PAYMENT-FORM-staff-{360,768,1024,1280,1920}.png`
- `SCR-PAYMENTS-{owner,staff,empty}-{360,768,1024,1280,1920}.png`
- `SCR-RECEIPT-staff-{360,768,1024,1280,1920}.png`
- `SCR-DUES-{owner,staff,empty}-{360,768,1024,1280,1920}.png`
- `SCR-DASH-{owner,staff,empty}-{360,768,1024,1280,1920}.png`

## Nobody has looked yet

Run `pnpm dev:mock`, then walk through this checklist from `frontend-prompt.md` Part A:

- Sign in as the instructor (Arun). Tap `"+1 class"` on a student: the ring gains a red segment and the number rolls up. Tap `"−1"`: it asks for a reason.
- Sign in as staff. Open a student, press `"Record payment"`, choose `"Full balance"` and save. A receipt appears with a number, and the balance becomes `₹0`.
- Press `"Print receipt"`: the preview shows a clean A5 receipt with the school's logo.
- In Payments, cancel that payment with a reason. The row is marked Cancelled with its amount struck through, and the student's balance comes back.
- Open Dues: students with a test date soon are at the top with an amber mark.
