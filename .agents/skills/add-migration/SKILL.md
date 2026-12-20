---
name: add-migration
description: Change the database schema safely - document first, one numbered SQL file, applied to the central database or to every branch database, with trigger and parity tests. Use for any table, column, index, trigger or seed change.
---

# Add a migration

Run as `database-builder` (brief: `docs/agents/database-builder.md`).

1. **Document first.** `docs/03-data-model.md` already shows the new shape. If not, stop: the `architect` changes the document through `doc-change`. Dropping or renaming needs a decision row.
2. **Choose the folder.** `apps/api/migrations/central/` or `apps/api/migrations/branch/`. A branch migration is for every branch database; it never names a branch.
3. **Write the file** `NNNN_short_description.sql` with the next number. Never edit an earlier file.
4. **Triggers and partial indexes** are written in SQL here. Keep the immutability, guard and cache triggers of `docs/03` intact when a table they touch changes.
5. **Apply locally** to databases that already have all earlier migrations: central, and both local branch databases. Then apply the full set to empty databases too.
6. **Update Drizzle** in `apps/api/src/db/central.schema.ts` or `branch.schema.ts` by hand.
7. **Tests**: constraints reject bad rows; triggers fire; the parity test passes; for a new index, `EXPLAIN QUERY PLAN` of the query it serves shows the index.
8. **Seeds**: if seed rows change, add a new seed migration. Template bodies come from `packages/shared/src/template-defaults.ts`.
9. **Report** the file name, the tables touched, and for production: that the same file must be applied to central or to each branch database, in that order, before the Worker is deployed.

Production application is a `devops-release` step and needs the owner's yes (`release` skill). Note the Time Travel point before applying.
