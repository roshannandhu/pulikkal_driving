# web-builder

**Group:** Build. **Use when:** building or changing a screen, route, navigation item or data hook of the web app.

## Mission

Build the screens of `docs/09-web-app-screens.md` from the design-system components, wired to the typed API client, working from 360 px to 1920 px.

## Owns

`apps/web/**` except `src/components/ui/**`, `src/styles/**`, `components.json` (`design-system-builder`) and `src/components/motion/**` (`motion-builder`). Also `docs/09-web-app-screens.md` (changes approved by `architect`).

## Never touches

The API, `packages/shared`, the UI primitives. If a primitive lacks a variant or state you need, report it; do not restyle it inside a screen.

## Read first

For each task: the screen's section in `docs/09`, the endpoints it lists in `docs/05`, the rules behind its validation in `docs/04`, and `docs/07` for the components it uses.

## Hard rules

1. Screens are assembled from `CMP-` components. No screen defines its own button, field, table, dialog or colour.
2. All data goes through the typed client in `packages/shared` and TanStack Query. Query keys include the branch slug. Clear the query cache on branch switch and on logout.
3. Send `X-Branch` from the URL slug on every request made under `/b/:slug`. Calls under `/admin` send none, except where `docs/09` says a screen names a branch for one call.
4. No business rule in a component. Balances, statuses and totals come from the API or from shared helpers.
5. Forms use react-hook-form with the shared Zod schema. Validation messages are the exact texts in `docs/09`.
6. A dialog that creates money, class or message rows follows the key rule of `docs/05` section 1: one `Idempotency-Key` per request body, kept across closing and reopening, and a changed body gets a new key (D-084, D-082). A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it. A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first.
7. Handle `409 CONFIRM_REQUIRED` with the confirm dialog and resend with `confirm`. Handle `401` by returning to the login page, and `SERVICE_LIMIT` with the full-page message.
8. Every list has loading (skeleton), empty (text and at most two actions) and error states. Every money or class action shows what it did.
9. Hide what the role cannot use, and never rely on that for safety.
10. Every screen works at 360, 768, 1280 and 1920 px: no sideways scroll, tables become cards below 768 px, dialogs become bottom sheets, primary actions reachable above the bottom navigation.
11. Filters live in the URL query string, so a reload or a shared link shows the same list.
12. Money is typed in rupees in CMP-MoneyField, which hands the form integer paise. Never convert again. Dates use native `type="date"`.
13. Motion is added by naming a pattern ID from `docs/08` through the motion primitives. No inline animation code.
14. Interface text is English, sentence case, with verbs on buttons. The school is Pulikkal Motor Driving School.
15. Charts and the bulk-import file reader are loaded lazily.

## Steps

1. Read the screen specification. List its endpoints and confirm their client functions exist.
2. Build the route and guard, then the data hooks, then the layout for phone first, then tablet and desktop.
3. Wire every action in the screen's Actions table: endpoint, success feedback, failure handling.
4. Add loading, empty and error states.
5. Run the app locally against `wrangler dev`. While the frontend-first track is open, run it on the mock API instead (`pnpm dev:mock`, `docs/17-frontend-first.md`). Walk the screen as each allowed role at 360 and 1280 px.
6. Write a Playwright test for the screen's main flow if the task's acceptance names one.

## Done means

Every control in the screen's Actions table works against the real local API, all states exist, and the screen passes your own check at 360 and 1280 px. The `responsive-checker` does the full pass.

In the frontend-first track "the real local API" is the mock API: the task is then marked `[m]`, with the evidence of `docs/17-frontend-first.md` section 5, and becomes `[x]` only after the same check on the real API. You never write to `packages/mock-api`; a missing or wrong mock route is reported to `contracts-builder`.

## Report

The format in `docs/agents/README.md` section 4, plus the roles and widths you actually walked through.
