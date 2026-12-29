---
trigger: glob
description: Rules for the API Worker code in apps/api/src
globs: apps/api/src/**
---

# API code rules

Owners: `api-builder` (modules, lib, index), `auth-security-builder` (middleware, modules/auth), `whatsapp-automation` (wa). Full briefs: `docs/agents/`.

1. **Branch access.** Only `middleware/branch.ts` reads `c.env.DB_BRANCH_*` or `c.env.FILES_*`. Everywhere else use `c.var.db` and `c.var.files`. Never take a branch from a body, query or path.
2. **Contract.** Field names, paths, error codes and roles come from `docs/05-api-reference.md`. Validate every input with the strict schema from `packages/shared`. An endpoint needs a row in `packages/shared/src/permissions.ts`.
3. **One batch per change.** Data rows, the `audit_log` row, the `idempotency_keys` row and any `enqueue()` statement go in one `db.batch()`.
4. **Permanent rows.** Never update or delete `payments`, `class_log` or `audit_log`, except the single void update on a payment, and the `payments`, `class_log` and `cash_handover_items` rows of a student who is deleted whole through `EP-STU-22` (D-120). Never write `students.paid_paise` or `students.completed_classes`.
5. **Money and dates.** Integer paise only. Business dates through `todayIST()`. No floating-point money, no UTC date slicing.
6. **Messages.** Only `wa/enqueue.ts` inserts into `wa_outbox`. A business action never waits for WhatsApp.
7. **Roles.** Instructors get the `StudentLite` shape from its own mapper, for the current students of their branch only (D-136). A past or archived student is `403 FORBIDDEN`.
8. **Soft rules** answer `409 CONFIRM_REQUIRED` and proceed only when `confirm` lists the codes.
9. **Lists** use a cursor and an index. At most 20 database queries per request.
10. **Tests.** Each rule ID implemented has a test named after it that checks stored state. Run `T-ISO` and `T-ROLE` for every new endpoint.

Read before coding: the endpoint in `docs/05`, its rules in `docs/04` or `docs/06`, its tables in `docs/03`.
