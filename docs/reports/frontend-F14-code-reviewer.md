# Stage F14 · code-reviewer report (apps/web, packages/shared, packages/mock-api, against the documents)

Written by the step F14-S06 card. Read and search only: no code or document was changed. The five headings of the `code-reviewer` brief.

## 1. Names equal the documents

- Screen texts: checked by the wording review (`frontend-F14-content-writer.md`). Six texts differ from `docs/09`; the list is in `frontend-F14-fixes.md`.
- Routes and file names: the route table of `docs/09` section 3 is in `app/router.tsx`; the page files follow the names of `docs/09` section 1.
- Endpoint names: the client methods are named as the endpoint IDs (`epStu01`, `epPay02`, …); every endpoint of `docs/05` has one (except the gateway endpoints and the browser-only EP-AUTH-02).

## 2. Nothing built that no document asks for

| Finding | Where | Severity |
|---|---|---|
| A barrel file `index.ts` is kept in the component library, although `docs/09` section 1 says there are no barrel files. Nothing in the app imports it; one test file imports from it | `apps/web/src/components/ui/index.ts`, `ui-part1.test.tsx` | must fix (F14-FIX-15) |
| Nothing else found: no extra screen, route or endpoint beyond the documents | — | — |

## 3. Folders respected

- Changes in this stage were made in the folders of their roles, except for the step-level exceptions named in the step cards (the message text of screens in `e2e/screens.ts` by the builders). No file of `docs/` other than the reports and the tick boxes was changed by the build steps.
- `apps/web/src/components/ui/` and `components/motion/` hold only their own components; `components/shell/` and `app/` hold the frame.

## 4. No dead code, debug output, or to-do without a task ID

| Check | Result |
|---|---|
| `console.log` and `debugger` in source | None |
| `TODO`, `FIXME`, `XXX` without a task or step ID | None |
| Focused or skipped tests (`.only`, `.skip`) | None. One `test.fixme` in `e2e/flows/t-e2e-10.spec.ts` for the second signed-in person, with its reason |
| Files no one imports | `components/ui/index.ts` (see 2) |
| The placeholder page of the owner area | Removed (F13-S04): no file remains |

## 5. The mock inside its boundaries

| Item | Result |
|---|---|
| Rule errors the mock raises itself, not through "fail next" | Four: already voided, last Super Admin, not a learning student, no sender (F14-FIX-14) |
| Sign-in refusals and uniqueness checks | Open question for the architect (`isolation-and-money-reviewer` report, Q-1) |
| Alerts (`TESTS_SOON_WITH_DUES`, `WA_FAILED_MESSAGES`, `WA_SENDER_DISCONNECTED`) | Plain filters over stored rows. Allowed by `docs/17` rule 3 |
| Timed changes | Three, as `docs/17` rule 4 allows: a number connects after 8 seconds, a group becomes ready after 5 seconds, the spare number times out after 10 seconds. The only other timer is the mock's speed control |
| Reads that sum the store | Dashboard, salary, reports and overview figures are sums. Allowed by `docs/17` rule 3 |

## Summary

Must fix: F14-FIX-11 (query key), F14-FIX-12 (money helper), F14-FIX-14 (mock rule errors), F14-FIX-15 (barrel). Should fix: F14-FIX-13 (chart helper), F14-FIX-16 (keys kept on retry). The rest of the results are in the isolation report and the wording report.
