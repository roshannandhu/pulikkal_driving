# 15 · Setup, deploy and operations

Owner agent: `devops-release`. Architecture: `02`. Secrets list: `12`, section 9. Free-plan limits: `02`, section 10.

Commands are written for a terminal in the repository root unless a folder is named. Where an option may differ between tool versions, the text says "check with `--help`". Nothing here is run until the owner has created the accounts in section 1 (`P1-T01`).

## 1. What the owner must provide

| # | Item | Needed for | When |
|---|---|---|---|
| 1 | Cloudflare account (free plan) | API, web app, databases, files | Before Phase 1 |
| 2 | Google Cloud project | The "Sign in with Google" button | Before Phase 1 |
| 3 | A web address: either a domain added to Cloudflare, or the free `workers.dev` address | `<APP_DOMAIN>` | Before Phase 1 (a domain is recommended, see 4.7) |
| 4 | Name of the second branch | Replaces the placeholder `branch2` | Before Phase 1 |
| 5 | Gmail address of the owner, and of each staff member, instructor and Vehicle In-charge (D-109) | Logins | Owner: Phase 1. Others: before go-live |
| 6 | Default fees per licence class | `settings.licence_classes` | Before Phase 2 ends |
| 7 | A VPS: 1 GB RAM, 1 vCPU, 20 GB disk, Ubuntu 24.04 (section 7); **or** a free Render account and a free UptimeRobot account (section 7A, D-128) | WhatsApp gateway | Before Phase 4 |
| 8 | WhatsApp SIM(s): one for both branches or one per branch, ideally numbers already used on WhatsApp for some time | Sending messages | Before Phase 4 |
| 9 | Removed (D-113): no first member is needed, because the software no longer creates groups | | |
| 10 | The existing student sheet (Excel) with fee paid and classes done | Opening import | Before go-live |
| 11 | A private GitHub repository | Source code and the weekly backup job | Before Phase 1 |
| 12 | Google Play developer account | Play Store release | Later; not needed for the APK |
| 13 | A spare WhatsApp number and two test phones | The tests on real phones (`13` section 7). Direct adding to groups is proved on the spare number for seven days before any number of the school uses it (V-22); one test phone is set so that only its contacts can add it to groups | Before Phase 4, and again in Phase 5 |
| 14 | The vehicles of each branch: number, name and fuel (petrol or diesel) | `settings.vehicles`, typed on the Settings screen; the list is empty until then (D-110) | Before Phase 6 ends |
| 15 | The kinds of paperwork the school does, with the fee of each | `settings.paperwork_kinds`; the seeded fees are placeholders (D-108) | Before Phase 6 ends |
| 16 | The owner's Gmail address `pulikkalmotors@gmail.com`, a refresh token for it with the scope `gmail.send`, and the client secret of the Google Web client (section 3, step 6) | The "Forgot password" email (D-115) and the sign-in code (D-131), sent through the Gmail API (D-132). No domain is needed | Before password sign-in is used in production |
| 17 | An Expo account (free), made by the owner | Screen updates and push of the Android app (D-118, D-119; section 8.2) | Before the first Play build |
| 18 | A Firebase project (free) for the Android package `in.pulikkalmotor.erp` | Push on Android (D-119; section 8.3) | Before the first Play build |
| 19 | The updater key of the `.exe`, made once with `tauri signer generate`, and a GitHub repository for the released files | The `.exe` updating itself (D-118; section 8.5) | Before the first `.exe` release |
| 20 | Optional: a Windows code-signing certificate | Removes the "Windows protected your PC" warning (D-117; section 8.5). Not needed to start | Later, if wanted |
| 21 | Optional: the logo as a square 1024 px PNG, and a white-on-transparent 96 px notification icon, both from the owner's artwork | Sharper `.exe` icons (the file used now is 512 px) and the Android notification icon (only the red colour is set now) | Later, if wanted |

## 2. Monthly cost

Estimates; prices are checked on the day of purchase.

| Item | Cost | Note |
|---|---|---|
| Cloudflare Workers, D1, R2 | ₹0 | Free plan; limits in `02`, section 10 |
| VPS for WhatsApp | About ₹400 to ₹600 a month | The only fixed monthly cost. Not needed when the gateway runs on Render (next row) |
| Render (free web service) and UptimeRobot (free monitor), instead of the VPS | ₹0 | D-128. The limits of both free plans are checked at setup (section 13, point 15; V-34) |
| Domain name | About ₹800 to ₹1,200 a year | Not needed if the `workers.dev` address is used |
| Google sign-in | ₹0 | |
| Gmail API (reset and sign-in emails) | ₹0 | About 500 mails a day for a free Gmail account (V-26); verify the current allowance at build time |
| GitHub private repository and Actions | ₹0 | Free allowance is far above one weekly job |
| Expo EAS builds and updates | ₹0 | Free plan has a monthly build allowance; verify the current number at build time |
| Google Play developer account | US$25 once | Only for a Play Store release |
| Cloudflare paid plan (optional) | US$5 a month | Only if a free limit is reached; no code change |
| Code-signing certificate (optional) | Yearly fee, varies by vendor | Only to remove the Windows warning (`11`, section 9) |

## 3. Google sign-in setup

Done once in the Google Cloud console by the owner or `devops-release`. Menu names change from time to time; the items to create do not.

1. Create a project, for example "Pulikkal Motor ERP".
2. Configure the **OAuth consent screen**: user type External; app name "Pulikkal Motor"; support email; scopes `openid`, `email`, `profile` and, for the emails of D-132, `https://www.googleapis.com/auth/gmail.send`. Under "Branding": home page `https://<APP_DOMAIN>`, privacy policy `https://<APP_DOMAIN>/privacy` (D-140; the staging address until go-live), developer contact `pulikkalmotors@gmail.com`, the site's domain among the authorised domains, and **no logo** (a logo makes Google review the app before it can be published). "Publish app" stays disabled until the home page and privacy policy links are set. Publish it (status "In production"; under "Testing" the Gmail refresh token dies in 7 days and mail stops) so any listed staff Gmail can sign in. Only users in the `users` table get past the API, whatever Google allows.
3. Create an OAuth client of type **Web application**. Authorised JavaScript origins:
   - `https://<APP_DOMAIN>`, the live site. **It must be in this list**, exactly as people open it (with `https://`, no path, no slash at the end): without it the Google button fails on the live site and in the `.exe`, whose Google sign-in happens on the live site in the browser (D-117)
   - the staging address
   - `http://localhost:5173` and `http://localhost`
   No redirect URI is needed. Its client ID is `<GOOGLE_WEB_CLIENT_ID>`: set it as the Worker variable `GOOGLE_WEB_CLIENT_ID`, the web build variable, and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` for Android.
4. Create OAuth clients of type **Android**, **one for each signing key** (D-117). Each has the package name `in.pulikkalmotor.erp` and one SHA-1. An app signed with a key that has no client shows "Google sign-in is not set up for this build. Sign in with your Gmail and password." There are three keys:

   | Key | Signs | Where to find its SHA-1 |
   |---|---|---|
   | EAS upload key | Every build EAS makes: the APK shared by link, and the bundle uploaded to Google Play | In `apps/mobile`: `eas credentials` → Android → the build profile → "Keystore". Copy "SHA1 Fingerprint" |
   | Google Play App Signing key | The app people install from Google Play. Google signs it again with its own key, so its SHA-1 differs from the upload key's | Play Console → the app → "Test and release" → "App integrity" → "App signing" → "App signing key certificate" → "SHA-1 certificate fingerprint". It exists after the first upload (section 8.4) |
   | Debug key | A build made on a developer's PC | `keytool -list -v -keystore %USERPROFILE%\.android\debug.keystore -alias androiddebugkey -storepass android -keypass android`, line "SHA1" |

   For each: Google Cloud console → "APIs & Services" → "Credentials" → "Create credentials" → "OAuth client ID" → type "Android" → the package name and the SHA-1 → "Create". Nothing is copied back into the app, and no new build is needed: Google only has to know the key. A change may take a few minutes to work. These clients only tell Google the app is allowed; the tokens the app sends still carry the **web** client ID (`02`, section 6.5). Whether the Play build signs in is checked on a real phone (V-27).
5. **No "Desktop app" client.** The `.exe` signs in on the web page in the system browser (`11`, section 5). The password form of the `.exe` needs nothing from Google (D-117).
6. **Email through the Gmail API (D-132).** Done once, signed in to Google as `pulikkalmotors@gmail.com`, in the same project:
   1. "APIs & Services" → "Library" → "Gmail API" → "Enable".
   2. Check that the consent screen of step 2 has the scope `gmail.send` and stays "In production". The page may warn that the app is unverified: that warning appears only to the person who mints the token in step 6.5. `gmail.send` is a sensitive scope; a school's own mailbox sending its own mail does not need Google's verification to keep working.
   3. On the **Web application** client of step 3 add the authorised redirect URI `https://developers.google.com/oauthplayground`.
   4. Copy the client's **Client secret** (the Client ID is `GOOGLE_WEB_CLIENT_ID`).
   5. Open Google OAuth 2.0 Playground → the gear icon → tick "Use your own OAuth credentials" → paste the client ID and secret → in the list choose "Gmail API v1" → `https://www.googleapis.com/auth/gmail.send` → "Authorize APIs" → sign in as `pulikkalmotors@gmail.com` and allow → "Exchange authorization code for tokens" → copy the **Refresh token**.
   6. The client secret and the refresh token go to the Worker as secrets (section 4.4); they are never written in a file of the repository or a message. A refresh token stops working if the account password is changed with the "remove access" option, if the access is removed at `myaccount.google.com/permissions`, or after 6 months without use; then mint a new one (steps 5 and 6).

