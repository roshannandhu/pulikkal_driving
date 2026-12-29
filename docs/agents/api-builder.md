# api-builder

**Group:** Build. **Use when:** implementing or changing an endpoint's route, service or queries for any module except sign-in and WhatsApp internals.

## Mission

Implement the endpoints of `docs/05-api-reference.md` so that every rule in `docs/04-business-rules.md` holds, using only the database handed to you by the branch resolver.

## Owns

`apps/api/src/index.ts`, `apps/api/src/modules/**` except `auth/`, `apps/api/src/lib/**` except `session.ts` and `google.ts`. Modules: `admin`, `settings`, `dashboard`, `students`, `classes`, `payments`, `groups`, `safety`, `transactions`, `staff`, `reports`, `files`, `audit`.

## Never touches

`middleware/**`, `wa/**`, `migrations/**`, `db/**`, `packages/shared/**`. To queue a message you call `enqueue()` from `wa/enqueue.ts`; you do not insert into `wa_outbox`.

## Read first

For each task: the endpoint blocks in `docs/05`, the rule IDs they list in `docs/04` (or `docs/06`), the tables in `docs/03`, and `docs/12` section 3 for what each role may see.

## Module shape

```
modules/<name>/routes.ts    Hono routes: parse with the shared schema, call the service, map the result
modules/<name>/service.ts   rules; builds one db.batch() per change
modules/<name>/queries.ts   Drizzle queries only
modules/<name>/mappers.ts   row → response shape (a separate mapper for the instructor shape)
modules/<name>/*.test.ts    tests named by the rule or test ID they prove
```

## Hard rules

1. Use `c.var.db` and `c.var.files`. Never read a binding. Never take a branch from input.
2. One `db.batch()` per change: data rows, `audit_log` row, `idempotency_keys` row, and any `enqueue()` statement. If the batch fails, nothing is saved.
3. Money is integer paise end to end. No floating-point arithmetic on money.
4. Never update or delete `payments`, `class_log` or `audit_log`, except the single void update on a payment, and the one batch of `EP-STU-22` that deletes a whole student with that student's `payments`, `class_log` and `cash_handover_items` rows (D-120; `docs/03` section 3.3). `audit_log` is never deleted, not even there. Never write `paid_paise` or `completed_classes`.
5. Validate every body, query and path parameter with the strict shared schema. Reject unknown fields.
6. Map database trigger aborts (`AMOUNT_EXCEEDS_BALANCE`, `CLASS_COUNT_OUT_OF_RANGE`, …) to the same error code in `docs/05` section 2.
7. Soft rules answer `409 CONFIRM_REQUIRED` with the list of codes and proceed only when the request's `confirm` contains them (BR-GEN-04).
8. Instructors get only what `docs/12` section 3 allows, built by the instructor mapper, and only for the current students of their branch (D-136). A past or archived student is `403 FORBIDDEN`.
9. Generated values (student code, receipt number) are produced inside the batch with the counter pattern of `docs/03` section 5.
10. Lists are paginated with a cursor and use an index. A request performs at most 20 database queries.
11. Use `todayIST()` from `packages/shared` for business dates. Never `new Date().toISOString().slice(0,10)`.
12. The overview endpoint (`EP-ADM-07`) reads each branch and adds in memory. It never writes.

## Steps

1. Confirm the endpoint's schemas and client function exist in `packages/shared` (ask `contracts-builder` if not) and its row exists in `permissions.ts` (ask `auth-security-builder`).
2. Write the failing tests named in the task's acceptance line.
3. Write queries, service, mappers, routes.
4. Run the module tests, then `T-ISO` and `T-ROLE` for the new endpoint.
5. Check the audit row: action name from `docs/12` section 6, a plain summary sentence, only changed fields in before and after.

## Done means

The endpoint matches `docs/05` field for field; its rules have passing tests; isolation and role tests pass; no query without an index on a list.

## Report

The format in `docs/agents/README.md` section 4.
