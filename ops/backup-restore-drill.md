# Backup & Restore Drill (`P8-T05`, `T-OPS-02..04`)

Follow `docs/15-setup-deploy-operations.md` §9 after enabling Cloudflare R2 and deploying to staging/production.

## 1. Automated Weekly Export (`T-OPS-02`)

1. Ensure GitHub Actions repository secrets exist (in the private repository):
   - `CLOUDFLARE_API_TOKEN` (D1 Read/Edit + R2 Storage Edit on account `458542126119633149caeb517bcf3f71`)
   - `CLOUDFLARE_ACCOUNT_ID` = `458542126119633149caeb517bcf3f71`
2. Set an R2 Object Lifecycle rule on `pulikkal-backups` to expire objects after `84` days (`12 weeks`).
3. Trigger **Actions -> weekly-backup -> Run workflow** manually (`workflow_dispatch`) to verify:
   - `pulikkal-central.sql.gz`, `pulikkal-branch-pulikkal.sql.gz`, and `pulikkal-branch-branch2.sql.gz` exist under `<YYYY-MM-DD>/` in `pulikkal-backups`.

## 2. Scratch Database Restore Drill (`T-OPS-03`)

```powershell
npx wrangler r2 object get pulikkal-backups/<YYYY-MM-DD>/pulikkal-branch-pulikkal.sql.gz --file drill.sql.gz --remote
gzip -d drill.sql.gz
npx wrangler d1 create pulikkal-restore-test
npx wrangler d1 execute pulikkal-restore-test --remote --file=drill.sql
```

Compare counts across the scratch database and live `pulikkal-branch-pulikkal`:

```sql
SELECT 'students', COUNT(*) FROM students UNION ALL
SELECT 'payments', COUNT(*) FROM payments UNION ALL
SELECT 'class_log', COUNT(*) FROM class_log UNION ALL
SELECT 'transactions', COUNT(*) FROM transactions UNION ALL
SELECT 'paid_total', SUM(paid_paise) FROM students;
```

**Verify trigger order:** inspect `drill.sql` to confirm `CREATE TRIGGER` statements appear *after* `INSERT INTO payments` and `INSERT INTO class_log` (otherwise importing rows would re-fire triggers and double `students.paid_paise` / `students.completed_classes`). Delete the scratch DB afterwards:

```powershell
npx wrangler d1 delete pulikkal-restore-test
```

## 3. Time Travel Drill (`T-OPS-04`, Staging Only)

```powershell
npx wrangler d1 time-travel info pulikkal-branch-pulikkal-staging
npx wrangler d1 time-travel restore pulikkal-branch-pulikkal-staging --timestamp=<ISO-timestamp-1h-earlier>
```

Confirm rows match that earlier timestamp and record the date + outcome in `docs/16-decisions-log.md`.