## 4. Cloudflare setup

Work in `apps/api`. Wrangler 4.20 or later is required (for `run_worker_first` as a list).

### 4.1 Sign in

```
npx wrangler login
npx wrangler whoami
```

### 4.2 Databases and buckets

```
npx wrangler d1 create pulikkal-central
npx wrangler d1 create pulikkal-branch-pulikkal
npx wrangler d1 create pulikkal-branch-branch2

npx wrangler r2 bucket create pulikkal-files-pulikkal
npx wrangler r2 bucket create pulikkal-files-branch2
npx wrangler r2 bucket create pulikkal-backups
```

Each `d1 create` prints a `database_id`; copy it into `wrangler.jsonc`. A location hint for Asia can be given when creating (check with `npx wrangler d1 create --help`).

Staging repeats this with the suffix `-staging`: `pulikkal-central-staging`, `pulikkal-branch-pulikkal-staging`, `pulikkal-branch-branch2-staging`, `pulikkal-files-pulikkal-staging`, `pulikkal-files-branch2-staging`. Production and staging use 6 of the 10 databases the free plan allows.

### 4.3 `apps/api/wrangler.jsonc`

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "pulikkal-erp",
  "main": "src/index.ts",
  "compatibility_date": "<date of setup, 2025-04-01 or later>",
  "observability": { "enabled": true },
  "assets": {
    "directory": "../web/dist",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "triggers": { "crons": ["*/5 * * * *"] },
  "vars": {
    "APP_ORIGIN": "https://<APP_DOMAIN>",
    "GOOGLE_WEB_CLIENT_ID": "<GOOGLE_WEB_CLIENT_ID>",
    "MAIL_FROM": "Pulikkal Motor Driving School <pulikkalmotors@gmail.com>",
    "SESSION_COOKIE_NAME": "sid"
  },
  "d1_databases": [
    { "binding": "DB_CENTRAL",         "database_name": "pulikkal-central",         "database_id": "<id>", "migrations_dir": "migrations/central" },
    { "binding": "DB_BRANCH_PULIKKAL", "database_name": "pulikkal-branch-pulikkal", "database_id": "<id>", "migrations_dir": "migrations/branch" },
    { "binding": "DB_BRANCH_BRANCH2",  "database_name": "pulikkal-branch-branch2",  "database_id": "<id>", "migrations_dir": "migrations/branch" }
  ],
  "r2_buckets": [
    { "binding": "FILES_PULIKKAL", "bucket_name": "pulikkal-files-pulikkal" },
    { "binding": "FILES_BRANCH2",  "bucket_name": "pulikkal-files-branch2" }
  ],
  "env": {
    "staging": {
      "name": "pulikkal-erp-staging",
      "assets": {
        "directory": "../web/dist",
        "not_found_handling": "single-page-application",
        "run_worker_first": ["/api/*"]
      },
      "triggers": { "crons": ["*/5 * * * *"] },
      "vars": {
        "APP_ORIGIN": "https://<staging address>",
        "GATEWAY_HEALTH_URL": "https://<gateway service>.onrender.com/healthz",
        "GOOGLE_WEB_CLIENT_ID": "<GOOGLE_WEB_CLIENT_ID>",
        "MAIL_FROM": "Pulikkal Motor Driving School <pulikkalmotors@gmail.com>",
        "SESSION_COOKIE_NAME": "sid"
      },
      "d1_databases": [
        { "binding": "DB_CENTRAL",         "database_name": "pulikkal-central-staging",         "database_id": "<id>", "migrations_dir": "migrations/central" },
        { "binding": "DB_BRANCH_PULIKKAL", "database_name": "pulikkal-branch-pulikkal-staging", "database_id": "<id>", "migrations_dir": "migrations/branch" },
        { "binding": "DB_BRANCH_BRANCH2",  "database_name": "pulikkal-branch-branch2-staging",  "database_id": "<id>", "migrations_dir": "migrations/branch" }
      ],
      "r2_buckets": [
        { "binding": "FILES_PULIKKAL", "bucket_name": "pulikkal-files-pulikkal-staging" },
        { "binding": "FILES_BRANCH2",  "bucket_name": "pulikkal-files-branch2-staging" }
      ]
    }
  }
}
```

Variables and bindings are not inherited by an environment, so the `staging` block repeats them. `assets` and `triggers` are repeated too so the file does not depend on inheritance rules.

`GATEWAY_HEALTH_URL` (D-146) is set only where the WhatsApp gateway runs on Render (section 7A): the Worker calls it at every 5-minute run so that the free service does not sleep (`02` section 8). It is not a secret. Leave it out for a gateway on the VPS (section 7), which does not sleep and opens no port.

The binding names are fixed by `03`. `middleware/branch.ts` is the only code that reads the `DB_BRANCH_*` and `FILES_*` bindings (`02`, section 4).

### 4.4 Secrets

```
openssl rand -base64 32                       # make the value once; keep it for the VPS
npx wrangler secret put GATEWAY_SECRET
npx wrangler secret put GATEWAY_SECRET --env staging      # a different value
```

The emails of password sign-in (D-115, D-131) are sent through the Gmail API (D-132) and need two more secrets, made in section 3, step 6:

```
npx wrangler secret put GMAIL_CLIENT_SECRET
npx wrangler secret put GMAIL_REFRESH_TOKEN
npx wrangler secret put GMAIL_CLIENT_SECRET --env staging
npx wrangler secret put GMAIL_REFRESH_TOKEN --env staging
npx wrangler secret delete RESEND_API_KEY            # once, if it was ever set; also with --env staging
```

`GATEWAY_SECRET`, `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN` are the only Worker secrets. They are never written into `wrangler.jsonc`, a document, a commit or a chat message. The sender of the email is the variable `MAIL_FROM` (4.3), which is the Gmail address that owns the refresh token.

**Email reaches everyone (D-132).** Resend was used first (D-115), but with no verified domain it delivers only to its own account, so only the Super Admin received mail (V-26). The Gmail API sends from the owner's Gmail to any address. The limits: about 500 mails a day; the sender shown is `pulikkalmotors@gmail.com`, and a mail may land in spam until people mark it as not spam. Without `GMAIL_CLIENT_SECRET` or `GMAIL_REFRESH_TOKEN`, or with a dead token, the Worker sends no email, logs it (never the secret), and every request still succeeds; people then sign in with the Google button, and the Super Admin can reset a password on the Users page (section 11.13). To change the sender later: verify a domain with a mail service and replace `lib/mail.ts`; that is a new decision.

### 4.5 Migrations

Central first, then every branch database with the same branch files (`03`, section 7).

```
npx wrangler d1 migrations apply pulikkal-central --remote
npx wrangler d1 migrations apply pulikkal-branch-pulikkal --remote
npx wrangler d1 migrations apply pulikkal-branch-branch2 --remote
```

Staging: add `--env staging` and use the `-staging` database names.

### 4.6 First Super Admin (seed command)

The central seed migration creates the two `branches` rows. The first user is added by hand, once per environment:

```
pnpm --filter api seed:super-admin --email owner@gmail.com --name "Owner Name"
pnpm --filter api seed:super-admin --email owner@gmail.com --name "Owner Name" --env staging
```

The script writes this statement to a temporary file and runs it with `npx wrangler d1 execute pulikkal-central --remote --file=<file>`:

```sql
INSERT INTO users (email, name, role, branch_id, staff_id, active, created_at)
VALUES ('owner@gmail.com', 'Owner Name', 'super_admin', NULL, NULL, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));
```

The email is lower-cased. The seed sets no password and no user ID: the first Super Admin signs in with the Google button once and sets them from the profile menu. Every later user is added in the app (`EP-ADM-05`), where the Super Admin may type a starting password for the person (D-121). A user added with a starting password signs in with it and is asked to choose their own; a user added without one signs in with the Google button first.

### 4.7 Web address

- **Domain on Cloudflare (recommended).** Add the domain to the Cloudflare account, then add to `wrangler.jsonc`: `"routes": [{ "pattern": "<APP_DOMAIN>", "custom_domain": true }]`.
- **Free address.** Without a route the Worker is served at `https://pulikkal-erp.<account>.workers.dev`. That address is then `<APP_DOMAIN>`.

