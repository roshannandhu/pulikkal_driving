# 02 · Architecture

## 1. System at a glance

```
 Web browser            Windows .exe (Tauri shell)        Android app (Expo WebView shell)
 https://<APP_DOMAIN>   loads https://<APP_DOMAIN>        loads https://<APP_DOMAIN> (D-127)
        \                        |                              /
         \---- cookie session ---+------ bearer token ---------/
                                 |
              Cloudflare Worker "pulikkal-erp"
   ┌──────────────────────────────────────────────────────────────┐
   │ static assets: the built web app (served without running code)│
   │ /api/*  →  Hono app                                           │
   │   error → security headers → session → role → BRANCH RESOLVER │
   │   → module routes → services → database                       │
   │ scheduled(): every 5 minutes → reminders, housekeeping        │
   └───────┬─────────────────┬─────────────────────┬──────────────┘
           │                 │                     │
   D1 pulikkal-central   D1 pulikkal-branch-    D1 pulikkal-branch-
   users, sessions,      pulikkal               branch2
   branches, senders     (all branch data)      (identical schema)
                         R2 pulikkal-files-     R2 pulikkal-files-
                         pulikkal               branch2
           ▲
           │ HTTPS, outbound only, shared secret
   WhatsApp gateway (Node 22 + Baileys) on a small VPS or a free Render service (D-128)
   one WhatsApp session per linked number
```

One Worker serves both the web app and the API from the same origin. That removes CORS and lets the web app and the `.exe` use an ordinary `HttpOnly` cookie.

## 2. Technology choices

