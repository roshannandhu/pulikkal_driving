# Owner Checklist — Hardware, Accounts, Live Cloud & Go-Live Steps

Everything buildable locally (API, D1 migrations, web app, fake-provider WhatsApp & scheduler tests, mobile screens/configs, desktop Tauri shell source, weekly backup workflow, opening-import helper, and benchmark script) is built and tested in this repository.

Work through the sections below in order. Nothing here should be skipped before production go-live.

---

## 1. Enable Cloudflare R2 & Finish Staging Deploy (unlocks B02/B08 Staging & B09/B10)

1. Open the **Cloudflare Dashboard** for account `458542126119633149caeb517bcf3f71` (`pulikkalmotors@gmail.com`) -> **R2 Object Storage** -> enable R2 (free tier).
2. Create the 5 required R2 buckets (`docs/15 §4.2`) from `apps/api`:
   ```powershell
   npx wrangler r2 bucket create pulikkal-files-pulikkal
   npx wrangler r2 bucket create pulikkal-files-branch2
   npx wrangler r2 bucket create pulikkal-backups
   npx wrangler r2 bucket create pulikkal-files-pulikkal-staging
   npx wrangler r2 bucket create pulikkal-files-branch2-staging
   ```
3. Confirm all 5 buckets appear:
   ```powershell
   npx wrangler r2 bucket list
   ```
4. Configure R2 lifecycle retention (`12 weeks` = `84 days`) on **`pulikkal-backups`** in Cloudflare Dashboard -> **R2 -> `pulikkal-backups` -> Settings -> Object lifecycle rules**.
5. Deploy staging (from repo root):
   ```powershell
   node ops/deploy.mjs --env staging --skip-tests
   ```
6. Open `https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev/admin/login`, sign in with **`pulikkalmotors@gmail.com`**, verify:
   - `GET /api/health` returns `{ ok: true, time }`
   - Create a test student, record a payment, and upload a bill photo in Money (`EP-FILE-01` -> live R2 bucket).
7. Replace placeholder sample fees, branch addresses/phones, staff salaries, expense categories, vehicle numbers, and paperwork kinds in **Settings** (`SCR-SETTINGS`).

---

## 2. Provision VPS & Link Real WhatsApp (`Stage B06`: `P4-T10`, `P4-T12`, `P4-T20`, `P4-GATE`)

**Needed:** 1 GB Ubuntu 24.04 VPS, WhatsApp SIM(s), 1 spare WhatsApp number (for tests), 2 test phones.

1. On the Ubuntu 24.04 VPS, copy `ops/vps/` (`setup.sh`, `wa-gateway.service`, `wa-gateway.env.example`, `wa-gateway-backup.sh`) and run `setup.sh` per `ops/vps/README.md` (`docs/15 §7`):
   - Sets up Node 22, service user `wagw`, `/var/lib/wa-gateway`, systemd auto-restart unit, nightly `sqlite3 .backup` cron, and UFW firewall with **SSH open only** (`T-OPS-09`).
   - Edit `/etc/wa-gateway.env`: set `API_BASE_URL=https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev` and `GATEWAY_SECRET=<same staging GATEWAY_SECRET>`.
2. Start and verify the service on VPS:
   ```bash
   sudo systemctl enable --now wa-gateway
   sudo systemctl status wa-gateway
   sudo ufw status verbose
   ```
3. On staging (`/admin/whatsapp`), link the WhatsApp test number by QR/code, **set daily limit `per_day = 30`** (warm-up limit) and keep **`adds_per_day = 0`** on every school number.
4. Run **`P4-T20`** (`T-WA-DEV-01..05, 09..14, 16`) against the spare number & two test phones, recording delivery timestamps in `docs/reports/phase-4-qa-tester.md`.
5. Complete the operational linking/relinking runbook notes in `docs/15-setup-deploy-operations.md` §11 (`P4-T10`, settles `V-8`).
6. Close **`P4-GATE`**.

---