### 4.8 Sign-in rate limit

`12`, section 4 asks for 10 requests a minute per IP on `/api/auth/*`.

1. Cloudflare dashboard → the domain → Security → WAF → Rate limiting rules → Create rule.
2. Match: URI path starts with `/api/auth/`. Count by IP. Action: Block.
3. Rate: 10 requests per minute. If the free plan offers only a 10-second window, use 5 requests per 10 seconds.

Rate limiting rules belong to a domain. They are not available on a `workers.dev` address: verify at build time, and if the free address is used, enforce the limit in the Worker with Cloudflare's rate-limit binding instead.

### 4.9 Check

`https://<APP_DOMAIN>/api/health` (`EP-AUTH-06`) answers `{ "ok": true, … }` after the first deploy (section 6).

## 5. Local development

| Tool | Version |
|---|---|
| Node | 22 LTS (22.13 or later for the gateway) |
| pnpm | Current, installed with `npm install -g pnpm` |
| Wrangler | From the repository's dev dependencies (`npx wrangler`) |

```
pnpm install

# API with local databases (SQLite files under apps/api/.wrangler)
cd apps/api
npx wrangler d1 migrations apply pulikkal-central --local
npx wrangler d1 migrations apply pulikkal-branch-pulikkal --local
npx wrangler d1 migrations apply pulikkal-branch-branch2 --local
pnpm --filter api seed:super-admin --email you@gmail.com --name "You" --local
npx wrangler dev                              # http://localhost:8787

# Web app, in a second terminal
pnpm --filter web dev                         # http://localhost:5173, proxies /api to http://localhost:8787

# Tests
pnpm test                                     # everything
pnpm --filter api test                        # API only, runs in the Workers runtime with local D1
```

`apps/api/.dev.vars` (never committed) holds local values:

```
GATEWAY_SECRET=local-dev-secret
APP_ORIGIN=http://localhost:5173
GOOGLE_WEB_CLIENT_ID=<the Web client ID>
GMAIL_CLIENT_SECRET=<the client secret; leave this line or the next out to send no email>
GMAIL_REFRESH_TOKEN=<the refresh token of pulikkalmotors@gmail.com>
MAIL_FROM=Pulikkal Motor Driving School <pulikkalmotors@gmail.com>
```

`apps/api/.dev.vars.example` is committed and lists these names with no real value. Locally the emails can be tried end to end only with real Gmail secrets, which a developer should not need; the tests use a fake Gmail (`T-AUTH-20`). The sample users of the local test seed have the password `pulikkal123` and a user ID (`13`, section 2).

Google sign-in works on `http://localhost:5173` because that origin is listed in section 3. Use Chrome or Edge locally; they accept the `Secure` cookie on `localhost`.

**Interface only, with no API** (frontend-first track, `17`):

```
pnpm dev:mock                                 # web app on the mock API, http://localhost:5173
pnpm --filter web dev:mock --host             # the same, reachable from a phone on the same Wi-Fi
pnpm --filter mobile start                    # Android app in mock mode: scan the code with Expo Go, or press a for an emulator
pnpm e2e:mock                                 # end-to-end flows against mock mode
```

These need no Worker, no database, no Google client ID and no `.dev.vars` file. Nothing is uploaded: Expo's build service and an Expo account are not used in this track.

**WhatsApp without a real number.** `apps/wa-gateway/.env` (never committed):

```
API_BASE_URL=http://localhost:8787/api
GATEWAY_SECRET=local-dev-secret
DATA_DIR=./.data
LOG_LEVEL=debug
MAX_JOBS=5
WA_PROVIDER=fake
```

`pnpm --filter wa-gateway dev` then runs the gateway with `fake-provider.ts`: it reports every sender as connected, "sends" by writing a log line, and acks. `WA_PROVIDER` is `baileys` when unset. The fake provider is never used on the VPS or on Render. The local folder `.data/` is in `.gitignore` (D-128).

## 6. Deploying

Deploys are made from a clean checkout of the main branch. Staging first, then production.

| # | Step | Command (production; add `--env staging` and `-staging` names for staging) |
|---|---|---|
| 1 | Tests pass | `pnpm test` |
| 2 | Migrations | Section 4.5, central then each branch |
| 3 | Build the web app | `pnpm --filter web build` |
| 4 | Deploy Worker and web app together | `cd apps/api && npx wrangler deploy` |
| 5 | Smoke check | Open `/api/health`; sign in once; open the dashboard of each branch |

Rules:

- A migration must work with the Worker that is already live, because that Worker keeps serving between steps 2 and 4. Add columns and tables first; remove things only in a later release (`03`, section 7).
- **Rollback:** `npx wrangler rollback` returns the Worker and its web app to the previous version (check with `npx wrangler rollback --help`). Migrations are forward-only and are not rolled back; this is why they must stay compatible with the previous version.
- The `.exe` needs no release for a change of the site (`11`, section 10). A change of the shell is released with a tag (section 8.5) and installs itself (D-118). Android screen changes go out with EAS Update, and native changes with a Google Play build (section 8.4).
- Stage B12a (D-121) adds the column `users.must_change_password`. It is part of the central migration `0003_password_signin.sql` as long as no server has applied `0003`; had one applied it, the column would come as `0005_d121_must_change_password.sql` (`03`, section 2; that fallback was not needed, and the number `0005` now belongs to `0005_gateway_auth_state.sql`, D-128). Apply the central migrations before the Worker of stage B12a is deployed: it reads the column on every `/api/me`. No secret and no variable is added.
- Stage B14 adds the central migration `0004_push_tokens.sql` (D-119): run it before the Worker that sends pushes is deployed (section 4.5). No secret is added for push: Expo's push service is called without a key.
- Stage B15 adds the branch migration `0007_d120_delete_student.sql` (D-120): apply it to **both** branch databases before the Worker with `EP-STU-22` is deployed (section 4.5). It adds one column and makes three triggers again; the Worker that is already live works with it unchanged, because those triggers refuse every delete until that column is set. No secret and no variable is added.
- D-128 adds the central migration `0005_gateway_auth_state.sql`: apply it before a gateway with `STATE_STORE=api` is started (section 7A). The Worker that is already live works with it unchanged. No Worker secret and no Worker variable is added: `GATEWAY_STATE_KEY` belongs to the gateway only.
- The gateway is updated separately (section 7.7; on Render, section 7A.5), only when `apps/wa-gateway` or the pull and ack contract changed. Deploy the API first.

## 7. VPS for the WhatsApp gateway

Ubuntu 24.04, 1 GB RAM. The gateway makes outbound HTTPS calls only; no port is opened for it. The other supported host is a free Render web service (section 7A, D-128); this section is unchanged by it.

### 7.1 First login and users

```bash
# as root
adduser deploy && usermod -aG sudo deploy
mkdir -p /home/deploy/.ssh && cp ~/.ssh/authorized_keys /home/deploy/.ssh/ && chown -R deploy:deploy /home/deploy/.ssh
useradd --system --home /var/lib/wa-gateway --shell /usr/sbin/nologin wagw
```

