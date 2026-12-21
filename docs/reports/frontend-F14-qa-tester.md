# Stage F14 · qa-tester report (end-to-end flows on the mock)

Written by the step F14-S02 card (`frontend-prompt.md` Part B). Run on 21 December 2026 with `pnpm e2e:mock`, data `seed`, speed `instant`, browser clock fixed to 2026-12-20 04:30 UTC.

## Result of the full run

| Project | Cases | Passed | Failed | Skipped |
|---|---|---|---|---|
| `screens` (scripted screen check, 72 entries at 360, 768, 1024, 1280, 1920 px) | 360 | 360 | 0 | 0 |
| `flows-360`, `flows-768`, `flows-1280` (T-E2E-01 to T-E2E-10) | 33 | 24 | 6 | 3 |
| **Total** | **393** | **384** | **6** | **3** |

## Flows

| Flow | 360 px | 768 px | 1280 px | Note |
|---|---|---|---|---|
| T-E2E-01 to T-E2E-05 | pass | pass | pass | Written in F14-S01 |
| T-E2E-06 bulk import, 10 rows | **fail** | **fail** | **fail** | Finding F14-Q-01 (decision) and F14-FIX-01 below |
| T-E2E-07 learner's test passed | pass | pass | pass | |
| T-E2E-08 Road Safety Class | **fail** | **fail** | **fail** | Findings F14-FIX-02 and F14-FIX-03 |
| T-E2E-09 expense and salary advance | pass | pass | pass | |
| T-E2E-10 owner switches a user off | skipped | skipped | skipped | The step that needs a second signed-in person is `test.fixme`: it needs the real API. The rest of the flow passes |

## Findings (also listed in `frontend-F14-fixes.md`)

1. **T-E2E-06, Check step.** The eight rows with no licence class are shown as "Warnings (8)" and the summary reads "Valid 0". The flow, following `docs/13` T-E2E-06, expects "Valid 8". This is a document question, see the fixes file.
2. **T-E2E-08, after "Create class".** The page stays on the list. `docs/09` SCR-SAFETY says the class's page opens after creating. At 768 and 1280 px the page did open, but no Present or Absent button appeared for the invitees, so "Save attendance" stayed disabled and the flow timed out after 60 s.

## Test counts (unit and component tests, the same run)

| Command | Result |
|---|---|
| `pnpm lint` | clean |
| `pnpm typecheck` | clean |
| `pnpm test` (all packages) | 320 passed, 0 failed (web 182, mock-api 45, shared 93) |

Two component tests of the add-student and payment dialogs failed in the full run only, with the 15-second default timeout. They pass alone. Each takes several seconds because its first render loads the route's modules. Their timeout was raised to 30 seconds. No assertion changed.

## Not verified

- The printed receipt and the print view of T-E2E-03 need a browser print dialog; the flows check the page, not the paper.
- Flow T-E2E-10, the second user, needs the real API.
- Every flow ran on the mock only. A pass proves the screens, not the backend (`docs/17` section 2.3).
