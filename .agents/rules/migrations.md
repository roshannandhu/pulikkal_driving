---
trigger: glob
description: Rules for database migrations and Drizzle schema files
globs: apps/api/migrations/**, apps/api/src/db/**, apps/api/scripts/**
---

# Database rules

Owner: `database-builder`. Brief: `docs/agents/database-builder.md`. Specification: `docs/03-data-model.md`.

1. The SQL in `docs/03` is the specification. If a migration must differ, stop and ask `architect`.
2. `migrations/branch/` is applied to **every** branch database. Never write SQL that names a branch or behaves differently per branch.
3. Never edit an applied migration file. A fix is a new numbered file.
4. The triggers in `docs/03` sections 3.4, 3.5 and 3.10 must exist exactly: immutability of `payments`, `class_log`, `audit_log`; the guard triggers; the two cache triggers.
5. Only triggers write `students.paid_paise` and `students.completed_classes`.
6. No foreign key crosses databases.
7. Dropping or renaming a column or table needs a decision in `docs/16-decisions-log.md` first.
8. Keep `central.schema.ts` and `branch.schema.ts` in step with the SQL; the parity test must pass.
9. Default WhatsApp template bodies in the seed are generated from `packages/shared/src/template-defaults.ts`.
10. Use the `add-migration` skill for every schema change.