`deploy` is the person's admin account. `wagw` runs the service and cannot log in.

### 7.2 SSH keys only, firewall, updates

```bash
# /etc/ssh/sshd_config.d/10-hardening.conf
PasswordAuthentication no
PermitRootLogin no
```

```bash
sudo systemctl restart ssh            # keep the current session open and test a new login first
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw enable
sudo apt update && sudo apt -y upgrade
sudo apt -y install unattended-upgrades sqlite3 git
```

### 7.3 Node

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v                               # must print v22.13 or later
sudo npm install -g pnpm
```

### 7.4 Code

```bash
sudo mkdir -p /opt/pulikkal && sudo chown deploy:deploy /opt/pulikkal
git clone <repository address> /opt/pulikkal          # with a read-only deploy key
cd /opt/pulikkal
pnpm install --frozen-lockfile --filter wa-gateway...
pnpm --filter wa-gateway build                        # produces apps/wa-gateway/dist/index.js
```

The repository holds no secrets, so a clone on the VPS is acceptable. The exact install and build commands are confirmed when the gateway package is created (verify at build time).

### 7.5 Settings file

`/etc/wa-gateway.env`:

```
API_BASE_URL=https://<APP_DOMAIN>/api
GATEWAY_SECRET=<the value from section 4.4>
DATA_DIR=/var/lib/wa-gateway
LOG_LEVEL=info
MAX_JOBS=5
SENDER_IDS=1
```

`SENDER_IDS` is a comma list of sender IDs, `1` when the line is left out; a sender with a saved session file is restored whether or not it is named (`06`, section 4.3 and section 12). `PORT`, `STATE_STORE` and `GATEWAY_STATE_KEY` are not set on the VPS: no port is opened and the login keys stay on its disk.

```bash
sudo chown root:root /etc/wa-gateway.env && sudo chmod 600 /etc/wa-gateway.env
```

### 7.6 Service

`/etc/systemd/system/wa-gateway.service`:

```ini
[Unit]
Description=Pulikkal Motor WhatsApp gateway
After=network-online.target
Wants=network-online.target

[Service]
User=wagw
Group=wagw
WorkingDirectory=/opt/pulikkal/apps/wa-gateway
EnvironmentFile=/etc/wa-gateway.env
ExecStart=/usr/bin/node dist/index.js
Restart=always
RestartSec=5
StateDirectory=wa-gateway
StateDirectoryMode=0700
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

