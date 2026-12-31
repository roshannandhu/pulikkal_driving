# Smart Manual Guidance — Verification Report

**Date:** 2026-12-31  
**Deliverable:** `apps/web/public/manual/` (18 linked interactive HTML chapters + `assets/manual.css`, `assets/manual.js`, `assets/demos.js`, 2 WebP logos, 8 self-hosted `.woff2` fonts)  
**Test Suite:** `e2e/flows/manual.spec.ts`  
**Online URL:** `/manual/` (served from Cloudflare Workers static assets; zero changes to SPA code or backend)  
**Offline Entry:** `apps/web/public/manual/index.html` (`file://` relative paths, zero external CDNs)

---

## 1. Automated Verification Results (Final Round 3)

| Check | Command | Result |
|---|---|---|
| **ESLint (manual JS + Playwright spec)** | `npx eslint apps/web/public/manual e2e/flows/manual.spec.ts` | **PASS** (exit 0) |
| **TypeScript (`e2e`)** | `npx tsc --noEmit -p e2e` | **PASS** (exit 0) |
| **Web Production Build** | `pnpm --filter @pulikkal/web build` | **PASS** (exit 0, 14.02 s) |
| **Bundle Budget & Mock Guard** | `node ops/check-web-build.mjs` | **PASS** (`Initial JS gzipped: 249.46 KB`, limit `250.00 KB`; `T-MOCK-03` & `T-OPS-10` passed; `apps/web/public/manual/` adds 0 bytes to SPA bundle) |
| **Playwright 4-Viewport + Offline Suite** | `pnpm e2e:mock -- e2e/flows/manual.spec.ts` | **PASS** (`7 passed, 0 failed, 5 intentional project-dedup skips`, 32.2 s; 41 PNG screenshots captured) |

### Viewport & Runtime Coverage Matrix

| Viewport / Mode | 18 Pages HTTP 200 | Zero Console / Page Errors | Zero Broken Images | Zero Horizontal Overflow | Shell / Drawer / Interactive Demos |
|---|---:|---:|---:|---:|---|
| **Phone (`360×800`, `flows-360`)** | 18 / 18 | Pass | Pass | Pass | Hamburger drawer (`aria-hidden` + `inert` synced) + full 18-chapter interactive suite |
| **Tablet (`768×1024`, `flows-768`)** | 18 / 18 | Pass | Pass | Pass | Hamburger drawer (`aria-hidden` + `inert` synced) + all 18 pages |
| **iPad Landscape (`1024×768`)** | 18 / 18 | Pass | Pass | Pass | Fixed 244 px sidebar + `.grid-2-wide` single-column stacking + all 18 pages |
| **PC / Laptop (`1280×800`, `flows-1280`)** | 18 / 18 | Pass | Pass | Pass | Fixed 272 px sidebar + full 18-chapter interactive suite |
| **Offline (`file://index.html`)** | Pass | Pass | Pass | Pass | Relative CSS/JS/font/logo loading + 18-chapter sidebar |

---

## 2. Specialist Agent Review Progression (3 Rounds)

