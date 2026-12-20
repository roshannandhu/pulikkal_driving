---
trigger: glob
description: Rules for the shared package used by the API, web and Android apps
globs: packages/shared/**
---

# Shared package rules

Owner: `contracts-builder`, except `src/permissions.ts` (`auth-security-builder`), `src/tokens.ts` (`design-system-builder`), `src/template-defaults.ts` (`content-writer`).

1. `docs/05-api-reference.md` is the contract. Schemas use its field names exactly and are strict (unknown keys rejected).
2. Types are inferred from the schemas. No hand-written duplicate types.
3. The only dependency is `zod`.
4. Pure functions only: no network, no storage, no environment variables, no machine time zone. `todayIST()` is UTC plus 330 minutes.
5. Money helpers never use floating-point arithmetic on paise.
6. Every helper has unit tests with edge cases.
7. A changed export affects three apps. Search `apps/api`, `apps/web` and `apps/mobile` and list what must change.
8. `permissions.ts` is one table (endpoint ID → roles). An endpoint without a row is denied and fails the matrix tests.
