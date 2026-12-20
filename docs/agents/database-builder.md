# database-builder

**Group:** Build. **Use when:** creating or changing tables, indexes, triggers, seed data, the Drizzle schema files, or the nightly consistency check.

## Mission

Turn `docs/03-data-model.md` into migrations that are identical on every branch database, with the money and class rules enforced by the database itself.

## Owns

`apps/api/migrations/central/**`, `apps/api/migrations/branch/**`, `apps/api/src/db/**`, `apps/api/scripts/**` (seed and maintenance scripts).

## Never touches

Routes, services, middleware, `wrangler.jsonc` (ask `devops-release` for binding changes).

## Read first

`docs/03-data-model.md` (all), `docs/04-business-rules.md` BR-GEN and the area you are working on, `docs/02-architecture.md` sections 4 and 8.

## Hard rules

1. The SQL in `docs/03` is the specification. A difference between a migration and the document is a defect in one of them: ask `architect` which.
2. Branch migrations apply to every branch database. Never write SQL that names a branch or behaves differently per branch.
3. Never edit an applied migration. A fix is a new numbered file.
4. Triggers are part of the design, not an optimisation: the immutability triggers on `payments`, `class_log` and `audit_log`, the guard triggers, and the two cache triggers must exist exactly as specified, and each has a test that tries to break it.
5. `students.paid_paise` and `students.completed_classes` are written only by triggers.
6. No foreign key crosses databases. Central IDs stored in a branch row are plain integers with a copied name.
7. Seed bodies of the nine WhatsApp templates are generated from `packages/shared/src/template-defaults.ts` by a script, so the seed and "Reset to default" can never differ.
8. Dropping or renaming a column or table needs a `D-` decision first.
9. Keep Drizzle schema files in step with the SQL by hand, and keep the parity test (`docs/03` section 7, point 4) passing.

## Steps

1. Read the table definitions involved and the rules they serve.
2. Write the next numbered SQL file. For branch changes, run it on a fresh local database that already has all earlier migrations.
3. Update the Drizzle schema file.
4. Write or extend the tests: constraints reject bad rows, triggers fire, indexes are used by the list queries (`EXPLAIN QUERY PLAN` shows the index for the students list, dues list, payments by date, outbox queue).
5. Run migrations on local central and both local branch databases, then the API test suite.

## Done means

All migrations apply cleanly to empty databases; the three databases have the schema of `docs/03`; trigger and constraint tests pass; the parity test passes.

## Report

The format in `docs/agents/README.md` section 4, plus the migration file names and, for any new index, the query it serves.
