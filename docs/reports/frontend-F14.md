# Stage F14 · check, interim report

Date: 21 December 2026. Status: **not closed**. Blocked by the architect's answer to F14-Q-01. Nothing is committed; no commit or push was requested.

## Step status

| Step | State | Why |
|---|---|---|
| F14-S07 · fixes | Every fix line is `[x]` (F14-FIX-02 to F14-FIX-18). Not ticked | Its done condition is that `pnpm e2e:mock` and `pnpm test` pass. T-E2E-06 fails until F14-Q-01 is decided, and the test may not be changed to pass |
| F14-S08 · first-load size | Measured, under the limit. Not ticked | Its done condition also needs `pnpm e2e:mock` to pass |
| F14-S09 · stage check and marks | Not run | Follows S07. The marks P1-T18, P8-T02, P8-T03 and P8-T04 stay `[ ]` |
| F15 to F19 · Android | Not started | The track takes its stages in order (`docs/14` section 16, rule 1), and F14 is not closed |

## Checks run

| Check | Result |
|---|---|
| `pnpm test` (all packages) | 95 files, 331 tests, all pass |
| Web unit tests | 53 files, 187 tests, all pass |
| `pnpm typecheck` | pass |
| `pnpm lint` | pass |
| `pnpm --filter @pulikkal/web build` | pass |
| `playwright test` on the mock config (360, 768 and 1280 px) | 495 cases: 489 passed, 3 failed, 3 skipped |

End-to-end detail:

- **Screen check:** 450 of 450 pass.
- **Flows:** 39 pass, 3 fail, 3 skip.
  - **Fail:** T-E2E-06 (bulk import) at 360, 768 and 1280 px. The check preview shows Valid (0), Warnings (8), Duplicates (1), Invalid (1). The flow expects Valid 8. This is F14-Q-01.
  - **Skip:** T-E2E-10 (titled "real API"), marked `test.fixme` at each width. The spec gives no reason in a comment. The owner or the architect should confirm the reason.

## Findings closed in this step

The full list is in `frontend-F14-fixes.md`. The main changes:

- **Idempotency keys (F14-FIX-16, F14-FIX-18).** Every Idem submission in the web app goes through `sendWithKey` in `apps/web/src/lib/idempotency.ts`, following docs/05 section 1. One key per form open or action. The key is kept when there is no answer and dropped after any answer. Nineteen files changed. The bulk import keeps its `import_uid` body key, which docs/09 defines for chunks. The three hook-based forms already complied.
- **Class header (F14-FIX-03).** The sticky wrapper around the class header on Road Safety covered the attendance buttons on a phone. Removed.
- **Profile menu (F14-FIX-04).** The menu is no longer modal, so a page scrolled by a save no longer pushes it off screen. The scroll workaround in the flow is removed.
- **Flaky tests (F14-FIX-17).** The payment-form test is split. The templates debounce test waits for its request.
- **Toast close button.** It was 24 px. It is 44 px on phones now, as docs/13 T-UI-03 requires. One full run had caught it while a toast was on screen.

## First-load size (F14-S08)

Measured with `gzip -9` on the production build.

| Chunk | Gzip |
|---|---|
| `index-BiTjkUh4.js` (entry) | 234,672 bytes (234.7 kB) |
| `login.page-CtuYXwAQ.js` | 3,529 bytes (3.5 kB) |
| **Sum (the card's first load)** | **238,201 bytes (238.2 kB), under the 250 kB limit** |

Stylesheets are not counted, as docs/08 section 5 counts JavaScript: the entry stylesheet is 13.3 kB and the login stylesheet 0.7 kB.

Separate files, checked:

- Recharts is in `DashboardCharts-*.js` (125.5 kB gzip), loaded only with the charts.
- `qrcode` and `read-excel-file` are loaded by dynamic import, so each has its own file and neither is in the entry.
- All routes are dynamic imports (33 in `router.tsx`). `NotFoundPage` is the only eager page import.
- The Malayalam font is a separate stylesheet with its own font files.

**Open question F14-Q-03.** `docs/08` section 5 says "Initial JavaScript (login, shell, first screen): at most 250 KB gzipped", and also says "Recharts loads only with dashboards and reports". For an owner or staff member, the first screen after sign-in is the dashboard. That loads the charts chunk: 234.7 kB plus 125.5 kB, about 360 kB, before the dashboard page's own chunk. The architect must say whether the dashboard counts toward this budget. The card's own definition gives 238.2 kB.

## Open questions for the architect

- **F14-Q-01 (blocks F14).** The eight sample import rows have no licence class, so the server gives them the first active class (docs/04 BR-IMP-03). Is such a row valid, or a warning (BR-IMP-05)? docs/13 T-E2E-06 says 8 valid. The screen shows 0 valid and 8 warnings.
- **F14-Q-02.** The mock also refuses sign-in, uniqueness, "not a learning student" and "no sender". Data-integrity checks, or "fail next" only?
- **F14-Q-03.** The first-load budget and the dashboard (above).
- **"Due in" unit (F14-FIX-09).** Hours under 48 and days beyond: confirm.

## Conflicts noticed in the step cards

- The F14-S09 card requires no `- [!]` line in the fixes file. Two architect questions are `- [!]` by design, so that check cannot pass until they are answered. They are left as they are.
- The F14-S07 card ticks the step when no `- [ ]` line is left, and also requires `pnpm e2e:mock` to pass. The first is met; the second is not.

## Not seen by these checks

- A real phone, and the slow-network speed checks T-OPS-11 and T-OPS-13 (real browser, throttled profile).
- The real API, including T-E2E-10 and every backend flow.
- Malayalam text rendering on a device.