| Part | Choice | Reason |
|---|---|---|
| Runtime | Cloudflare Workers (free plan) | No server to run; sits beside the databases |
| API framework | Hono | Small, typed, made for Workers |
| Databases | Cloudflare D1 (SQLite), three databases | Free, and each branch is a physically separate database |
| Query layer | Drizzle ORM for typed queries; hand-reviewed SQL migration files | Types without hiding SQL; triggers are plain SQL |
| Validation | Zod schemas in `packages/shared`, used by API, web and Android | One definition of every request and response |
| Files | Cloudflare R2, one bucket per branch | Private, cheap, isolated |
| Web | React 19, Vite, TypeScript, Tailwind CSS 4, shadcn/ui primitives (`clsx`, `tailwind-merge`, `class-variance-authority`, `@radix-ui/react-slot`, `@radix-ui/react-checkbox`, `@radix-ui/react-switch`, `@radix-ui/react-toggle-group`, `@radix-ui/react-popover`, `@radix-ui/react-avatar`, `@radix-ui/react-dialog`, `@radix-ui/react-alert-dialog`, `@radix-ui/react-tabs`, `@radix-ui/react-dropdown-menu`, `cmdk`, `sonner`), React Router 7, TanStack Query 5, react-hook-form with `@hookform/resolvers` (its Zod resolver, D-072), Recharts, lucide icons, `motion`, `@fontsource/inter`, `@fontsource/barlow-condensed`, `@fontsource/noto-sans-malayalam`, `qrcode` (drawing the linking QR, `@types/qrcode`), `read-excel-file` (import, V-4), `write-excel-file` (writing `.xlsx` files in the browser, loaded only when a download is pressed, D-111, V-24) | See `07` and `08` (D-066, D-067, D-068, D-072) |
| Desktop | Tauri 2 shell that loads the live web app; `tauri-plugin-updater` (v2) for the shell's own updates (D-118); `serde_json`, which `main.rs` already used and `Cargo.toml` did not name; the full list is in `11` section 2 | Always the latest version; tiny installer; the shell itself is updated on start, with no reinstall by hand |
| Android | Expo (React Native) WebView shell (`react-native-webview` `14.0.1`, D-127) loading the live web app with native bridges for Google Sign-In, `expo-secure-store`, `expo-updates` (D-118), `expo-notifications` (D-119), `expo-file-system`, `expo-sharing`, `expo-print`, safe-area framing, and hardware Back (D-122) | 100% UI and feature parity with `apps/web` while keeping all native Android capabilities |
| Push | Expo's push service, called with plain `fetch` (`POST https://exp.host/--/api/v2/push/send`); no SDK | Free, and no server of ours (D-119). No new dependency in the API |
| WhatsApp | `baileys` 7.2.2 or later on Node 22.13 or later, SQLite auth store | Maintainers' production guidance |
| Gateway host | A small VPS (systemd), or a free Render web service kept awake by an UptimeRobot monitor (D-128). On Render the health port uses `node:http` and the encryption of the mirrored login keys uses `node:crypto`; the operator scripts in `ops/render/` use plain `fetch` | The owner's choice of a free host. No new dependency |
| Email | The Gmail API, called with plain `fetch` from the owner's Gmail address: `POST https://oauth2.googleapis.com/token` (refresh token to access token), then `POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send`; no SDK, no library. Secrets `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN`, variables `GOOGLE_WEB_CLIENT_ID` and `MAIL_FROM` | Two kinds of email: the password reset link (D-115) and the sign-in code (D-131). Replaces Resend, which without a verified domain delivers only to its own account (D-132). No new dependency |
| Receipt PDF | `pdf-lib` `1.17.1` (pure JavaScript, no native code, runs on Workers), in `apps/api` only, used by the receipt route of `EP-GW-05` (D-134) as the **fallback** since D-138: the receipt attached to WhatsApp is the browser's own PDF (D-125) uploaded with `EP-PAY-16`, and the server draws only when no upload has come. One A5 page, English text with "Rs.", the built-in Helvetica font (WinAnsi); a character that font cannot draw, such as a Malayalam letter, is printed as `?`. **Malayalam limit:** the library does no text shaping and the built-in fonts have no Malayalam, so a Malayalam name or line cannot be written by the server. Malayalam reaches WhatsApp through the browser's uploaded PDF (D-138) | The one approved server-side PDF dependency (D-134). Verify the version at build time (`V-35`) |
| Password hashing | PBKDF2-SHA-256 through Web Crypto, which the Workers runtime has built in | No new dependency (D-115) |
| Tests | Vitest with the Workers pool (API), Vitest + Testing Library + `axe-core` (web, D-067), Vitest for the pure modules of `apps/mobile/src/lib` (D-079), Playwright (end to end) | See `13` |
| Package manager | pnpm workspaces | One repository, shared code |
| Dev tooling | ESLint 9 (`eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `globals`), Prettier, `@types/node` | Workspace lint, custom rules (`T-ISO-06`, S5), formatting, and Node/Vitest types (D-065) |

Libraries deliberately not used: GSAP, three.js, any WebGL background, a server-side Excel generator (the `.xlsx` files of D-111 are written in the browser, never on the server), any server-side PDF writer other than `pdf-lib` and for the receipt only (D-134), a date library, a global state library, an ORM migration generator that hides SQL.

The complete dependency list of each app is in its own document: web in `07` and `08`, Android in `10` section 2, Windows in `11`, gateway in `06` section 12. A package named in none of them needs the `architect`'s approval and a row in `16`.

## 3. Repository layout

```
/                               repository root (E:\IMP PROJECT 2\driving)
├── AGENTS.md                   rules every AI agent loads
├── CLAUDE.md                   imports AGENTS.md for Claude Code
├── plan.md                     one-page overview
├── docs/                       this specification
├── .agents/                    Antigravity: agents, rules, skills
├── .claude/agents/             Claude Code agent wrappers
├── driving-school-demo/        old static demo, reference only, never deployed
├── e2e/                        Playwright end-to-end tests
├── ops/                        systemd unit, backup workflow helpers, go-live migration files, Render scripts (ops/render/, D-128)
├── package.json  pnpm-workspace.yaml  tsconfig.base.json  .gitignore  .editorconfig
├── packages/
│   ├── mock-api/               stand-in for the API: frontend-first track and web component tests (17)
│   │   └── src/                handle.ts, install.ts, routes/, store.ts, seed.ts, controls.ts
│   └── shared/
│       └── src/
│           ├── schemas/        Zod schemas, one file per module (students.ts, payments.ts …)
│           ├── types.ts        types inferred from the schemas
│           ├── client.ts       typed fetch client used by web and Android
│           ├── errors.ts       error codes and English messages
│           ├── permissions.ts  the permission table (single copy, used by API and tests)
│           ├── money.ts        paise helpers, formatINR
│           ├── phone.ts        cleanIndianPhone, isValidIndianPhone, formatPhoneDisplay
│           ├── dates.ts        todayIST, addDays, monthOf, formatDate
│           ├── status.ts       paymentStatus (BR-FEE-08), classStatus (BR-CLS-09)
│           ├── templates.ts    WhatsApp template renderer (BR-WA-21..23)
│           ├── template-defaults.ts  the twelve default Malayalam template bodies (06 §6)
│           ├── csv.ts          parseCSVText, autoMapHeaders, toCSV
│           └── tokens.ts       colours, spacing, radii, durations for web and Android
├── apps/
│   ├── api/
│   │   ├── wrangler.jsonc
│   │   ├── migrations/central/NNNN_name.sql
│   │   ├── migrations/branch/NNNN_name.sql
│   │   ├── scripts/            seed and maintenance scripts
│   │   ├── test/               isolation and role matrix suites, fixtures
│   │   └── src/
│   │       ├── index.ts        Hono app, route mounting, scheduled()
│   │       ├── env.ts          binding types
│   │       ├── middleware/     error.ts, headers.ts, session.ts, role.ts, branch.ts, idempotency.ts, gateway-auth.ts
│   │       ├── db/             central.schema.ts, branch.schema.ts, client.ts
│   │       ├── lib/            ids.ts, time.ts, google.ts, session.ts, password.ts, mail.ts, r2.ts, audit.ts
│   │       ├── modules/        auth/ admin/ settings/ dashboard/ students/ classes/ payments/
│   │       │                   groups/ safety/ transactions/ vehicle-log/ jobs/ staff/ reports/ files/ audit/
│   │       │                   (each: routes.ts, service.ts, queries.ts, *.test.ts)
│   │       └── wa/             outbox.ts, enqueue.ts, limits.ts, scheduler.ts, gateway.routes.ts, wa.routes.ts
│   ├── web/
│   │   ├── index.html  vite.config.ts  components.json
│   │   └── src/
│   │       ├── app/            router.tsx, providers.tsx, guards.tsx
│   │       ├── components/ui/  design-system primitives (07)
│   │       ├── components/motion/  animation primitives (08)
│   │       ├── components/shell/   sidebar, top bar, bottom nav, branch switcher
│   │       ├── dev/            developer pages, present only in development and mock mode (17)
│   │       ├── features/<module>/  pages, components, hooks per module (09)
│   │       ├── lib/            api.ts (client instance), format.ts
│   │       └── styles/         tokens.css, globals.css
│   ├── desktop/
│   │   ├── src-tauri/          tauri.conf.json, capabilities/, src/main.rs
│   │   └── loader/             index.html (offline and loading page)
│   ├── mobile/
│   │   ├── app.config.ts  eas.json  index.js  App.tsx   Expo WebView shell (10, D-127)
│   │   └── src/lib/            origin guard, bridge protocol, push, updates, file share, Google sign-in
│   └── wa-gateway/
│       └── src/                index.ts, puller.ts, sessions.ts, provider.ts, baileys-provider.ts, fake-provider.ts,
│                               journal.ts, logger.ts, remote-state.ts (login-key mirror), health.ts (health port; both D-128)
```

Workspace package names are `@pulikkal/<folder>`: `@pulikkal/shared`, `@pulikkal/mock-api`, `@pulikkal/api`, `@pulikkal/web`, `@pulikkal/mobile`, `@pulikkal/desktop`, `@pulikkal/wa-gateway`. Commands such as `pnpm --filter web …` give the folder name only (V-20).

Folder ownership by agent: `docs/agents/README.md`.

## 4. Branch isolation

This is the rule the whole design protects: **a request can reach exactly one branch database, chosen by the server from the session, and feature code cannot name a database.**

### 4.1 Mechanism

1. `wrangler.jsonc` binds `DB_CENTRAL`, `DB_BRANCH_PULIKKAL`, `DB_BRANCH_BRANCH2`, `FILES_PULIKKAL`, `FILES_BRANCH2`.
2. The central `branches` table maps each branch to its `db_binding` and `r2_binding`.
3. `middleware/branch.ts` (the **branch resolver**) is the only file that reads `c.env[binding]` for a branch. It runs on every route under the branch router and sets `c.var.db` (a Drizzle client) and `c.var.files` (an R2 bucket).
4. Module code receives `c.var.db` and `c.var.files` only. A lint rule and a test forbid any file in `apps/api/src` other than `middleware/branch.ts` and `env.ts` from touching `DB_BRANCH_*` or `FILES_*` (`T-ISO-06`, D-065).

### 4.2 How the branch is chosen

| Session role | `X-Branch` header | Result |
|---|---|---|
| `staff`, `instructor`, `vehicle_incharge` | absent | The user's own branch |
| `staff`, `instructor`, `vehicle_incharge` | equals own slug | The user's own branch |
| `staff`, `instructor`, `vehicle_incharge` | any other slug | `403 BRANCH_FORBIDDEN`, and a row in the central `admin_audit_log` |
| `super_admin` | a valid active slug | That branch |
| `super_admin` | absent or unknown | `400 BRANCH_REQUIRED` |

The web app takes the slug from the URL (`/b/:slug/...`) and sends it as `X-Branch` on every request.

### 4.3 The three places allowed to touch more than one branch

| Place | What it does | Constraint |
|---|---|---|
| `EP-ADM-07` overview | Reads summary numbers from each branch and adds them in memory | Read only. Super Admin only |
| `scheduled()` | Loops over branches; each iteration uses one branch database | No data moves between iterations. The push scan (section 8, step 6) is part of the iteration: a push built from one branch goes to that branch's people and to Super Admins, carries that branch's slug, and its count is never added to another branch's (BR-PSH-12) |
| Gateway pull, ack and receipt (`EP-GW-01`, `EP-GW-02`, `EP-GW-05`) | Reads and updates the outbox of each branch served by a sender; `EP-GW-05` reads one branch's payment and receipt file for a leased job | Each job carries its branch slug; an ack updates only that branch; `EP-GW-05` takes the slug as a query value and answers only for a row of that branch leased with the given token (D-134, D-139) |

No code path copies a row from one branch database to another. Copying WhatsApp templates between branches is done by the browser: read from one branch, save to the other, as two ordinary requests.

### 4.4 Adding a branch

1. Create a D1 database and an R2 bucket; add the two bindings to `wrangler.jsonc`; run the branch migrations on the new database; deploy.
2. Super Admin adds the branch (`EP-ADM-02`) with its slug, name, code prefix and the two binding names. The API refuses a binding name that does not exist in the running Worker.

## 5. Request lifecycle

```
request /api/...
  1 error.ts        wraps everything; turns thrown AppError into the JSON error shape
  2 headers.ts      security headers; for cookie-authenticated non-GET: Origin and X-Requested-With check
  3 session.ts      cookie `sid` or Authorization: Bearer → central `sessions` + `users` → c.var.user
                    (rejects missing, expired, revoked, inactive user)
  4 role.ts         looks up the route ID in permissions.ts → 403 FORBIDDEN if the role is not listed
                    (four roles, D-109; a check names the roles it allows and never means staff by "not an instructor")
  5 branch.ts       branch routes only → c.var.branch, c.var.db, c.var.files
  6 idempotency.ts  routes marked idempotent → replays return the stored result
  7 route handler   validates input with the shared Zod schema → calls the service
  8 service         business rules; builds one db.batch([...]) so all writes commit together,
                    including the audit row and any outbox row
  9 response        mapped to the role's data shape (instructors receive no money fields except the balance and extra class fee of the branch's current students, D-073, D-136;
                    a Vehicle In-charge receives only the vehicle log, D-109)
