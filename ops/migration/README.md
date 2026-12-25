# School Student Data Migration (`P8-T10`, `P8-T11`)

Follow `docs/04-business-rules.md` §8 (`BR-IMP-07`) and `docs/15-setup-deploy-operations.md` §12 before importing real student sheets into staging (`P8-T10`) and production (`P8-T11`).

## 1. Prepare & Check Sheet Totals Before Uploading

Export each branch's Excel sheet as `.csv` (UTF-8), then run:

```powershell
node --experimental-strip-types ops/migration/prepare-opening-import.ts `
  --input <path-to-pulikkal-students.csv> `
  --branch pulikkal `
  --default-fee-paise 950000 `
  --max-classes 25
```

Repeat for `--branch branch2`.

Verify in the output folder (`<branch>-opening-out/`):
1. `totals-report.json`: `sum_total_fee_paise / 100`, `sum_amount_paid_paise / 100`, and `sum_classes_done` match your sheet totals.
2. `skipped.csv`: review and explain every skipped row (`duplicate`, `invalid phone`, `amount_paid > total_fee`, `classes_done > max_classes`) before uploading.

## 2. Dry Run on Staging (`P8-T10`) and Production Import (`P8-T11`)

1. Sign in as Super Admin on staging (`/b/pulikkal/students/import` and `/b/<branch2-slug>/students/import`).
2. Choose **Opening mode** (`mode = 'opening'`).
3. Upload the sheet (`.csv` or `.xlsx`), verify preview counts and mapping, and commit.
4. Compare the branch's Dashboard (`Current students`, `Outstanding`, total paid, and total classes) against `totals-report.json` before importing into production.
