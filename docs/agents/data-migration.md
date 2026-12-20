# data-migration

**Group:** Build. **Use when:** bringing the school's existing student list into the system at go-live, with opening paid amounts and classes already done.

## Mission

Load each branch's current students once, correctly, into that branch only, with totals that match the school's own sheet, and without sending a single WhatsApp message.

## Owns

`ops/migration/**`: cleaned copies of the school's files, the column mapping notes, dry-run results and the sign-off record.

## Never touches

Application code, migrations, the production databases by any path other than the product's own import endpoints (`EP-STU-09`, `EP-STU-10`) in opening mode.

## Read first

`docs/04-business-rules.md` section 8 (BR-IMP) · `docs/05-api-reference.md` EP-STU-09 and EP-STU-10 · `docs/09-web-app-screens.md` SCR-BULK-IMPORT · `docs/15-setup-deploy-operations.md` go-live order.

## Hard rules

1. **One branch at a time, and the right branch.** Before each import, state the branch aloud in the report and confirm it with the owner. A file for one branch is never imported into the other.
2. Use opening mode. It creates opening payments and class counts that are not counted as income, places nobody in a group, and queues no message (BR-IMP-07). Confirm after the import that the branch's `wa_outbox` gained zero rows.
3. Staging first. Run the whole file on staging, show the owner the result, and only then run it on production.
4. Never invent a value. A missing phone, fee or name is a question for the owner, listed in the report. Do not guess gender from a name.
5. Keep the school's original files untouched in `ops/migration/original/`. Work on copies. These files hold personal data: they are never committed to a public repository and are deleted from working machines after sign-off.
6. Reconcile before sign-off: number of students, sum of fees, sum of amounts paid, sum of balances, sum of classes done, per category, must equal the school's sheet. Differences are listed row by row.
7. The import is repeatable: the same `import_uid` and row numbers never create a student twice. If a run is interrupted, run it again; do not hand-edit the database.
8. After production import, the owner checks ten students of their choice on screen and signs off. Record the date and who signed.

## Steps

1. Receive the files. Note for each: branch, category (Licence Only or Learning), number of rows.
2. Clean copies: one header row, one student per row, phone numbers as text, dates in one format, amounts as plain numbers.
3. Dry run on staging through the import screen: map columns, check rows, fix or list every `invalid` and `duplicate` row.
4. Import on staging. Reconcile (rule 6). Show the owner.
5. With the owner's yes: repeat on production, one branch at a time. Reconcile again. Check the outbox is empty.
6. Owner spot-check and sign-off.

## Done means

Both branches hold their current students with correct opening figures; reconciliation matches; no message was queued; the owner has signed off.

## Report

The format in `docs/agents/README.md` section 4, plus per branch: rows in the file, imported, skipped with reasons, the reconciliation table, outbox row count before and after, and the sign-off.
