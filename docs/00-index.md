# 00 · Index and conventions

Pulikkal Motor Driving School ERP: web software, Windows `.exe`, native Android app, one backend, two branches in separate databases, WhatsApp automation.

This folder is the single source of truth. If code and a document disagree, the document wins until the document is changed (see "Changing a decision" below).

## 1. Reading order

| # | File | Read it when |
|---|---|---|
| 00 | `00-index.md` | First. Conventions, glossary, IDs |
| 01 | `01-product-requirements.md` | To know what the product does and for whom |
| 02 | `02-architecture.md` | Before writing any code |
| 03 | `03-data-model.md` | Before touching a table, query or migration |
| 04 | `04-business-rules.md` | Before implementing any behaviour |
| 05 | `05-api-reference.md` | Before writing or calling an endpoint |
| 06 | `06-whatsapp-automation.md` | Before touching anything that sends a message |
| 07 | `07-design-system.md` | Before building any UI component |
| 08 | `08-motion-and-react-bits.md` | Before adding any animation |
| 09 | `09-web-app-screens.md` | Before building a web screen |
| 10 | `10-mobile-app.md` | Before building an Android screen |
| 11 | `11-desktop-app.md` | Before touching the `.exe` |
| 12 | `12-security-and-permissions.md` | Before any route, and at every review |
| 13 | `13-testing-and-qa.md` | Before calling a task done |
| 14 | `14-build-plan.md` | To find the next task |
| 15 | `15-setup-deploy-operations.md` | To set up, deploy, back up, restore |
| 16 | `16-decisions-log.md` | To see why something is the way it is |
| 17 | `17-frontend-first.md` | Before building any screen while the frontend-first track is open |
| — | `agents/README.md` | To know which agent does what |

## 2. Which file owns which fact

A fact is written in exactly one place. Other files refer to it by ID.

| Fact | Owner |
|---|---|
| Tables, columns, indexes, triggers, enums, ID formats | 03 |
| Behaviour rules (`BR-…`) except WhatsApp | 04 |
| WhatsApp rules (`BR-WA-…`), templates, gateway protocol | 06 |
| Endpoint contracts (`EP-…`), error codes, data shapes, roles allowed on each endpoint | 05 |
| Role principles, field visibility, threats, audit actions | 12 |
| Tokens and components (`CMP-…`) | 07 |
| Animation values | 08 |
| Web screens (`SCR-…`) | 09 |
| Android screens (`MOB-…`) | 10 |
| Test cases (`T-…`) | 13 |
| Tasks (`P#-T##`) | 14 |
| Decisions (`D-…`) | 16 |
| The mock API, mock mode in each app, the `[m]` mark | 17 |
| Order of the frontend-first stages (`F##`) | 14, section 16 |
| The steps of a stage (`F##-S##`), when the track is run in steps | `frontend-prompt.md`, Part B; ticks in `docs/reports/frontend-steps.md` |

## 3. ID scheme

| Prefix | Meaning | Example |
|---|---|---|
| `BR-<AREA>-NN` | Business rule. Areas: `STU`, `CLS`, `FEE`, `GRP`, `SAF`, `TXN`, `SAL`, `IMP`, `DSH`, `WA`, `VEH`, `JOB`, `PSH` (push, D-119) | `BR-FEE-02` |
| `EP-<AREA>-NN` | Endpoint. Areas: `AUTH`, `PUSH`, `ADM`, `SET`, `DASH`, `STU`, `CLS`, `PAY`, `GRP`, `SAF`, `TXN`, `VEH`, `JOB`, `STF`, `REP`, `WA`, `FILE`, `AUD`, `GW` | `EP-PAY-02` |
| `SCR-<NAME>` | Web screen | `SCR-STUDENT-PROFILE` |
| `MOB-<NAME>` | Android screen | `MOB-CLASS-TAP` |
| `CMP-<Name>` | UI component | `CMP-Button` |
| `M-<name>` | Motion pattern (`08`) | `M-class-tick` |
| `T-<AREA>-NN` | Test case | `T-FEE-04` |
| `P#-T##` | Build task (phase, task) | `P3-T05` |
| `D-NNN` | Decision | `D-021` |
| `F##` | Stage of the frontend-first track | `F09` |
| `F##-S##` | Step of a stage (D-069) | `F09-S03` |
| `V-N` | Point to verify at build time (section 7) | `V-6` |