## 3. Real-Phone Groups, Direct Adding & Reminders (`Stage B07`: `P5-T02`, `P5-T16`, `P5-T17` V-21, `P5-T19` V-22/23, `P5-T21`, `P5-GATE`, `P6-GATE`)

**Needed:** Staff phone per branch (first group member), Road Safety Class usual place/time, reminder days before test, spare WhatsApp number + 2 test phones (one set in WhatsApp Settings -> Privacy -> Groups -> **"My contacts"**, with the spare number *not* in its contacts).

1. In Staging Settings / WhatsApp Settings, enter:
   - `settings.groups.first_member_phone` per branch
   - Road Safety Class usual place, time, and reminder days
   - Review the Malayalam wording of `learners_test_reminder`, `driving_test_reminder`, and `extra_classes` (`SCR-WA-TEMPLATES`).
2. Create a batch period on staging and confirm real WhatsApp group creation (`T-WA-DEV-06`, settles `V-1` and `V-7`, and `V-21` read check).
3. Run `T-WA-DEV-07`, `08`, `15` (learner's test pass invite link, Road Safety + balance reminders, manual group announcement) and record timestamps in `docs/reports/phase-5-qa-tester.md`.
4. Test **direct adding on the SPARE number ONLY** (`T-WA-DEV-17`, settles `V-22` and `V-23`):
   - Temporarily set `adds_per_day = 20` on the **spare sender** only (keep school numbers at `0`).
   - Add test phone A (open) and test phone B (`My contacts`, spare number unsaved):
     - Confirm phone A is added (`In the group`), phone B fails with `ADD_REFUSED`, falls back to the invite link, and `SCR-GROUP-DETAIL` shows `"WhatsApp did not allow adding."`
     - **If WhatsApp blocks direct adding or cannot distinguish `ADD_REFUSED`, or restricts the spare number:** immediately set `adds_per_day = 0` on all senders, record the V-22 fallback in `docs/00-index.md` §7 and `docs/reports/phase-5-qa-tester.md`, and close `P5-T19` / `P5-T21` on invite links.
   - If `T-WA-DEV-17` passes, run **`T-WA-DEV-18` (`P5-T21`)** for **7 days** on the spare number keeping `adds_per_day = 20` (`Start Date` recorded in `docs/reports/phase-5-qa-tester.md`).
5. Once B07 real-phone checks and Section 1 R2 staging deploy pass, close **`P5-GATE`** and **`P6-GATE`**.

---

## 4. Android APK Build & 2-Phone Device Script (`Stage B09`: `P7-T01..T19`, `P7-GATE`)

**Needed:** Expo account (`eas-cli`), 1 small (`~360 x 640 dp`) and 1 large (`~412 x 915 dp`) physical Android phone.

1. Log in to EAS and get the Android keystore SHA-1 fingerprint (`apps/mobile`):
   ```powershell
   npm install -g eas-cli
   eas login
   cd apps/mobile
   eas credentials
   ```
2. In Google Cloud Console -> APIs & Services -> Credentials, create an **Android** OAuth 2.0 Client ID with:
   - Package name: `in.pulikkalmotor.erp`
   - SHA-1 fingerprint from `eas credentials`
3. Build the development client APK and staging preview APK:
   ```powershell
   eas build --profile development --platform android
   eas build --profile preview --platform android
   ```
4. Install both APKs on the small and large Android phones (`P7-T01..T14`):
   - Sign in with Google (`@react-native-google-signin/google-signin`), verify `/api/health`, Aeroplane mode offline rejection (`NFR-6`), and an OTA update (`eas update --channel preview --message "verify ota"`).
   - Execute all 33 steps of the Device Script (`docs/13-testing-and-qa.md` §9, `T-UI-18`) at 100% and 130% system font sizes on both phones.
   - Capture screenshots into `docs/reports/screens/`, complete `docs/reports/phase-7-*.md`, mark `P7-T01..T19`, and close **`P7-GATE`**.

---

## 5. Windows `.exe` Installer, Backups, Import & Go-Live (`Stage B10`: `P8-T01..T14`, `P8-GATE`)

**Needed:** Windows 10/11 PC for Rust/Tauri build + clean office Windows PC (never had dev tools), existing branch student sheets (`.csv`/`.xlsx`), Gmail addresses for all staff/instructors/vehicle in-charge, go-live date.

1. **Windows `.exe` Build & Check (`P1-T12`, `P8-T01`):**
   - On a Windows machine with Rust (stable MSVC) & Microsoft C++ Build Tools installed:
     ```powershell
     pnpm --filter @pulikkal/desktop tauri icon apps/desktop/src-tauri/icons/icon.png
     pnpm --filter @pulikkal/desktop tauri build --config src-tauri/tauri.staging.conf.json
     pnpm --filter @pulikkal/desktop tauri build
     ```
   - Install `apps/desktop/src-tauri/target/release/bundle/nsis/Pulikkal Motor_1.0.0_x64-setup.exe` (first staging, then production) on an office Windows PC without dev tools (SmartScreen: **More info -> Run anyway**).
   - Verify all 11 checks of `docs/11-desktop-app.md` §12 (`T-UI-19`), including the browser hand-off (`EP-AUTH-01/02`) and manual paste-code fallback (`V-6`).
2. **Deployed Staging Benchmark & Full-Width Responsive Check (`P8-T02..T06`):**
   - Capture/verify `360 / 768 / 1280 / 1920 px` checks against the deployed staging URL (`T-UI-01..17`) and slow-4G dashboard budget (`T-OPS-10..14`).
   - Run the scripted working-day benchmark against staging (`T-OPS-08`, `V-9`):
     ```powershell
     node ops/benchmark-day.mjs --base-url https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev --cookie "sid=<your-staging-cookie>"
     ```
     Verify Cloudflare Dashboard metrics show D1 reads `< 200,000`, D1 writes `< 5,000`, Worker requests `< 20,000`.
3. **Private GitHub Repo & Backup Restore Drill (`P8-T05`):**
   - Confirm the GitHub repository (`https://github.com/roshannandhu/pulikkal_driving`) is **Private**, then push local commits (`git push -u origin ...`).
   - Add GitHub Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
   - Run `.github/workflows/weekly-backup.yml` manually (`T-OPS-02`) and complete `ops/backup-restore-drill.md` (`T-OPS-03` scratch restore + `T-OPS-04` Time Travel).
4. **Malayalam Review & Staging Trial (`P8-T08`, `P8-T09`):**
   - Review all 12 Malayalam WhatsApp templates (`docs/06 §6`) and UI wording; save any agreed edits first.
   - Run all 31 steps of `docs/13-testing-and-qa.md` §11 (`P8-T09`) on staging.
5. **Production Deploy, Real Student Import & Go-Live (`P8-T07`, `P8-T10..T14`, `P8-GATE`):**
   - Prepare each branch's existing student CSV (`ops/migration/README.md`) with `ops/migration/prepare-opening-import.ts` and test an Opening-mode import dry run on staging (`P8-T10`), verifying fee/paid/classes totals match the original sheet.
   - Deploy production:
     ```powershell
     npx wrangler secret put GATEWAY_SECRET --env="" # in apps/api
     node ops/deploy.mjs --env production
     cd apps/api
     npx wrangler d1 execute pulikkal-central --remote --command="INSERT INTO users ..." # or seed-super-admin
     ```
   - On production, test 11 rapid sign-ins (`429 RATE_LIMITED`, `T-OPS-05`), verify real Google sign-in (`T-OPS-06`), configure branch settings/users/links, run real Opening-mode student import (`P8-T11`), switch VPS `/etc/wa-gateway.env` to production with warm-up limits (`per_day = 30`; `adds_per_day = 20` ONLY if `P5-T21` passed else `0`), install `.exe` & production APK (`eas build --profile production_apk --platform android`), and tick all 20 items of `docs/13 §12` (`P8-GATE` -> `P8-T14`).