```

A `db.batch()` is one SQLite transaction: if any statement fails, none take effect. Every write operation that touches more than one row MUST be a single batch.

## 6. Signing in

### 6.1 Identity

- There are four ways to sign in (D-115, D-131): the Google button; a Gmail address and a password; a user ID and a password; a code emailed to the Gmail address (section 6.8). All three lead to the same account and the same kind of session. The password ways are in section 6.7.
- The Super Admin adds a person's Google email, role (one of four: Super Admin, Branch Staff, Instructor, Vehicle In-charge; D-109) and branch in the central `users` table. An email that is not listed, or is inactive, is refused. Nobody registers themselves, and a Gmail address is compulsory for every account. The Super Admin may give the new person a starting password, and may later reset a person's password (D-121, section 6.7).
- The first Super Admin is inserted by a seed command (`15`, section 4).
- A password is never stored: only its hash is (section 6.7).

### 6.2 Login pages

Every login page signs in every listed, active user (D-145). The page never refuses a person; it only decides where a Super Admin lands.

| URL | Where the person lands |
|---|---|
| `/admin/login` | A Super Admin in `/admin`. Everyone else in their own branch. This is the page a device opens when it remembers no other (`09`, section 3), and the page the `.exe` starts on |
| `/b/pulikkal/login`, `/b/branch2/login` | A Super Admin in the branch of the page. Everyone else in their own branch, also when the page is the other branch's |
| `/desktop-login` | Opened in the system browser by the `.exe` for the Google button only; shows the same button, then hands off. The password form of the `.exe` is on the login page inside the app's own window (section 6.7, D-117) |
| `/app/login` (`login_slug` = `app`, Android WebView shell, D-127) | Any listed, active user. The server places them in their own branch (or `/admin` for Super Admin), so the phone shows one unified sign-in screen with native Google Sign-In and password |

The page a person signs in on never decides what they can reach: the role and the branch of every request come from the person's own record (section 4.2). Until D-145 `/admin/login` refused everyone but a Super Admin (`WRONG_LOGIN_PAGE`) and a branch page refused the other branch's people (`WRONG_BRANCH`); a device that remembered the owner's page, and the `.exe`, which has no address bar, then left staff with no page to sign in on.

### 6.3 Web flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant G as Google
  participant A as API
  participant C as Central DB
  B->>G: Google button (Identity Services)
  G-->>B: ID token (JWT)
  B->>A: POST /api/auth/google {credential, login_slug, client:"web"}
  A->>G: fetch signing keys (cached)
  A->>A: verify signature, iss, aud = web client ID, exp, email_verified
  A->>C: find active user by email; choose home from role and login_slug
  A->>C: insert session (token hash)
  A-->>B: Set-Cookie sid=…; HttpOnly; Secure; SameSite=Lax + {user}
```

