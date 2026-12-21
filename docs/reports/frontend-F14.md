# Stage F14 · Whole web app: checks and fixes

```text
Stage:            F14
Result:           done
Tasks:            P1-T18 [x] 2026-12-21 · P8-T02, P8-T03, P8-T04 [m] 2026-12-21 (web half, on the mock)
Built:            All 34 web screens verified on the mock API across 360, 768, 1024, 1280 and 1920 px; end-to-end flows T-E2E-01 to T-E2E-14 run at 360, 768 and 1280 px; wording, isolation/money, and code review findings fixed; first-load JavaScript budget measured under 250 kB gzipped; decisions D-074 to D-077 recorded; blocked second half of F14B-S01 (P3-T17 part 1) completed so the workspace is green.
Commands:         pnpm test (by package) → 95 files, 353 passed, 0 failed (shared 27/115, mock-api 14/46, web 53/188, ops 1/4) · pnpm lint → clean · pnpm typecheck → clean · pnpm --filter @pulikkal/web build → pass (first load 239,474 B / 239.5 kB gzipped, T-MOCK-03 0 hits) · pnpm e2e:mock → 495 total: 492 passed, 0 failed, 3 skipped (screens 450/450; flows 42 passed, 3 fixme skipped)
Seen in browser:  Scripted screen check only (90 entries × 5 widths = 450 cases, 34/34 SCR-* screens) plus flows T-E2E-01 to T-E2E-14 × 3 widths (360, 768, 1280 px) in headless Chrome. No human has visually inspected the final screenshots yet.
Checker findings: must fix — all closed (F14-FIX-02 to F14-FIX-18, F14-Q-01, F14-Q-02) · should fix — all closed (S-1 F14-FIX-13, S-2 F14-FIX-16/18)
Decisions:        D-074 (bulk import silent defaults keep row valid) · D-075 (mock API store/schema integrity checks vs fail-next rules) · D-076 (initial JS budget = entry + login; lazy Recharts/QR/xlsx separate) · D-077 (Due in unit, both Ignored lines, SCR-MONEY tab button label, SCR-DASH card title)
Not verified:     Real phone inspection; throttled 4G speed checks T-OPS-11 and T-OPS-13; real API flows (including T-E2E-10 second signed-in user); Malayalam text rendering on a physical device; human visual review of the 450 screenshots and keyboard/zoom checks T-UI-04 to T-UI-15.
Needs from owner: Open the app on your own phone with `pnpm --filter @pulikkal/web dev:mock --host`, walk through a normal day, and read `docs/reports/frontend-F14-content-writer.md`.
Look at:          http://localhost:5173 (after `pnpm dev:mock`) and screenshots in docs/reports/screens/
```

## Checks run (21 December 2026)

| Check | Result |
|---|---|
| `pnpm typecheck` | Pass (0 errors across `shared`, `mock-api`, `web`, `e2e`) |
| `pnpm lint` | Pass (0 errors) |
| `@pulikkal/shared` unit tests | 27 files, 115 passed, 0 failed |
| `@pulikkal/mock-api` unit tests | 14 files, 46 passed, 0 failed |
| `@pulikkal/web` unit/component tests (`--maxWorkers=4`) | 53 files, 188 passed, 0 failed |
| `ops` lint-rule tests (`pnpm test -- ops`) | 1 file, 4 passed, 0 failed |
| `pnpm --filter @pulikkal/web build` | Pass (`✓ built in 7.96s`) |
| `T-MOCK-03` (`__PULIKKAL_MOCK_API__` / `/api/test/session` in `apps/web/dist`) | 0 hits |
| Static grep `Pural` (`packages/`, `apps/`, `e2e/`) | 0 hits |
| Static grep disallowed libs (`gsap`, `three`, `ogl`, `matter-js`, `framer-motion`) | 0 imports (only 3 JSDoc comments containing the English word "three") |
| `pnpm e2e:mock` | **495 total: 492 passed, 0 failed, 3 skipped** |

### End-to-end breakdown (`pnpm e2e:mock`)

- **Screen check (`screens` project):** 450 passed, 0 failed (90 entries × 5 widths: 360, 768, 1024, 1280, 1920 px). All 34 `SCR-*` screens of `docs/09` §5 are covered in `frontend-F14-responsive-checker.md` (plus `DEV-MOCK`, `DEV-COMPONENTS`, `DEV-MOTION`).
- **Flows (`flows-360`, `flows-768`, `flows-1280`):** 42 passed, 0 failed, 3 skipped.
  - `T-E2E-06` (bulk import, 10 rows): passes at 360, 768 and 1280 px after `D-074` updated `EP-STU-09` so applying the default licence class keeps the row `valid`.
  - `T-E2E-08` (Road Safety Class): passes at 360, 768 and 1280 px; general phone-history guard (`pushedHrefRef`) added in `apps/web/src/components/ui/Dialog.tsx`.
  - **Skipped (`test.fixme`, 3 widths):** `T-E2E-10 (real API): switched-off user next click returns to the login page` — exact comment in `e2e/flows/t-e2e-10.spec.ts:53`: `// needs the real API (single browser tab mock cannot hold a second signed-in session)`.