IDs are never reused or renumbered. A removed item keeps its ID with the word "Removed" and the decision that removed it.

## 4. Glossary

| Term | Meaning |
|---|---|
| Branch | One physical school location with its own database and file bucket. Two exist: `pulikkal` and `branch2` (placeholder name until the owner gives the real one) |
| Central database | Small database holding branches, users, sessions, WhatsApp senders and the push tokens of the phones (D-119). No student or money data |
| Branch database | Holds everything about one branch: students, payments, classes, groups, staff, money, messages |
| Super Admin | The owner. Sees both branches, manages users, WhatsApp numbers, templates and limits |
| Branch Staff (`staff`) | Office staff of one branch. Everything inside that branch, including money |
| Instructor | Sees every current student of the branch, not past or archived ones, marks classes and updates their stage (D-092, D-136). Unless the Super Admin has switched it off for that instructor: sends fees taken in cash or by UPI for approval (they count only when staff or the Super Admin approve them, D-133) and adds students, who wait for approval (D-136). When the Super Admin has switched it on: adds extra classes (D-073, D-093). No other money screens |
| Waiting student | A student added by an instructor that staff or the Super Admin have not approved yet: one row of `pending_students` (D-136, BR-STU-19). It has no code and is in no list, count, report, group or message until it is approved; a rejected one never becomes a student |
| Vehicle In-charge (`vehicle_incharge`) | The person who looks after the branch's vehicles. Belongs to one branch, is linked to a staff record, and sees only the vehicle log: no students, no fees, no other money (D-109) |
| Vehicle log | One entry for each vehicle and day, made by the Vehicle In-charge: start km, end km, fuel bought and other expenses. Its money is rows of `transactions`, so it counts in expenses at once (D-110) |
| Driver expense | The vehicle log's money added up for each driver, that is, for each in-charge who entered it |
| Paperwork job | Vehicle paperwork the school does for a customer, who need not be a student: ownership change, RC work and the like. It has an agreed fee, payments, a balance and a status (D-108) |
| Linked row | A row of `transactions` written by a vehicle log entry or as a payment of a paperwork job. It is cancelled only with its entry or through its job (`LINKED_ENTRY`) |
| Learning + Licence (`learning_licence`) | The usual student: takes driving classes (25 classes of 4 hours by default) and the licence process together (D-090) |
| Learning (`learning`) | Student who takes classes only, with no licence process through the school |
| Licence Only (`licence_only`) | Student who uses the school only for the licence process |
| Past student | A student whose work is finished: licence issued, or all classes done for a Learning student. Kept for good, unless staff delete the student (D-120), and found by licence number, joining date and instructor (D-091) |
| Learner's test | The MVD learner's licence test. Students prepare with the MVD LEADS app |
| Batch period | A start date and end date typed by staff. It produces two WhatsApp groups, one for male and one for female students |
| Group | One WhatsApp group belonging to a batch period |
| Road Safety Class | A mandatory class (not an exam), mostly on Wednesday or Sunday. Name is editable |
| Test date | The student's driving test date. The full fee must be cleared before it |
| Learner's test date | The date of the student's learner's test (D-106). It is not the test date |
| Application number | The number of the student's licence application (`licence_app_no`). It must be in the software before the learner's test and the driving test (D-105) |
| Opening figure | Amount already paid or classes already done by a student who existed before go-live |
| Sender | One WhatsApp number linked to the gateway |
| Gateway | Node service on a VPS, or on a free Render web service (D-128), that holds the WhatsApp link and sends messages |
| Outbox | Table of messages waiting to be sent, one per branch database |
| Void / cancel | Marking a payment, a transaction or a vehicle log entry as cancelled with a reason. The row stays |
| Delete (a student) | Removing a student for good with everything recorded for them: payments, refunds, classes, messages and the group place, after the student's code and a reason are typed (D-120, BR-STU-22). It is the only delete of money and class rows there is; the audit log keeps who deleted whom and why. Archiving hides a student and keeps everything |
| Starting password | A password the Super Admin types for another person, when adding the user or with "Reset password", and tells them (D-121). The person signs in with it and is asked at once to choose their own. Nobody can read a password afterwards, the Super Admin included |
| Business date | A calendar date in Indian Standard Time (UTC+5:30), written `YYYY-MM-DD` |
| Paise | Money unit used in storage: 1 rupee = 100 paise, always an integer |
| Mock API | A stand-in for the API that runs inside the app and answers with sample data (`17`). Used while the interface is built first, and afterwards in web component tests |
| Mock mode | The web or Android app running on the mock API, with no server |
| `[m]` | Mark in the build plan: the task works on the mock API and has not yet been checked on the real API |
| Push | A notification on an Android phone, sent by the API through Expo's push service. Its text holds a count, never a name, a phone number or an amount (D-119, BR-PSH) |
| Push token | The address of one installed app on one phone (`ExponentPushToken[…]`). The phone registers it with `EP-PUSH-01`; it is kept in the central table `push_tokens` |
| Screen update | A change of the Android app's screens that reaches installed apps through EAS Update, without a new build (D-118). A change of native code needs a Google Play build |