### 6.4 Windows `.exe` flow (system-browser hand-off)

Google refuses sign-in inside an embedded window, so the shell borrows the system browser once.

```mermaid
sequenceDiagram
  participant S as Tauri shell
  participant W as Shell webview
  participant B as System browser
  participant A as API
  W->>S: user clicks "Sign in with Google"
  S->>S: start listener on http://127.0.0.1:PORT, make random STATE
  S->>B: open https://<APP_DOMAIN>/desktop-login?port=PORT&state=STATE&slug=…
  B->>A: Google sign-in, then POST /api/auth/google {client:"desktop", state}
  A-->>B: {handoff_code}  (120 s, single use, bound to STATE)
  B->>S: redirect http://127.0.0.1:PORT/?code=…&state=STATE
  S->>S: check STATE matches
  S->>W: navigate to /api/auth/desktop/finish?code=…&state=STATE
  W->>A: GET finish
  A-->>W: Set-Cookie sid=… ; 302 to the app
```

The browser tab then shows "You can close this tab". The redirect target is always `http://127.0.0.1:<port>` with a numeric port from 1024 to 65535; nothing else is accepted.

### 6.5 Android flow

`@react-native-google-signin/google-signin` is configured with the **web** client ID, so the ID token's audience is the web client ID. The app posts it to `EP-AUTH-01` with `client:"android"` and `login_slug:"app"` and receives a session token, stored with `expo-secure-store` and sent as `Authorization: Bearer`.

