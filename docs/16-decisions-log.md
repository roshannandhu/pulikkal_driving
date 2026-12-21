# 16 · Decisions log

Every decision that shapes the system, with its reason and the document that now states it. The owning document holds the detail; this file holds the "why".

In the Reason column, **Owner** means the school's owner asked for it or chose it. Such a decision is reversed only by asking the owner again. **Design** means the planner chose it to meet the owner's needs; the `architect` may change it through the `doc-change` skill.

Numbers are never reused. A decision that is replaced stays in the table and is listed under "Superseded".

## 1. Decisions made while planning

| ID | Date | Decision | Reason | Owning document |
|---|---|---|---|---|
| D-001 | 2026-12-20 | Three roles: Super Admin, Branch Staff, Instructor | Owner: chose three roles. Staff do everything in their branch including money; instructors only count classes. Amended by D-073: instructors also take fees from their own students and add extra classes | `12` §2 · `01` §2 |
| D-002 | 2026-12-20 | Web software, a Windows `.exe` and a native Android app, as separate apps on one backend | Owner: "exe and native both separately" | `02` §1 |
| D-003 | 2026-12-20 | Each branch has its own database; only the Super Admin sees both | Owner: the two branches must never be merged | `02` §4 |
| D-004 | 2026-12-20 | Cloudflare D1 with three databases (central and one per branch) and one R2 bucket per branch | Design, on the owner's request for a free database with the branches separated. D1 is free, the databases are physically separate, and nothing pauses when idle | `02` §2 · `03` |
| D-005 | 2026-12-20 | Sign-in with Google only; the Super Admin adds each person's email with a role and a branch | Owner: "authentication through Google button". No passwords to store | `02` §6 · `12` §4 |
| D-006 | 2026-12-20 | A login page for each branch and one for the Super Admin | Owner: a separate login page per branch | `02` §6.2 |
| D-007 | 2026-12-20 | Students do not log in; they only receive WhatsApp messages | Design, accepted with the first plan. Only staff use the apps | `01` §2, §6 |
| D-008 | 2026-12-20 | Unofficial WhatsApp through Baileys on a small VPS, behind a provider interface so the official API can replace it | Owner: unofficial automation first, official later if wanted; chose the small cloud server over an office PC | `06` §1, §4.4 |
| D-009 | 2026-12-20 | The Super Admin decides whether one number serves both branches or each has its own | Owner: "admin can set that" | `06` BR-WA-04 |
| D-010 | 2026-12-20 | An unpaid balance never blocks classes or the test; the system only reminds | Owner: chose reminders, not blocking | `04` BR-FEE-10 |
| D-011 | 2026-12-20 | The Road Safety Class is a mandatory class, not an exam, with a personal reminder to each student and attendance | Owner: corrected "exam" to "class" and group messages to personal ones | `04` §5 · `06` BR-WA-47 |
| D-012 | 2026-12-20 | Staff type a start date and an end date, and the software creates one male and one female WhatsApp group for that period | Owner: separate groups for boys and girls of each branch "based on timeline" | `04` §4 · `06` §9 |
| D-013 | 2026-12-20 | A student joins a group after passing the learner's test | Owner: "those students who pass will be added" | `04` BR-STU-11, BR-GRP-03 |
| D-014 | 2026-12-20 | One welcome message at enrolment that includes the MVD LEADS app link | Owner: every student gets the welcome and the link. Design: one message, not two, to lower the ban risk | `06` BR-WA-40 |
| D-015 | 2026-12-20 | WhatsApp safety limits per number, set by the Super Admin | Owner: asked for limits so the number is not banned | `06` §7 |
| D-016 | 2026-12-20 | The balance must be cleared before the driving test; automatic reminders go a set number of days before the test date, with manual and bulk reminders as well | Owner: "before test date students need to clear full amount"; asked for bulk remind under the limits | `04` BR-FEE-10 to 12 · `06` BR-WA-44, 45 |
| D-017 | 2026-12-20 | A student receives at most one balance reminder per day | Design: protects against a double press and against automatic plus manual sends on the same day | `04` BR-FEE-13 |
| D-018 | 2026-12-20 | WhatsApp messages are in Malayalam only; the screens are in English | Owner: "Malayalam only" for the messages | `06` §6 · `01` NFR-8 |
| D-019 | 2026-12-20 | Learning students get 25 classes of 4 hours by default; the count moves by +1 and −1 with a full history | Owner: stated in the first requirement | `04` §2 · `03` §3.1 |
| D-020 | 2026-12-20 | Payments are never edited or deleted, only cancelled with a reason | Design: every rupee can be traced | `04` BR-GEN-03, BR-FEE-06 · `03` §3.4 |
| D-021 | 2026-12-20 | Salary and petrol are rows of one `transactions` ledger | Design: every expense is counted exactly once | `03` §3.8 · `04` §6, §7 |
| D-022 | 2026-12-20 | Left for later: vehicle register, staff leave, class timetable, the official WhatsApp API, iOS, push notifications | Design: the owner did not ask for them; an earlier draft had added them | `01` §6 |
| D-023 | 2026-12-20 | The second branch is called `branch2` until the owner names it; "Polycan" in the voice note means Pulikkal | Design: the name has not been given yet | `00` §8 |
| D-024 | 2026-12-20 | Every app needs internet; there is no offline mode | Design: both branches and all devices must show the same data, and no money or class change may wait unseen | `01` NFR-6 |
| D-025 | 2026-12-20 | Android first; iOS later from the same code | Design, accepted with the first plan: Android is the priority and the same code can serve iOS later | `10` §1 · `01` §6 |
| D-026 | 2026-12-20 | The gateway pulls its work from the API; the VPS has no open port | Design: nothing on the VPS can be reached from outside | `06` §1, §4 |
| D-027 | 2026-12-20 | Money is stored as integer paise; dates chosen by staff are IST business dates | Design: no rounding errors; the school works in one time zone | `03` §1 · `04` BR-GEN-01 |
| D-028 | 2026-12-20 | One student code sequence for both categories; receipt numbers without gaps | Design: a student can change category without a misleading code; receipts can be audited | `03` §5 |
| D-029 | 2026-12-20 | One repository with pnpm workspaces, Hono on Workers, Drizzle, and shared Zod schemas | Design: one definition of every request for the API, web and Android | `02` §2, §3 |
| D-030 | 2026-12-20 | Twenty agents, each with one brief in `docs/agents` and thin wrappers for Antigravity and Claude Code | Owner: asked for every type of agent, with separate builders. Design: one copy of each brief | `agents/README.md` |

