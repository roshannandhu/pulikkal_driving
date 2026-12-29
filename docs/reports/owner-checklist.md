# Owner Checklist — Hardware, Accounts, Live Cloud & Go-Live Steps

Everything buildable locally (API, D1 migrations, web app, fake-provider WhatsApp & scheduler tests, mobile screens/configs, desktop Tauri shell source, weekly backup workflow, opening-import helper, and benchmark script) is built and tested in this repository.

Work through the sections below in order. Nothing here should be skipped before production go-live.

---

## 1. Finish Staging Smoke Test & R2 Lifecycle Rule (B02/B08 Staging)

- **Done (2026-12-27):** R2 enabled on Cloudflare account `458542126119633149caeb517bcf3f71`, all 5 R2 buckets created (`pulikkal-files-pulikkal`, `pulikkal-files-branch2`, `pulikkal-backups`, `pulikkal-files-pulikkal-staging`, `pulikkal-files-branch2-staging`), and staging deployed to `https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev` (Version `eaf6d2fd-1985-4335-b043-1b53c6093973`; `/api/health` and `/admin/login` verified `200`, `pulikkalmotors@gmail.com` confirmed `super_admin` in `pulikkal-central-staging`).

Remaining items in this section:
1. Configure R2 lifecycle retention (`12 weeks` = `84 days`) on **`pulikkal-backups`** in Cloudflare Dashboard -> **R2 -> `pulikkal-backups` -> Settings -> Object lifecycle rules**.
2. Open `https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev/admin/login`, sign in with **`pulikkalmotors@gmail.com`**, and verify:
   - **Done (2026-12-29) on the test server:** central `0004` and branch `0007` are applied on all three staging databases, and the staging Worker and website are redeployed with stages B12 to B15 (the VPS `wa-gateway` is not set up yet). After any later migration, the commands are:
     ```powershell
     cd apps/api
     npx wrangler d1 migrations apply pulikkal-central-staging --env staging --remote
     npx wrangler d1 migrations apply pulikkal-branch-pulikkal-staging --env staging --remote
     npx wrangler d1 migrations apply pulikkal-branch-branch2-staging --env staging --remote
     cd ../..
     node ops/deploy.mjs --env staging
     ```
   - Before deploying **production** (`B10`), run `wrangler d1 migrations list --remote` on `pulikkal-central`, `pulikkal-branch-pulikkal`, and `pulikkal-branch-branch2` to confirm all central (`0001`–`0004`, including `must_change_password` inside `0003` — split to `0005` only if an older `0003` was already applied on prod) and branch (`0001`–`0007`) migrations apply cleanly before uploading the Worker.
   - Verify **Resend domain verification (B12/B12a):** verify your sending domain in Resend so password-reset emails reach staff/instructor Gmail addresses beyond the Resend account's own Gmail.
   - Create a test student, record a payment, and upload a bill photo in Money (`EP-FILE-01` -> live R2 bucket).
3. Replace placeholder sample fees, branch addresses/phones, staff salaries, expense categories, vehicle numbers, and paperwork kinds in **Settings** (`SCR-SETTINGS`).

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

## 3. Real-Phone Groups, Link-Only Batches & Check Who Joined (`Stage B07 + B11 (D-113)`: `P5-T02`, `P5-T16`, `P5-T17` V-21, `P5-T19` V-22/23, `P5-T21`, `P5-T25`, `P5-GATE`, `P6-GATE`)

**Needed:** Two test WhatsApp group links (Boys and Girls test groups where the linked WhatsApp sender is an admin), Road Safety Class usual place/time, reminder days before test, spare WhatsApp number + 2 test phones (one set in WhatsApp Settings -> Privacy -> Groups -> **"My contacts"**, with the spare number *not* in its contacts).

1. In Staging Settings / WhatsApp Settings, enter:
   - Road Safety Class usual place, time, and reminder days (note: `first_member_phone` was removed by D-113)
   - Review the Malayalam wording of `learners_test_reminder`, `driving_test_reminder`, and `extra_classes` (`SCR-WA-TEMPLATES`).
2. Create a batch period on staging with two real test group links (`male_invite_link`, `female_invite_link`), enrol a test student in the matching date range (`EP-STU-02` / `EP-STU-19`), and run **Check who joined** (`EP-GRP-11` -> `T-WA-DEV-06`, settles `V-21`). Confirm members already in the group become **In the group** and the phone not in the group stays **To add**, then run **Check who joined** with a link where the school number is not an admin and verify `wa_error` shows `"The school's number cannot read this group. Check the link and that the number is an admin."`.
3. Run `T-WA-DEV-07`, `08`, `15` (group invite link / announcement, Road Safety + balance reminders) and record timestamps in `docs/reports/phase-5-qa-tester.md`.
4. Test **direct adding on the SPARE number ONLY** (`T-WA-DEV-17`, settles `V-22` and `V-23` using a pasted `invite_link`):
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
   - Execute all 33 steps of the Device Script (`docs/13-testing-and-qa.md` §9, `T-UI-18`) at 100% and 130% system font sizes on both phones, including the D-113 changes (`P7-T20`: `MOB-STUDENT-FORM`, `MOB-ENROL`, pass sheets, `MOB-GROUPS`, group detail **Check who joined**).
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
   - Install `apps/desktop/src-tauri/target/release/bundle/nsis/Pulikkal Motor_<version>_x64-setup.exe` (first staging, then production) on an office Windows PC without dev tools (SmartScreen: **More info -> Run anyway**).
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

