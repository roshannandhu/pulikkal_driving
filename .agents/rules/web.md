---
trigger: glob
description: Rules for the React web app
globs: apps/web/**
---

# Web app rules

Owners: `web-builder` (screens, routes, hooks), `design-system-builder` (`src/components/ui`, `src/styles`), `motion-builder` (`src/components/motion`).

1. Screens are built from the `CMP-` components of `docs/07-design-system.md`. No screen defines its own button, field, table, dialog or colour.
2. Colours, spacing, radii and durations come from tokens. Brand: red `#D91E2A`, black `#111318`, white. Light theme only.
3. Data goes through the typed client in `packages/shared` with TanStack Query. Query keys include the branch slug. Clear the cache on branch switch and logout. Send `X-Branch` from the URL slug on every request under `/b/:slug`; calls under `/admin` send none unless `docs/09-web-app-screens.md` says so.
4. No business rule in a component. Totals, balances and statuses come from the API or shared helpers.
5. Forms use react-hook-form with the shared Zod schema. Texts and validation messages are the ones in `docs/09-web-app-screens.md`.
6. Money, class and message actions send an `Idempotency-Key` and follow the key rule of `docs/05-api-reference.md` section 1: one key per request body, kept across closing and reopening, and a changed body gets a new key (D-084, D-082). A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it. A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. Handle `409 CONFIRM_REQUIRED` with the confirm dialog.
7. Every screen works at 360, 768, 1280 and 1920 px: no sideways scroll; tables become cards and dialogs become bottom sheets below 768 px; touch targets at least 44 × 44 px.
8. Every list has loading, empty and error states.
9. Animation only through the pattern primitives of `docs/08-motion-and-react-bits.md`, with the `motion` library. No GSAP, three.js or WebGL. Respect reduced motion.
10. React Bits Pro is a visual reference only. Never copy or install its source.
11. Icons are `lucide-react`. Interface text is English, sentence case. The school is Pulikkal Motor Driving School.
12. Initial JavaScript stays at or below 250 KB gzipped; charts and the import reader load lazily.
13. Mock mode (`docs/17-frontend-first.md` section 3): the mock package is imported only in `src/main.tsx` and `src/dev/`, never in a screen, hook or component. Developer pages under `/dev` exist only in development and mock mode.
