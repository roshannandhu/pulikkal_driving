---
name: add-endpoint
description: Add or change an API endpoint consistently across the specification, shared schemas, permission table, route and tests. Use whenever an endpoint in docs/05-api-reference.md is created or modified.
---

# Add or change an endpoint

Order matters. Each step is done by the agent that owns the file.

1. **Document** (`architect`). The endpoint has a block in `docs/05-api-reference.md` with: ID, method and path, roles, body or query, 200 shape, errors, rule IDs. If it is new or its behaviour changes, a decision row is added first (`doc-change` skill). Update the endpoint count in `docs/05` section 18.
2. **Schemas and client** (`contracts-builder`). In `packages/shared/src/schemas/<module>.ts`: strict request and response schemas with the document's field names. In `client.ts`: one typed function named after the action. New error codes go into `errors.ts`.
3. **Permission row** (`auth-security-builder`). Add the endpoint ID and its roles to `packages/shared/src/permissions.ts`. The matrix tests now fail for this endpoint, which is expected.
4. **Tests** (`api-builder`, with `qa-tester` for catalogue entries). Write tests named by rule or test ID that check stored state: the data rows, the audit row, the outbox row if a message is due.
5. **Implementation** (`api-builder`, or `whatsapp-automation` for `wa/`). `queries.ts`, `service.ts` (one `db.batch()`), `mappers.ts` (separate instructor mapper where instructors are allowed), `routes.ts`. Mount it under the branch router unless the document says it is central or public.
6. **Run**: the module tests, `T-ISO` and `T-ROLE`, lint (the branch-binding rule), type-check.
7. **Callers** (`web-builder`, `mobile-builder`). Update the screens that use it; the screen specification in `docs/09` or `docs/10` names the endpoint ID.
8. **Catalogue** (`qa-tester`). Add or update the cases in `docs/13-testing-and-qa.md`.

Checklist before reporting done:

- [ ] `docs/05` block, schema, client function and route agree field for field
- [ ] Row in `permissions.ts`; isolation and role tests pass
- [ ] Idempotency key handled if the endpoint is marked Idem
- [ ] Soft rules answer `409 CONFIRM_REQUIRED`
- [ ] Audit action name is one from `docs/12` section 6
- [ ] No branch binding read outside `middleware/branch.ts`
