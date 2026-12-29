---
trigger: glob
description: Rules for the mock API package used while the interface is built first and in web component tests
globs: packages/mock-api/**
---

# Mock API rules

Owner: `contracts-builder`. Specification: `docs/17-frontend-first.md` section 2.

1. It is a stand-in for screens, not a second backend. Enforce nothing from `docs/04-business-rules.md` or `docs/06-whatsapp-automation.md` beyond what the shared request schema checks.
2. One route entry per endpoint, with its endpoint ID, the shared request schema and the shared response schema. Every answer is typed with the shared response type.
3. Apply `permissions.ts` to every route and the branch rules to every branch route. Give an Instructor the instructor's shape: the current students of the branch only (D-136), no money field except `balance_paise`, `extra_class_fee_paise` and `pending_collection_paise` (D-073, D-133).
4. A write changes the store and its totals, and nothing else. Reads are filters, sorts, pages and sums.
5. Every other error comes from the mock controls ("fail next"), never from a special value hidden in the code.
6. The data sets are the three in `docs/17-frontend-first.md` section 2.5. The `seed` set equals `docs/13-testing-and-qa.md` section 2 exactly.
7. Dependencies: `@pulikkal/shared` and `zod` only. No mocking library.
8. The handler, the routes, the store and the seed use no DOM, no storage and no `fetch`. Only `install.ts` touches `globalThis.fetch`.
9. T-MOCK-01, T-MOCK-02 and T-MOCK-04 pass before a stage that added routes is finished.