## 5. Writing conventions used in these files

- Money in storage and in the API is integer paise in fields ending `_paise`. Screens show rupees as `₹5,000` (Indian grouping, no decimals when the amount is whole).
- Dates that staff choose are business dates (`YYYY-MM-DD`, IST). Moments recorded by the system are UTC ISO strings ending in `Z`.
- Phone numbers are stored as 10 digits without country code. WhatsApp targets add `91` in front.
- `MUST` means the build is wrong without it. `SHOULD` means do it unless a written decision says otherwise.
- Field and table names are written exactly as they must appear in code.

## 6. Changing a decision

1. Add a row to `16-decisions-log.md` with the next `D-` number, the date, the new decision and the reason.
2. Edit the one file that owns the fact (table in section 2).
3. Search the other files for the old value and fix any reference.
4. If the change alters a table, an endpoint or a rule, add or update the matching test case in 13 and the task in 14.

Agents do this through the `doc-change` skill. No agent changes behaviour in code first and documents it later.

## 7. Verify at build time

These points could not be confirmed from documentation. Each has a planned fallback, and the task that must settle it.

| # | Point | Fallback | Settled in |
|---|---|---|---|
| V-1 | Removed (D-113): the software no longer creates WhatsApp groups | | |
| V-2 | Maximum number of statements D1 accepts in one `batch()` | Import commits use chunks of 50 rows; lower the chunk size if rejected *(Settled in `P2-T07`: local D1 accepted 50-row opening chunks of 154 statements per batch)* | `P2-T07` |
| V-3 | Current Expo SDK version and its New Architecture default | Use the latest stable SDK on the day the mobile app is started | `P7-T01` |
| V-4 | `read-excel-file` works in the Vite build for `.xlsx` import | Accept `.csv` only and tell staff to "Save as CSV" in Excel | `P2-T06` |
| V-5 | Whether React Bits Pro components run on Vite (they are made for Next.js) | Not needed: Pro is reference only (D-031) | — |
| V-6 | Whether Google sign-in from the system browser reliably redirects to `http://127.0.0.1:<port>` on locked-down office PCs | Show the hand-off code on screen for the user to paste into the app | `P1-T12` |
| V-7 | `groupCreate` returns the group ID in `id` or `gid` in the installed Baileys version | Read both | `P5-T02` |
| V-8 | How WhatsApp's 14-day (phone unused) and 30-day (device inactive) logout rules interact | Tell the owner to open WhatsApp on the phone at least once a week | `P4-T10` |
| V-9 | Whether serving the web app as Worker static assets counts toward the 100,000 requests per day | No action unless the daily limit is approached; then move assets to Cloudflare Pages | `P8-T06` |
| V-10 | Interface library details marked "(check)" in `07` and `08`: Tailwind 4 theme syntax, `@fontsource` and shadcn component names, some lucide icon names, each React Bits component's dependencies and reduced-motion support | Use the nearest equivalent and record what changed in the task report | Phase 1 design-system and motion tasks |
| V-11 | Command flags and configuration keys listed as "verify at build time" at the end of `10`, `11` and `15` (Wrangler, Tauri 2, EAS, Expo plugins) | Check with the tool's own help or current documentation before running | The task that first uses each command |
| V-12 | Whether a Cloudflare rate-limiting rule is available for `/api/auth/*` on the free plan and on a `workers.dev` address | Run without it until a custom domain is attached (`15`, section 4) | `P1-T01` |
| V-13 | Whether a `wrangler d1 export` file creates triggers before inserting rows, which would double the cached totals on restore | The restore drill checks the caches first and, if needed, loads data before triggers (`15`, section 9) | The backup and restore-drill task in Phase 8 |
| V-14 | Contrast ratios in `07` were worked out by hand | Re-run them with a contrast tool and adjust the darker text shades if any pair is below 4.5:1 | Phase 1 design-system tasks |
| V-15 | Whether pnpm's default install layout works with the chosen Expo SDK | Set `node-linker=hoisted` in `.npmrc` | Decided in `P0-T01` before the first install; confirmed in `P7-T01` |
| V-16 | Whether Vite and Metro leave the mock package out of a production or release bundle when the mode flag is not `mock` | Point the package name at an empty module outside mock mode (bundler alias) | `P0-T13` for the web, `P7-T01` for Android; case T-MOCK-03 |
| V-17 | Whether every library of `10` section 2 except Google sign-in is present in Expo Go for the chosen SDK, so that mock mode runs there | Run mock mode in an emulator with a development build made from a copy of the repository in a path without spaces | `P7-T01` |
| V-18 | Whether Expo loads `.env.development` for `expo start` | Put the same line in `.env.local`, which is not committed | `P7-T01` |
| V-19 | Whether `adb shell wm size`, `adb shell wm density` and `adb shell settings put system font_scale` behave as written on the test phone or emulator | Use two real phones or two emulator profiles, and the phone's own font setting | `P7-T15` |
| V-20 | Whether `pnpm --filter web` selects the package `@pulikkal/web` (a name given without its scope) | Write the full package name in the scripts and in `AGENTS.md` | `P0-T01` |
| V-21 | Whether the gateway can read the member list of a WhatsApp group it created (and of a group whose link was pasted), without raising the risk of a ban, so that group members are marked "In the group" without staff (D-096) | Staff press "Mark as added" (BR-GRP-11), and the daily check of D-129 (`settings.groups.auto_check`, BR-WA-64) stays switched off in every branch; the buttons "Bring in" and "Place waiting students" do not depend on it | `P5-T17`, `P5-T16` (T-WA-DEV-19) |
| V-22 | Whether adding students directly (D-103, BR-WA-52) is safe for a number. It is proved on the spare number before any number of the school: `adds_per_day` = 20 for at least seven days with real adds, and no logout, restriction or ban (T-WA-DEV-18); and WhatsApp's answer must tell a refused add (the person's own setting) from other failures (T-WA-DEV-17). Until this is settled, every number of the school is kept at `adds_per_day` = 0, on staging and in production | Set `adds_per_day` to 0 on every sender, and make 0 the default for a new sender (a new numbered migration; `03` and BR-WA-30 change with it): the link is then the path, as under D-100 (BR-GRP-04) | `P5-T19`, `P5-T21` |
| V-23 | Whether the gateway can find a group from a pasted invite link and add a student to it when the sender's number is an admin of that group (D-103) | The gateway answers `NOT_GROUP_ADMIN` for every `manual` group, so its members are sent the link (BR-WA-54) | `P5-T19` |
| V-24 | Whether the Vite build keeps `write-excel-file` as its own lazy chunk, requested only when a download is pressed, and whether the initial JavaScript stays at most 250 KB gzipped (D-076, D-111) | Give the library its own `manualChunks` entry; if it still lands in the entry chunk, drop the Excel button from the page that breaks the budget, keep CSV, and report it to the `architect` | `P6-T26` |
| V-25 | Whether one PBKDF2-SHA-256 of 100,000 iterations through Web Crypto fits the CPU time a Worker request gets on the free plan, on sign-in with a password and on setting one (D-115) | Do not lower the count silently: report to the `architect`. The stored value names its own count (`pbkdf2$100000$…`), so the count can change later without a migration | `P1-T22` |
| V-26 | Whether the Gmail API sends mail from the owner's Gmail with the OAuth refresh token minted once in the OAuth Playground: that the token does not expire while the consent screen stays "In production" (a token under "Testing" dies in 7 days), that the limit is about 500 mails a day for a free Gmail account, and that the sender shown is the Gmail address (D-132; replaces the Resend question of D-115) | The Google button, "Password" in the profile menu, and since D-121 a new starting password from the Super Admin ("Reset password", `15` section 11.13), which need no email. If the token ever dies, mail stops, every request still succeeds and `15` section 11.11 applies until a new token is made (`15`, section 3 and 4.4) *(Partly settled on staging, 2026-12-30: two sign-in codes sent through the Gmail API reached `pulikkalmotors@gmail.com`, the owner confirmed; the sender is the Gmail address. Still open: the token's life past 7 days "In production" and the daily limit)* | `P1-T22` |
| V-27 | Whether the Google button signs in on the build installed from Google Play, which Google signs again with the Play App Signing key, once that key's SHA-1 has its own Android OAuth client; and on a fresh PC through the `.exe` (D-117). Not provable without a real Play build | The password form, which the error text names ("Google sign-in is not set up for this build. Sign in with your Gmail and password."); the missing SHA-1 is added in Google Cloud and no new build is needed | `P7-T23` (Android), `P8-T15` (`.exe`) |
| V-28 | Whether the installed Expo SDK accepts `runtimeVersion: { policy: "fingerprint" }`, and whether a screen update published with `eas update` reaches an installed build and is used at the next cold start (D-118) | The policy `appVersion`, with the app version raised by hand at every change of native code; `10` section 13 is corrected by the `architect` | `P7-T24` |
| V-29 | Whether a real push reaches a real phone through Expo's push service and Firebase (FCM V1), also when the app is closed, and whether a tap opens the screen named in it (D-119). Mock mode and the emulator send nothing | The alert list and the dashboard, which do not depend on push (BR-PSH-01) | `P6-T28` (sending), `P7-T25` (the phone) |
| V-30 | Whether the `.exe` with `tauri-plugin-updater` compiles and updates itself: the Rust code was written on a PC without Rust and has not been compiled; whether `latest.json` and the installer download from GitHub Releases without a sign-in; whether a second release replaces the first in passive mode and the app restarts (D-118) | The owner downloads the new installer and runs it over the old one, as before D-118 (`11` section 10) | *(Settled on 2026-12-29: the release workflow built 1.0.0, 1.0.1 and 1.0.2 and ran the Rust tests (4 passed); `latest.json` and the installer download from GitHub Releases without a sign-in; the installed 1.0.1 updated itself to 1.0.2 in passive mode, started again by itself and kept the person signed in, driven by `e2e/desktop/update-check.mjs`. Report: `docs/reports/desktop-release-1.0.2.md`. Not seen: a clean PC, SmartScreen, the installer pictures: V-31)* | `P8-T15`, `P8-T16` |
| V-31 | Whether every NSIS key of `11` section 8 exists in the Tauri 2 configuration schema of the installed version, and how the branded installer looks on a clean PC (pictures, icon, Start-menu folder, finish page); what SmartScreen shows for the unsigned installer (D-117) | A key that does not exist is left out and the installer keeps Tauri's default look for that part; the SmartScreen steps of `11` section 9 | `P8-T15` |
| V-32 | Whether the user agent of the `.exe` is the normal WebView2 string plus ` PulikkalDesktop/<version>` (as `11` section 3 said) or only `PulikkalDesktop/<version>` (as the code sets it). The worry was that the whole string makes Google's script or a library treat the window as an unknown browser | Nothing depends on it: the web page finds the shell by `window.__TAURI__` (`11` section 5.1), the server only stores the user agent as a label, and Google sign-in happens in the system browser *(Settled by D-124 on 2026-12-29: the code is kept and `11` section 3 now says the whole string is `PulikkalDesktop/<version>`. The installed 1.0.1 was driven on a test PC: its user agent was exactly `PulikkalDesktop/1.0.1` and password sign-in worked)* | `P8-T15`, D-124 |
| V-33 | Whether the receipt PDF of D-125 behaves on real devices: (a) sharing the PDF file itself through the share sheet of a real Android phone, and of Windows in a browser that supports it (tested only against a mocked `navigator.share`); (b) Safari and iOS, where the share may be refused because the PDF is made after the tap; (c) whether the `.exe`'s WebView2 window can share files (the documents say it cannot, so Share keeps the text) and whether its "Download PDF" lands in the Downloads folder (also `11` section 13, point 8); (d) how PDF viewers and printers show the file, which is one A5 page drawn as a picture | Download PDF always saves the file. Where the file cannot be shared, Share sends the receipt text, or opens the `wa.me` text link (`09` `SCR-RECEIPT`). If a viewer or printer shows the picture badly, report it to the `architect`; the browser's own print view stays | `T-OPS-18`, D-125 |
| V-34 | The free plans behind D-128, on the day of setup: whether a free Render web service stays awake and keeps a long-lived outbound WhatsApp connection while an UptimeRobot monitor calls `/healthz` every 5 minutes; Render's monthly free hours and memory for one service running all day; how often Render restarts a free service; that Render accepts `NODE_VERSION` 22.13 or later; and that UptimeRobot's free monitor may call at a 5-minute interval (it may send `HEAD` or `GET`; the health route answers both) | The VPS of `15` section 7, which stays supported and unchanged: set `STATE_STORE` back to `disk` there and link the numbers once more by QR | `P4-T26`, T-OPS-19 |
| V-35 | Whether `pdf-lib` runs inside a Worker within the CPU time of the free plan for one A5 receipt page, whether WhatsApp accepts the PDF as a document with a caption from the linked number, and whether sending a PDF with every receipt raises the ban risk of the number (D-134) | The receipt goes as text only: the single line of `enqueue()` that sets `attachment_kind` is removed, or the gateway ignores `attachment`; nothing else changes. The browser PDF of D-125 stays | `T-PDF-01` to `T-PDF-04`, `T-WA-DEV-20` |

## 8. Placeholders

| Placeholder | Meaning | Who supplies it |
|---|---|---|
| `branch2` | Slug and name of the second branch | Owner |
| `<APP_DOMAIN>` | Web address of the system, for example `app.example.in` | Owner (or the free `workers.dev` address) |
| `<GOOGLE_WEB_CLIENT_ID>` | Google OAuth client ID of type "Web application" | Created in `P1-T01` |
| `<VPS_HOST>` | Address of the WhatsApp server | Owner rents it before Phase 4 |
| `EAS_PROJECT_ID` | The Expo project of the Android app. Its value is fixed in `apps/mobile/app.config.ts`; the variable only overrides it, and an empty value switches screen updates and push off (D-118, D-119) | Owner runs `eas init` (`15`, section 8) |
| `<updater public key>` | The public key of the `.exe` updater, `plugins.updater.pubkey` in `tauri.conf.json`. Already written there | Made with `tauri signer generate` (`15`, section 8.5) |
| `<RELEASES_REPO>` | The GitHub repository, `owner/name`, whose releases hold the `.exe` files; public and for releases only when the code repository is private. Today it is `roshannandhu/pulikkal_driving`, the code repository, which is public; it is written in `tauri.conf.json` | Owner (`15`, section 8.5) |
