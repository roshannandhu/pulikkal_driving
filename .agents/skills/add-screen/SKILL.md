---
name: add-screen
description: Build or change one web screen from its specification in docs/09-web-app-screens.md - route, data, layout for phone and desktop, actions, states, motion. Use with a screen ID such as SCR-DUES.
---

# Build a web screen

Run as `web-builder` (brief: `docs/agents/web-builder.md`). Input: a screen ID.

1. **Read** the screen's section in `docs/09`: purpose, roles, data, layouts, components, actions, states, validation messages, motion. Read the endpoints it names in `docs/05`.
2. **Check parts exist**: every `CMP-` component it lists (`components/ui`), every motion primitive (`components/motion`), every client function (`packages/shared`). Anything missing is reported as `blocked` to its owner.
3. **Route and guard**: add the path from the route table with its role guard and redirect.
4. **Data hooks**: TanStack Query with keys that include the branch slug; mutations invalidate the keys listed in `docs/09`.
5. **Layout, phone first** (360 px), then 768, 1024, 1280 and 1920 px. The fixed sidebar starts at 1024 px and the wide layout at 1280 px (`docs/07-design-system.md` section 3). Tables become cards below 768 px; dialogs become bottom sheets.
6. **Actions**: wire each row of the Actions table: variant, endpoint, success feedback, failure handling. Money, class and message actions follow the `Idempotency-Key` rule of `docs/05-api-reference.md` section 1: one key per request body, kept across closing and reopening, and a changed body gets a new key (D-084, D-082). A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it. Handle `409 CONFIRM_REQUIRED`.
7. **States**: skeleton while loading; empty state with its text and at most two actions; error state with retry.
8. **Validation**: the shared Zod schema; messages word for word from `docs/09`.
9. **Motion**: only the pattern IDs listed for the screen.
10. **Walk it** locally against `wrangler dev` as each allowed role at 360 and 1280 px, keyboard only at 1280. While the frontend-first track is open, walk it in mock mode (`pnpm dev:mock`) and see every failure text and state with the mock controls (`docs/17-frontend-first.md` section 5).
11. **Report**, then ask the orchestrator for a `check-responsive` pass.

Checklist:

- [ ] No literal colour, spacing or duration in the screen
- [ ] No business rule computed in the screen
- [ ] Filters in the URL query string
- [ ] No sideways scroll at 360 px with a 40-character name and `₹10,00,000`
- [ ] Primary action reachable above the bottom navigation on phones