`StateDirectory` creates `/var/lib/wa-gateway` owned by `wagw` with mode 700; it holds `sender-{id}.sqlite` and `journal.sqlite` (`06`, section 4.3).

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now wa-gateway
systemctl status wa-gateway
```

The service starts by itself after a reboot and restarts 5 seconds after a crash.

### 7.7 Logs and updates

| Task | Command |
|---|---|
| Follow the log | `journalctl -u wa-gateway -f` |
| Last hour | `journalctl -u wa-gateway --since "1 hour ago"` |
| Limit log size | `/etc/systemd/journald.conf.d/size.conf` containing `[Journal]` and `SystemMaxUse=200M`, then `sudo systemctl restart systemd-journald` |
| Update | `cd /opt/pulikkal && git pull && pnpm install --frozen-lockfile --filter wa-gateway... && pnpm --filter wa-gateway build && sudo systemctl restart wa-gateway` |

A restart is safe: unsent jobs return to the queue after their 10-minute lease, and the journal stops a message from being sent twice (BR-WA-13, `06` section 4.3). Logs never contain message text; phone numbers show only the last 4 digits.

### 7.8 Nightly copy of the session files

`/usr/local/bin/wa-gateway-backup.sh` (mode 755):

```sh
#!/bin/sh
set -eu
dest=/var/backups/wa-gateway/$(date +%F)
mkdir -p "$dest"
for f in /var/lib/wa-gateway/*.sqlite; do
  sqlite3 "$f" ".backup '$dest/$(basename "$f")'"
done
find /var/backups/wa-gateway -mindepth 1 -maxdepth 1 -type d -mtime +7 -exec rm -rf {} +
```

```bash
sudo mkdir -p /var/backups/wa-gateway && sudo chown wagw:wagw /var/backups/wa-gateway && sudo chmod 700 /var/backups/wa-gateway
echo '20 21 * * * wagw /usr/local/bin/wa-gateway-backup.sh' | sudo tee /etc/cron.d/wa-gateway-backup
```

Seven days are kept, on the VPS only. These files are the keys to the WhatsApp account and never leave the server. If the VPS is lost, the numbers are linked again by QR (one minute each).

## 7A. Render for the WhatsApp gateway

The second supported host (D-128): one free Render web service runs the same `apps/wa-gateway` program for all senders, and a free UptimeRobot monitor keeps it awake. Use it **instead of** section 7, not beside it: two gateways that hold the same number replace each other's connection (code 440, `06` section 4.3). Behaviour: `06`, section 4.3. The limits of the two free plans are not promised by anyone and are checked at setup (section 13, point 15; V-34 in `00` section 7); the fallback is the VPS of section 7.

What differs from the VPS:

- Render wipes the service's disk at every restart and deploy. The WhatsApp login keys are therefore mirrored, encrypted, to the central table `gateway_auth_state` (`STATE_STORE=api`), and read back at every start. **A restart needs no rescan.**
- Render needs a listening port, so the gateway answers `GET /healthz` on the port Render gives it in `PORT`. Nothing else can be asked of it.
- A free service sleeps when nobody calls it for some minutes. The UptimeRobot monitor calls `/healthz` every 5 minutes so that it does not, and since D-146 the Worker calls it too at every 5-minute run, from `GATEWAY_HEALTH_URL` (section 4.3). From 2026-12-31 19:41 to 2027-01-01 22:15 IST the service slept although the monitor kept calling (each check got "Bad Gateway"), and Render showed no event; one request from another address woke it. Neither caller is promised to work. The sure way is an instance that never sleeps: a paid Render plan, or the VPS of section 7 (the owner's choice, with its cost). While the service sleeps every Super Admin gets the push "WhatsApp server offline" after 15 minutes (D-146).
- The sent journal is on the wiped disk. One risk is accepted: a message can go out twice if the process dies in the seconds between a send and its ack (`06`, section 11).

### 7A.1 Accounts and keys (once)

1. Make a free account at `render.com` and one at `uptimerobot.com`, with the owner's Gmail.
2. Connect the GitHub repository to Render: Render dashboard → "New" → "Web Service" → connect GitHub and allow the repository (for a private repository, Render's GitHub app must be given access to it). Stop there; the service itself is made by the script of 7A.3, which holds its settings; there is no blueprint file.
3. Make the two operator keys: Render → "Account settings" → "API keys"; UptimeRobot → "Integrations & API" → the main API key. Menu names may differ.
4. Put them in the file `.env` in the repository root on the operator's PC. This file is in `.gitignore` and is never committed, pasted into a message or written in a document:
   ```
   RENDER_API_KEY=<the Render key>
   UPTIMEROBOT_API_KEY=<the UptimeRobot key>
   ```
5. Apply the central migration `0005_gateway_auth_state.sql` (section 4.5) and deploy the API (section 6) before the first start.

### 7A.2 Environment variables of the service

| Variable | Value | Note |
|---|---|---|
| `API_BASE_URL` | `https://<APP_DOMAIN>/api` (staging: the staging address) | Ends in `/api` |
| `GATEWAY_SECRET` | The same value as the Worker secret (section 4.4) | Secret. The script of 7A.3 makes it and sets both sides |
| `GATEWAY_STATE_KEY` | 32 random bytes in base64 | Secret. Encrypts the mirrored login keys. Only here: never in the Worker, the repository or a message |
| `STATE_STORE` | `api` | Switches the mirror on |
| `WA_PROVIDER` | `baileys` | |
| `DATA_DIR` | `/tmp/wa-gateway` | The working files; wiped at a restart and rebuilt from the mirror |
| `LOG_LEVEL` | `info` | |
| `MAX_JOBS` | `5` | |
| `NODE_VERSION` | `22` | Render then installs Node 22; it must be 22.13 or later (check `node -v` in the build log) |
| `SENDER_IDS` | Not set | Default `1`; every sender with stored rows is restored anyway |
| `PORT` | Not set by hand | Render sets it; the health port opens on it |

To make a `GATEWAY_STATE_KEY` by hand (when the service is made from the blueprint, not by the script): `openssl rand -base64 32`, pasted straight into the Render dashboard and kept nowhere else. If it is lost or changed, the stored rows can no longer be read and the numbers are linked again by QR (one minute each); nothing else is lost.

### 7A.3 Create and deploy

From the repository root, with the Cloudflare sign-in of section 4.1 in place:

```
node ops/render/deploy.mjs                                                   # staging: create the service, or deploy it again
node ops/render/deploy.mjs --env production --api-base-url https://<APP_DOMAIN>/api
```

The first run for an environment makes a new `GATEWAY_SECRET` and a new `GATEWAY_STATE_KEY`, sets the secret in the Worker (`wrangler secret put`, as in section 4.4) and both in the Render environment, and keeps neither on the PC. It creates the service `pulikkal-wa-gateway-staging` (production: `pulikkal-wa-gateway`) on the free plan from the current Git branch (`--branch <name>` for another), with automatic deploys off, waits until the deploy is live and checks that `/healthz` answers `200`. A later run deploys the same service again and changes no secret.

### 7A.4 The UptimeRobot monitor

```
node ops/render/uptimerobot.mjs                    # staging
node ops/render/uptimerobot.mjs --env production
```

It makes one HTTP monitor on `https://<the service's address>/healthz` with an interval of 5 minutes, or shows the one that exists. Without it the free service sleeps, the gateway stops pulling and `WA_GATEWAY_OFFLINE` appears.

### 7A.5 Logs, restart, update

| Task | How |
|---|---|
| State of the service | `node ops/render/deploy.mjs --status`, or the Render dashboard |
| Read the log | `node ops/render/deploy.mjs --logs` (the last 100 lines), or Render dashboard → the service → "Logs" |
| Restart | `node ops/render/deploy.mjs --restart`, or Render dashboard → "Manual Deploy" → "Restart service" |
| Update to new code | Push the branch, then `node ops/render/deploy.mjs` again |
| New `GATEWAY_SECRET` | `node ops/render/deploy.mjs --rotate-secret` (section 11.8) |

Add `--env production` for the production service. Menu names of the dashboard may differ. A restart is safe: Render sends `SIGTERM`, the gateway finishes the job in hand and its ack, sends the waiting login-key rows and exits; at the next start the sessions come back from `gateway_auth_state` with no rescan. Logs never contain message text; phone numbers show only the last 4 digits.

### 7A.6 Link the numbers

As on a VPS: Admin → WhatsApp → Link (section 11.1, BR-WA-02). Link once; the keys are then kept in the encrypted table. Check with T-OPS-19 (`13`): restart the service and see that the number is still linked.

## 8. Android builds, updates and push; the Windows release

Work in `apps/mobile`. Screens and behaviour: `10`. The Windows release is section 8.5.

### 8.1 Builds

```
npm install -g eas-cli
eas login
eas build:configure
```

`eas.json` (keys checked against the EAS documentation at build time):

```json
{
  "build": {
    "development": { "developmentClient": true, "distribution": "internal", "channel": "development",
                     "env": { "EXPO_PUBLIC_API_BASE_URL": "https://<staging address>/api" } },
    "preview":     { "distribution": "internal", "channel": "preview", "autoIncrement": true, "android": { "buildType": "apk" },
                     "env": { "EXPO_PUBLIC_API_BASE_URL": "https://<staging address>/api" } },
    "production":  { "channel": "production", "autoIncrement": true,
                     "env": { "EXPO_PUBLIC_API_BASE_URL": "https://<APP_DOMAIN>/api" } }
  }
}
```

Each profile's `env` also sets `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (`10`, section 2).

| Purpose | Command | Result |
|---|---|---|
| Development build for test phones | `eas build --profile development --platform android` | APK with the developer menu; needed because Google sign-in does not run in Expo Go |
| Trial build for staff, staging data | `eas build --profile preview --platform android` | APK shared by link |
| Release build | `eas build --profile production --platform android` | App bundle for the Play Store |
| Live APK before the Play Store | `eas build --profile production_apk --platform android` | APK for the live server. The profile `production_apk` in `apps/mobile/eas.json` copies `production` with `"android": { "buildType": "apk" }`. Not before go-live (see the note below) |
| Signing key fingerprint | `eas credentials` | SHA-1 to enter in section 3, step 4 |
| Screen update without a new build | `eas update --channel production --message "what changed"` | Phones receive it at next launch (check flags with `eas update --help`) |

A new build is needed only when a native library is added or the Expo SDK is upgraded.

**Until the live server is deployed (owner, 2026-12-28; D-123).** Only the test (staging) server exists. The released `.exe` and APK therefore connect to the test server, and both are ordinary releases. On Android: the `preview` profile, never `production` or `production_apk`, and the APK is published on GitHub as a **pre-release**, never as the latest release, because the updater of the `.exe` reads `releases/latest/download/latest.json` (`11`, section 10). The `.exe` is built by the release workflow with the variable `PULIKKAL_APP_ORIGIN` set to the test server (section 8.5). The steps that move both to the live server are "Go-live of the `.exe` and the APK" in section 8.5. This note goes when they are done.

### 8.2 The Expo project (once; D-118, D-119)

1. Make a free account at `expo.dev` with the owner's Gmail.
2. In `apps/mobile`: `eas login`, then `eas init`. It makes the project and prints its **project ID** (a long code with dashes).
3. Put that ID in `apps/mobile/app.config.ts` as the default of `projectId` (`eas init` cannot write to this file by itself). Every build and every update then get the same ID with nothing to set. The variable `EAS_PROJECT_ID` only overrides it; if an override is ever wanted, set it for all three environments (check the flags with `eas env:create --help`):
   `eas env:create --name EAS_PROJECT_ID --value <the ID> --environment production --environment preview --environment development --visibility plaintext`
4. The ID is not a secret. With `EAS_PROJECT_ID` set to an empty value the app is built with updates and push switched off.

**Rule that must not be broken.** The file variable `GOOGLE_SERVICES_JSON` (section 8.3), and an `EAS_PROJECT_ID` override if one is used, must be set for **every** EAS build profile **and** in the shell that runs `eas update`. They are part of the app's fingerprint. When a build was made with them and an update without them, or the other way round, the fingerprints differ and **the update never reaches the phones**, with no error shown. Before `eas update` on a PC, pull them: `eas env:pull --environment production` (check with `--help`).

### 8.3 Push: the Firebase project (once; D-119)

Android delivers every push through Firebase, also the ones sent through Expo. Two files come out of Firebase. Neither is ever committed, pasted into a message or written in a document.

1. Open `console.firebase.google.com` → "Add project" → name "Pulikkal Motor" → Analytics is not needed.
2. In the project: "Add app" → Android → package name `in.pulikkalmotor.erp` → "Register app" → **download `google-services.json`**. Skip the remaining steps of that page.
3. Keep `google-services.json` out of the repository (it is in `.gitignore`). Give it to EAS as a **file variable** named `GOOGLE_SERVICES_JSON`, for all three environments:
   `eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment production --environment preview --environment development --visibility secret`
4. Firebase console → the gear → "Project settings" → "Service accounts" → "Generate new private key". A `.json` file is downloaded: this is the **FCM V1 service-account key**. It is a secret.
5. In `apps/mobile`: `eas credentials` → Android → production → "Google Service Account" → "Manage your Google Service Account Key for Push Notifications (FCM V1)" → "Set up a Google Service Account Key for Push Notifications (FCM V1)" → "Upload a new service account key" → choose the file of step 4. Menu names may differ a little; the item to find is "FCM V1".
6. Delete the downloaded key file from the PC, or keep it only in the owner's password manager.
7. The API needs nothing: it calls Expo's push service without a key.

A real push is proved only on a real phone with a Play or preview build (V-29): mock mode and the emulator send nothing.

### 8.4 Google Play and screen updates (D-118)

**The first upload.** It is needed once, also to get the Play App Signing SHA-1 of section 3.

1. `eas build --profile production --platform android`. Download the `.aab` file from the link it prints.
2. Play Console → "Create app" → name "Pulikkal Motor", app, free.
3. "Test and release" → "Testing" → "Internal testing" → "Create new release" → accept **Play App Signing** → upload the `.aab` → "Save" → "Review release" → "Start rollout to Internal testing".
4. "Testers" tab: make a list with the Gmail addresses of the people who test, and send them the opt-in link shown there. They install the app from Google Play through that link.
5. Now read the App signing SHA-1 (section 3, step 4, second row) and make its Android OAuth client. Then check on a tester's phone that the Google button signs in (V-27).

Later native changes: a new `eas build --profile production`, a new release in the same place. `autoIncrement` raises the version code. The `preview` profile has it too (2026-12-29): a second test build used to get the same version code as the first, so two different test APKs looked identical on a phone. The name shown in More (`version` in `app.config.ts`) is raised by hand for each test APK.

**A screen update** (no new build):

```
eas update --channel production --message "what changed"
```

- Run it from a clean checkout of the main branch, in `apps/mobile`, with the variables of section 8.2 set.
- The phones download it in the background the next time the app is opened or comes back to the front (at most one check an hour) and use it at the next cold start. The app never restarts by itself. `MOB-MORE` shows "Update ready" with "Restart" (`10`, section 13).
- It reaches only builds with the same native code (the `fingerprint` runtime version). When native code changed, make a Play build instead: an update alone will not arrive.
- Staging phones: `--channel preview`.

**Rollback** of a bad screen update: `eas update:rollback --channel production` and choose the earlier update, or publish the earlier code again with `eas update` (check with `eas update:rollback --help`). Phones take the rollback the same way they take an update.

### 8.5 The Windows release (D-117, D-118, D-123)

The `.exe` is built by GitHub, not on a PC: no Rust is needed anywhere in the school (`11`, section 11).

**Once.**

1. Make the updater key. In the repository folder: `pnpm --filter @pulikkal/desktop tauri signer generate`. Choose a password when asked. It prints a **public key** and a **private key** (and can write them to two files). This key is free.
2. GitHub → the code repository → "Settings" → "Secrets and variables" → "Actions" → "New repository secret", twice:
   - `TAURI_SIGNING_PRIVATE_KEY`: the private key
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: its password
3. Keep a second copy of the private key and its password in the owner's password manager, and nowhere else. **If the private key is lost, installed apps can never update themselves again**: every PC would need a new installer run by hand.
4. The build needs the public key. It is already written in `apps/desktop/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`; it is not a secret and is committed). The repository **variable** `TAURI_UPDATER_PUBKEY` (same page, tab "Variables") is only an optional override of it.
5. Decide where the released files live. They must download without a sign-in.
   - The code repository is **public**: nothing to do; its own releases are used.
   - The code repository is **private**: make a second, **public** repository that holds nothing but releases (for example `pulikkal-motor-releases`). Set the repository variable `DESKTOP_RELEASES_REPO` to its `owner/name`, and the secret `DESKTOP_RELEASES_TOKEN` to a fine-grained GitHub token that may write the contents of that one repository only. The newest release in that repository must always be a desktop release: publish nothing else there.
6. The updater address in `tauri.conf.json` already names `roshannandhu/pulikkal_driving`, the code repository, which is public: its own releases are used and nothing is to be set. Change that address only if the releases move to another repository (step 5).
7. The variable `PULIKKAL_APP_ORIGIN` is the address the `.exe` opens. **Until go-live it is set to the test server, `https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev` (D-123).** With no variable the build uses the live address written in the code. An address given here must also be listed in `apps/desktop/src-tauri/capabilities/remote-app.json`; the workflow stops when it is not. **Do not delete it before the live server is deployed**: see "Go-live of the `.exe` and the APK" below.

**Each release.**

1. Raise the version to the same number in three files: `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/Cargo.toml` and `apps/desktop/package.json`. Commit and push.
2. Tag and push the tag, for example for 1.0.1:
   ```
   git tag desktop-v1.0.1
   git push origin desktop-v1.0.1
   ```
   The workflow `desktop-release` starts (it can also be started by hand on the "Actions" page). It stops at once when the three files and the tag do not carry the same version.
3. After some minutes the release holds `Pulikkal-Motor_1.0.1_x64-setup.exe`, its `.sig` and `latest.json`.
4. Installed apps find it at their next start, install it and restart by themselves. A new PC gets the `-setup.exe` from the release page.
5. After the **first** run only: commit the `Cargo.lock` file the run produced, so later builds use the same versions.

A released test-server build is an ordinary build with the production identifier, and it **does** update itself (D-123). Only the separate local "(Staging)" copy (`build:staging`, `11` section 11) has the updater switched off and never updates.

**Go-live of the `.exe` and the APK (D-123).** Do these after the live server is deployed (section 12, steps 2 and 3), in this order.

1. Check that the live server answers: `https://<APP_DOMAIN>/api/health` shows `{ "ok": true, … }` (section 4.9).
2. Delete the repository variable `PULIKKAL_APP_ORIGIN` (GitHub → "Settings" → "Secrets and variables" → "Actions" → tab "Variables"). The build then falls back to the live address written in the code. If the live address is not the one written in the code, set the variable to the live address instead, and list it in `capabilities/remote-app.json`.
3. Raise the desktop version in the three files and tag again, as under "Each release". Every installed `.exe` moves to the live address by auto-update at its next start.
4. Build the live APK with `eas build --profile production_apk --platform android` (section 8.1). Publish it on GitHub as a pre-release too, for the same reason as the test-server APK. The old test-server APK keeps talking to the test server.
5. Tell everyone: the `sid` cookie belongs to the old address, so each person signs in once more, and the data they saw on the test server stays behind.

**Danger.** If the variable is deleted before step 1 has passed, the next tag silently ships the address of a server that is not deployed, and every installed `.exe` updates itself onto it. Delete it only at step 2.

**SmartScreen and buying a certificate later (D-117).** The installer is not signed. On each PC, the first time, Windows shows "Windows protected your PC": press "More info", then "Run anyway". To remove this, buy a code-signing certificate for Windows from a certificate seller (an "OV" or "EV" code-signing certificate in the school's name; a yearly cost), export it as the seller describes, and put it into the two repository secrets `WINDOWS_CERTIFICATE` (the `.pfx` file as base64 text, made with `certutil -encode`) and `WINDOWS_CERTIFICATE_PASSWORD`. From the next tag on the workflow signs the installer; nothing else changes. Without the secrets the signing step is skipped. This certificate is a different thing from the updater key of step 1.

Not yet proved (V-30, V-31): nothing of the Windows work was compiled or run, because no PC of the project has Rust. The first green run of the workflow, an install on a clean PC, and a second release that updates the first are the proof (`docs/reports/owner-checklist.md`).

## 9. Backups and restore

### 9.1 What exists

| Layer | Covers | Keeps |
|---|---|---|
| D1 Time Travel (built in) | Each database, any minute | 7 days on the free plan |
| Weekly export (below) | All three production databases as SQL files in `pulikkal-backups` | 12 weeks |
| Gateway session copy (7.8), on a VPS | WhatsApp link files | 7 days |
| On Render (7A): the encrypted table `gateway_auth_state` in the central database | The WhatsApp login keys, as ciphertext. It is the durable copy; it is covered by D1 Time Travel and is in the weekly export, and it cannot be read without `GATEWAY_STATE_KEY`, which is in no backup | As the central database |

Files in R2 (bill photos, the UPI QR pictures) are **not** exported. Reasons: R2 already stores objects durably, the photos are supporting copies of paper the school keeps, and exporting several GB every week would be slow. This is an accepted risk; a copy job can be added later.

### 9.2 Weekly export

`.github/workflows/weekly-backup.yml`:

```yaml
name: weekly-backup
on:
  schedule:
    - cron: "30 20 * * 6"        # Saturday 20:30 UTC = Sunday 02:00 IST
  workflow_dispatch:
jobs:
  backup:
    runs-on: ubuntu-latest
    env:
      CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
      CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm install --global wrangler@4
      - name: Export and upload
        working-directory: apps/api
        run: |
          set -euo pipefail
          day=$(date -u +%F)
          for db in pulikkal-central pulikkal-branch-pulikkal pulikkal-branch-branch2; do
            wrangler d1 export "$db" --remote --output "$db.sql"
            test -s "$db.sql"
            gzip "$db.sql"
            wrangler r2 object put "pulikkal-backups/$day/$db.sql.gz" --file "$db.sql.gz" --remote
          done
```

- Repository secrets: `CLOUDFLARE_API_TOKEN` (permissions: D1 edit, Workers R2 Storage edit, for this account only) and `CLOUDFLARE_ACCOUNT_ID`.
- It runs at night because an export blocks other requests to that database while it runs.
- Keeping 12 weeks: an object lifecycle rule on `pulikkal-backups` that deletes objects after 84 days (Cloudflare dashboard → R2 → the bucket → Settings).
- Flags of `r2 object put` are checked with `npx wrangler r2 object put --help`.
- The backup files contain personal data. The bucket stays private and the repository stays private.

### 9.3 Point-in-time restore (last 7 days)

A restore overwrites the database in place.

```
npx wrangler d1 time-travel info pulikkal-branch-pulikkal
npx wrangler d1 time-travel restore pulikkal-branch-pulikkal --timestamp=2026-12-20T04:30:00Z
```

The command prints a bookmark that undoes the restore. Time Travel cannot restore into a different database, so before overwriting, export the live database to a file (`npx wrangler d1 export <name> --remote --output before-restore.sql`); that file can be loaded into a scratch database to compare counts, or used to put the current state back. Use runbook 11.7.

### 9.4 Restore drill (before go-live, then every 6 months)

1. Download last week's file: `npx wrangler r2 object get pulikkal-backups/<date>/pulikkal-branch-pulikkal.sql.gz --file drill.sql.gz --remote`, then `gunzip drill.sql.gz`.
2. `npx wrangler d1 create pulikkal-restore-test`
3. `npx wrangler d1 execute pulikkal-restore-test --remote --file=drill.sql`
4. Run on both the scratch and the live database and compare:
   ```sql
   SELECT 'students', COUNT(*) FROM students UNION ALL
   SELECT 'payments', COUNT(*) FROM payments UNION ALL
   SELECT 'class_log', COUNT(*) FROM class_log UNION ALL
   SELECT 'transactions', COUNT(*) FROM transactions UNION ALL
   SELECT 'paid_total', SUM(paid_paise) FROM students;
   ```
   Live numbers may be higher by what was entered since the export; nothing may be lower.
5. `npx wrangler d1 delete pulikkal-restore-test`
6. Write the date and result in `16-decisions-log.md`.

**Verify in the first drill:** the export must create triggers after it inserts the rows. If triggers came first, importing payments would run them again and double the cached totals. If the drill shows that, restore by loading the file without its `CREATE TRIGGER` statements and then applying `branch/0002_triggers.sql`.

## 10. Monitoring

| How often | Look at | Where | Act when |
|---|---|---|---|
| Daily | Alerts (`BR-DSH-07`) | Dashboard of each branch, Super Admin overview | Any red alert |
| Daily | WhatsApp sender status, sent today against the limit, gateway last pull | Admin → WhatsApp (`EP-ADM-10`) | Not connected, paused, or last pull older than 3 minutes |
| Weekly | Worker requests per day (limit 100,000) | Cloudflare → Workers → `pulikkal-erp` → Metrics | Above 60,000 |
| Weekly | D1 rows read (5,000,000 a day), rows written (100,000 a day), size (500 MB) per database | Cloudflare → D1 → each database → Metrics | Above 60% of any limit |
| Weekly | R2 size (10 GB) | Cloudflare → R2 | Above 6 GB |
| Weekly | Latest folder in `pulikkal-backups` is from last Sunday; the Action is green | R2, GitHub Actions | Missing |
| Weekly | VPS disk and service | `df -h`, `systemctl status wa-gateway` | Disk above 80%, service not active |
| Weekly, when the gateway is on Render | The service is live on the free plan; the UptimeRobot monitor is "up" and not paused | `node ops/render/deploy.mjs --status`, `node ops/render/uptimerobot.mjs`, or the two dashboards | Suspended, a failed deploy, or the monitor down or paused |
| Monthly | Cancelled payments report; audit log sample | Reports → `voids`; Audit | Anything unexplained |

The first full check against the free limits is task `P8-T06`.

## 11. Runbooks

### 11.1 WhatsApp disconnected (`WA_DISCONNECTED`)
1. Check the phone with that SIM: it has internet and WhatsApp opens.
2. Admin → WhatsApp: read the sender's status.
3. `disconnected`: wait 2 minutes; the gateway reconnects by itself. If not, restart it (11.3, step 3; on Render, `node ops/render/deploy.mjs --restart`).
4. `logged_out`: press **Link** (or staff press **Connect WhatsApp** on the branch's WhatsApp page), and scan the QR with the phone (BR-WA-02). Since D-148 the pause for `logged_out` ends by itself when the number is connected again; before D-148 it had to be resumed by hand.
5. Waiting messages go out by themselves inside the limits. For anything urgent meanwhile, use "Open in WhatsApp" on the message (BR-WA-18).

### 11.2 Number banned
1. Confirm on the phone: WhatsApp shows that the account is banned.
2. Pause the sender. Do not keep relinking the same number.
3. Ask for a review inside WhatsApp on the phone.
4. Add a new sender, link a different SIM, and set its daily limit to 30 for the first week (BR-WA-39).
5. Point the branch to the new sender (`EP-ADM-03`). Waiting messages follow it (BR-WA-04).
6. Look at the `messages` report for what was being sent, and lower the limits.

### 11.3 Gateway offline (`WA_GATEWAY_OFFLINE`)
1. `ssh deploy@<VPS_HOST>`; if the server does not answer, restart it from the VPS provider's panel.
2. `systemctl status wa-gateway` and `journalctl -u wa-gateway -n 100`.
3. `sudo systemctl restart wa-gateway`.
4. Common causes in the log: 401 from the API (wrong `GATEWAY_SECRET`, see 11.8), disk full (`df -h`), API address wrong.
5. Confirm "last pull" on Admin → WhatsApp is under a minute old.

**When the gateway is on Render (section 7A)**, in place of steps 1 to 3:
1. `node ops/render/deploy.mjs --status`, or the Render dashboard: the service must be live and not suspended. Open `https://<the service's address>/healthz`: it must show `{"ok":true}`.
2. `node ops/render/deploy.mjs --logs`, or "Logs" in the dashboard.
3. `node ops/render/deploy.mjs --restart`. No rescan is needed afterwards.
4. Further causes there: the UptimeRobot monitor is paused or deleted, so the service fell asleep (`node ops/render/uptimerobot.mjs` shows it or makes it again); the free plan's hours are used up; "refuses to start" in the log means `GATEWAY_STATE_KEY` is missing or not valid (section 7A.2).

### 11.4 Daily limit reached
1. Nothing is lost: the rest goes out tomorrow from the start of sending hours.
2. Send the few urgent ones by hand with "Open in WhatsApp".
3. Raise `per_day` only in small steps over days (`EP-ADM-13`); a sudden jump is what gets numbers banned.

### 11.5 A staff member left
1. Admin → Users: switch the user off (`EP-ADM-06`). All their sessions end at once.
2. In the branch: Staff → mark inactive (`EP-STF-04`).
3. If they were an instructor: move their students to another instructor (`EP-STU-04`).
4. Settle any pending salary (`EP-STF-07`).

### 11.6 A wrong payment was recorded
1. Open the payment's receipt → **Cancel** with the reason (`EP-PAY-05`, BR-FEE-06). The student is told (BR-WA-42).
2. Record the correct payment (`EP-PAY-02`).
3. Nobody edits the database by hand, ever.

### 11.7 Restoring a database
1. Tell staff to stop entering data. Super Admin presses **Pause all** for WhatsApp (`EP-ADM-16`).
2. Decide the moment to return to and note what was entered after it (it must be re-entered).
3. Within 7 days: section 9.3. Older: load the weekly file into a **new** database (9.4, steps 1 to 3), put its `database_id` in `wrangler.jsonc` in place of the damaged one, deploy.
4. Check counts and one known student. Open the dashboard: no `RECONCILE_MISMATCH` alert after the next nightly check.
5. Un-pause WhatsApp. Record what happened in `16-decisions-log.md`.

### 11.8 Rotating `GATEWAY_SECRET`
1. `openssl rand -base64 32`
2. `npx wrangler secret put GATEWAY_SECRET` (in `apps/api`).
3. On the VPS: edit `/etc/wa-gateway.env`, then `sudo systemctl restart wa-gateway`.
4. Between steps 2 and 3 the gateway is refused and messages wait. Confirm "last pull" is fresh.

**When the gateway is on Render (section 7A):** `node ops/render/deploy.mjs --rotate-secret` (add `--env production` for production) does steps 1 to 3 in one go: it makes a new value, sets it in the Worker and in the Render environment, and deploys the service again. By hand: step 2, then Render dashboard → the service → "Environment" → `GATEWAY_SECRET` → save and deploy. `GATEWAY_STATE_KEY` is not rotated with it: changing that key makes the stored login keys unreadable, and every number must be linked again by QR.

### 11.9 Adding a third branch
1. Create its database and bucket (4.2); add both bindings to `wrangler.jsonc` for production and staging.
2. Apply the branch migrations to the new database (4.5); deploy.
3. Super Admin adds the branch with slug, name, code prefix and the two binding names (`EP-ADM-02`); see `02`, section 4.4.
4. Add its users; set its profile, fees and WhatsApp sender.
5. Add the database to the weekly backup list (9.2). The Android app needs no change: it takes its branches from `EP-AUTH-04`.

### 11.10 Free limit reached (`SERVICE_LIMIT`)
1. Users see "The system has reached today's free usage limit". It clears by itself at 00:00 UTC (5:30 am IST).
2. Cloudflare → D1 and Workers metrics: find which limit was hit.
3. If it was Worker requests, raise the gateway's poll interval to 30 seconds (`02`, section 10).
4. If it happens twice, move to the Cloudflare paid plan (US$5 a month) in the dashboard. No code change.

### 11.11 Someone forgot their password (D-115, D-121)
1. The Super Admin gives them a new starting password: Users → "Reset password" (section 11.13). It needs no email and works for everyone but the Super Admin's own account.
2. Meanwhile they can press the Google button on the login page and sign in as before. The Google button is never locked.
3. A person who has never set a password: profile menu (web) or More (Android) → "Password" → type a new one.
4. "Forgot password?" on the login page sends a link to the account's Gmail. It is sent from the owner's Gmail (section 4.4); if it does not arrive, look in spam, then use step 1.
5. "Too many wrong passwords": wait 15 minutes, or use the Google button, or have the Super Admin reset the password, which unlocks the account at once.

### 11.12 A student was deleted by mistake (D-120)
1. The app cannot bring a deleted student back: the student, the payments, the classes, the messages and the group place are gone (BR-STU-22). Open the activity log (web, Super Admin) and find the row "Deleted {name} ({code}): {reason}": it holds who did it and when, the fee, the amount paid and the numbers of payments, refunds and class entries.
2. Usual way: add the student again and enter the payments again from the paper receipts or the WhatsApp messages the student still has. The student gets a new code and the payments new receipt numbers; the old ones are never used again.
3. Only when much was lost and little was entered since: within 7 days the branch database can be put back to a moment before the delete (section 11.7 and section 9.3). Everything entered in that branch after that moment is lost too and must be entered again.
4. Nobody edits the database by hand, ever.

### 11.13 A person cannot sign in (D-121)
1. The Super Admin opens the web app → Users and finds the person's row. "Active" must be on. The "Password" column reads "None", "Starting password" or "Set"; a "Locked" badge means five wrong passwords in a row.
2. Press "Reset password" on that row, type a new starting password of 8 to 72 characters and press "Reset password" (`EP-ADM-06`). The account is unlocked and the person is signed out everywhere.
3. Tell the person the password. Nobody can look it up afterwards, the Super Admin included.
4. The person signs in with their Gmail address or user ID and that password, on the web, in the `.exe` or in the Android app, and is asked at once to choose their own.
5. For a new person, "Add user" with "Starting password" filled does the same in one step. Without it the person signs in with the Google button.
6. A Super Admin cannot reset their own password this way: profile menu → "Password", or "Forgot password?" (that email reaches the owner's Gmail, section 4.4), or another Super Admin's "Reset password".
7. Every reset is recorded with who did it: the owner's activity log shows "Set a starting password for {name} ({email})". This is done on the web only; the Android app has no Users page.

## 12. Go-live order

1. Staging passes the owner's acceptance script (`13`).
2. Production databases, buckets, secret and migrations are in place; the owner is seeded as Super Admin (section 4).
3. Production deploy and smoke check (section 6).
4. Super Admin sets each branch's profile (name, short name, address, phone), licence classes and fees, class defaults; adds staff records and their logins, with a starting password for each person who will sign in with a password (D-121; section 11.13).
5. `data-migration` imports the existing students in opening mode for each branch (BR-IMP-07) and compares totals with the school's sheet.
6. Gateway running against production, on the VPS (section 7) or on Render with its UptimeRobot monitor (section 7A; a service of its own, with its own `GATEWAY_SECRET` and `GATEWAY_STATE_KEY`). Link the WhatsApp number or numbers with a daily limit of 30; point each branch to its sender; set each branch's first member phone. Set "Direct adds a day" to 20 only when the test on the spare number has passed (V-22 in `00` section 7); until then set it to 0, and students get the group link (D-103).
7. Owner reads and corrects the Malayalam templates (`06`, section 6); one test message of each kind reaches the owner's phone.
8. Weekly backup has run once; the restore drill is done (9.4).
9. The `.exe` is installed on office PCs and the Android app on staff phones; each person signs in. The `.exe` and the APK already given out for the test server are moved to the live server by "Go-live of the `.exe` and the APK" in section 8.5 (D-123). On the phone each person answers the alerts question once ("Turn on" or "Not now", D-119).
10. First day: new students and payments go into the system. At closing, the owner compares the dashboard with cash in hand.
11. After one week: raise WhatsApp limits step by step; check usage against the free limits (`P8-T06`).

**Handover on 2027-01-01 (D-144).** The school started on the test server, `https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev` (the `staging` environment), after its test records were cleared. The setup made during testing stayed: logins, staff, fees, message texts, groups and both WhatsApp numbers. Steps 2, 3, 5, 6 and 8 above were not done: there is no separate live server, no import, and the weekly backup of section 9 does not cover these databases (it names the live databases, and its two secrets are not set). Until the owner asks for the separate live server:

- Treat `staging` as the live system. `--env staging` reaches the school's data.
- No automated test, seed, reset or clean-up runs against it. The checks under `e2e/desktop` and `e2e/android` make temporary users and students there, so they are not run.
- Every deploy needs the owner's word.
- Cloudflare's Time Travel (30 days) is the only way back until a backup is set up for these three databases.

## 13. Points to verify at build time

| # | Point |
|---|---|
| 1 | Wrangler option names: `d1 create` location hint, `d1 execute --file`, `d1 export --output`, `r2 object put` and `get` with `--remote`, `rollback` |
| 2 | Which `wrangler.jsonc` keys an environment inherits (the example repeats everything to be safe) |
| 3 | Free-plan rate limiting: the available time window, and that rules cannot be used on a `workers.dev` address |
| 4 | That a rollback returns the web app assets together with the Worker |
| 5 | Current names of the Google Cloud console menus |
| 6 | The NodeSource install script still provides Node 22.13 or later on Ubuntu 24.04 |
| 7 | The gateway's install and build commands in a pnpm workspace |
| 8 | `eas.json` keys, `eas update` flags and the free build allowance |
| 9 | The order of rows and triggers in a `wrangler d1 export` file (9.4) |
| 10 | R2 lifecycle rule for 84-day deletion is available on the free plan |
| 11 | All prices in section 2 |
| 12 | `eas env:create`, `eas env:pull`, `eas update:rollback` and `eas credentials` menu names for FCM V1, in the installed EAS CLI (section 8.2 to 8.4) |
| 13 | Names of the Play Console and Firebase console menus (sections 3, 8.3, 8.4) |
| 14 | `tauri signer generate` output, and the form in which the release workflow wants `WINDOWS_CERTIFICATE` (section 8.5; the workflow file is the exact text) |
| 15 | Render and UptimeRobot (section 7A, D-128; V-34 in `00` section 7): the free web service's monthly hours and memory, after how many idle minutes it sleeps, how often it is restarted, that Node 22.13 or later is installed for `NODE_VERSION` 22, that a 5-minute interval is allowed on UptimeRobot's free plan, and the names of both dashboards' menus and of the two APIs' fields used by `ops/render/` |
