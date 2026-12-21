# Stage F14 · isolation-and-money-reviewer report (roles, branches, money, idempotency)

Written by the step F14-S06 card. Read and search only: no code or document was changed.

## Checked, and found sound

| Rule | How it was checked | Result |
|---|---|---|
| The branch header comes only from the address | `lib/api.ts` takes the slug from the URL; the header is set in `packages/shared/src/client.ts` | Sound. Two calls name another branch on purpose, both allowed by `docs/09`: the staff-record list of the user dialog (owner only, the branch chosen in that dialog) and "Copy from other branch" on the templates page (owner only, for one call) |
| No request body or query carries a branch, apart from the owner's own admin forms | Search for `branch` in feature code | Sound. The only `branch_id` values are in the central user forms (EP-ADM-05, EP-ADM-06), which are central endpoints |
| The cache is cleared on sign-out, on branch switch and on "Open branch" | Search for `queryClient.clear()` | Sound: `useLogout`, the sidebar sign-out, `BranchSwitcher`, the owner overview and branch pages, the login page, and the session guard |
| Local storage holds only the keys of `docs/09` section 2 | Search for `localStorage` | Sound: `pm.lastLogin`, `pm.lastMethod`, `pm.reduceMotion`. The session key `pm.mock.user` is written only in mock mode |
| No token is stored by the app | Search for token and session storage | Sound: the app keeps no token; the cookie is set by the server |
| Every endpoint marked "Idem" in `docs/05` sends an `Idempotency-Key` | Each of the 18 endpoints found and its call checked | Sound: EP-CLS-02, EP-GRP-02, 05, 08, EP-PAY-02, 03, 07, 08, EP-SAF-02, 06, 09, EP-STF-07, EP-STU-02, 07, 08, EP-TXN-02, EP-WA-10, 11 all carry a key |
| An instructor's screens show no money | Search for `formatINR`, `_paise`, `₹` in the instructor screens and the instructor dashboard | Sound: none |
| Mock code is used only where allowed | Search for `@pulikkal/mock-api` | Sound: `main.tsx` (dynamic import, mock mode), `dev/`, test files and `test-utils.tsx` |
| No colour typed by hand in features and the shell; no motion tag outside `components/motion` | Searches of `docs/07` section 2 | Sound |

## Must fix

| # | Where | What | Rule |
|---|---|---|---|
| M-1 | `apps/web/src/features/admin/components/user.dialog.tsx` line 81 | The query key of the instructor list for a branch is `['admin', 'branch-instructors', slug]`; it does not start with `['b', slug, …]` | `docs/09` section 2.1: every branch key starts with `['b', slug, …]` |
| M-2 | `apps/web/src/features/money/pages/money.page.tsx` line 299 | The price per litre is worked out in a component: `(amount_paise * 1000) / litres_milli` | `docs/12` and `docs/09` section 2: no component adds, subtracts or derives money. The helper goes into `packages/shared/src/money.ts` |
| M-3 | `packages/mock-api/src/routes/` (four places) | The mock refuses by a business rule: already voided (`money.ts` 182, 242), last Super Admin (`admin.ts` 267), not a learning student (`classes.ts` 76, 122), no sender (`wa.ts` 558) | `docs/17` section 2.3 rule 1: the mock enforces no rule beyond the request schema. These errors come only through "fail next" |

## Should fix

| # | Where | What |
|---|---|---|
| S-1 | `apps/web/src/features/dashboard/components/DashboardCharts.tsx` lines 50 to 58 | Chart values are worked out by dividing paise by 100 inside the component. A helper in `packages/shared` should give the rupee figure for a chart |
| S-2 | `ClassesTab.tsx` 84, 121, 138; `dash.page.tsx` 73; `group-detail.page.tsx` 128, 152; `send-invites.dialog.tsx` 64; `dues.page.tsx` 70; `remind-many.dialog.tsx` 75 | A new key is made at each press. `docs/05` section 1 and `docs/09` (SCR-MY-STUDENTS: "With no answer the same key is kept for the next tap") ask that a retry after no answer keeps the same key. Not verified for these handlers: the retry path must be checked |

## Open for the architect

| # | Question |
|---|---|
| Q-1 | The mock also refuses sign-in (`auth.ts`: not registered, switched off, wrong login page, wrong branch) and uniqueness (`EXISTS` for branch slugs, codes, emails and category names). `docs/17` rule 1 says no rule beyond the schema. Are these data-integrity look-ups that stay, or are they fail-next only? |