| Agent | Round 1 | Round 2 | Round 3 (Final) |
|---|---|---|---|
| **`code-reviewer`** (Spec accuracy vs `docs/00`–`16`, `packages/shared`, `wrangler.jsonc`) | 7 Must Fix, 6 Should Fix (D-143 Road Safety, User ID 4–20, 18 alerts & push matrix, 5-step Licence bar, pin parents, BR-SAL-04, Play Store ID `co.infotura.leads`) | 1 Must Fix (`WA_PAUSED` push recipient in `demos.js:1596`), 4 Should Fix (`initTours` ordering, Bring-in dry-run chip, Settings fees, `DB_BRANCH_BRANCH2`), 5 Nice to Have | **APPROVED — `Must Fix open: 0`, `Should Fix open: 0`, `Nice to Have open: 0`** |
| **`gravitas-completeness-critic`** (Role duties, screens, rules, error codes, demos) | 18 completeness gaps (`.exe` hand-off, Forgot/Reset password, Ctrl+K search, Reject dialog, Bulk bar, Past tab, Opening Balance toggle, D-143 full lifecycle, `ODOMETER_LOWER`, Category Manager, Paperwork cancel, Announce dry-run, Settings QR, Instructor drawer, Vehicle duplicate/Method) | 7 Must Fix gaps (dry-run immutability, `WA_PAUSED` push, LMV Learning fee consistency, full `docs/06 §5.2` template vars, Refund fallback math & 25/25 swap, Bell warning-only count & Rule 1/business dates, 4 small screen details) | **`verdict: "complete"` — `Open Must Fix gaps: 0`** (2 non-blocking cosmetic demo notes documented) |
| **`gravitas-visual-critic`** (Visual inspection of screenshots across 360/768/1024/1280px) | 5 Must Fix visual defects (360px hero badge overflow, 1024px Vehicle Log table clip, 768px `To approve` alignment, 768/1024px squeezed Payment form) | All 5 Round 1 fixes verified; 3 remaining clipping issues (Road Safety dialog tabs, Admin Users pin 4 at 768px, WA Preview pin corner at 1280px) | **`Must Fix visual defects open: 0`** — verified crisp Malayalam rendering (zero tofu/broken conjuncts) at both `1280px` and `360px`, balanced `4×3` / `3×2` / `4+3` grids, and zero clipping across all four viewports |

---

## 3. All 18 Manual Chapters Delivered