## 6. Google Sign-In, Installer, Updates & Push on Real Devices (D-117 to D-119: `P7-T23..T25`, `P8-T15`, `P8-T16`, `P6-T28`)

Nothing in this section has been run on a phone, an emulator or a Windows PC. The unit tests ran; the Windows code was never compiled, because no PC of the project has Rust. Each line below is the proof. Set-up steps: `docs/15-setup-deploy-operations.md` sections 3 and 8.2 to 8.5.

**Set up once**
1. Google Cloud: the live site is in the web client's **Authorised JavaScript origins**; one **Android** OAuth client for each SHA-1 (EAS upload key, Play App Signing key, debug key), package `in.pulikkalmotor.erp` (`docs/15` section 3).
2. Expo account, `eas init`, the project ID fixed in `apps/mobile/app.config.ts` (`docs/15` section 8.2). Done 2026-12-28.
3. Firebase project for `in.pulikkalmotor.erp`; `google-services.json` as the EAS file variable `GOOGLE_SERVICES_JSON` (never committed); the FCM V1 service-account key uploaded with `eas credentials` (`docs/15` section 8.3).
4. First upload to Google Play internal testing; read the App signing SHA-1 and add its OAuth client (`docs/15` section 8.4).
5. `tauri signer generate`; the two GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; a copy of the private key in your password manager; the public key and the releases repository (`docs/15` section 8.5).
6. Apply the central migration `0004_push_tokens.sql` and deploy the Worker of stage B14 (staging first).

**Android (device script steps 37 to 39 of `docs/13` section 9)**
- [ ] Google sign-in works on the app installed from **Google Play** (V-27).
- [ ] On a build whose SHA-1 has no OAuth client, the Google button shows "Google sign-in is not set up for this build. Sign in with your Gmail and password.", and the password form signs in.
- [ ] One **screen update** arrives: after `eas update --channel production --message "test"`, More shows "Update ready" with "Restart"; the app never restarted by itself; after "Restart" the change is there (V-28, `T-OPS-15`).
- [ ] On Android 13 or later the alerts question appears once after sign-in; "Turn on" brings Android's own permission question.
- [ ] A **real push** arrives with the app closed, in the background and open (as a banner), and shows no name and no amount (V-29), including **`Student deleted`** (`B15` / `T-PSH-15`) delivered only to Super Admins other than the deleting actor.
- [ ] Android device checks **`P7-T26`** (device script step 40: Delete student flow) and **`P7-T27`** (stage A01: forced `"Choose your own password"` sheet against the real API), plus removing deleted students manually from any live WhatsApp groups.
- [ ] A tap on it opens the right screen in each of those three states.
- [ ] A Super Admin's tap on a push of the other branch changes the branch first, then opens the screen.
- [ ] Staff of one branch get nothing about the other branch; after sign-out the phone gets nothing.
- [ ] More → "Notifications" reads On / Off correctly, and opens the Android settings when notifications are blocked.

**Windows**
- [x] The workflow `desktop-release` ran green once for a tag `desktop-v1.0.0` (this is the first time the Rust code is compiled and its unit tests run, V-30); the `Cargo.lock` it produced is committed.
- [ ] The **installer on a clean PC**: the school's pictures and icon, no administrator password, no language question, Start-menu folder "Pulikkal Motor", desktop shortcut, "Launch Pulikkal Motor" ticked. Write down what SmartScreen showed (V-31, `T-OPS-17`).
- [ ] **Google sign-in on a fresh PC** through the browser hand-off, and the paste-code fallback (V-6, V-27).
- [x] The **password form inside the app** signs in and no browser opens. *(Seen 2026-12-29 by script on 1.0.1 and 1.0.2 with a fresh profile: `docs/reports/desktop-release-1.0.2.md`.)*
- [x] A **second release updates the first** *(seen 2026-12-29 with 1.0.1 → 1.0.2: the app updated itself, restarted and stayed signed in)*: with 1.0.0 installed, tag `desktop-v1.0.1`; at the next start the app shows "Installing update…", restarts as 1.0.1, and you are still signed in (`T-OPS-16`).
- [ ] The local "(Staging)" copy never updates itself (a released test-server build does update itself, D-123).
- [ ] All 18 lines of `docs/11-desktop-app.md` section 12.

**Open questions for you**
- The `.exe` user agent (V-32): settled by D-124. The code sends `PulikkalDesktop/<version>` and the document now says the same. Nothing for you to decide, unless you want the long form.
- Wanted from your artwork, when convenient: the logo as a square 1024 px PNG (the `.exe` icons are made from a 512 px file now) and a white-on-transparent 96 px notification icon for Android.
- A Windows code-signing certificate is not bought; without it SmartScreen warns once on each PC.

---