Google gives the phone a token only when Google Cloud holds an Android OAuth client with the package `in.pulikkalmotor.erp` and the SHA-1 of the key that signed the installed app. There are three such keys: the EAS upload key, the Google Play App Signing key (a build installed from Google Play is signed again by Google) and the debug key. Each needs its own client (`15`, section 3; D-117, V-27). When one is missing the library fails with `DEVELOPER_ERROR`, and the app says so and points to the password form (`10`, `MOB-LOGIN`). The API is not involved and does not change.

### 6.6 Sessions

| Property | Value |
|---|---|
| Token | 32 random bytes, base64url. Only its SHA-256 hash is stored |
| Lifetime | Web and desktop: 7 days after last use. Android: 30 days after last use |
| Sliding | `last_seen_at` and `expires_at` are updated at most once per hour per session |
| Revocation | Logout, user deactivated, role or branch changed: all that user's sessions are revoked at once. Password reset: all that user's sessions. Password changed: all that user's sessions except the one that made the change (D-115). Password set for another person by the Super Admin (`EP-ADM-06` with `new_password`): all that person's sessions (D-121) |
| Check | Every request reads the session and the user from the central database |

### 6.7 Password sign-in (D-115, D-121)

The Google flows of sections 6.3 to 6.5 are unchanged. This section adds the two password ways.

**Signing in** (`EP-AUTH-07`). The login form sends `login` (the Gmail address or the user ID), `password`, and the same `login_slug`, `client` and `state` as `EP-AUTH-01`. The answer has the shapes of `EP-AUTH-01`, so each client keeps its session as before: cookie on the web, token on Android, hand-off code for `client: "desktop"`.

**In the `.exe` (D-117).** The password form of the `.exe` is the login page of the live site, shown in the app's own window, and it sends `client: "web"`. The answer sets the `sid` cookie in that window, and the person is in: no system browser, no listener and no hand-off code. Only the Google button of the `.exe` uses the hand-off of section 6.4. `EP-AUTH-07` does not change: it still accepts `client: "desktop"` with a `state`, and the page `/desktop-login` in the system browser keeps its own password form that sends it (`09`, `SCR-LOGIN`). A session made in the app's window has `sessions.client` = `web`; the lifetime is the same (section 6.6).

- A `login` with an `@` is looked up by `users.email`; any other by `users.username`.
- A switched-off account is refused as it is for Google (`USER_INACTIVE`), after the password has been found right, and the person is placed by section 6.2.
- An unknown login, an account with no password and a wrong password all answer `BAD_CREDENTIALS`. The answer gives no hint which.
- **Lockout.** Each wrong password adds 1 to `users.failed_logins`. The fifth in a row sets `users.locked_until` to 15 minutes ahead. While it is in the future, `EP-AUTH-07` answers `ACCOUNT_LOCKED` for that account without checking the password. A right password and a reset set the count to 0 and clear the lock; a reset is one by the emailed link or one by the Super Admin (D-121). Google sign-in is never locked.

**User ID.** Optional and unique. Lower case, 4 to 20 characters of `a-z 0-9 . _`, so it can never look like an email. The person sets, changes or removes it (`EP-AUTH-11`). A taken one answers `USERNAME_TAKEN`.

**First password (D-121).** A person gets a first password in one of three ways:

1. The Super Admin gives a starting password when adding the user (`EP-ADM-05`, field `password`) and tells it to the person. The person signs in with it and is asked at once to choose their own (below).
2. With no starting password: sign in once with Google, then "Password" in the profile menu (`EP-AUTH-10`). No current password is asked while none is set.
3. "Forgot password" on the login screen.

**Starting password and reset by the Super Admin (D-121).** Only the Super Admin can do this, and only through `EP-ADM-05` and `EP-ADM-06`.