## 2. Decisions added with the detailed specification

| ID | Date | Decision | Reason | Owning document |
|---|---|---|---|---|
| D-031 | 2026-12-20 | React Bits Pro is a look-and-behaviour reference only; its source is not used | Owner: "take reference and build according to that". Pro is paid per developer and made for Next.js | `08` §6 |
| D-032 | 2026-12-20 | One animation library, `motion`; polished but quick; no GSAP, three.js or WebGL | Owner: chose "polished but quick". Must stay fast on ordinary phones | `08` §1, §5 |
| D-033 | 2026-12-20 | Light theme only | Owner: chose light only | `07` §1 |
| D-034 | 2026-12-20 | Signature visuals: ring progress, lane-stripe divider, L-plate badge, speedometer gauge | Owner: an attractive, distinctive look in the logo's three colours | `07` §4 |
| D-035 | 2026-12-20 | Cancelling a payment and refunding both tell the student on WhatsApp; Branch Staff may cancel with a reason | Owner: chose both. It also protects against cash taken and the entry cancelled afterwards | `04` BR-FEE-06, 07 · `06` BR-WA-42, 43 |
| D-036 | 2026-12-20 | The first import brings each existing student's amount paid and classes done as opening figures: not income, no messages | Owner: chose this for the existing students | `04` BR-IMP-07 |
| D-037 | 2026-12-20 | The `.exe` is a thin Tauri shell onto the live web app; sign-in is handed off through the system browser | Owner: chose "always latest automatically". Google refuses sign-in inside an embedded window | `11` · `02` §6.4 |
| D-038 | 2026-12-20 | Paid total and classes done are cached columns kept by database triggers and checked every night against the ledgers | Design: D1's free plan allows 5 million row reads a day; summing every payment on every list would use that up as data grows | `03` §3.4, §3.5, §6 |
| D-039 | 2026-12-20 | Receipts and reports are printable pages plus CSV; no PDF or Excel is generated on the server | Design: the browser prints correctly and no heavy library is needed | `09` SCR-RECEIPT, SCR-REPORTS · `05` EP-PAY-04, EP-REP-01 |
| D-040 | 2026-12-20 | A payment above the balance is refused; a phone number already in use only warns | Design: closes two gaps in the demo; brothers and sisters share numbers | `04` BR-FEE-02, BR-STU-04 |
| D-041 | 2026-12-20 | Salary has a payable amount per month, and the payment kinds salary, advance and bonus | Design: deductions and raises without counting anything twice | `04` §7 · `03` §3.8 |
| D-042 | 2026-12-20 | "Create next class from this one" carries absent students forward; a student who attended is not invited again | Design: matches how the class is run | `04` BR-SAF-02, 05 |
| D-043 | 2026-12-20 | A "Do not message" switch per student, and detection of numbers that are not on WhatsApp | Design: fewer wasted sends and less ban risk | `04` BR-STU-14 · `06` BR-WA-19 |
| D-044 | 2026-12-20 | Sessions are kept on the server: a cookie for web and `.exe`, a token in secure storage on Android | Design: switching a user off works at once | `02` §6.6 · `03` §2 |
| D-045 | 2026-12-20 | Web stack: React 19, Vite, Tailwind 4, shadcn/ui, React Router, TanStack Query, react-hook-form with Zod, Recharts, lucide | Design: React Bits targets React 19 and Tailwind 4 and installs through the shadcn tool | `02` §2 |
| D-046 | 2026-12-20 | Gateway on `baileys` 7.2.2 or later, Node 22, SQLite session store, linking by QR or pairing code | Design: the maintainers' production guidance; earlier 7.x versions have a published vulnerability | `06` §4.3, §12 |
| D-047 | 2026-12-20 | Antigravity files live in `.agents/` and use skills, not workflows | Design: `.agents/` is Antigravity's current folder and it has deprecated workflows | `agents/README.md` · `AGENTS.md` |
| D-048 | 2026-12-20 | Soft rules answer `409 CONFIRM_REQUIRED` and are resent with `confirm` | Design: one way to warn staff and let them continue | `04` BR-GEN-04 · `05` §1 |
| D-049 | 2026-12-20 | Requests that create money, class or message rows carry an idempotency key | Design: a double tap or a retry on a weak mobile network must not create two rows | `04` BR-GEN-07 · `05` §1 |
| D-050 | 2026-12-20 | A template line whose variables are all empty is dropped | Design: one template serves a student with and without a test date, and a class with and without a place | `06` BR-WA-22 |
| D-051 | 2026-12-20 | The Android app has one sign-in button and no branch choice: it sends `login_slug` `app` and the server places the user in their own branch | Design: an instructor should not have to pick a branch; the per-branch login pages remain on the web | `02` §6.2, §6.5 · `05` EP-AUTH-01 · `10` |
| D-052 | 2026-12-20 | The desktop hand-off code lives 120 seconds, not 60 | Design: 60 seconds was too short for the paste-the-code fallback | `02` §6.4 · `05` EP-AUTH-02 · `12` §4 |
| D-053 | 2026-12-20 | A stand-alone estimate endpoint (`EP-WA-12`) and outbox filters by related record (`EP-WA-06`) | Design: the import screen needs an estimate for the whole file, and the Road Safety Class screen needs the messages of one class | `05` §16 |
| D-054 | 2026-12-20 | Named error codes `LAST_SUPER_ADMIN`, `WRONG_STATUS`, `GROUP_NAME_LOCKED`, `CATEGORY_NOT_ALLOWED`; a `limit` above 200 and an out-of-range date are `VALIDATION` | Design: the test catalogue and the screens need exact codes, not "refused" | `05` §1, §2 |
| D-055 | 2026-12-20 | Value ranges for every setting are fixed (slug, labels, class defaults, reminder days, group name pattern must contain `{gender}`) | Design: forms and the API must enforce the same limits | `03` §3.1 · `04` BR-GRP-10 · `12` §7 |
| D-056 | 2026-12-20 | A local-only test sign-in route, present only when `ENV` is `local` | Design: end-to-end tests and the responsive check cannot use real Google sign-in | `05` §4 · `12` §9 · `13` |
| D-057 | 2026-12-20 | The interface is built first: the web app at every width and the Android app, on a mock API with sample data. The API follows and is built to the same contracts | Owner: "lets build frontend first"; wants the app and the software, responsive | `17` · `14` §16 |
| D-058 | 2026-12-20 | The mock API is one workspace package, `packages/mock-api`, with no mocking library. A task done on it is marked `[m]` and becomes `[x]` only on the real API | Design: both apps already share the typed client, so one stand-in serves both; the separate mark keeps progress honest | `17` §2, §5 |
| D-059 | 2026-12-20 | In mock mode the Android app runs in Expo Go: the Google sign-in library is loaded only when a real sign-in starts. The shipped app still needs a development build | Design: no build service or account is needed to see the app, and a local Android build can fail in a folder path that contains spaces | `17` §4 · `10` §13 |
| D-060 | 2026-12-20 | One client rule for idempotency keys, for web and Android: the same key again only when no answer came; a new key after any answer | Design: the rule was written three different ways; with one key per dialog, "Record another" would have replayed the first payment | `05` §1 |
| D-061 | 2026-12-20 | The interface documents were compared line by line and made to agree. The owning file's value stands, except where the other was chosen: the account menu says "Sign out"; a message not sent in time is labelled "Expired"; the soft-rule button is "Continue anyway"; the branch switcher opens the branch's home; the selection bar sits at the bottom of the screen; an empty state may have two buttons; report tables scroll sideways on phones; the success tick is kept for money and class actions; a cancelled entry has its amount struck through; the money field converts rupees to paise once; the search box opens with Ctrl+K only; the report range is a select; the Android login has a plain fade | Design: builders stop when two documents disagree, so every disagreement was settled before building | `07` · `08` · `09` · `10` · `13` |
| D-062 | 2026-12-20 | Email validation in shared schemas accepts local single-label test domains (such as `owner@test` from `13` §2) via `/^[^\s@]+@[^\s@]+$/` | Design: Zod 3's `.email()` requires a dotted TLD and rejected the documented test seed accounts | `12` §7 |
| D-063 | 2026-12-20 | Branch `code_prefix` allows 2 to 4 uppercase letters or digits starting with a capital letter (`/^[A-Z][A-Z0-9]{1,3}$/`) | Design: reconciles `05` §5 ("capital letters") with the `PM2` seed prefix in `03` §2 and `13` §2 | `03` §2 · `05` §5 |
| D-064 | 2026-12-20 | Clarify `EP-STF-01` role wording: all staff endpoints (`05` §14) are `SA ST` only; instructors may not call any staff endpoint, including `EP-STF-01` | Design: removes contradictory wording discovered during Stage F01 review | `05` §14 |
| D-065 | 2026-12-20 | Approve ESLint 9 (`eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `globals`), Prettier, and `@types/node` as workspace dev tooling for `P0-T02` and Vitest tests; note `env.ts` alongside `middleware/branch.ts` in `02` §4.1 | Design: records dev tooling required by `P0-T02` and aligns `02` §4.1 with `T-ISO-06` and `P0-T02` | `02` §2, §4.1 |
| D-066 | 2026-12-20 | Approve shadcn/ui utility peers (`clsx`, `tailwind-merge`, `class-variance-authority`) and web font packages (`@fontsource/inter`, `@fontsource/barlow-condensed`, `@fontsource/noto-sans-malayalam`) in `apps/web`, plus `jsdom`, `@testing-library/react`, `@testing-library/jest-dom` for web component tests | Design: required by shadcn/ui Tailwind 4 primitives (`07` §5), self-hosted fonts (`07` §2.2), and Testing Library (`13` §1) | `02` §2 |
| D-067 | 2026-12-20 | Approve Radix UI primitives (`@radix-ui/react-slot`, `@radix-ui/react-checkbox`, `@radix-ui/react-switch`, `@radix-ui/react-toggle-group`, `@radix-ui/react-popover`, `@radix-ui/react-avatar`) and `cmdk` in `apps/web` for shadcn/ui design-system components (`07` §5), plus `axe-core` in devDependencies for automated accessibility checks (`T-UI-16`, `13` §8) | Design: shadcn/ui primitives of `07` §5 rest on Radix UI and `cmdk`; `T-UI-16` requires an automated axe scan | `02` §2 |
| D-068 | 2026-12-20 | Approve `@radix-ui/react-dialog`, `@radix-ui/react-alert-dialog`, `@radix-ui/react-tabs`, `@radix-ui/react-dropdown-menu`, `sonner`, and `@types/qrcode` in `apps/web` for Stage F05 shadcn/ui overlay, data, toast, and QR components (`07` §5.3–§5.5; `qrcode` is already approved in `02` §2) | Design: `07` §5.3–§5.5 specifies Radix-based shadcn dialog, alert-dialog, sheet, tabs, dropdown-menu, `sonner` toast, and `qrcode` SVG | `02` §2 |
| D-069 | 2026-12-21 | The frontend-first track continues in OpenCode with a small free model. From stage F07 the remaining work is run as small steps: one step in one session, each from its card in Part B of `frontend-prompt.md`; the list of steps and their ticks is `docs/reports/frontend-steps.md`. A step names one role and works in that role's folders. No sub-agents are used. The last step of each stage runs the stage's checks and writes the checker findings as sections of the stage report. A step that finds two documents in disagreement stops and reports; it never changes the specification | Owner: Antigravity reached its usage limit; "continue with opencode … with more detailed prompt". Design: a small model succeeds on small, exact tasks, and settling a specification question is beyond it | `14` §16 · `17` §5 · `frontend-prompt.md` Part B |
| D-070 | 2026-12-21 | A scripted screen check runs from stage F07: `pnpm e2e:mock` opens every screen listed in `e2e/screens.ts` in mock mode at 360, 768, 1024, 1280 and 1920 px, checks T-UI-01, T-UI-02, T-UI-03 and T-UI-16, and saves a picture of each into `docs/reports/screens/`. The builder of a screen adds that screen's entries to the list. The Playwright set-up therefore moves from stage F14 to F07: `@playwright/test` is a root development dependency and drives the Chrome already installed. Where the tool has no browser, this check with its pictures is the evidence for point 4 of the `[m]` rule; what a script cannot judge is looked at by the owner | Design: OpenCode has no browser agent, and "responsive" is the owner's main requirement, so the check must not depend on somebody remembering to look | `13` §1, §8 · `17` §3, §5 |
| D-071 | 2026-12-21 | A select that shows its placeholder draws it in `textMuted`, not `textSubtle`. The scrolling frame of a `scroll`-variant CMP-DataTable can be reached with the keyboard and carries the table's name | Design: found by the first run of the scripted screen check. The automated scan (T-UI-16) measures a select's shown option as text, and 2.5:1 fails it; a scrolling area the keyboard cannot reach breaks rule 2 of `07` §11 | `07` §5.2, §5.4 |
| D-072 | 2026-12-21 | `@hookform/resolvers` is approved beside react-hook-form in `apps/web` | Design: `09` §2 names `zodResolver`, which that package provides | `02` §2 |
| D-073 | 2026-12-21 | Instructors may take fees and add extra classes for their own students. (1) An instructor records a fee taken in cash or by UPI for an own student; the student gets the usual WhatsApp receipt; cash stays marked "with the instructor" until the office records that it received it. (2) "Add extra classes" raises a Learning student's classes and fee together, at a fee per class set for each licence class; staff and the Super Admin may change that fee for one student, an instructor may not. It can be done at any time, at the start of the course or after its last class, and the student is told on WhatsApp. (3) Each branch may upload one UPI QR picture; it is shown wherever UPI is chosen to take a fee, and nothing is shown while none is uploaded. Amends D-001: an instructor's money data is limited to the balance and the extra-class fee of their own students and the collections they record | Owner (2026-12-21, in answer to the architect's questions): "instructor can collect money within his hand or upi"; recording only, no payment gateway; the QR is uploaded by the branch staff or the Super Admin and shown only when uploaded; one extra-class fee per licence class, which staff may change for one student; instructors add extra classes directly; the student gets a WhatsApp message; the extra money is added to the student's fee. Design: cash hand-over is recorded because the owner said hand-over timing "depends upon students", so the office needs to see what each instructor still holds | `04` BR-CLS-11, BR-FEE-15 to 17 · `05` EP-CLS-03, EP-PAY-09 to 12, EP-SET-03 · `03` §3.1, §3.4 · `06` BR-WA-62 · `12` §1, §2 |

## 3. Superseded

Earlier ideas that were replaced. None of them is to be built.

| Earlier idea | Came from | Replaced by |
|---|---|---|
| Three Supabase projects (central and one per branch) | The ChatGPT stack document | D-004 |
| Road Safety reminders posted in the WhatsApp group chat | An earlier answer in planning | D-011 |
| A Road Safety "exam" | The first voice note and the ChatGPT document | D-011 |
| Weekly repeat for the Road Safety Class | First plan | D-042 |
| Students placed in a group by enrolment date | First reading of "based on timeline" | D-013 |
| Picking an existing WhatsApp group from the phone as the normal way | First plan | D-012 (a pasted link remains as the fallback, BR-WA-53) |
| A separate WhatsApp message for the MVD LEADS link | First reading of the request | D-014 |
| A due date typed per student for balance reminders | First plan | D-016 |
| Balance "always calculated, never stored" | First plan | D-038 |
| PDF receipts and Excel files generated on the server (`/receipt.pdf`) | First plan and the ChatGPT document | D-039 |
| Chart.js for charts | The demo and the first plan | D-045 |
| One responsive web app wrapped for Android, with a separate React Native app only as an option | The planner's first recommendation | D-002 |
| A fully packaged `.exe` that carries the web build and must be reinstalled for each update | First plan | D-037 |
| Roles Admin, Accountant, Reception, Instructor | The ChatGPT document and the demo | D-001 |
| An unpaid balance blocking the driving test | Offered as an option in planning | D-010 |
| Every screen built only after its API, phase by phase | The first build plan | D-057 (the phases remain; the interface tasks are done first on the mock API) |
| "Do not design around Expo Go" for every way of running the Android app | The first `mobile-builder` brief | D-059 (mock mode runs in Expo Go; the shipped app is still a development or release build) |
| Instructors never handle money and only count classes | D-001 and the first plan | D-073 (instructors record fees they take from their own students and add extra classes at the set fee; nothing else about money) |

## 4. How to add a decision

Follow `00` section 6, which the `doc-change` skill carries out:

1. Add a row to section 2 with the next free `D-` number, today's date, the decision in one sentence, the reason (starting with "Owner:" or "Design:"), and the owning document.
2. If it replaces an earlier decision or idea, add a row to section 3.
3. Change the one owning document, then every reference to the old value.
4. Tell `qa-tester` which cases in `13` change and `orchestrator` which tasks in `14` change.

A decision marked **Owner** is never reversed without asking the owner first.
