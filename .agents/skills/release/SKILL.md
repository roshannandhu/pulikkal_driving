---
name: release
description: Deploy to staging or production in the documented order - tests, migrations on every database, web build, Worker deploy, smoke check - with the owner's confirmation for production. Use to release a finished phase or a fix.
---

# Release

Run as `devops-release` (brief: `docs/agents/devops-release.md`). Follow `docs/15-setup-deploy-operations.md` section 6; this is the short form.

**Before anything on production, tell the owner exactly what will change and wait for a yes.**

1. **Preconditions.** The phase gate is closed (no open `must fix`). CI is green on the commit being released. Note the commit.
2. **Staging first.** Run steps 3 to 7 for `staging`. Walk the changed screens there. For WhatsApp changes, test with the spare number.
3. **Backup point.** Note the current time (UTC) as the Time Travel restore point for each database that will receive a migration.
4. **Migrations.** Apply new files to the central database, then to **every** branch database, with the same branch files. Confirm each database reports the same latest migration.
5. **Build.** `pnpm --filter web build`. Check the bundle-size limit.
6. **Deploy.** `wrangler deploy` for the environment. The Worker and the web app go out together.
7. **Smoke check.** `GET /api/health`; sign in as a test user; open the dashboard of each branch; record and cancel a ₹1 payment on a test student in staging (never on production); check the gateway's last pull time.
8. **Gateway** (only when `apps/wa-gateway` changed): update the service on the VPS by the steps in `docs/15` section 7; confirm sessions reconnect without a new QR.
9. **Android** (only when `apps/mobile` changed): screen-only change → EAS Update to the channel; native change → new build.
10. **Windows app**: nothing to do unless `apps/desktop` changed; then build a new installer.
11. **Record.** Add to `docs/reports/releases.md`: date, environment, commit, migrations applied, who confirmed, smoke-check result.

**If something is wrong after deploy:** redeploy the previous Worker version. Migrations are forward-only; a bad migration is fixed with a new one, or by a Time Travel restore agreed with the owner (a restore overwrites the database, so data entered since the restore point is lost).

Never paste a secret into a command line that will be saved in history or a report.