- A starting password follows the rule of every new password (8 to 72 characters) and is stored as a hash like any other. The Super Admin sets it and never sees one again: no answer holds a password or a hash.
- `users.must_change_password` is set to 1 whenever the Super Admin sets a password, at creation or by a reset.
- **Reset** (`EP-ADM-06`, field `new_password`) is for another person, never for one's own account (`VALIDATION`; one's own password goes through `EP-AUTH-10`). One batch: the new hash and `password_set_at`, `must_change_password` = 1, `failed_logins` = 0, `locked_until` = NULL (so a reset also unlocks), all that person's sessions revoked, and the audit row `user.password_set`.
- **The person chooses their own.** `EP-AUTH-04` answers `must_change_password`. While it is true, the web app and the Android app show "Choose your own password", which cannot be closed, whichever way the person signed in, with the password or with Google (`09` SCR-SHELL, `10` section 4). `EP-AUTH-10` then takes the new password with no current password, and sets the flag back to 0. A reset by the emailed link (`EP-AUTH-09`) sets it to 0 too.
- **The server does not refuse other calls while the flag is 1.** The starting password is known to the Super Admin anyway, so the forced change protects the person's privacy, not the system (`12` section 4). The apps ask; the API does not gate.
- A user ID is never set by anyone but the person.

**Changing the password** (`EP-AUTH-10`). The current password is required when one is set; a wrong one answers `WRONG_PASSWORD`. One exception (D-121): while `must_change_password` is 1 the current password is neither required nor checked. The person's other sessions are revoked; the one that made the change stays.

**Forgot password** (`EP-AUTH-08`, then `EP-AUTH-09`).

```mermaid
sequenceDiagram
  participant B as Browser or app
  participant A as API
  participant C as Central DB
  participant R as Gmail API
  participant M as The account's Gmail
  B->>A: POST /api/auth/forgot {login}
  A->>C: find active user; count reset rows of the last hour
  A->>C: insert password_resets (token hash, expires in 30 min) + audit row
  A->>R: POST messages/send (link with the token)
  A-->>B: {ok:true}  (always, account or not)
  R-->>M: "Reset your password - Pulikkal Motor Driving School"
  M->>B: person opens {APP_ORIGIN}/reset-password?token=…
  B->>A: POST /api/auth/reset {token, new_password}
  A->>C: batch: set password_hash, clear lock, mark token used,<br/>revoke all sessions, audit row
  A-->>B: {ok:true}
```

- The answer of `EP-AUTH-08` is always `{ ok: true }`: an unknown login, an inactive account, the hourly limit and a failed send all look the same from outside.
- At most 3 emails in an hour for one account. A fourth request sends nothing.
- The token is 32 random bytes, base64url. Only its SHA-256 hash is stored (`password_resets.token_hash`). It works once and for 30 minutes. A wrong, used or expired token answers `RESET_LINK_INVALID`.
- The email is in English and goes to the account's Gmail (`users.email`), never to an address typed on the screen.
- The page `/reset-password` is a web page. The emailed link opens it, also on a phone.
- The batch of `EP-AUTH-09` also sets `must_change_password` to 0 (D-121): a password set through the link is the person's own.

**Hashing.** A password has 8 to 72 characters. It is stored as PBKDF2-SHA-256 through Web Crypto: 100,000 iterations (the most the Workers runtime allows; V-25), a 16-byte random salt, written as `pbkdf2$100000${salt_b64}${hash_b64}` in `users.password_hash`. The check compares in constant time. The code is `apps/api/src/lib/password.ts`.

**Email** (D-132). `apps/api/src/lib/mail.ts` sends through the Gmail API with `fetch`, from the owner's Gmail address (`MAIL_FROM`, which is `Pulikkal Motor Driving School <pulikkalmotors@gmail.com>`). Two calls: the refresh token (`GMAIL_REFRESH_TOKEN`, with `GOOGLE_WEB_CLIENT_ID` and `GMAIL_CLIENT_SECRET`) is exchanged at `https://oauth2.googleapis.com/token` for an access token, which is kept in the Worker's memory until 60 seconds before it expires; then a plain-text RFC 2822 message (UTF-8; the subject encoded as RFC 2047 when it is not ASCII), base64url, is posted to `https://gmail.googleapis.com/gmail/v1/users/me/messages/send` with the scope `gmail.send`. A failed send (either call) is logged with the request ID, never with a secret, a token or a code, and never fails the request. It reaches any address, so everyone who forgets a password gets the link. Limit: about 500 mails a day for a free Gmail account (V-26); the sender is the Gmail address. Even so, a person who cannot get mail signs in with the Google button, or has the Super Admin give a new starting password ("Reset password" on the Users page, D-121), which needs no email.

### 6.8 Sign in with an emailed code (D-131)