| # | File | Role Scope | Screens & Key Interactive Demos |
|---|---|---|---|
| 01 | `index.html` | All 4 Roles | Role highlighter, two-branch isolation map, 4 Golden Rules, 18-chapter directory |
| 02 | `signin-and-apps.html` | All 4 Roles | Google / Password / 6-digit Email Code / `.exe` 120 s fallback replica, Forgot/Reset password, Forced starting password sheet (`D-121`), Android Hardware Back simulator (`D-122`), Profile Menu & error table |
| 03 | `staff-dashboard.html` | Branch Staff | Live `Ctrl+K` search, Alerts Bell (warning/danger count) & drawer, Approve/Reject-with-reason `To approve` queue, KPI strip & charts |
| 04 | `staff-students.html` | Branch Staff | Bulk selection bar, Past tab, LMV/type auto-fee (`₹9,500 / ₹7,000 / ₹3,500`) + Discount reason form, 4-step Bulk Import wizard with Opening Balance toggle |
| 05 | `staff-student-profile.html` | Branch Staff | Animated SVG progress ring (`25/25` auto-swap to primary `Add extra classes`), 5-step Licence StepBar (`BR-STU-20`, `APP_NO_REQUIRED`, `Test failed → Set new test date`, 10 s Undo), 5 profile tabs, case-insensitive Delete Student lock (`D-120`) |
| 06 | `staff-payments.html` | Branch Staff | Payment form with branch UPI QR reveal, live-bound A5 Receipt preview (`CANCELLED` watermark + IST cancellation box + Refund toggle), 2-step Dues reminder dry-run |
| 07 | `staff-groups.html` | Branch Staff | Create group from pasted invite link (`D-113`), Place waiting, 2-step Bring in dry-run (`BR-GRP-16`), Check who joined, Fix Wrong gender group |
| 08 | `staff-safety.html` | Branch Staff | Full `D-143` Road Safety Class group-notice workflow (ticked groups warning, `എല്ലാവർക്കും നമസ്കാരം,` Malayalam group bubble, pre-day attendance lock, `INVITEE_MARKED`, Copy text + Mark as sent) |
| 09 | `staff-money.html` | Branch Staff | 3-tab Money hub (Expenses / Other income / Vehicle log), Petrol fields + `ODOMETER_LOWER` warning, Category Manager drawer, `LINKED_ENTRY` lock |
| 10 | `staff-paperwork.html` | Branch Staff | 4-step Paperwork job stepper (`Mark as submitted at RTO` → `Delivered`), Take payment → ₹0 balance, Cancel job |
| 11 | `staff-staff.html` | Branch Staff | Monthly Salary / Advance / Bonus ledger with `SALARY_EXCEEDS_PAYABLE` on both Salary & Advance (`BR-SAL-04`), 5 Super Admin-only instructor switches, cash hand-over flow |
| 12 | `staff-whatsapp.html` | Branch Staff | Sender card, Announcement composer (1,000 chars + dry-run), Outbox log with `Open in WhatsApp` + `Mark as sent`, all 12 exact Malayalam templates (`docs/06 §5.2` vars + A5 PDF bubble + `D-143` group notices) |
| 13 | `staff-reports-settings.html` | Branch Staff | All 15 report kinds with exact titles/filters (`Income and expenses`, live `Dues` As on today), CSV / Excel / Print guide, all 6 Settings cards including live UPI QR `Replace`/`Remove` and exact `docs/03 §3.1` fees |
| 14 | `whatsapp-automation.html` | Deep Dive | 7-stage animated pipeline with 6 scenarios (11 PM Money Receipt `D-137`, 10 PM Enrol, Road Safety Group `D-143`, Group Add Refused, 5-Failure Auto-Pause `BR-WA-36`, WhatsApp Offline), live Send-Time Estimator with editable gap & daily window cap, Gateway & Anti-Ban guide |
| 15 | `instructor.html` | Instructor | All-branch current students (`D-136`), `+1 class` → `25/25` `Add extra classes` swap, `−1` reason box, Student Drawer (Call/WhatsApp, Cash/UPI QR capped `Take payment`, Licence 10 s Undo, Class Timeline), Enrol approval & strict privacy boundaries |
| 16 | `admin.html` | Super Admin | Dual-branch Overview (`Pulikkal` + `Branch 2 / PM2`), global Pause-All kill switch, `RECONCILE_MISMATCH` red banner (`docs/09:417`), Branches table (`DB_BRANCH_BRANCH2 · FILES_BRANCH2`), Users & Starting Passwords (`D-121`), live `{branch} {gender} {month} {year}` preview, Audit before/after diff |
| 17 | `vehicle-incharge.html` | Vehicle In-charge | Single focused screen (`Today`/`Yesterday`), auto-filled Start km + `START_KM_MISMATCH`, Petrol/Diesel toggle, dynamic `+ Add expense` with required Method (`BR-VEH-02`), `VEHICLE_LOG_EXISTS` duplicate block, My entries table & strict role isolation |
| 18 | `quick-reference.html` | All 4 Roles | 4-role Access Matrix, role-filtered Daily/Weekly/Month-end checklists, all 18 Dashboard alerts (`BR-DSH-07`), exact Android push matrix (`BR-PSH-02`), Error Code Decoder, 6-question Interactive Self-Check Quiz |

---

## 4. Known Non-Blocking Limits (Honest Disclosure)

- **Scope isolation:** Zero changes were made to `apps/web/src/`, `apps/api/`, `apps/mobile/`, `packages/shared/`, `packages/mock-api/`, or `docs/` specification files.
- **Visual critic scope:** Round 3 re-inspected all 15 changed/newly captured screenshots (confirming 0 open Must Fix defects); a few unchanged lower-fold sections at 768px/1024px remain non-blocking polish items noted in the review log (e.g., `Yesterday (19 Dec)` wrapping to 2 lines at 360px, native `<select>` chevrons, and ellipsized long chapter titles in the 360px topbar).
- **Repo-wide lint/typecheck:** Not claimed across unrelated workspace packages touched concurrently; verified cleanly for all manual files (`apps/web/public/manual`, `e2e/flows/manual.spec.ts`) and full `@pulikkal/web` production build.