## First-load size (`F14-S08`, `D-076`)

Measured on `pnpm --filter @pulikkal/web build` output with `zlib.gzipSync(..., { level: 9 })`:

| Chunk | Gzip (`level: 9`) | Vite report gzip |
|---|---|---|
| `index-CIuVYXUR.js` (entry) | 235,978 bytes (236.0 kB) | 236.35 kB |
| `login.page-DoT7D7Ma.js` | 3,496 bytes (3.5 kB) | 3.50 kB |
| **Sum (first load)** | **239,474 bytes (239.5 kB)** | **239.85 kB (≤ 250 kB limit)** |

CSS (not counted in JS budget): `index-C7vOlLUj.css` 13.48 kB gz, `malayalam-font-tF0bOlkk.css` 0.55 kB gz.

Separate lazy-loaded chunks confirmed in `apps/web/dist/assets/`:

- Recharts: `DashboardCharts-DgEN3_Dc.js` (125,796 bytes / 126.06 kB Vite gz)
- `qrcode`: `browser-Dj2h7VDv.js` (10,121 bytes / 10.13 kB Vite gz; verified contains `toDataURL`, `toCanvas`, `errorCorrectionLevel`, `viewBox`)
- `read-excel-file`: `browser-BP_uzHcj.js` (20,282 bytes / 20.31 kB Vite gz; verified contains `xlsx`/`workbook`/`sharedStrings`)
- Malayalam font: `malayalam-font-tF0bOlkk.css` (550 bytes gz) + `noto-sans-malayalam-*` `.woff2`/`.woff` files
- Feature pages: all 33 screen routes in `apps/web/src/app/router.tsx` use `lazy`; only `NotFoundPage` is eagerly imported for `*` fallback.

## Checker reports and fixes file

- [frontend-F14-responsive-checker.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F14-responsive-checker.md) — 34-screen × role coverage table (60/60 pairs) and "Not checked by the script" list.
- [frontend-F14-content-writer.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F14-content-writer.md) — wording review (452 texts checked; 6 must-fix items closed; questions A–C settled by `D-077`).
- [frontend-F14-isolation-and-money-reviewer.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F14-isolation-and-money-reviewer.md) — branch header, cache clearing, localStorage keys, idempotency, instructor view, mock boundaries (`M-1` to `M-3`, `S-1`, `S-2` closed; `Q-1` settled by `D-075`).
- [frontend-F14-code-reviewer.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F14-code-reviewer.md) — 5-heading review (barrel file removed, no dead code or extra features).
- [frontend-F14-qa-tester.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F14-qa-tester.md) — initial F14-S02 run log (superseded by the final 492/495 run above).
- [frontend-F14-fixes.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F14-fixes.md) — zero `- [ ]` and zero `- [!]` lines remaining; every finding and architect question closed.

## Companion step completed (`F14B-S01`, `P3-T17` part 1)

Commit `0596923` left `F14B-S01` blocked on files outside `contracts-builder`'s folders, causing red `typecheck` and `permissions.test.ts`. Completed by owning roles in commit `3a6449f` (`permissions.ts` 110 endpoints + `payment_qr` key, `template-defaults.ts` 10th `extra_classes` template, `templates.ts`, `schemas/wa.ts`, `derive.ts`, `wa.ts`, `whatsapp/labels.ts`, `settings.page.tsx`, `NOT_YET_IMPLEMENTED` set for the 6 `F14B-S02` mock routes). `P3-T17` remains `[ ]` until `F14B-S02` and `F14B-S08` complete.

## Steps ticked and local commits

- `06ecb0c` `D-074 to D-077: settle F14 specification questions (import defaults, mock boundaries, first-load budget, wording)`
- `3a6449f` `P3-T17: schemas, client and permissions for instructor fees and extra classes` (`F14B-S01` ticked)
- `e011aec` `P8-T03: bulk import defaults as valid (D-074) and phone dialog history guard`
- This commit: `P1-T18, P8-T02 to P8-T04: stage F14 checked and marked` (`F14-S07`, `F14-S08`, `F14-S09` ticked)