The person types their Gmail address (`EP-AUTH-12`) and is emailed a 6-digit code; they type it (`EP-AUTH-13`) and the answer is the sign-in answer of `EP-AUTH-07`, for the web (cookie), Android (token) and `.exe` (the app's own window, `client: "web"`, as the password of D-117).

- Only a listed, active user is sent a code, and `EP-AUTH-12` answers `{ ok: true }` whoever is asked about, so it tells nothing about who is listed. The code goes to `users.email`, never to a typed address.
- 6 digits from `crypto.getRandomValues`, stored as the SHA-256 of a random salt and the digits (`login_codes`, `03`). It works once and for 10 minutes; the fifth wrong try kills it; a new code kills the older ones of that person.
- A new code can be asked for 30 seconds after the last, and 5 times an hour for one person; beyond that nothing is sent and the answer is the same. Both endpoints are under the per-address rate limit of `EP-AUTH-07`.
- A right code runs the same check and makes the same session as a right password (`USER_INACTIVE`; the person is placed by section 6.2). It does not change the password, the failed-password count, the lock or `must_change_password`; a wrong code never locks any way of signing in.
- **Email.** As section 6.7 (the Gmail API, D-132): the email reaches any listed address. The screen never says the code was sent, only "If this address is listed, a code was sent."

## 7. Data flow for a payment

```mermaid
sequenceDiagram
  participant U as Staff (web)
  participant A as API
  participant D as Branch DB
  participant GW as Gateway (VPS or Render)
  participant WA as WhatsApp
  U->>A: POST /api/students/42/payments  (Idempotency-Key)
  A->>D: batch: counter+1, insert payment (trigger updates students.paid_paise),<br/>insert audit_log, insert wa_outbox(payment_received, attachment_kind=receipt)
  D-->>A: committed
  A-->>U: 200 {payment, student}
  loop every 15 s
    GW->>A: POST /api/gateway/pull
    A->>A: limits check (hour, day, hours, paused)
    A->>D: lease pending rows by priority
    A-->>GW: jobs (a receipt job carries attachment.url)
    opt job has an attachment
      GW->>A: GET /api/gateway/media/uid (draws the PDF now)
      A-->>GW: the receipt PDF, or 404 and the text goes alone
    end
    GW->>WA: send (PDF with the text as caption, or text), wait random gap
    GW->>A: POST /api/gateway/ack {uid, sent}
    A->>D: mark sent
  end
```

If the gateway is offline the payment is already saved; the message waits in the outbox. The PDF is not made with the payment: it is drawn when the gateway asks for it, so a payment never waits for a PDF, and a PDF that cannot be made never stops the text (D-134, BR-WA-65).

**A collection by an instructor (D-133)** does not follow this flow at first. `EP-PAY-09` writes one `pending_collections` row and an audit row in a batch, and nothing else: no payment, no receipt number, no message. When staff or the Super Admin approve (`EP-PAY-14`), one batch writes what the box above shows (counter, payment, audit row, outbox row) plus, for cash, the hand-over, and marks the request approved. The flow above then continues unchanged. A rejection (`EP-PAY-15`) writes the status and an audit row only.

## 8. Scheduled work

One cron trigger, `*/5 * * * *` (the free plan allows five). Each run, for each active branch:

| Step | Work | Rule |
|---|---|---|
| 1 | Return expired leases to `pending` | BR-WA-13 |
| 2 | Mark messages past `expires_at` as `expired` | BR-WA-17 |
| 3 | Enqueue due fee reminders | BR-WA-44 |
| 4 | Enqueue due Road Safety Class reminders | BR-WA-47 |
| 4a | Enqueue the daily "Check who joined" for each group with a link, once an IST day from 09:00, only when `settings.groups.auto_check` is on (D-129; after the test reminders of BR-WA-63, which this table does not list) | BR-WA-64 |
| 5 | Once a day at 03:00 IST: compare cached totals with the ledgers; delete expired sessions and hand-offs; delete send counts older than 60 days | BR-DSH-06 |
| 6 | Push scan (D-119): the new `audit_log` rows after the branch's cursor, the state of the WhatsApp number, and the daily items at 09:00, 10:00 (D-129), 18:00 and 20:00 IST are turned into pushes and sent through Expo's push service | BR-PSH-01 to BR-PSH-12 |

Every step is safe to run twice (unique keys and `INSERT OR IGNORE`; for step 6 the cursor and the daily keys in `system_kv`, BR-PSH-08).

**Keeping the gateway awake (D-146).** Once per run, not per branch: when the variable `GATEWAY_HEALTH_URL` is set, the Worker sends one `GET` to it at the start of the run, with a 60-second time-out, and waits for it only at the end of the run, so a slow wake-up holds back no step. The answer and any error are ignored. On Render this wakes a sleeping free service (`15` section 7A); for a VPS the variable is not set. The central push scan (after the branches) also tells every Super Admin when the gateway has not pulled for 15 minutes (BR-PSH-02).

**One branch never stops the other.** The work of each branch runs inside its own `try/catch`: an error in one branch is logged with the branch's slug, and the run goes on with the next branch and with step 5. The push scan is the last step of a branch and has a `try/catch` of its own, so a failed push never holds back a WhatsApp step (BR-PSH-09).

## 9. Environments

| Name | Worker | Databases | Purpose |
|---|---|---|---|
| `local` | `wrangler dev` | Local SQLite files created by Wrangler | Development and automated tests |
| `staging` | `pulikkal-erp-staging` | Three D1 databases with `-staging` suffix | Owner's trial run, WhatsApp tests with a spare number |
| `production` | `pulikkal-erp` | `pulikkal-central`, `pulikkal-branch-pulikkal`, `pulikkal-branch-branch2` | Live |

Staging and production together use 6 of the 10 databases the free plan allows.

Mock mode (`17`) is not an environment. The web or Android app answers its own requests from sample data and needs no Worker and no database.

## 10. Free-plan limits and what happens near them

| Limit (Cloudflare free) | Value | Expected use | When it is approached |
|---|---|---|---|
| D1 database size | 500 MB each | A few MB a year per branch | Upgrade to the 5 USD plan (10 GB each); no code change |
| D1 rows read | 5,000,000 a day | Under 200,000 a day by design (cached totals, indexed lists) | Dashboard shows "usage high" from Cloudflare analytics; upgrade |
| D1 rows written | 100,000 a day | Under 5,000 a day | Same |
| D1 queries per request | 50 (a batch counts as one) | Under 10 per request | A test fails if a route exceeds 20 |
| Worker requests | 100,000 a day | About 15,000 a day (staff use + gateway polling every 15 s) | Raise the gateway poll interval to 30 s; upgrade |
| Worker CPU per request | 10 ms | Typical request under 5 ms of CPU | Reports paginate; imports are chunked |
| Cron triggers | 5 | 1 | — |
| R2 storage | 10 GB | Under 1 GB a year with compressed images | Delete bill photos older than the school must keep them, or upgrade |

When D1's daily limit is exceeded, queries fail until 00:00 UTC. The web app shows a full-page message ("The system has reached today's free usage limit. Contact the owner.") for error code `SERVICE_LIMIT`.

## 11. Backups and recovery

| Layer | What | Retention |
|---|---|---|
| D1 Time Travel | Point-in-time restore of any database, built in | 7 days (free) |
| Weekly export | A scheduled GitHub Action runs `wrangler d1 export` on all three databases and uploads the SQL files to the private R2 bucket `pulikkal-backups` | 12 weeks |
| Gateway sessions | On a VPS: the gateway's SQLite auth files are copied nightly to a second folder on the VPS. On Render (D-128): the durable copy is the encrypted table `gateway_auth_state` in the central database, covered by the two rows above; without `GATEWAY_STATE_KEY` it cannot be read | VPS: 7 days. Render: as the central database |

A restore overwrites the database in place, so the runbook (`15`, section 9) restores into a scratch database first and compares counts.

## 12. Deployment

- `pnpm --filter web build` produces `apps/web/dist`; the Worker serves it as static assets with `not_found_handling: "single-page-application"` and `run_worker_first: ["/api/*"]`. Hashed files under `/assets/` are cached for a year (`apps/web/public/_headers`) and the Worker uses `placement.mode: "smart"` so that it can run near the Osaka databases (D-130).
- `wrangler deploy` publishes the Worker and assets together, so the web app and API can never be out of step.
- Migrations run before deploy: central first, then each branch database, with the same branch migration files.
- The `.exe` needs no release for normal changes because it loads the live site. A change of the shell itself (the Rust code, the loader, the icons, the installer) is released by pushing a tag `desktop-v<version>`: the GitHub Actions workflow `desktop-release` builds the installer on a Windows runner and uploads it, its signature and `latest.json` to a GitHub Release. Installed copies find it on their next start and update themselves (`tauri-plugin-updater`, D-118; `11`, section 10).
- The Android app loads the live web app directly from Cloudflare Workers (D-127), so screen and feature updates appear immediately on deploy. Shell-level JavaScript changes go out through EAS Update (`expo-updates`, D-118): `eas update --channel production`, downloaded in the background and applied at the next cold start without self-reloading; the runtime version follows the `fingerprint` policy so updates reach only matching native builds (V-28).
- A change of native code in the Android app (a new native library, a new Expo SDK, a changed permission or plugin) needs a new build, which goes out through Google Play. `expo-updates` and `expo-notifications` are such changes: the first build that holds them is a Play build.
- The gateway is deployed to the VPS as a systemd service (`15`, section 7), or to a free Render web service by the script `ops/render/deploy.mjs` (`15`, section 7A; D-128).

## 13. Risks and their controls

| Risk | Control |
|---|---|
| Cross-branch leak through a coding mistake | Resolver is the only access path; lint rule; isolation test over every route; reviewer agent |
| WhatsApp number banned or logged out | Safety limits, one message at enrolment, personalised text, pause switch, manual "Open in WhatsApp" fallback, provider interface |
| Staff take cash and cancel the payment | Student is told on WhatsApp; cancellations report for the Super Admin; audit log |
| Lost session files on the VPS | Nightly copy; relinking by QR takes one minute |
| Render wipes the gateway's disk at every restart (D-128) | The login keys are mirrored, encrypted, to `gateway_auth_state` and rebuilt at start, so no rescan is needed. If `GATEWAY_STATE_KEY` is lost, relinking by QR takes one minute. The sent journal is not mirrored: a message can go out twice only if the process dies in the seconds between a send and its ack (`06`, section 11) |
| Free-plan limits | Section 10 |
| Google sign-in fails in the `.exe` | Hand-off code can be pasted by hand (V-6) |
