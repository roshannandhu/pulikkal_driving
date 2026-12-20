# Frontend prompts for Antigravity

Pulikkal Motor Driving School ERP. These prompts build the interface first: the **web software** at every screen size (the Windows `.exe` shows the same screens) and the **Android app**. Both run on sample data from a mock API until the backend exists.

There are 19 stages. Each stage has one prompt. Run them in order, one per conversation.

The prompts say who does what and how it is checked. Exact sizes, colours, timings and texts stay in `docs/`. If this file and a document in `docs/` ever differ, the document is right.

## 1. How to use this file in Antigravity

1. Open the folder `E:\IMP PROJECT 2\driving` in Antigravity.
2. Start a **new conversation** for each stage, so the agent begins with a clean memory. If your version offers a planning mode (the agent shows a plan and a task list before it writes code), choose it.
3. Give the agent the stage in one of two ways:
   - copy the whole prompt block of the stage and paste it, or
   - type this one line, with the stage number changed: `Read frontend-prompt.md and run stage F04 exactly as written there, following its section 5.`
4. The agent will ask to run commands such as `pnpm`, `git` and `npx`. Allow them. For browser checks it may ask to use Antigravity's browser: allow that too.
5. In this track the agent must never ask for an account, a password, a payment or an upload. If it does, answer no and tell it to read section 5, rule 12.
6. When the stage ends the agent prints a stage report. Open the address under "Look at" and go through the stage's "Look at it yourself" list.
7. Start the next stage only when the report says `done`.

| If this happens | Do this |
|---|---|
| The agent stops with `blocked` and a question about wording, money or something only you can choose | Answer the question |
| It stops with `blocked` because two documents disagree or say nothing | Reply: `Act as architect, settle it with the doc-change skill, then continue the stage.` |
| The conversation gets too long, or the agent loses track | New conversation, then: `Read frontend-prompt.md and continue stage F09. Read docs/reports/frontend-F09.md and docs/14-build-plan.md first to see what is already done.` |
| The report says `partial` | Read "Not verified" and "Needs from the owner". Give what is asked, then tell it to continue the same stage |
| The agent wants to build the backend, add a library, or skip a check | Reply: `Not in this stage. Read frontend-prompt.md section 5.` |
| You want something changed in a finished stage | Say what, in a new conversation. The agent must change the document first (`doc-change` skill), then the code |

## 2. What must be on the computer

| When | Needed |
|---|---|
| Before F01 | Node.js 22 (LTS) · pnpm (`npm install -g pnpm`) · Git · Google Chrome |
| Before F15 | An Android phone with the **Expo Go** app, on the same Wi-Fi as the computer |
| Before F15, recommended | Android platform-tools (`adb`) on the computer and "USB debugging" switched on in the phone, connected by cable. With it the agent can take screenshots of the phone and check two screen sizes. Without it you check the phone screens yourself and tell the agent what you see |

Nothing in this track needs a Cloudflare account, a Google Cloud project, an Expo account, a server or a WhatsApp number.

To see the web app on your own phone during the web stages, ask the agent to run `pnpm --filter web dev:mock --host` and open the address it prints (for example `http://192.168.1.20:5173`) in the phone's browser.

## 3. The track at a glance

| Stage | When it is done you can see | Tasks |
|---|---|---|
| F01 | An empty app page opens; install, lint and tests pass | P0-T01, 02, 04 to 08, 10, 11 |
| F02 | `pnpm dev:mock` opens the app on sample data, with no server | P0-T12, P0-T13 |
| F03 | The animation gallery at `/dev/motion`; the brand fonts and colours | P1-T20, P1-T11 |
| F04 | Buttons, fields, badges and cards at `/dev/components` | P1-T09 |
| F05 | Dialogs that become bottom sheets, tables that become cards, tabs, ring, gauge, toasts | P1-T10 |
| F06 | The +1 class tick, payment saved, course completed | P3-T08, P6-T14 |
| F07 | The login page; the app frame with the right menu for owner, staff and instructor | P1-T05 (page), P1-T16, P1-T19 |
| F08 | Students: list, add, edit, profile, bulk import; branch settings | P2-T01, 06, 09 to 13 |
| F09 | Instructor screens with +1; payments, receipt, dues; the first dashboard | P3-T01, 09 to 15 |
| F10 | WhatsApp: linking a number with a QR code, the nine messages with a Malayalam preview, the message log | P4-T01, 02, 15 to 17 |
| F11 | Groups, Road Safety Class with attendance, reminders one by one and in bulk, announcements | P5-T01, 10 to 14 |
| F12 | Expenses and petrol, staff and salary, the full dashboard, reports | P6-T01, 09, 10, 11, 13 |
| F13 | The owner's area: both branches side by side, branches, users, activity logs | P1-T17, P6-T12 |
| F14 | A report on all 34 screens at every width, with the fixes done | P1-T18, P8-T02, 03, 04 (web half) |
| F15 | The Android app opens on the phone; sign-in; tabs for each role | P7-T01 to 04 |
| F16 | Android: my students and +1 with vibration, student profile and form, payment, receipt, dues | P7-T05 to 09 |
| F17 | Android: expenses with the camera, salary, groups, attendance, WhatsApp status, owner overview | P7-T10 to 13 |
| F18 | A report on all 18 Android screens on a small and a large phone, with the fixes done | P7-T15 |
| F19 | One page: what works, what still needs the backend, what comes next | — |

The same table, with owners and marks, is in `docs/14-build-plan.md` section 16. That copy is the authority.

## 4. The agents

All 20 agents have a brief in `docs/agents/`. Fourteen work in this track.

| Agent | What it does in this track | Stages |
|---|---|---|
| `orchestrator` | Runs each stage: hands out the tasks, checks the evidence, marks the plan, writes the stage report | All |
| `architect` | Settles any disagreement between documents (decisions log first); closes the open "verify" points the track meets | When needed; F19 |
| `devops-release` | Workspace, lint, scripts | F01, F02 |
| `contracts-builder` | Shared schemas, typed client, helpers; the mock API and its routes | F01, F02, F08 to F12 |
| `auth-security-builder` | The permission table | F01 |
| `design-system-builder` | Tokens, fonts, every reusable component, the component gallery | F01, F03 to F05; fixes in F14 |
| `motion-builder` | Animation primitives, the four React Bits components, signature moments, the motion gallery | F03, F06; fixes in F14 |
| `web-builder` | Every web screen, the app frame, routes, mock mode in the web app | F01, F02, F07 to F13; fixes in F14 |
| `mobile-builder` | The Android app | F15 to F18 |
| `content-writer` | The nine default message texts; the wording review of every screen | F01, F14 |
| `qa-tester` | The mock's seed check, component and end-to-end tests on the mock | F02, F14, F18 |
| `responsive-checker` | Every screen at every width, keyboard use, reduced motion, speed; the Android screens on two sizes | F03 to F18 |
| `isolation-and-money-reviewer` | Branch switching, roles, and that an instructor never sees money | F02, F07, F09, F12, F13, F14, F16, F18 |
| `code-reviewer` | Code against the documents; nothing extra | Every stage |

Not used until the backend track: `database-builder`, `api-builder`, `whatsapp-automation`, `gateway-builder`, `desktop-packager`, `data-migration`.

## 5. Standing rules for every stage

The agent follows these in every stage. They add to `AGENTS.md`; they do not replace it.

1. **Read first, every time:** `AGENTS.md`, `docs/17-frontend-first.md`, and in `docs/14-build-plan.md` section 16 and the rows of the stage's tasks. Each task row lists more to read under "Read first".
2. **You are the `orchestrator` for the stage.** For each step, hand the work to the agent named. If this tool lists sub-agents with these names (they are in `.agents/agents/`), use them. If it does not, do the step yourself: read `docs/agents/<name>.md` in full, say "Acting as `<name>`", and keep to that agent's folders (`docs/agents/README.md` section 2) until the step is finished.
3. **One task at a time**, with the steps of `.agents/skills/build-task/SKILL.md`: read, check what the task depends on, plan in five lines, write the named tests first, build, run, self-check against the brief, report.
4. **The documents decide.** Never take a size, colour, timing, label, field name, endpoint or error text from memory or from this file when a document states it. Screens: `docs/09`. Components: `docs/07`. Animation: `docs/08`. Android: `docs/10`. Endpoints and shapes: `docs/05`.
5. **When two documents disagree or say nothing:** act as `architect`, settle it with the `doc-change` skill (decisions log first, then the owning file), and continue. Stop and ask the owner only when the choice is the owner's (the list in step 1 of that skill), costs money, or needs an account.
6. **Mock mode only.** Write nothing under `apps/api`, `apps/wa-gateway` or `apps/desktop`, no migration, and nothing that calls a real service. The mock API is a stand-in for screens, not a second backend (`docs/17` section 2.3).
7. **No new dependency** beyond those named in `docs/02` section 2, `docs/07`, `docs/08`, `docs/10` section 2 and the test tools of `docs/13` section 1. Anything else needs a decision by the `architect` first.
8. **Stay in your folders.** A builder that needs a change in another agent's folder writes it under "Needs" in its report; the orchestrator gives that change to the owner inside the same stage.
9. **A control whose endpoint belongs to a later stage is left out.** Each prompt lists these under "Left for a later stage". Do not build them early with invented data.
10. **Check for real.** Run the commands and give the numbers. Open the pages in the browser at each width named and look. Take a screenshot of every defect into `docs/reports/screens/`. Write what you could not verify under "Not verified"; never write that something works when you did not run it.
11. **Responsive means, for every screen and every role that may open it:** widths 360, 768, 1280 and 1920 px; also 1024 × 700 (the smallest `.exe` window) and 360 × 420 (a phone with the keyboard open); no sideways scroll; tables are cards and dialogs are bottom sheets below 768 px; every control at least 44 × 44 px on phones and not hidden by the bottom navigation; long content fits (a 40-character name, `₹10,00,000`, a Malayalam message); everything works by keyboard at 1280 px; with "Reduce animations" on nothing slides or scales. The checks are T-UI-01 to T-UI-17 in `docs/13` section 8, with that section's "look for" line for each screen.
12. **Private and local.** Create no account. Upload and publish nothing. `git` stays local: no remote, no push. Use no build service.
13. **Keep the stage report up to date.** After each task append its result to `docs/reports/frontend-F##.md`, so a new conversation can continue the stage.
14. **Ending a stage.** `pnpm lint`, `pnpm typecheck` and `pnpm test` pass. Every checker named has reported in `docs/reports/frontend-F##-<agent>.md`. Every `must fix` finding is closed and re-checked. The orchestrator marks the tasks in `docs/14-build-plan.md` with today's date: `[x]` when the task's acceptance line is fully met, `[m]` when it is proved on the mock API only (`docs/17` section 5). Commit locally with the task IDs in the subjects (`P1-T09: buttons and fields`).
15. **Stop after the stage.** Do not start the next one.

The stage report, printed at the end and saved as `docs/reports/frontend-F##.md`:

```text
Stage:            F04
Result:           done | partial | blocked
Tasks:            P1-T09 [x] 2026-12-22
Built:            what now exists, in plain words
Commands:         pnpm test → 212 passed, 0 failed · pnpm lint → clean · pnpm typecheck → clean
Seen in browser:  pages × roles × widths actually opened
Checker findings: must fix 3 (closed 3) · should fix 5 (open 2, listed)
Decisions:        none | the new D- numbers, one line each (only if the architect settled something)
Not verified:     what could not be run or seen, and why
Needs from owner: nothing | exactly what
Look at:          http://localhost:5173/dev/components (after `pnpm dev:mock`)
```

## 6. The stage prompts

### F01 · Workspace and shared basics

**You will see:** the commands `pnpm install`, `pnpm lint`, `pnpm typecheck` and `pnpm test` pass, and a placeholder page with the school's logo and name opens in the browser.

```text
STAGE F01 · Workspace and shared basics
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
An installable workspace where lint, type-check and tests run, holding the shared package every later
stage imports: the error table, money / phone / date helpers, design tokens, the permission table, the
typed API client, the nine default message texts, and an empty web app that builds.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 3)
 1. orchestrator           Read docs/14 sections 1, 2, 3 and 16. State the plan for the stage in ten lines.
 2. devops-release         P0-T01 workspace skeleton, then P0-T02 lint and format
 3. contracts-builder      P0-T04 shared package and error table, then P0-T05 helpers
 4. design-system-builder  P0-T06 design tokens
 5. auth-security-builder  P0-T07 permission table
 6. contracts-builder      P0-T08 typed client; schemas for sign-in and central admin
 7. content-writer         P0-T11 default message texts
 8. web-builder            P0-T10 web skeleton
 9. code-reviewer          Review everything above
10. orchestrator           Marks, stage report, local commit

BUILD, IN DETAIL
P0-T01 (devops-release)
- If this folder is not a git repository, run `git init`. Add no remote. Push nothing.
- pnpm workspace over packages/* and apps/*. Package names are @pulikkal/<folder> (docs/02 section 3).
  Root scripts: dev, test, lint, typecheck. Node 22 in "engines".
- tsconfig.base.json (strict), .editorconfig, and .gitignore for node_modules, dist, .dev.vars, data/ and
  .env* files, with exceptions for .env.mock and .env.development (they hold only a mode flag).
- Settle two open points before the first install and write the answers in your report
  (docs/00-index.md section 7):
    V-15  Read Expo's current guide for pnpm workspaces. If it asks for a hoisted install, add
          node-linker=hoisted to .npmrc now, so nothing has to be reinstalled in stage F15.
    V-20  Confirm that `pnpm --filter web` selects @pulikkal/web. If not, use full names in the scripts.
- Do not create apps/api/wrangler.jsonc in this track (docs/14 section 16, note F01).
P0-T02 (devops-release)
- Lint and format for the whole workspace, with two custom rules:
    (a) fail on DB_BRANCH_ or FILES_ anywhere under apps/api/src except middleware/branch.ts and env.ts;
    (b) fail on dangerouslySetInnerHTML.
- Prove rule (a) with a fixture file (case T-ISO-06 in docs/13).
P0-T04 (contracts-builder)
- packages/shared with zod as its only dependency.
- src/errors.ts: every error code of docs/05 section 2 with its HTTP status and a default English message.
  A unit test proves that no code of the document is missing.
P0-T05 (contracts-builder)
- money.ts: toPaise (from typed rupees, with no floating-point arithmetic) and formatINR with Indian grouping.
- phone.ts: cleanIndianPhone, isValidIndianPhone, formatPhoneDisplay (rule BR-STU-03), ported from
  driving-school-demo/app.js.
- dates.ts: todayIST (UTC plus 330 minutes), addDays, monthOf, formatDate, formatDateForMessage,
  parseLooseDate. No date library.
- Unit tests with the values of cases T-STU-03, T-WA-18 and T-DSH-08.
P0-T06 (design-system-builder)
- packages/shared/src/tokens.ts: every colour, type, space, radius, shadow and layer token of
  docs/07 section 2, and every duration and easing of docs/08 section 2, under the same names.
- A unit test compares each value with the two documents.
P0-T07 (auth-security-builder)
- packages/shared/src/permissions.ts: one table, endpoint ID → roles, for all 104 endpoints of
  docs/05 sections 4 to 17. A unit test finds 104 unique IDs, each with the roles the document gives.
P0-T08 (contracts-builder)
- client.ts: a typed client with one function per endpoint ID (sign-in and central admin now; later
  stages add the rest). It sends X-Branch, X-Client, X-Requested-With and Idempotency-Key when given,
  parses each answer with the shared schema in development builds, and turns an error body into a typed
  ApiError, including CONFIRM_REQUIRED with its list.
- schemas/auth.ts, schemas/admin.ts, and types.ts with types inferred from the schemas (never written
  twice). Schemas are strict: unknown keys are rejected.
P0-T11 (content-writer)
- template-defaults.ts: the nine Malayalam drafts of docs/06 section 6, byte for byte. A unit test
  compares each with its block in the document. Do not reword them in this stage.
P0-T10 (web-builder)
- apps/web: Vite, React 19, TypeScript, Tailwind CSS 4, React Router 7, TanStack Query 5, with
  src/app/router.tsx, src/app/providers.tsx and one placeholder page.
- public/brand/: the four logo files of docs/07 section 1, made once from
  driving-school-demo/assets/logo.jpg with a one-off tool run. Nothing is added to package.json for it.
- A dev proxy for /api in vite.config.ts (configuration only; no API runs in this track).
- The placeholder page shows the logo inside a circle and the name "Pulikkal Motor Driving School".

CHECKS
- pnpm install · pnpm lint · pnpm typecheck · pnpm test · pnpm --filter web build. All succeed. Give the
  test counts.
- Search the repository, outside driving-school-demo and docs, for "Pural". Nothing may be found.
- code-reviewer: names in packages/shared equal docs/05, docs/07 and docs/08 exactly; no dependency
  outside docs/02 section 2; every agent stayed in its folders. Report: docs/reports/frontend-F01-code-reviewer.md.

DO NOT
- Start the mock API, the design system or any screen.
- Add CI (P0-T03) or the API skeleton (P0-T09). Both wait for the backend track.
- Install Expo, Wrangler, or anything for an app that is not built in this stage.

DONE WHEN
Every check passes and no `must fix` is open. In docs/14, P0-T01, 02, 04, 05, 06, 07, 08 and 11 are marked
[x] with today's date (P0-T01 with the note "wrangler.jsonc with P0-T09"). P0-T10 stays open: it is marked
in F02. docs/reports/frontend-F01.md is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Ask the agent to run `pnpm --filter web dev` and open `http://localhost:5173`. You should see the round logo and "Pulikkal Motor Driving School".
- In the report, the test line shows a number passed and 0 failed.

### F02 · Mock API and mock mode

**You will see:** `pnpm dev:mock` opens the web app and the page says the (mock) server answered. No server is running.

```text
STAGE F02 · Mock API and mock mode
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
A stand-in for the API that runs inside the app, so every screen can be built and checked before the
backend exists. After this stage `pnpm dev:mock` opens the web app on sample data with no server.

AGENTS AND TASKS, IN THIS ORDER
1. orchestrator                  Read docs/14 section 3 (P0-T12, P0-T13) and section 16.
2. contracts-builder             P0-T12 mock API core, in packages/mock-api
3. web-builder                   P0-T13 mock mode in the web app
4. devops-release                P0-T13 root scripts dev:mock and e2e:mock
5. qa-tester                     Check the seed against docs/13 section 2, line by line. Run the T-MOCK cases.
6. isolation-and-money-reviewer  Read the handler: session, role, branch, the instructor's shape
7. code-reviewer
8. orchestrator                  Marks, stage report, local commit

READ FIRST
docs/17-frontend-first.md (all of it) · docs/13 sections 2 and 15 · docs/05 sections 1, 2, 4 and 5 ·
docs/12 sections 2 and 3 · .agents/rules/mock-api.md

BUILD, IN DETAIL
P0-T12 (contracts-builder) — follow docs/17 section 2 exactly
- The files listed in section 2: index.ts (with the marker string), handle.ts, install.ts, routes/,
  store.ts, seed.ts, controls.ts.
- handle(): the seven steps of section 2.2, in that order.
- installMockApi(): answers every fetch whose path starts with /api/ and passes everything else to the
  real fetch.
- Route entries (section 2.1) for EP-AUTH-01 to EP-AUTH-06, the local test sign-in route, EP-ADM-01 to
  EP-ADM-06 and EP-ADM-08. The test sign-in route answers as docs/05 section 4 says, for web and for android.
- The three data sets of section 2.5. In this stage they hold what today's schemas can type: the two
  branches and the users of docs/13 section 2. Later stages add the rest when their schemas arrive.
- The controls of section 2.4: data, speed, offline, fail next, reset.
- Tests (docs/13 section 15): T-MOCK-01 for every route that exists; T-MOCK-02 with a "not yet" list of
  the endpoints whose module comes in a later stage; the parts of T-MOCK-04 that today's routes allow
  (no session → 401; a Branch Staff user on a central admin route → 403).
P0-T13 (web-builder)
- apps/web/.env.mock with VITE_API_MODE=mock. Script dev:mock = vite --mode mock.
- src/main.tsx: before the first render, when the mode is mock, load @pulikkal/mock-api with a dynamic
  import() and call installMockApi({ remember }), using the session storage key pm.mock.user.
- The /dev route group in router.tsx: lazy, registered only in development or in mock mode. Its pages
  are added by later stages.
- The placeholder page calls EP-AUTH-06 through the typed client and shows the answer, or the failure.
P0-T13 (devops-release)
- Root scripts dev:mock and e2e:mock. The second is first used in stage F14.

CHECKS
- pnpm --filter mock-api test. Give the counts.
- Run pnpm dev:mock and open http://localhost:5173. The page shows the health answer. In the browser
  console run __mock.set({ offline: true }) and reload: the page shows the failure. Set it back.
- T-MOCK-03: run pnpm --filter web build, then search apps/web/dist for __PULIKKAL_MOCK_API__ and for
  /api/test/session. Neither may be found. If the marker is found, apply the fallback of V-16
  (docs/00-index.md section 7) and say so in the report.
- qa-tester: every user and every figure of docs/13 section 2 that this stage can hold is in seed.ts,
  unchanged. Report: docs/reports/frontend-F02-qa-tester.md.
- isolation-and-money-reviewer: a request with no session and a request with the wrong role are refused
  as docs/17 section 2.2 says; nothing in handle() takes a branch from a body or a query; the branch
  step and the instructor's shape are in place for the routes that later stages add.

DO NOT
- Add a mocking library, or any dependency besides @pulikkal/shared and zod.
- Put a business rule in the mock (docs/17 section 2.3). Errors come from "fail next".
- Import the mock package anywhere in apps/web except main.tsx.

DONE WHEN
Every check passes and no `must fix` is open. P0-T12 and P0-T13 are marked [x], P0-T10 is marked [m].
docs/reports/frontend-F02.md is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Run `pnpm dev:mock` and open `http://localhost:5173`. The page says the server answered, although no server is running.

### F03 · Design-system set-up and motion primitives

**You will see:** the brand fonts and the three colours in use, and a gallery at `/dev/motion` where each animation can be replayed, with a switch that turns movement off.

```text
STAGE F03 · Design-system set-up and motion primitives
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
The styling base (tokens as CSS, fonts, shadcn) and the small set of animation primitives every screen
will name instead of writing animation code. The feel is "polished but quick".

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 4)
1. orchestrator
2. design-system-builder  P1-T20 design-system set-up (first, because React Bits installs through components.json)
3. motion-builder         P1-T11 motion primitives and the motion gallery
4. web-builder            Register the route /dev/motion (docs/17 section 3)
5. responsive-checker     The gallery at 360, 768 and 1280 px; reduced motion both ways
6. code-reviewer
7. orchestrator

READ FIRST
docs/07 sections 1 and 2 · docs/08 sections 1 to 7 and 9 · docs/17 section 3 ·
docs/00-index.md section 7 (V-10) · briefs of design-system-builder and motion-builder

BUILD, IN DETAIL
P1-T20 (design-system-builder)
- shadcn set up for Vite and Tailwind 4: apps/web/components.json, with the React Bits registry entry of
  docs/08 section 6.2 step 1.
- src/styles/tokens.css as docs/07 section 2.4: the @theme block with only the token colours, fonts,
  radii and shadows; durations, layers and shell sizes as plain custom properties. Values of durations
  and easings come from docs/08 section 2.
- src/styles/globals.css: page background, text colour, base font, the `tabular` utility, the focus
  ring, and the two reduced-motion switches of docs/08 section 3 for CSS animations.
- Fonts self-hosted (docs/07 section 2.2): Inter, Barlow Condensed, Noto Sans Malayalam. Preload as
  docs/08 section 5 says. The Malayalam font loads only where Malayalam is shown.
- Check each point marked "(check)" in docs/07 against the installed versions (V-10). Where a name
  differs, use the nearest equivalent and list it in the report.
P1-T11 (motion-builder) — files as docs/08 section 7
- MotionProvider.tsx: MotionConfig with reducedMotion "user"; the "Reduce animations" setting under the
  local-storage key of docs/09 section 2; the useReduceMotion() hook; the data-reduce-motion attribute.
- transitions.ts: the ready-made transition objects built from the tokens.
- PageTransition (M-page), Stagger (M-list-stagger), RowHighlight (M-row-highlight),
  SuccessCheck (M-success-check).
- The React Bits components CountUp, SpotlightCard and ShinyText, each brought in by the nine steps of
  docs/08 section 6.2: TypeScript + Tailwind variant, lucide instead of Hugeicons, brand tokens instead
  of the default purple, a reduced-motion path, a top-of-file note of the source and changes.
- LaneBackground.tsx with lane-background.css: the CSS of docs/08 section 4.6 as written (no JavaScript
  loop; paused when the tab is hidden; one flat lane on phones).
- LoginIntro.tsx: M-login-intro with the timings of docs/08 section 4.5.
- gallery.page.tsx: every pattern above with a "Replay" button and a reduced-motion switch.
  Patterns that live inside components (ring, gauge, dialog, sheet, drawer, toast, tabs, QR) are added
  to the galleries in F04 and F05.
React Bits Pro is a look-and-behaviour reference only (docs/08 section 6.1 and the table in 6.3). Look at
the public previews it names; copy no Pro code.

CHECKS
- docs/08 section 9, items 1, 3 and 4: each pattern with the system reduced-motion setting on, and again
  with the in-app switch on; the first-load size read from the Vite build report; a search of apps/web
  for gsap, three, ogl, matter-js and framer-motion returns nothing.
- T-UI-12 for every primitive.
- A page styled only with token utilities builds and shows the three fonts.
- responsive-checker: /dev/motion at 360, 768 and 1280 px; nothing scrolls sideways; with "Reduce
  animations" on, only fades remain. Report: docs/reports/frontend-F03-responsive-checker.md.

DO NOT
- Add an animation library other than `motion`. No GSAP, three.js, WebGL or cursor effect.
- Adopt a React Bits component that is not one of the four marked "Adopted" in docs/08 section 6.4.
  (Counter, the fourth, comes in F06.)
- Animate anything but transform and opacity, apart from the exceptions listed in docs/08 section 1.

DONE WHEN
Every check passes, no `must fix` is open, P1-T20 and P1-T11 are marked [x], the report is written and
the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- `pnpm dev:mock`, then open `http://localhost:5173/dev/motion`. Press "Replay" on a few animations. They are short: nothing lasts longer than about half a second.
- Open the login background sample: dashed lane markings drift slowly on black.
- Switch "Reduce animations" on. Things now appear without sliding.

### F04 · Design system, part 1: buttons, fields, badges, cards

**You will see:** every button, field, badge and card of the product on one page, `/dev/components`, in red, black and white.

```text
STAGE F04 · Design system, part 1
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
The first half of the component library of docs/07, built once so that no screen ever defines its own
button, field, badge or card.

AGENTS AND TASKS, IN THIS ORDER
1. orchestrator
2. design-system-builder  P1-T09 (row in docs/14 section 4)
3. web-builder            Register the route /dev/components (docs/17 section 3)
4. architect              Only if the contrast check (V-14) fails for a colour pair: change the token in
                          docs/07 with the doc-change skill, then the builder follows
5. responsive-checker     The gallery at 360, 768 and 1280 px, by keyboard, with an automated accessibility scan
6. code-reviewer
7. orchestrator

READ FIRST
docs/07 sections 1 to 3, 5.1 to 5.3, 6, 8, 9, 10, 11 and 12 · docs/08 section 4.1 (M-press,
M-success-check, M-count-up, M-skeleton) · brief of design-system-builder

BUILD, IN DETAIL (every item is in apps/web/src/components/ui/, one file per component)
CMP-Button (docs/07 section 5.1)
- Six variants: primary, dark, secondary, ghost, danger-outline, whatsapp.
- Three sizes: sm, md, lg. On phones everything is lg.
- Every state: default, hover, pressed (with M-press), focus-visible, disabled, loading, success.
- Loading keeps the button's width, shows the spinner, ignores further clicks and disables the other
  buttons of the same form or dialog footer.
- Success shows the check for the time docs/07 gives (M-success-check, from components/motion).
- The seven rules under the tables of section 5.1: one primary per view, footer order, "Go back" in
  confirm dialogs, 44 px touch target on phones, verb-first labels, submit disabled only while submitting.
CMP-IconButton (section 5.6): three sizes, three variants, always with aria-label and title.
Fields and controls (section 5.2), each with default, focus, error, disabled and read-only looks:
- CMP-Input (leading icon or prefix, clear button)
- CMP-Select (native, and the `search` variant)
- CMP-DateField (date, and the `month` and `time` variants; native pickers)
- CMP-MoneyField (the ₹ prefix, Indian grouping on blur, gives integer paise through toPaise,
  the "Full balance" chip and helper line)
- CMP-PhoneField (+91 prefix, cleaned on blur)
- CMP-Textarea (grows, counter, the `ml` variant for Malayalam)
- CMP-Checkbox, CMP-Switch, CMP-SegmentedControl (black when on; the segment slides with M-tab-underline)
Field text is 16 px on phones so the browser does not zoom on focus.
Display components (section 5.3):
- CMP-Badge with its seven tones and its `chip` variant; the value-to-tone table of section 8 as one shared map
- CMP-LPlate (three sizes; the `licence` variant)
- CMP-Card (default, compact, dark, interactive)
- CMP-StatCard (number counts up once with CountUp; spotlight on desktop hover only, with SpotlightCard)
- CMP-Avatar (three sizes, initials)
- CMP-Skeleton (the shapes listed; shown only after the delay docs/07 gives)
- CMP-EmptyState
The gallery page components/ui/gallery.page.tsx shows every component in every variant, size and state,
including disabled, loading, error and long-text cases.

CHECKS
- Component tests (Testing Library) for each Button variant, size and state, and for field errors:
  keyboard use, disabled, loading ignores a second click, error text tied to its field.
- T-UI-03, 09, 10, 11 and 16 hold for every component (docs/13 section 8).
- V-14: re-run the contrast pairs of docs/07 section 2.1 with a contrast tool. Any text pair below 4.5:1
  goes to the architect.
- A search of components/ui for raw hex colours and literal durations returns nothing. Colours come
  from tokens; sizes and paddings are the ones docs/07 section 5 gives.
- responsive-checker: /dev/components at 360, 768 and 1280 px; every control reachable by Tab with a
  visible focus ring; the axe scan reports no serious or critical issue; long labels wrap or shorten
  without breaking a row. Report: docs/reports/frontend-F04-responsive-checker.md.

DO NOT
- Build dialogs, tables, tabs, the ring or the gauge (F05), or any screen.
- Let a component fetch data or define its own duration.
- Add an icon set other than lucide.

DONE WHEN
Every check passes, no `must fix` is open, P1-T09 is marked [x], the report is written and the work is
committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Open `http://localhost:5173/dev/components`. There are six kinds of button; the red one is the main action.
- Press a "loading" sample: the button keeps its width and shows a spinner. Press a "success" sample: a tick appears briefly.
- Type `5000` into a money field and click elsewhere: it shows `5,000` after the ₹ sign.
- Make the browser window narrow (phone width): buttons and fields become taller.

### F05 · Design system, part 2: dialogs, tables, tabs, ring, gauge

**You will see:** dialogs that turn into bottom sheets on a phone, tables that turn into cards, the class ring, the speedometer gauge, toasts and the WhatsApp message preview, all on `/dev/components`.

```text
STAGE F05 · Design system, part 2
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
The second half of the component library: overlays, data components and the four signature elements.
Components are responsive by themselves, so no screen re-implements a phone layout.

AGENTS AND TASKS, IN THIS ORDER
1. orchestrator
2. design-system-builder  P1-T10 (row in docs/14 section 4)
3. responsive-checker     The gallery at 360, 768, 1280 and 1920 px, by keyboard
4. code-reviewer
5. orchestrator

READ FIRST
docs/07 sections 3, 4, 5.3 to 5.5, 6, 7, 9 and 11 · docs/08 section 4.1 (M-dialog, M-sheet, M-drawer,
M-toast, M-tab-underline, M-ring-draw, M-gauge-sweep, M-qr-pulse) and section 7 (last paragraph) ·
docs/09 the Print lines of SCR-RECEIPT and SCR-REPORTS

BUILD, IN DETAIL (apps/web/src/components/ui/; animations take their numbers from motion/transitions.ts)
Overlays and feedback (docs/07 section 5.5)
- CMP-Dialog: three widths; below 768 px it is a bottom sheet with a sticky footer and stacked buttons.
  Focus is trapped and returns to the opener. Esc and the backdrop close it, after "Discard changes?"
  when the form was edited. On phones the Back button closes it. Motion M-dialog, M-sheet.
- CMP-ConfirmDialog: a question as title, the consequence, an optional reason field, "Go back" and the
  action by its verb. It also shows soft-rule confirmations.
- CMP-Drawer (M-drawer) and CMP-Toast (M-toast; positions, timings and the limit of three at once).
Data components (section 5.4)
- CMP-DataTable: sticky header, row actions with an overflow menu, an optional selection column with a
  bar fixed at the bottom of the screen. Each column declares its `card` role; below 768 px the table
  renders cards (section 7). The `scroll` variant, for report tables, keeps its columns on phones.
- CMP-FilterBar (search plus filters; on phones a "Filters (n)" button opening a sheet),
  CMP-LoadMore, CMP-Tabs (sliding underline; scrolls inside itself on phones),
  CMP-Stepper (one-line form on phones; the read-only `status` variant), CMP-Dropzone (on phones two
  buttons, take photo and choose file; one button for a file that is not a picture).
Display components (section 5.3)
- CMP-ProgressRing: sm, md, lg; lg draws one segment per class up to the limit docs/07 gives; green at
  100%; the spinner variant. Motion M-ring-draw.
- CMP-ProgressBar, CMP-Gauge (sm and md; on a dark card; the `usage` variant; M-gauge-sweep),
  CMP-Timeline (lane-stripe spine), CMP-LaneDivider (horizontal and vertical).
- CMP-WaPreview: the phone-style frame with a Malayalam bubble and the three actions under it.
- CMP-QrCode: the QR as SVG with its countdown ring; states waiting, showing, refreshed (M-qr-pulse),
  timed out, connected; the `code` variant. The qrcode package loads only with this component.
- src/styles/print.css: the A5 receipt and A4 landscape report rules; the shell is hidden in print.
Add every component to the gallery in every state, with realistic content: a table of twelve sample
students, a Malayalam message in the preview, a ring at 0, 12 and 25 of 25, a gauge at 0, 60 and 100%.

CHECKS
- Component tests: a table is cards below 768 px; a dialog is a sheet below 768 px, keeps focus inside
  and returns it (T-UI-05, 06, 09).
- The ring, gauge and progress bar have the ARIA roles and values docs/07 names.
- With "Reduce animations" on, ring, gauge and numbers jump to their final state.
- responsive-checker: at 360 px with the window 420 px high (keyboard open) a sheet's focused field and
  its submit button stay visible; a long form scrolls inside the sheet; tabs scroll inside their own
  bar; the gauge and ring keep their shape at every width; a 40-character name and ₹10,00,000 fit in a
  card; Malayalam text wraps in the preview. Report: docs/reports/frontend-F05-responsive-checker.md.

DO NOT
- Build the sidebar, top bar, bottom navigation, branch switcher, command menu or alerts drawer: they
  belong to web-builder (F07, F08, F12).
- Add a drag gesture to the bottom sheet, or a date-picker library (dates are native fields).
- Write a dialog, select, tabs or toast from scratch: restyle the shadcn primitives.

DONE WHEN
Every check passes, no `must fix` is open, P1-T10 is marked [x], the report is written and the work is
committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- On `/dev/components`, open a dialog on a wide window: it appears in the middle. Make the window narrow and open it again: it slides up from the bottom.
- The sample student table becomes a list of cards on a narrow window.
- The ring shows "12 / 25" with twelve red segments. The gauge has a needle.
- The WhatsApp preview shows a green bubble with Malayalam text.

### F06 · Signature moments and dashboard motion

**You will see:** the three moments that give the product its character, in the motion gallery: the +1 class tick, the payment saved sequence, and "course completed".

```text
STAGE F06 · Signature moments and dashboard motion
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
The animated moments tied to real actions, built as primitives that screens will trigger in F09 and F12.

AGENTS AND TASKS, IN THIS ORDER
1. orchestrator
2. motion-builder      P3-T08 signature moments (row in docs/14 section 6), then P6-T14 dashboard motion (section 9)
3. responsive-checker  The motion gallery at 360 and 1280 px; reduced motion; a slowed-down recording
4. code-reviewer
5. orchestrator

READ FIRST
docs/08 sections 3, 4.1 to 4.4, 5, 6.2, 6.4 and 9 · docs/07 section 5.3 (ring, gauge, stat card)

BUILD, IN DETAIL (apps/web/src/components/motion/)
P3-T08
- M-class-tick (docs/08 section 4.2): on success the next ring segment draws in red, the centre number
  rolls to the new value, the lines under the ring cross-fade. The −1 form un-draws the last segment.
  For a ring without segments the arc grows one step. On failure nothing moves.
  The rolling number is the React Bits Counter, brought in by the steps of section 6.2.
- M-payment-saved (section 4.3): the form fades out, the receipt card rises in its place, the receipt
  number stamps in, "Paid" and "Balance" count from old to new, the fee bar grows, the message line
  fades in. A refund shows a toast instead.
- M-course-complete (section 4.4): the green ring fades in over the red, one pulse, the "COMPLETED"
  stamp lands, then the toast. It plays once.
- Each takes its trigger as a prop or a function call. None of them calls the API.
P6-T14
- Gauge sweep and count-up run on first load and when the user changes the month, never on a
  background refetch. Chart entrance is off below 768 px (check the Recharts setting named in
  docs/08 section 5).
Add all three moments to /dev/motion with "Replay", a "fail" option for the class tick, and the
reduced-motion switch.

CHECKS
- T-UI-12 for each moment: with reduced motion, values swap at once and the final state is shown.
- docs/08 section 9 item 2: record each moment at 4× CPU slowdown in the browser's performance tools.
  Each finishes inside the times of its table and drops no frames. Give the measured times.
- The +1 button works again as soon as the answer arrives; the success tick does not block the next tap.
- No confetti, sparks or sound anywhere.
- The first-load size from the Vite build report is still inside the budget of docs/08 section 5.
- responsive-checker report: docs/reports/frontend-F06-responsive-checker.md.

DO NOT
- Change the count on screen before the "server" answers.
- Replay an entrance animation on refetch.

DONE WHEN
Every check passes, no `must fix` is open, P3-T08 and P6-T14 are marked [x], the report is written and
the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- On `/dev/motion`, replay "+1 class": one more red segment appears on the ring and the number rolls from 12 to 13.
- Replay "Payment saved": the form is replaced by a receipt card and the balance counts down.
- Replay "Course completed": the ring turns green and a COMPLETED stamp lands on it.

### F07 · Login, app frame and navigation

**You will see:** the real login page with the moving lane background, and after signing in as a sample user, the black frame with the right menu for an owner, a staff member and an instructor.

```text
STAGE F07 · Login, app frame and navigation
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
Sign-in (local sign-in in this track), the session, the route guards, and the frame around every
screen: sidebar, top bar, bottom navigation, branch switcher, profile menu, offline strip, error views.
From this stage on, everything is seen as three roles.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 4)
1. orchestrator
2. web-builder                   P1-T05, the page half only: SCR-LOGIN
3. web-builder                   P1-T16 app shell, guards, SCR-NOT-FOUND, SCR-ERROR
4. web-builder                   P1-T19 developer pages: /dev/mock, the "Mock data" badge, the menu item
5. responsive-checker            SCR-LOGIN and SCR-SHELL, each role, each width
6. isolation-and-money-reviewer  Branch header, cache on switch, guards, what an instructor can reach
7. code-reviewer
8. orchestrator

READ FIRST
docs/09 sections 1 to 4, and in section 5: SCR-LOGIN, SCR-SHELL, SCR-NOT-FOUND, SCR-ERROR ·
docs/07 sections 3, 5.6 and 9 · docs/08 sections 4.5 and 4.6 · docs/17 sections 2.4 and 3 ·
docs/02 sections 4.2 and 6.2 · docs/12 section 2 · docs/13 section 8 (rows SCR-LOGIN, SCR-SHELL,
SCR-NOT-FOUND, SCR-ERROR)

BUILD, IN DETAIL
Foundations (apps/web/src/lib and src/app)
- lib/api.ts: the one client instance, with the headers of docs/09 section 2. Every call under
  /b/:slug sends X-Branch from the URL slug. Never from anywhere else.
- lib/query-keys.ts as docs/09 section 2.1; lib/idempotency.ts as the Idempotency row of section 2.
- Error handling for every code in docs/09 section 2.3, in one place.
- app/guards.tsx: RequireSession, BranchGate, RequireRole, applied in that order, with the redirect of
  each row of the route table in section 3.
SCR-LOGIN (P1-T05, page half) — routes /admin/login, /b/:slug/login, /desktop-login
- Desktop: two panels, black with the lane background and logo on the left, the white sign-in card on
  the right. Phone: one column with the black band on top.
- The three variants and the variant inside the .exe, exactly as the screen's "Variant rules".
- The branch variant reads the branch name with EP-AUTH-05; an unknown slug shows SCR-NOT-FOUND.
- The local sign-in panel of docs/17 section 3: a select of the sample users, a field for another email,
  and "Sign in", calling the test sign-in route. In mock mode Google's script is not loaded and its
  button is not drawn.
- The error area shows the text of the screen's table for each code. See each one with "fail next".
- The desktop variant's hand-off panel with its countdown (seen with the mock's answer).
- Motion: M-login-intro once per load, M-lane-bg on the black panel.
SCR-SHELL (P1-T16)
- CMP-Sidebar: the items of docs/09 section 4.1 for each role and area; the active item; a drawer below
  1024 px that closes on navigation.
- CMP-TopBar: the parts of section 4.3 that this stage can serve. From 768 px: the menu button (768 to
  1023 px), CMP-BranchSwitcher (Super Admin only; clears the query cache before navigating) and the
  profile avatar. On phones: the logo and the branch short name (for a Super Admin the branch switcher
  in its place).
- The profile menu, opened from the avatar and from the user block at the foot of the sidebar:
  "Reduce animations" and "Sign out" (EP-AUTH-03, clear the cache).
- CMP-BottomNav below 768 px with the items of section 4.2; "More" opens the sidebar drawer.
- The session is read with EP-AUTH-04 at start; while it loads, the app-start view of docs/07 section 9
  (the logo with the spinner ring on black).
- M-page on every route change.
- Until SCR-DASH and SCR-ADMIN-OVERVIEW exist, /b/:slug and /admin show a one-card placeholder with
  the user's name, role and branch (docs/14 section 16, note F07). Other menu items lead to
  SCR-NOT-FOUND until their stage.
SCR-NOT-FOUND and SCR-ERROR: the three views of SCR-ERROR (error boundary, daily limit, offline strip
with the connection check on EP-AUTH-06 and "Back online").
Developer pages (P1-T19)
- /dev/mock: the controls of docs/17 section 2.4, the signed-in user, links to the two galleries.
- The "Mock data" badge beside the logo in the top bar and on the login card.
- "Developer pages" in the profile menu. All three exist only in development and mock mode.

LEFT FOR A LATER STAGE
- The search box and CMP-CommandMenu (F08). The alerts bell and CMP-AlertsDrawer (F12).
- The real Google button (backend track).

CHECKS
- Component tests: each role sees only its own navigation items; each guard redirects as the route table
  says; a 401 answer sends the user to the right login page with ?next=.
- Sign in as owner@test, staff.a@test, instructor.a@test and staff.b@test in turn. For each, list the
  menu items shown and the page reached after sign-in.
- As staff.a@test type the address /b/branch2: the app goes back to /b/pulikkal.
- As owner@test switch branch: the cache is cleared and the URL slug changes.
- /dev/mock: Offline on → the red strip appears and saving buttons are disabled; off → "Back online".
  Fail next with SERVICE_LIMIT → the full-page limit message.
- T-MOCK-03 again: a production build holds no developer page, no badge and no local sign-in panel.
- responsive-checker: the two screens × three roles × 360, 768, 1280, 1920 px, plus 1024 × 700; T-UI-01,
  02, 07, 09; the "look for" lines of SCR-LOGIN and SCR-SHELL in docs/13 section 8.
  Report: docs/reports/frontend-F07-responsive-checker.md.
- isolation-and-money-reviewer: X-Branch comes only from the URL slug; no request body or query carries
  a branch; the cache is cleared on branch switch and on sign-out; an instructor's menu holds no money,
  WhatsApp, report or settings item. Report: docs/reports/frontend-F07-isolation-and-money-reviewer.md.

DO NOT
- Hide a menu item with CSS only: a role's routes are also guarded.
- Keep any session token in local storage. In mock mode only the sample user's email is remembered,
  by the mock itself.
- Build a dark theme, or a page for a route that belongs to a later stage.

DONE WHEN
Every check passes and no `must fix` is open. P1-T16 and P1-T19 are marked [m]; P1-T05 is marked
"[m] date (page only)". The report is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Open `http://localhost:5173/b/pulikkal/login`. The logo turns into place, the title appears word by word, and dashed lanes move slowly on the black side.
- Choose "Priya (staff, Pulikkal)" in the local sign-in list and sign in. You see the black sidebar with Students, Payments and the rest.
- Sign out, then sign in as "Arun (instructor)". The menu now has only Home and My students.
- Sign in at `/admin/login` as the owner. A branch switcher appears in the top bar.
- Make the window narrow: the sidebar disappears and a bottom bar with four or five buttons appears.

### F08 · Students, import and branch settings

**You will see:** the students list with filters, the add and edit form, a student's profile, the four-step bulk import, and the branch settings page.

```text
STAGE F08 · Students, import and branch settings
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
Staff can find, add, edit, archive and bulk-import students, attach documents and change branch
settings, all on the mock API. This is the first full module, so it also sets the pattern every later
screen follows: hooks in the module's api.ts, filters in the URL, three list states, texts from docs/09.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 5)
 1. orchestrator
 2. contracts-builder   P2-T01 schemas and client functions, plus the mock routes and sample rows for them
 3. contracts-builder   P2-T06, its half: packages/shared/src/csv.ts
 4. web-builder         P2-T06, its half: the file reader for .csv and .xlsx
 5. web-builder         P2-T09 SCR-STUDENTS and the search box (CMP-CommandMenu)
 6. web-builder         P2-T10 SCR-STUDENT-FORM
 7. web-builder         P2-T11 SCR-STUDENT-PROFILE: Overview, Documents, History
 8. web-builder         P2-T12 SCR-BULK-IMPORT
 9. web-builder         P2-T13 SCR-SETTINGS
10. responsive-checker  The five screens, as owner and as staff
11. code-reviewer
12. orchestrator

READ FIRST
docs/09 sections 1 and 2 again, then SCR-STUDENTS, SCR-STUDENT-FORM, SCR-BULK-IMPORT,
SCR-STUDENT-PROFILE, SCR-SETTINGS · docs/05 section 3 and the sections each task row names ·
docs/04 sections 1 and 8 · docs/07 sections 5.4, 6, 7 and 8 · docs/12 section 8 (files) ·
docs/13 section 8 (the rows of these screens) · .agents/skills/add-screen/SKILL.md

BUILD, IN DETAIL
P2-T01 (contracts-builder)
- Strict schemas and one client function per endpoint for: settings and search (docs/05 section 7),
  students (section 8), staff records EP-STF-01 to 04 (section 14), files (section 17).
- Mock routes for each of them (docs/17 section 2), and the branch rows of docs/13 section 2 in the data
  sets: the twelve students of each branch with their fees, paid amounts, class counts, stages and flags;
  the staff rows; the settings as docs/03 section 4 seeds them.
- An Instructor asking for students gets StudentLite rows of their own students, with no money field.
- T-MOCK-01 and T-MOCK-02 pass for the new routes. The student cases of T-MOCK-04 now run; its payment
  case is added in F09.
P2-T06
- csv.ts: parseCSVText, autoMapHeaders with the synonym order of rule BR-IMP-02, toCSV with a
  byte-order mark. Unit tests: case T-IMP-01, quotes, commas, empty lines.
- The file reader in apps/web turns a chosen .csv or .xlsx into rows. The .xlsx reader
  (read-excel-file) is loaded lazily. This settles V-4: read a real .xlsx saved from Excel in the built
  app and report the result; if it fails, apply the fallback in docs/00-index.md section 7.
SCR-STUDENTS (P2-T09) · /b/:slug/students · owner, staff
- Header with the number loaded, "Import" and "Add student".
- CMP-FilterBar: search; the All / Licence Only / Learning control; the selects and date fields the
  screen lists (payment, stage, instructor, learner's test, Road Safety, test date range, WhatsApp,
  status, sort). Every value lives in the URL query. "Clear filters" when any is set.
- CMP-DataTable with the columns the screen lists: student with avatar, code and CMP-LPlate or the
  Licence Only badge; WhatsApp with its two warning icons; class and stage; progress; test date; fee with
  the balance in red; payment status badge; "View".
- Below 768 px: cards; search and the category control stay visible; other filters behind "Filters (n)".
- Checkbox column, "Select all loaded", and the selection bar with "{n} selected" and "Clear"
  (at most 200 ticked).
- First page of 50, then CMP-LoadMore.
- The three states with the screen's texts: loading (skeleton rows), empty with no filter, empty
  with filters.
- CMP-CommandMenu in the shell: opens from the top bar's search box and by keyboard; searches students
  with EP-DASH-04; opens the profile; the shortcut "Add student".
SCR-STUDENT-FORM (P2-T10) · dialog, ?new=1 and ?edit=<id>
- Adding starts with two large choice cards, "Licence Only" and "Learning", then the two-column form.
- Licence classes come from the settings; for Learning, a class whose Learning fee is 0 is left out.
- Total fee pre-fills from class and category and refills on a class change until the user types in it.
- "First payment (optional)" with amount, method, reference and "Balance after this payment".
- Editing: no choice cards, no first payment; "Change category"; a required reason when the fee or the
  total classes change.
- DUPLICATE_PHONE opens the confirm dialog listing the students who share the number.
- After saving: the toast, the message line for each `message` value, then the profile opens.
- Every text of the screen's "Validation messages" table.
SCR-STUDENT-PROFILE (P2-T11) · /b/:slug/students/:id?tab=
- Header card: avatar, name, code, badges, WhatsApp link, enrolment date, instructor; the red banner for
  a number not on WhatsApp; the grey banner for an archived student.
- Actions now: "Edit", and in "More": the "Do not message" switch, "Archive" (with a reason) or "Restore".
- Tabs, kept in ?tab=. Overview: the details list, and the cards Fee, Classes (ring), Licence progress
  (the seven stages as a read-only CMP-Stepper, with "Change stage"), Group, Road Safety Class.
  Documents: "Add document" (type and file; pictures reduced as docs/12 section 8 says; upload, then
  attach), "View", "Delete". History: a timeline whose rows open to show the changed fields.
- Unknown ID → SCR-NOT-FOUND. An archived student: the actions the screen lists are disabled.
SCR-BULK-IMPORT (P2-T12) · /b/:slug/students/import
- CMP-Stepper with four steps: File, Columns, Check, Import.
- File: category, the "existing students (opening figures)" switch with its explanation, one .csv or
  .xlsx of at most 2,000 rows, "Download template".
- Columns: each field against a select of the file's headers, pre-matched by the synonym table, with
  the first three values; "Next" needs Name and WhatsApp mapped.
- Check: rows sent in calls of 200 with a progress bar; four counts; chips to show one status; the
  table; "Also import duplicates"; "Send the welcome message to these students".
- Import: an import_uid made on entering the step; chunks of 50, one after another, with progress;
  a failed chunk is repeated as the screen says, then "Resume"; the summary with "Download skipped rows".
- Leaving during the import asks first.
SCR-SETTINGS (P2-T13) · /b/:slug/settings
- Three cards, each with its own "Save": branch details; classes for new Learning students; licence
  classes and default fees (the code is fixed once saved; rows are switched off, never deleted).
- Leaving with an unsaved card asks "Discard changes?".

LEFT FOR A LATER STAGE
- SCR-STUDENTS: the Group filter and the selection-bar actions "Mark learner's test passed", "Set
  test date", "Add to group", "Remind" (F11); the rupee button on a row (F09).
- SCR-STUDENT-PROFILE: the tabs Payments and Classes, "Record payment", "Refund", "Open classes" (F09);
  the Messages tab (F10); "Mark learner's test passed", "Set test date", "Add to group", "Remind" (F11).
- SCR-BULK-IMPORT: the time-estimate line under the welcome tick (F10).
- Command menu shortcuts "Record payment" (F09) and "Add expense" (F12).

CHECKS
- Component tests: the filters and the three list states of SCR-STUDENTS; the duplicate-phone confirm
  flow; the reason fields of the edit form; the import's mapping step.
- For each screen, on the mock: every row of its Actions table carried out; every failure text of its
  table seen with "fail next"; loading (Speed slow), empty (Data empty), error (Fail next on load) and
  offline seen (docs/17 section 5).
- Walk by hand: add a Learning student with a first payment and open the profile (flow T-E2E-02 without
  its Messages check); import a file of 10 rows with 1 invalid and 1 duplicate, expecting 8, 1, 1
  (flow T-E2E-06); change the class defaults as staff, then add a student and see the new count.
- A student name holding <script> or HTML shows as plain text everywhere (T-SEC-01).
- As instructor.a@test, /b/pulikkal/students does not open.
- responsive-checker: the five screens as owner and as staff at 360, 768, 1280 and 1920 px and
  1024 × 700, with the "look for" lines of docs/13 section 8: filters never overflow; the selection bar
  does not cover the last row; the code stays visible beside a 40-character name; the form is one
  column on a phone with Save reachable at 360 × 420; column mapping usable at 360 px; profile tabs
  scroll inside their own bar; the fee table of the settings becomes cards.
  Report: docs/reports/frontend-F08-responsive-checker.md.

DO NOT
- Work out a balance, a payment status or a class status in a component: they come from the API answer
  or from packages/shared.
- Type an endpoint path in a page: pages call hooks, hooks call the typed client.
- Keep filter values in component state only.
- Send a branch in a request body.

DONE WHEN
Every check passes and no `must fix` is open. P2-T01 and P2-T06 are marked [x]; P2-T09 to P2-T13 are
marked [m]. The report is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Sign in as staff and open Students. Twelve sample students appear. Learning students carry a small red "L" plate.
- Type part of a name in the search box, then choose "Learning": the address bar changes, and reloading the page keeps the same list.
- Press "Add student", choose "Learning", fill the form with a first payment and save. The new student's profile opens.
- Open Import and try a small spreadsheet of your own students: the preview shows which rows are valid.
- Make the window phone-narrow: the table becomes cards and the form slides up from the bottom.

### F09 · Classes and fees

**You will see:** the instructor's screen with the big +1 button and the ring moving, the payment form with its receipt, the payments list, the printable receipt, the dues list, and the first version of the dashboard.

```text
STAGE F09 · Classes and fees
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
Instructors count classes with one tap; staff take payments, cancel, refund and print receipts; the
branch home shows fee income and who has a test soon. Money and class actions are the heart of the
product: every one of them must show clearly what it did.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 6)
 1. orchestrator
 2. contracts-builder             P3-T01 schemas, client functions, mock routes and sample rows
 3. web-builder                   P3-T09 SCR-DASH-INSTRUCTOR and SCR-MY-STUDENTS
 4. web-builder                   P3-T10 the Classes tab of the profile
 5. web-builder                   P3-T11 SCR-PAYMENT-FORM, with the refund and cancel dialogs
 6. web-builder                   P3-T12 SCR-PAYMENTS and the Payments tab of the profile
 7. web-builder                   P3-T13 SCR-RECEIPT
 8. web-builder                   P3-T14 SCR-DUES, without the remind actions
 9. web-builder                   P3-T15 SCR-DASH, first version
10. responsive-checker            The seven screens, each role that may open them
11. isolation-and-money-reviewer  An instructor never sees or receives money
12. code-reviewer
13. orchestrator

READ FIRST
docs/09 SCR-DASH, SCR-DASH-INSTRUCTOR, SCR-MY-STUDENTS, SCR-STUDENT-PROFILE (Payments and Classes),
SCR-PAYMENTS, SCR-PAYMENT-FORM, SCR-RECEIPT, SCR-DUES · docs/05 sections 3, 7, 9 and 10 ·
docs/04 sections 2 and 3 · docs/08 sections 4.2 to 4.4 · docs/12 section 3 · docs/13 section 8

BUILD, IN DETAIL
P3-T01 (contracts-builder)
- Schemas and client functions for classes (docs/05 section 9), payments, refunds, cancelling, the
  receipt and dues (section 10) and the two dashboards (section 7).
- Mock routes and rows: the payments, the refund and the class history that give each sample student
  the totals of docs/13 section 2. A payment or a class changes the student's totals by adding up
  (docs/17 section 2.3). Receipt numbers follow the format of docs/03 section 5.
- T-MOCK-04 now runs in full.
SCR-MY-STUDENTS and SCR-DASH-INSTRUCTOR (P3-T09) · instructor only
- Cards: the ring with "12 / 25", name, code, licence class, stage badge, the hours line, the test
  date, and two large buttons, "−1" and "+1 class". A completed student shows the green badge.
- "Class date": Today or Yesterday; it returns to Today on reload.
- +1: one idempotency key made at the tap; the button shows loading; on success M-class-tick and the
  toast; when the answer says the course is complete, M-course-complete. SAME_DAY_CLASS opens the
  confirm dialog. With no answer the same key is kept for the next tap on that student, as the screen says.
- −1: a dialog showing the count now and after, with a required reason.
- The drawer: contact links, details, and the class history as a timeline.
- The dashboard: the greeting, four stat cards, the date control, the same cards.
- Nothing on these two screens shows an amount.
Classes tab of the profile (P3-T10)
- The large ring, "−1" and "+1 class", a class date field (from the enrolment date to today), an
  instructor select, "Correction" (change by, reason, "Now n, after m") and "Change total classes"
  (new total, reason), and the timeline.
- "−1" is disabled at 0 and "+1 class" at the total.
SCR-PAYMENT-FORM (P3-T11) · dialog, ?pay=1 and ?pay=<student id>
- Student picker (search by EP-DASH-04), or fixed when opened for one student. The box with total fee,
  paid and balance. Amount with the chips "Full balance" and "Half of balance". Method as a segmented
  control that starts on the last method used. Reference. Date. A note, required when the date is more
  than three days back. The line "Balance after this payment".
- After saving, the dialog shows the saved view: receipt number, amount, Paid and Balance, the fee bar,
  the message line for each `message` value, and "Print receipt", "Record another", "Done".
  Motion M-payment-saved. "Record another" starts with a new idempotency key.
- The refund dialog (from the profile) and the cancel dialog (from a payment row), each with a reason.
- A student with no balance, and an archived student, show the screen's two messages instead of a form.
SCR-PAYMENTS (P3-T12) · /b/:slug/payments, and the Payments tab of the profile
- Four figures from `totals`; the filter bar the screen lists; the table; a refund with a minus sign;
  a cancelled row with its amount struck through and its reason; "Receipt" and "Cancel".
- The cancel toast differs by the `message` value, as the screen's table says.
SCR-RECEIPT (P3-T13) · /b/:slug/payments/:id/receipt
- A toolbar (Back, Print, Share) over an A5 sheet. A cancelled entry carries CANCELLED across the sheet
  and the cancel line. Print uses print.css: no shell, no toolbar. Share uses the device's share sheet,
  or a WhatsApp link where sharing is not available.
SCR-DUES (P3-T14) · /b/:slug/dues
- The line "{students} students owe {outstanding}"; filters search, category, "Test within"; the table
  with the test badge ("Test in 3 days", "Test date passed", "No test date"), balance, paid of total,
  last reminded; the row action "Record payment". Nearest test first, as the API returns it.
SCR-DASH, first version (P3-T15) · /b/:slug for owner and staff
- Title, branch short name, month field; quick actions "Add student" and "Record payment".
- The Fee income stat card with its change against last month; "Tests in the next 7 days with fees
  due"; "Recent activity"; the small cards "Active students" and "Classes this month".
- Numbers count up on first load and on a month change, never on the 60-second refetch.
- This replaces the placeholder home of stage F07 for branch users.
Now also wire what F08 left: the rupee button on a student row, "Record payment" and "Refund" on the
profile, "Open classes" on the Overview, and the command menu shortcut "Record payment".

LEFT FOR A LATER STAGE
- Every "Remind" control: on dues rows, the "Remind…" button, the dashboard's tests-soon rows, the
  profile's fee card; and the Group filter of SCR-DUES (F11).
- On SCR-DASH: the cards Other income, Expenses and Net, the gauge, the six-month chart, expenses by
  category, "Salary pending", "Add expense", the alerts bell (F12).

CHECKS
- Component tests: the reason rules; the disabled states at 0 and at the total; payment filters and
  totals; the cancelled row; the saved view of the payment form.
- For each screen, on the mock: every Actions row carried out; every failure text seen with "fail
  next" (AMOUNT_EXCEEDS_BALANCE, BACKDATE_NOTE_REQUIRED, ALREADY_VOIDED, VOID_WOULD_GO_NEGATIVE,
  REFUND_EXCEEDS_PAID, CLASS_COUNT_OUT_OF_RANGE, STUDENT_ARCHIVED, FORBIDDEN and the rest of each table);
  loading, empty, error and offline seen.
- Walk by hand: record a payment, open the receipt, open the print view (T-E2E-03); cancel that
  payment with a reason and see the balance return (T-E2E-04); as the instructor tap +1, then −1 with a
  reason (T-E2E-05).
- Double-click "Save payment" and double-tap "+1 class": one payment, one class.
- The print preview of a receipt shows no navigation and fits A5; a cancelled receipt shows CANCELLED.
- responsive-checker: every screen, every allowed role, every width of section 5 rule 11, with the
  "look for" lines of docs/13 section 8: one student card per row at 360 px; +1 at least 48 px tall and
  the count readable from arm's length; the −1 reason sheet usable at 360 × 420; balance shown above
  the amount; numeric keypad for the amount; Save visible at 360 × 420; the receipt fits the screen at
  360 px. Report: docs/reports/frontend-F09-responsive-checker.md.
- isolation-and-money-reviewer: signed in as instructor.a@test, read every network answer in the
  browser's developer tools: no field ending _paise, no note, no document. No amount is drawn on any
  screen the instructor can open. Typing /b/pulikkal/payments, /dues and /students sends the instructor
  to My students. The instructor sees none of Suresh's students.
  Report: docs/reports/frontend-F09-isolation-and-money-reviewer.md.

DO NOT
- Change a count or a balance on screen before the answer arrives.
- Add or subtract money in a component. Totals come from the answer; rupees become paise once, inside
  CMP-MoneyField.
- Offer a way to edit or delete a payment. A payment is only cancelled, with a reason.
- Retry a failed save by itself. The user decides.

DONE WHEN
Every check passes and no `must fix` is open. P3-T01 is marked [x]; P3-T09 to P3-T15 are marked [m].
The report is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Sign in as the instructor (Arun). Tap "+1 class" on a student: the ring gains a red segment and the number rolls up. Tap "−1": it asks for a reason.
- Sign in as staff. Open a student, press "Record payment", choose "Full balance" and save. A receipt appears with a number, and the balance becomes ₹0.
- Press "Print receipt": the preview shows a clean A5 receipt with the school's logo.
- In Payments, cancel that payment with a reason. The row is marked Cancelled with its amount struck through, and the student's balance comes back.
- Open Dues: students with a test date soon are at the top with an amber mark.

### F10 · WhatsApp screens

**You will see:** the page where the owner links a WhatsApp number by scanning a QR code, the nine messages in Malayalam with a phone-style preview, and the log of every message with its status. Nothing is really sent in this track.

```text
STAGE F10 · WhatsApp screens
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
The screens that show and control WhatsApp: numbers and safety limits (owner), the message texts, and
the message log with manual sending. The mock never sends anything; it only shows states.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 7)
1. orchestrator
2. contracts-builder   P4-T01 schemas, client functions, mock routes and sample rows
3. contracts-builder   P4-T02 the template renderer
4. web-builder         P4-T15 SCR-ADMIN-WA
5. web-builder         P4-T16 SCR-WA-TEMPLATES
6. web-builder         P4-T17 SCR-WA-LOG, the Messages tab of the profile, the import's time estimate
7. responsive-checker  The three screens and the Messages tab
8. code-reviewer
9. orchestrator

READ FIRST
docs/09 SCR-ADMIN-WA, SCR-WA-LOG, SCR-WA-TEMPLATES, SCR-STUDENT-PROFILE (Messages), SCR-BULK-IMPORT
(step 3) · docs/06 sections 2, 3, 5, 6 and 7 · docs/05 sections 3, 5 and 16 · docs/07 section 5.3
(CMP-WaPreview, CMP-QrCode) and section 8 · docs/08 M-qr-pulse · docs/17 sections 2.3 and 2.5

BUILD, IN DETAIL
P4-T01 (contracts-builder)
- Schemas and client functions for senders and limits (EP-ADM-10 to 17), templates (EP-WA-02 to 04),
  the status and the log (EP-WA-01, EP-WA-06 to 09), the estimate (EP-WA-12) and a student's messages
  (EP-STU-15). The gateway protocol schema is written too; it gets no mock route.
- Mock rows: the seed's connected sender; in `demo` the second sender "Spare number" and one message in
  each status, with Malayalam bodies rendered from template-defaults.ts (docs/17 section 2.5).
- Mock behaviour limited to docs/17 section 2.3: a link request reaches "connected" after 8 seconds
  (the spare number times out after 10); estimates use 20 seconds a message; nothing is ever sent.
P4-T02 (contracts-builder)
- templates.ts: renderTemplate and variablesFor, with the empty-line rule BR-WA-22 and the formats of
  BR-WA-23. Unit tests: cases T-WA-17 and T-WA-18.
SCR-ADMIN-WA (P4-T15) · /admin/whatsapp · owner only
- Header: the gateway chip (online, or offline since a time), "Pause all", "Add number".
- One card per number: label (edited in place), phone, status badge, paused badge with its reason, the
  branches it serves, the two meters (this hour, today), the last error, and the buttons Link or Link
  again, Log out, Pause or Resume, Limits, Delete.
- The card "Which branch uses which number".
- The link dialog with two tabs. "Scan QR": waiting skeleton, then CMP-QrCode with the three steps,
  polling every 2 seconds, then "Linked to …" and close; or "Timed out. Try again." "Use a code": the
  number, "Get code", the pairing code in two groups of four with its steps. With the gateway offline
  both tabs show the offline message and make no request.
- The limits dialog: the seven fields, the line "With these settings: about … an hour, at most … a
  day", and the four lines of advice.
- Every text of the screen's "Validation messages" table; the empty state.
SCR-WA-TEMPLATES (P4-T16) · /b/:slug/whatsapp/templates · owner edits, staff reads
- Left: the nine kinds with their English labels and an on or off dot. Middle: "Sent when", the "Send
  this message" switch, the editor in the Malayalam font with the counter, the variable chips that
  insert at the cursor, "Last changed by", and Save, "Reset to default", "Copy from other branch".
  Right: CMP-WaPreview with "sample data / a student", refreshed 500 ms after the last key (EP-WA-04).
- "Reset to default" puts the text from template-defaults.ts into the box and saves nothing.
- Staff see the text read-only with the line "Only the owner can change these messages."
- On a phone: the list first, then the editor as its own view with a back arrow, the preview under it.
- Leaving an unsaved message asks first.
SCR-WA-LOG (P4-T17) · /b/:slug/whatsapp
- The status card: number, status, paused reason, the gateway chip, the gauge for today and the bar for
  this hour, the sending hours as clock times, and the three counts. The button "Templates".
- Filter bar: status chips, type, dates, search. The table, with the text opening in CMP-WaPreview.
- Row actions by status exactly as the screen's table: Cancel, Retry, "Open in WhatsApp" (only when
  manual_link is not null; "Copy text" for a group), "Mark as sent".
- With no number linked: the empty state, worded differently for the owner and for staff.
The Messages tab of the profile: the same table and row actions for one student.
SCR-BULK-IMPORT step 3: the line "{n} messages. They will take about … and finish around …" from
EP-WA-12, and the paused wording when `minutes` is −1.

LEFT FOR A LATER STAGE
- "New announcement" and the composer; the "Automation settings" link; "Resend welcome" on the
  Messages tab (all F11).

CHECKS
- Component tests: the row actions offered for each status; the staff read-only view; inserting a
  variable at the cursor; the limits form's field rules.
- For each screen, on the mock: every Actions row; every failure text with "fail next" (SENDER_IN_USE,
  TEMPLATE_UNKNOWN_VARIABLE, WRONG_STATUS and the rest); loading, empty, error, offline.
- Walk by hand: link the seed's number by QR and watch it reach "Connected"; try the spare number and
  see "Timed out"; edit a template, see the preview change, save; in the log open a failed message, use
  "Open in WhatsApp" (the link starts with https://wa.me/91) and "Mark as sent".
- Malayalam: the text wraps, is never cut, carries lang="ml", and uses the Malayalam font; that font is
  loaded only on screens that show Malayalam.
- responsive-checker, with the "look for" lines of docs/13 section 8: the QR fully visible at 360 px
  and at least as large as that line asks; the pairing code readable; limits fields in one column on a
  phone; the editor at least 8 lines tall at 360 px; chips wrap; Retry, "Open in WhatsApp" and "Mark as
  sent" reachable on a card. Report: docs/reports/frontend-F10-responsive-checker.md.

DO NOT
- Write any code that contacts WhatsApp. No gateway, no Baileys, in this track.
- Translate, shorten or "improve" the Malayalam texts. They stay as in docs/06 until the owner has
  read them.
- Show the words "outbox", "lease" or "void" on screen (docs/07 section 12).

DONE WHEN
Every check passes and no `must fix` is open. P4-T01 and P4-T02 are marked [x]; P4-T15, P4-T16 and
P4-T17 are marked [m]. The report is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Sign in as the owner, open "WhatsApp numbers". Press "Link again" on the test number: a QR code appears and, after a few seconds, the card says "Connected". This is the mock pretending; no phone is linked.
- Open a branch, then WhatsApp → Templates. Choose "Welcome": the Malayalam text is on the left and a phone-style preview on the right. Read the wording now; you can correct all nine later.
- Open WhatsApp → Messages: each row has a status such as Waiting, Sent or Failed.

### F11 · Groups, Road Safety Class, reminders and announcements

**You will see:** batch periods that make a Boys group and a Girls group, the Road Safety Class with attendance, balance reminders for one student or for many (with a time estimate first), and the announcement composer.

```text
STAGE F11 · Groups, Road Safety Class, reminders and announcements
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
Everything that happens between the learner's test and the driving test: placing students in a group,
the mandatory Road Safety Class, and reminding them to clear the fee before the test date. This stage
also adds the controls earlier stages left out because they needed these endpoints.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 8)
1. orchestrator
2. contracts-builder   P5-T01 schemas, client functions, mock routes and sample rows
3. web-builder         P5-T10 SCR-GROUPS and SCR-GROUP-DETAIL
4. web-builder         P5-T11 "Mark learner's test passed" and "Set test date" on the students list and the profile
5. web-builder         P5-T12 SCR-SAFETY and SCR-SAFETY-DETAIL
6. web-builder         P5-T13 reminders on SCR-DUES, and SCR-WA-SETTINGS
7. web-builder         P5-T14 the announcement composer on SCR-WA-LOG
8. responsive-checker  The five screens and every dialog added to older screens
9. code-reviewer
10. orchestrator

READ FIRST
docs/09 SCR-GROUPS, SCR-GROUP-DETAIL, SCR-SAFETY, SCR-SAFETY-DETAIL, SCR-DUES, SCR-WA-SETTINGS,
SCR-WA-LOG (composer), SCR-STUDENTS (selection bar), SCR-STUDENT-PROFILE (Actions) ·
docs/04 sections 4 and 5, BR-STU-11 and 12, BR-FEE-10 to 14 · docs/06 section 7.1 and BR-WA-44 to 49 ·
docs/05 sections 10, 11, 12 and 16 · docs/13 section 8

BUILD, IN DETAIL
P5-T01 (contracts-builder)
- Schemas and client functions for groups (EP-GRP-01 to 08), the Road Safety Class (EP-SAF-01 to 10),
  reminders (EP-PAY-07, EP-PAY-08), announcements (EP-WA-10) and resending (EP-WA-11).
- Mock rows from docs/13 section 2: the December batch period with its two ready groups and their
  members; the past class with one present and one absent; tomorrow's class with two invited.
- Mock behaviour inside docs/17 section 2.3: a new batch period makes two groups that reach "ready"
  after 5 seconds; a dry run returns a count, the skipped list and a 20-seconds-a-message estimate.
SCR-GROUPS (P5-T10) · /b/:slug/groups
- "Show archived", "New batch period". The banner when students have passed but are in no group.
- One card per batch period with two tiles, Boys and Girls. Each tile: name, status chip, members and
  invited counts, and the buttons the screen's status table gives for that status.
- New batch period: start date, end date, and a preview of the two names from the name pattern.
  After creating: the dialog about students already placed, when there are any.
- "Create on WhatsApp", "Try again", "Paste link", "Copy link", "Archive".
- While a group is "Creating…" the list refetches every 5 seconds; the spinner is the only movement.
SCR-GROUP-DETAIL (P5-T10) · /b/:slug/groups/:id
- Header card with the invite link and "Copy". Buttons "Send invites" (dry run, the result step, then
  send), "Add students", "Post in group", "Edit". The members table with "Resend", "Move", "Remove".
- The name can be edited only while the group is not created or has failed.
Students list and profile (P5-T11, and the other controls that waited for this stage)
- SCR-STUDENTS selection bar: "Mark learner's test passed" (date, then the result dialog with the lists
  Placed in a group, Not placed with the reason, Skipped, and the invites line), "Set test date"
  (with "Clear the test date"), "Add to group", "Remind". Also the Group filter.
- SCR-STUDENT-PROFILE: "Mark learner's test passed", "Set test date", "Add to group", "Remind" on the
  fee card, and "Resend welcome" on the Messages tab.
- The soft rules TEST_BEFORE_30_DAYS and GENDER_MISMATCH open the confirm dialog with the screen's text.
SCR-SAFETY (P5-T12) · /b/:slug/safety-classes
- "Upcoming" as cards with the three counts; "Past" as a table.
- The create dialog: name, date, time, place, note; up to four reminder rows, each showing the moment
  it will go or "Ignored: this is after the class starts"; invitees "By group" or "Pick students";
  "Also invite students who have already attended"; the line "{n} students will be invited."
SCR-SAFETY-DETAIL (P5-T12) · /b/:slug/safety-classes/:id
- Header with Edit, "Add students", "Create next class", "Cancel class".
- Attendance: one row per invitee with Present / Absent, "Mark all present", and "Save attendance",
  which sends only the changed rows. Before the class day the controls are disabled with the screen's line.
- Reminders card with the counts per reminder; the card "Reminder did not reach" with Call, "Open in
  WhatsApp" and "Mark as sent".
- Edit and Cancel offer "Tell the invited students … on WhatsApp" when the screen says so.
- "Create next class": date, time and how many absent or unmarked students will be invited.
Reminders (P5-T13)
- SCR-DUES: "Remind" on a row with one toast per result; the "Remind…" dialog in two steps (who, then
  the dry-run result with the count, the skipped list with reasons, and the time line); the Group filter.
- SCR-DASH: "Remind" on the tests-soon rows.
- SCR-WA-SETTINGS · /b/:slug/whatsapp/settings · owner only: four cards, each with its own Save:
  balance reminders, Road Safety Class, welcome message, groups (the name pattern with its live example).
Announcements (P5-T14)
- "New announcement" on SCR-WA-LOG: the message in the Malayalam font with the counter and the three
  variable chips; To: chosen students, a group, or all active students; for a group, "Post once in the
  group chat" (only when the group is Ready); the preview; "Check" (dry run), then "Send to {count}".
- "Post in group" on the group page opens the composer with that group chosen.
- The "Automation settings" link on SCR-WA-LOG for the owner.

LEFT FOR A LATER STAGE
- Nothing in these screens. The dashboard's money cards and the alerts bell come in F12.

CHECKS
- Component tests: the buttons offered for each group status; the overlap error; the invite dialog with
  its estimate; the bulk-remind dialog (count, skipped, time) before sending; attendance sends only
  changed rows; each settings card saves only its own key; the composer offers the group chat only for
  a ready group.
- For each screen, on the mock: every Actions row; every failure text with "fail next"
  (GROUP_PERIOD_OVERLAP, WA_NO_SENDER, GROUP_NOT_READY, GROUP_NAME_LOCKED, ATTENDANCE_TOO_EARLY,
  CLASS_NOT_EDITABLE, INVITEE_MARKED, NO_BALANCE, TEMPLATE_UNKNOWN_VARIABLE and the rest); loading,
  empty, error, offline.
- Walk by hand: mark two students as passed from the list and read the result dialog (T-E2E-07);
  create a class with a group, mark attendance, create the next class and see the absent student
  invited (T-E2E-08); press "Remind" twice on one student and see "already reminded today" the second
  time; remind the student marked "Do not message" and the one whose number is not on WhatsApp and read
  the two other result texts.
- An estimate of −1 minutes shows "Sending is paused. The messages will wait."
- responsive-checker, with the "look for" lines of docs/13 section 8: the two groups of a period appear
  together; a long invite link shortens with a copy button; the student picker scrolls inside the
  dialog; Present and Absent at least 44 px; the counts stay in view while the list scrolls; the
  bulk-remind dialog shows count and time in full; the composer's preview shows Malayalam in full.
  Report: docs/reports/frontend-F11-responsive-checker.md.

DO NOT
- Call the Road Safety Class an exam anywhere.
- Send a reminder without showing the count and the time first, when more than one student is involved.
- Decide in the browser who is skipped or how long sending takes: both come from the dry-run answer.

DONE WHEN
Every check passes and no `must fix` is open. P5-T01 is marked [x]; P5-T10 to P5-T14 are marked [m].
The report is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Open Groups and create a batch period. Two tiles appear, Boys and Girls, first "Creating…" then "Ready".
- In Students, tick two students and press "Mark learner's test passed". A result box says which group each one joined.
- Open Road Safety Class, create a class, then open it: each invited student has Present and Absent buttons.
- Open Dues and press "Remind…". Before anything is queued you see how many students and how long it will take.

### F12 · Money, staff, the full dashboard and reports

**You will see:** expenses and petrol bills with a photo, staff and salary with advances, the full dashboard with the speedometer gauge and charts, the alerts bell, and eleven reports with export and print.

```text
STAGE F12 · Money, staff, the full dashboard and reports
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
Expenses, petrol and other income; salary with advances and bonuses; the branch's month on one screen;
reports that can be exported and printed. After this stage every endpoint an app calls has a mock route.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 9)
1. orchestrator
2. contracts-builder             P6-T01 schemas, client functions, mock routes and sample rows
3. web-builder                   P6-T09 SCR-MONEY and SCR-TXN-FORM
4. web-builder                   P6-T10 SCR-STAFF and SCR-STAFF-DETAIL
5. web-builder                   P6-T11 SCR-DASH in full, and the alerts drawer in the shell
6. web-builder                   P6-T13 SCR-REPORTS
7. responsive-checker            The six screens and the alerts drawer
8. isolation-and-money-reviewer  Money totals on screen, and what each role can open
9. code-reviewer
10. orchestrator

READ FIRST
docs/09 SCR-MONEY, SCR-TXN-FORM, SCR-STAFF, SCR-STAFF-DETAIL, SCR-DASH, SCR-REPORTS, and section 4.3
(alerts) · docs/04 sections 6, 7 and 9 · docs/05 sections 7, 13, 14, 15 and 17 ·
docs/07 sections 4, 5.3 (gauge, stat card) and 5.5 (alerts drawer) · docs/08 sections 4.1, 5 and 6.3
(charts) · docs/12 section 8 · docs/13 section 8

BUILD, IN DETAIL
P6-T01 (contracts-builder)
- Schemas and client functions for transactions and categories (EP-TXN-01 to 08), salary (EP-STF-05 to
  08), reports (EP-REP-01, eleven kinds), alerts (EP-DASH-03), the owner overview (EP-ADM-07) and the
  branch activity log (EP-AUD-01).
- Mock rows: the `demo` rows of docs/17 section 2.5 (expenses, two petrol bills, other income, an
  advance, a salary). Dashboard, salary, report and overview figures are sums over the store, so they
  move when the user adds an entry.
- The "not yet" list of T-MOCK-02 is now empty.
SCR-MONEY (P6-T09) · /b/:slug/money?tab=
- Month field, "Categories", and "Add entry", whose label follows the tab.
- Three tabs: Expenses, Petrol (with vehicle, litres, price per litre, odometer, station), Other income.
  Each with its strip of totals, filters and table; a cancelled entry with its amount struck through,
  or hidden.
- Salary rows carry the "Salary" badge and their "Edit" opens the staff page.
- The category manager as a drawer: rename in place, active switch, order buttons; the system
  categories are locked; "Add category".
SCR-TXN-FORM (P6-T09) · dialog
- Category, amount, date, method, note, bill photo. For Petrol: vehicle number (suggestions, upper
  case, no spaces), litres, odometer with the "Last reading" hint, station.
- The bill is reduced as docs/12 section 8 says and uploaded at once; "Save" waits for a running upload.
  On a phone the field opens the camera or the gallery.
- ODOMETER_LOWER opens the confirm dialog.
SCR-STAFF (P6-T10) · /b/:slug/staff
- Month field, "Add staff", the strip Payable, Paid, Pending, Bonus, and the table with "Pay" and "Open".
- The staff dialog, and the pay dialog: kind (Salary, Advance, Bonus), month, the line "Payable · Paid ·
  Pending", amount pre-filled with the pending amount for Salary, method, date, note.
- SALARY_EXCEEDS_PAYABLE and STAFF_INACTIVE open the confirm dialog.
SCR-STAFF-DETAIL (P6-T10) · /b/:slug/staff/:id
- Header with the login line; "Pay" and "Edit"; for an instructor the card "Students assigned".
- The year table: one row per month with Payable (and its pencil), Paid, Pending, Bonus, Note; a row
  opens to its payments with "Edit" and "Cancel".
SCR-DASH in full (P6-T11)
- The four stat cards Fee income, Other income, Expenses, Net (Net red when negative), each with its
  change against last month.
- "Collection" with CMP-Gauge and the outstanding amount; "Income and expenses, last 6 months" as
  grouped bars (Recharts, loaded lazily, chart colours from docs/08 section 6.3); "Expenses by
  category" with the five largest and "Other".
- The small card "Salary pending"; the quick action "Add expense".
- Motion: count-up and gauge sweep on first load and on a month change only.
- In the shell: the alerts bell with its count, and CMP-AlertsDrawer reading EP-DASH-03 every 60
  seconds and when the window regains focus. Each alert links to the screen that fixes it.
SCR-REPORTS (P6-T13) · /b/:slug/reports and /b/:slug/reports/:kind
- A grid of the eleven kinds. A kind's page: the range control (Today, This week, This month, Last
  month, Custom; all in Indian time), the kind's extra filter, the table built from `columns` with the
  totals row, "Export CSV" and "Print".
- lib/csv-export.ts builds the file in the browser as the screen's "Export CSV" line says.
- On a phone the report table scrolls inside its own frame with the first column fixed. This is the
  one screen where a table keeps its columns on a phone.
Now also wire the command menu shortcut "Add expense".

LEFT FOR A LATER STAGE
- SCR-ADMIN-OVERVIEW and the two activity logs (F13).

CHECKS
- Component tests: the petrol fields appear only for Petrol; the pay dialog's pre-filled amount; the
  CSV text for a small table (byte-order mark, rupees with two decimals, dates as YYYY-MM-DD); the
  dashboard figures equal the EP-DASH-01 answer; no animation replays on refetch.
- For each screen, on the mock: every Actions row; every failure text with "fail next"
  (ALREADY_VOIDED, EXISTS, FILE_TOO_LARGE, FILE_TYPE, CATEGORY_NOT_ALLOWED, USE_SALARY_ENDPOINT and the
  rest); loading, empty, error, offline.
- Walk by hand: add a petrol expense with a bill photo and pay a salary advance, then see the
  dashboard's Expenses rise by the two amounts (T-E2E-09); run the collections report for the month,
  export it, open the file in a spreadsheet program, and open the print view (T-E2E-13).
- T-MOCK-02 passes with an empty "not yet" list.
- The first-load size is still inside the budget of docs/08 section 5; Recharts is not in the first load.
- responsive-checker, with the "look for" lines of docs/13 section 8: no figure cut at 360 px; gauge
  and charts stay inside their cards; petrol fields fit at 360 px; the bill preview does not push Save
  off screen; payable, paid and pending readable at 360 px; a wide report scrolls inside its box; the
  print view fits the paper. Report: docs/reports/frontend-F12-responsive-checker.md.
- isolation-and-money-reviewer: every total on the dashboard, the strips and the reports is taken from
  an answer, never added up in a component; salary appears once in expenses; a cancelled entry leaves
  every total; an instructor reaches none of these screens.
  Report: docs/reports/frontend-F12-isolation-and-money-reviewer.md.

DO NOT
- Generate a PDF or an Excel file. Reports print from the browser and export CSV.
- Add a chart library other than Recharts, or a date library.
- Let the user pick the Salary category in the expense form: salary is paid from Staff and salary.

DONE WHEN
Every check passes and no `must fix` is open. P6-T01 is marked [x]; P6-T09, P6-T10, P6-T11 and P6-T13
are marked [m]. The report is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Open the dashboard: four figures count up once, the gauge needle sweeps to the collection percentage, and a six-month chart shows income against expenses.
- Add a petrol bill with litres and a vehicle number. The dashboard's Expenses figure goes up by that amount.
- In Staff and salary, pay an advance. "Pending" goes down by the advance.
- Open Reports → Collections → "Export CSV", and open the file in Excel.
- Press the bell in the top bar: alerts such as "test soon, fees due" are listed with a link.

### F13 · The owner's area

**You will see:** both branches side by side with their combined figures, the list of branches, the list of users who may sign in, and the two activity logs.

```text
STAGE F13 · The owner's area
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
The screens only the Super Admin sees: both branches at once, who may sign in, and who did what.
The two branches must never mix on any screen except this overview, where they stand side by side.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 sections 4 and 9)
1. orchestrator
2. web-builder                   P1-T17 SCR-ADMIN-BRANCHES, SCR-ADMIN-USERS, SCR-ADMIN-AUDIT
3. web-builder                   P6-T12 SCR-ADMIN-OVERVIEW and SCR-AUDIT
4. contracts-builder             Only if a screen needs sample rows the mock lacks (reported under "Needs")
5. responsive-checker            The five screens, as owner
6. isolation-and-money-reviewer  Branch separation as seen from the owner's area
7. code-reviewer
8. orchestrator

READ FIRST
docs/09 SCR-ADMIN-OVERVIEW, SCR-ADMIN-BRANCHES, SCR-ADMIN-USERS, SCR-ADMIN-AUDIT, SCR-AUDIT, and
section 4.1 (owner area menu) · docs/05 section 5 and EP-AUD-01 · docs/04 BR-DSH-05 ·
docs/12 sections 2 and 6 · docs/02 section 4.3 · docs/13 section 8

BUILD, IN DETAIL
SCR-ADMIN-OVERVIEW (P6-T12) · /admin
- Header: month field and the "Pause all WhatsApp sending" switch (with its confirm dialog).
- Row 1: four combined stat cards. Row 2: one card per branch, side by side, with "Open branch", the
  month figures, CMP-Gauge, outstanding, active students, classes this month, salary pending and up to
  five alerts. Row 3: "WhatsApp numbers" with the two meters per number. Row 4: "Cancelled payments
  this month" with a link per branch.
- On a phone: one column, the stat cards two by two, the branch cards stacked.
- A branch whose alerts hold RECONCILE_MISMATCH shows the red banner the screen describes.
- "Open branch" clears the query cache, then opens that branch.
- This replaces the placeholder home of stage F07 for the owner.
SCR-ADMIN-BRANCHES (P1-T17) · /admin/branches
- The table: name (edited in place), slug, code prefix, the two bindings, the WhatsApp number select,
  the Active switch (with its confirm text), "Open". "Add branch" with its five fields.
SCR-ADMIN-USERS (P1-T17) · /admin/users
- Filters branch, role, active. The table with the Active switch and "Edit".
- The dialog: Gmail address, name, role (Owner, Branch staff, Instructor), branch (hidden for Owner),
  and for an instructor the staff record, read from that branch with X-Branch set to it for this one call.
- The toast after a role or branch change says the person was signed out.
SCR-ADMIN-AUDIT (P1-T17) · /admin/audit, and SCR-AUDIT (P6-T12) · /b/:slug/audit
- Filter bar with a date range and the action; the table; a row opens to show each changed field with
  its old and new value; CMP-LoadMore. The branch log also filters by search and links the student.

LEFT FOR A LATER STAGE
- Nothing. After this stage all 34 web screens exist.

CHECKS
- Component tests: the staff-record field appears only for an instructor and lists only that branch's
  instructors without a login; the user dialog hides Branch for Owner; an audit row opens to its
  before and after values.
- For each screen, on the mock: every Actions row; every failure text with "fail next" (EXISTS,
  UNKNOWN_BINDING, LAST_SUPER_ADMIN and the rest); loading, empty, error, offline.
- Walk by hand as owner@test: read the overview and check that each combined figure is the sum of the
  two branch figures shown; open branch 2 and come back; add a user; switch a user off (T-E2E-10 on
  the mock).
- As staff.a@test every /admin address leads back to /b/pulikkal.
- responsive-checker, with the "look for" lines of docs/13 section 8: branch columns side by side on
  desktop and stacked on a phone; no amount breaks across lines; long emails shorten but can be read in
  full; role and branch pickers usable at 360 px; long audit summaries wrap; the before-and-after view
  scrolls inside its own box. Report: docs/reports/frontend-F13-responsive-checker.md.
- isolation-and-money-reviewer: the overview is the only screen showing two branches; it is read with
  one request that names no branch; after "Open branch" and after the branch switcher no row of the
  other branch remains on screen or in the query cache; the one call that names a branch from the
  owner area (the staff-record list) names exactly the branch chosen in the dialog.
  Report: docs/reports/frontend-F13-isolation-and-money-reviewer.md.

DO NOT
- Add the two branches' figures together in the browser. The combined figures come from the answer.
- Offer to delete a branch or a user. They are switched off.
- Show a database or file binding to anyone but the owner.

DONE WHEN
Every check passes and no `must fix` is open. P1-T17 and P6-T12 are marked [m]. The report is written
and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Sign in as the owner at `/admin/login`. The two branches stand side by side, each with its gauge, and the top row is their sum.
- Press "Open branch" on one. The branch name is always visible in the top bar, so you know where you are. Go back with "Owner view".
- Open Users and add a staff member with a Gmail address, a role and a branch.

### F14 · The whole web app: checks and fixes

**You will see:** a report covering all 34 screens at every width and for every role, the wording review, the automated flows passing on the mock, and the defects fixed.

```text
STAGE F14 · The whole web app: checks and fixes
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
Prove the web interface as a whole before the Android app and the backend build on it: every screen,
every role, every width; the main flows end to end on the mock; wording; roles and branch switching;
code against the documents. Then fix what was found.

AGENTS AND TASKS, IN THIS ORDER
1. orchestrator
2. qa-tester                     End-to-end tests on the mock; the full test run
3. responsive-checker            P8-T02 all 34 screens (use the check-responsive skill with "all")
4. content-writer                P1-T18 wording review, widened to every web screen
5. isolation-and-money-reviewer  The interface side of branch separation, roles and money
6. code-reviewer                 apps/web, packages/shared, packages/mock-api
7. web-builder, design-system-builder, motion-builder, contracts-builder
                                 P8-T03 fixes, each in its own folders; each finding re-checked by the
                                 checker that raised it
8. web-builder                   P8-T04, the web half: first-load size and speed
9. orchestrator

READ FIRST
docs/13 sections 1, 2, 8, 10, 13 and 15 · docs/09 sections 2 to 4 · docs/07 sections 3, 11 and 12 ·
docs/08 sections 5 and 9 · docs/12 section 3 · docs/17 sections 3 and 5 · the earlier reports in
docs/reports/frontend-F*.md

WORK, IN DETAIL
qa-tester
- Set up Playwright in e2e/ with the three projects of docs/13 section 1. `pnpm e2e:mock` runs them
  against mock mode with data `seed`, speed `instant` and the browser clock fixed to the test clock of
  docs/13 section 1. Tests sign in by calling the test sign-in route from the page.
- Write one spec per flow of docs/13 section 10, T-E2E-01 to T-E2E-14, each named with its ID.
  A step that one browser tab's mock cannot carry (for example another signed-in person being switched
  off) is marked as waiting for the real API, with the reason, and listed in the report. Do not fake it.
- Run pnpm test, pnpm --filter mock-api test and pnpm e2e:mock. Give counts: suites, passed, failed,
  skipped. A flaky test is a defect, not something to retry into passing.
- Report: docs/reports/frontend-F14-qa-tester.md.
responsive-checker (P8-T02)
- All 34 screens of docs/09, signed in as owner, staff and instructor in turn, at 360, 768, 1280 and
  1920 px, plus 1024 × 700 and 360 × 420. On each screen open every dialog, drawer, menu, tab and form.
- T-UI-01 to T-UI-17 with the "look for" line of each screen. Long content at 360 px. Keyboard only at
  1280 px. 200% zoom at 1280 px. "Reduce animations" on. An axe scan of every screen.
- Each list's loading, empty and error state, and the offline strip, through /dev/mock.
- Speed: on the throttled profile of case T-OPS-11 the dashboard shows content within 2 seconds; +1
  class and "Save payment" show feedback within 100 ms (T-OPS-13).
- Report: docs/reports/frontend-F14-responsive-checker.md with the findings table (screen, role,
  width, problem, severity, screenshot), then the coverage table (screen × role × width), then what
  was not checked and why. A screen is never passed from one width.
content-writer (P1-T18)
- Go through every screen text, button, empty state, toast and error message in apps/web and
  packages/shared/src/errors.ts against docs/07 section 12 and the texts of docs/09.
- Return a table: where, current text, proposed text, reason. Look for: capital letters in the middle
  of labels, buttons that do not start with a verb, the words void, outbox, lease, exam, license, any
  "Pural", an error that does not say what to do next, a text that differs from docs/09.
- A change to a text that docs/09 fixes goes through the architect (doc-change skill) before the
  builder changes the code. Report: docs/reports/frontend-F14-content-writer.md.
isolation-and-money-reviewer
- X-Branch is taken only from the URL slug. No request body or query names a branch.
- Every branch query key starts ['b', slug, …]. The cache is cleared on branch switch and on sign-out.
- As instructor: no amount, note, document or message on any reachable screen or in any answer.
- No component adds, subtracts or derives money, balances or statuses: search apps/web for arithmetic
  on fields ending _paise outside packages/shared helpers.
- Every money, class and message action sends an Idempotency-Key and cannot be submitted twice.
- Local storage holds only the keys listed in docs/09 section 2. No token is stored by the app.
- T-MOCK-03 on a fresh production build.
- Report: docs/reports/frontend-F14-isolation-and-money-reviewer.md.
code-reviewer
- The five headings of its brief over apps/web, packages/shared and packages/mock-api: names equal the
  documents; nothing built that no document asks for; folders respected; no dead code, debug output or
  "to do" without a task ID; the mock inside the boundaries of docs/17 section 2.3.
- Report: docs/reports/frontend-F14-code-reviewer.md.
Fixes (P8-T03)
- The orchestrator makes one fix task per `must fix`, gives it to the owner of the file, and has the
  checker that raised it check it again. `should fix` findings are fixed or listed as open with a reason.
web-builder (P8-T04, web half)
- Every feature folder is a lazy route. Recharts, the QR library, the spreadsheet reader and the
  Malayalam font are not in the first load.
- The JavaScript needed for the first screen is at most 250 KB gzipped (T-OPS-10), read from the Vite
  build report.

DO NOT
- Mark a screen as passing without opening it at every width.
- Change a test until it passes. Fix the screen, or report the defect.
- Add features while fixing.

DONE WHEN
No `must fix` is open and every re-check passed. P1-T18 is marked [x]; P8-T02, P8-T03 and P8-T04 are
marked [m] with the note "web half, on the mock". The five checker reports and docs/reports/frontend-F14.md
are written, with test counts, the coverage table and the list of open `should fix` items. The work is
committed locally.

REPORT in the format of frontend-prompt.md section 5.
```

**Look at it yourself**

- Open `docs/reports/frontend-F14-responsive-checker.md`. The coverage table should list all 34 screens, and the findings table should show every serious finding as fixed.
- Run `pnpm --filter web dev:mock --host` and open the address on your own phone. Go through a normal day: add a student, take a payment, look at dues, open the dashboard.
- Read the wording report and tell the agent which proposed texts you prefer.

### F15 · Android: set-up, sign-in, component kit and navigation

**You will see:** the app opens on your Android phone in Expo Go, shows the login screen, and after local sign-in shows the right tabs for staff, an instructor or the owner.

**Before you paste:** install Expo Go on the phone, put phone and computer on the same Wi-Fi, and, if you can, connect the phone by cable with USB debugging on.

```text
STAGE F15 · Android: set-up, sign-in, component kit and navigation
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
The native Android app of docs/10 starts, runs in mock mode with no build service, signs a sample user
in, and shows the navigation for that user's role, using the same typed client, schemas, helpers,
tokens and mock API as the web app.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 10)
1. orchestrator
2. mobile-builder      P7-T01 Expo project set-up, in mock mode
3. mobile-builder      P7-T03 component kit and motion patterns
4. mobile-builder      P7-T02 MOB-LOGIN, the session, the no-internet banner
5. mobile-builder      P7-T04 navigation by role, MOB-HOME, MOB-MORE
6. responsive-checker  The screens on a small and a large phone size
7. code-reviewer
8. orchestrator

READ FIRST
docs/10 (all of it) · docs/17 sections 2 and 4 · docs/08 section 8 · docs/07 section 2 ·
docs/02 section 6.5 · docs/00-index.md section 7 (V-3, V-15 to V-19) · brief of mobile-builder ·
.agents/rules/mobile.md

FIRST, SAY WHAT YOU CAN SEE
Run `adb devices`. If a phone or an emulator is listed, you can take screenshots
(`adb exec-out screencap -p`) and change the screen size and font size (docs/17 section 4). If nothing
is listed, say so at once: you can still build and type-check, the owner looks at the phone, and tasks
are marked [m] only for what somebody actually saw.

BUILD, IN DETAIL
P7-T01 (mobile-builder)
- An Expo project in apps/mobile on the latest stable SDK. Write the version into docs/10 section 2
  (this settles V-3). expo-router, TanStack Query, TypeScript strict, the folders of docs/10 section 3.
- @pulikkal/shared and @pulikkal/mock-api come from the workspace. Confirm the install layout chosen in
  F01 works with this SDK (V-15).
- Mock mode as docs/17 section 4: EXPO_PUBLIC_API_MODE=mock in apps/mobile/.env.development; src/api.ts
  installs the mock before the first request; the token is mock.<email>. Settle V-18 and say which file
  is used.
- The Google sign-in library is loaded only inside the function that starts a real sign-in, never at
  the top of a file, so the app runs in Expo Go (V-17). List every library of docs/10 section 2 and say
  whether Expo Go carries it.
- Write eas.json as docs/15 section 8 shows, and run no eas command. Use no Expo account.
- Run Expo commands with EXPO_NO_TELEMETRY=1.
- The first screen reads EP-AUTH-06 from the mock and shows the answer.
P7-T03 (mobile-builder)
- src/ui: Button, Card, Field, DateField, Ring, Gauge, Badge, Sheet, Toast, Skeleton, EmptyState, Banner, built
  with StyleSheet and the shared tokens. No NativeWind, Moti or Skia.
- src/motion: the patterns docs/10 section 10 lists, written with Reanimated as docs/08 section 8
  says, with the haptics named there. With the phone's "Remove animations" setting or the in-app
  switch on, every pattern becomes an instant change.
- Touch targets and text scaling as docs/10 section 11.
P7-T02 (mobile-builder)
- MOB-LOGIN with the layout of docs/10: black background, the logo, the name, the Google button, the
  app version. In mock mode the Google button is disabled and the local sign-in list of docs/17
  section 4 is shown under it.
- The token is kept only in expo-secure-store. EP-AUTH-04 then gives the user and branches.
- Route by role: owner → MOB-ADMIN-OVERVIEW (a placeholder until F17), staff → MOB-HOME,
  instructor → MOB-MY-STUDENTS (a placeholder until F16).
- docs/10 section 8: the red "No internet connection" banner, saving buttons disabled, the check on
  EP-AUTH-06 every 10 seconds. Nothing is queued silently.
- docs/10 section 9: the error table, idempotency keys, double-tap protection.
P7-T04 (mobile-builder)
- Bottom tabs per role as docs/10 section 5; the branch chip for the owner.
- MOB-HOME: alert strip, four figure cards, the collection gauge, quick actions, "Test soon, balance
  due", recent activity; pull to refresh.
- MOB-MORE: profile, the links, "Reduce animations", the app version, "Sign out"; in mock mode the
  "Mock controls" group of docs/17 section 4. The "Mock data" badge in every tab header.

LEFT FOR A LATER STAGE
- Every other screen (F16, F17). Real Google sign-in, a development build and the APK (backend track).

CHECKS
- Type-check and lint pass for apps/mobile.
- The app opens in Expo Go (or the emulator) in mock mode. Sign in as staff.a@test, instructor.a@test
  and owner@test: each lands on the right home with the right tabs (device script step 1, docs/13
  section 9, on the mock).
- MOB-HOME figures equal the web dashboard's for the same sample data (step 2). With "Offline" on in
  the mock controls the banner appears and no saving button works.
- "Reduce animations" stops movement; "Sign out" returns to MOB-LOGIN and the old token no longer
  works (step 17).
- responsive-checker: MOB-LOGIN, MOB-HOME and MOB-MORE at 360 × 640 and 412 × 915, each at font size
  100% and 130%: nothing clipped, every target at least the size docs/10 section 11 gives, the tab
  labels readable. Screenshots into docs/reports/screens/. State plainly what was seen on a real
  phone, on an emulator, or not at all. Report: docs/reports/frontend-F15-responsive-checker.md.

DO NOT
- Use Expo's build service, sign in to Expo, or run a local Gradle build from this folder (its path
  has spaces; docs/17 section 4).
- Copy a helper, a schema or a business rule from packages/shared into the app. Import it.
- Build an offline queue.
- Add a form library, a state library or a styling library.

DONE WHEN
Every check that could be made passes and no `must fix` is open. P7-T01 to P7-T04 are marked [m] for
what was seen; anything nobody saw stays open and is listed. The report is written and the work is
committed locally.

REPORT in the format of frontend-prompt.md section 5, with the phone model or emulator, the Android
version and the font sizes used.
```

**Look at it yourself**

- When the agent starts the app it shows a QR code in the terminal. Open Expo Go on the phone and scan it.
- The login screen is black with the round logo. Choose "Priya (staff)" from the local list.
- You see the Home tab with four figures and a ring, and five tabs at the bottom.
- Sign out and sign in as "Arun (instructor)": only two tabs.

### F16 · Android: instructor screens, students and payments

**You will see:** the instructor's list and the one-tap class counter with vibration; for staff the students list, a student's profile, the add form, the payment form with its receipt, and dues.

```text
STAGE F16 · Android: instructor screens, students and payments
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
The daily work on a phone. Above all the instructor's flow: open the app, find the student, tap +1, in
under 10 seconds.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 10)
1. orchestrator
2. mobile-builder                P7-T05 MOB-MY-STUDENTS and MOB-CLASS-TAP
3. mobile-builder                P7-T06 MOB-STUDENTS and MOB-STUDENT-PROFILE
4. mobile-builder                P7-T07 MOB-STUDENT-FORM
5. mobile-builder                P7-T08 MOB-PAYMENT-FORM and MOB-RECEIPT
6. mobile-builder                P7-T09 MOB-DUES
7. responsive-checker            Each screen and sheet on both phone sizes
8. isolation-and-money-reviewer  The instructor's screens and answers
9. code-reviewer
10. orchestrator

READ FIRST
docs/10 section 6 (the eight screens of this stage) and sections 7, 9, 10 and 11 · docs/04 sections 2
and 3, BR-STU-02 to 07, BR-FEE-11 to 14 · docs/08 sections 4.2 to 4.4 and 8 · docs/13 section 9

BUILD, IN DETAIL (each screen exactly as its section of docs/10)
MOB-MY-STUDENTS (P7-T05) · instructor
- Four small stats, a search that filters the loaded list in memory, rows with a ring showing
  completed / total. Not completed first, then by name. Nothing with money is requested.
MOB-CLASS-TAP (P7-T05) · instructor for own students, staff, owner
- The large ring with the count, the hours line, the date choice (chips Today and Yesterday for an
  instructor; a date field for staff), the +1 button (full width, at least the height docs/10 gives),
  "Reduce by 1", the history.
- +1: one key per press, the button disabled until the answer; then M-class-tick, the haptic and the
  toast. The same-day confirm sheet. "Reduce by 1" with a reason. M-course-complete when the answer
  says so.
- The disabled states and the three error cases of the screen's "States" line.
MOB-STUDENTS (P7-T06) · staff, owner
- Search (300 ms after typing stops), the four chips, rows with the L-plate, balance in red or "Paid",
  a small ring for Learning students, the warning dot for a number not on WhatsApp, the round "+"
  button. The next page loads on scroll.
MOB-STUDENT-PROFILE (P7-T06)
- Header card, money card, class card with "Open class counter", details, and the tabs Payments,
  Classes, Documents.
- Actions: Record payment, Send balance reminder, Mark learner's test passed, Set test date, Edit details,
  Add document (camera or gallery, compressed as docs/10 section 7), tap a payment.
- An archived student: the grey banner and no action buttons.
MOB-STUDENT-FORM (P7-T07)
- Add: step 1 the two large cards, step 2 the fields in the order of docs/10, "More details", Save
  fixed at the bottom. Edit: the fields docs/10 lists; fee, class totals, category and "Do not message"
  stay on the web.
- The duplicate-number sheet. The validation of the screen's "Validation" line, with the shared schemas.
MOB-PAYMENT-FORM and MOB-RECEIPT (P7-T08)
- The balance large, the amount with "Full balance" and "Half", method, reference, date, note, and the
  button "Save ₹…". On success M-payment-saved, the haptic, then the receipt.
- The receipt card; a cancelled payment with the red band and its reason; Share (a PDF made from the
  receipt HTML), Print, Done; "Cancel payment" with a reason in the menu.
MOB-DUES (P7-T09)
- Two segments, "Dues" and "Received". Dues rows with the test marks, "Reminded …", and the buttons
  Remind and Pay. "Remind all" in two steps: the dry run sheet with count, time and the left-out
  reasons, then the send.

LEFT FOR A LATER STAGE
- Money, staff, groups, Road Safety Class, WhatsApp status and the owner overview (F17).
- What docs/10 section 1 lists as web only is never built in the app; the app says "Open the web app
  for this" where the screen spec says so.

CHECKS
- Type-check and lint pass.
- On the mock, device script steps 3 to 10 of docs/13 section 9, at both sizes: search by name, code
  and phone; add a Learning student with a first payment, with the keyboard never hiding the field
  being typed; the profile matches the web app for the same student; a double tap on Save gives one
  payment; the receipt is offered to share; Remind twice shows "already today" the second time; the instructor
  sees only own students and no amount; +1 moves the ring with a vibration, −1 asks for a reason.
- Time the flow "open the app → find a student → +1 saved" three times. Report the times; the target
  is under 10 seconds.
- Every failure text of each screen seen with "fail next" in the mock controls; loading, empty and
  offline seen.
- responsive-checker: every screen and every sheet of this stage at 360 × 640 and 412 × 915, font 100%
  and 130%: the +1 button is at least the height docs/10 gives and reachable with one thumb; no text
  is clipped at 130%; the form's Save stays above the keyboard.
  Report: docs/reports/frontend-F16-responsive-checker.md.
- isolation-and-money-reviewer: as instructor.a@test no screen shows an amount and no answer holds a
  field ending _paise; the instructor cannot open a student of another instructor; the token is found
  only in secure storage. Report: docs/reports/frontend-F16-isolation-and-money-reviewer.md.

DO NOT
- Change the count on screen before the answer arrives.
- Let a save wait and send itself later.
- Build refunds, class correction, or a change of fee, category or total classes: they are web only.

DONE WHEN
Every check that could be made passes and no `must fix` is open. P7-T05 to P7-T09 are marked [m] for
what was seen. The report is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5, with the device, Android version and font sizes.
```

**Look at it yourself**

- Sign in on the phone as the instructor. Tap a student, then the big red "+1 class done" button. The phone vibrates and the ring moves.
- Sign in as staff. Open a student, press "Record payment", press "Full balance", save. The receipt appears and can be shared.
- Open the Payments tab: the Dues list shows who owes money, with the nearest test first.

### F17 · Android: money, staff, groups, Road Safety Class, WhatsApp, owner overview

**You will see:** an expense entered with a photo from the phone's camera, salary payments, groups, attendance marking, the WhatsApp status, and the owner's view of both branches.

```text
STAGE F17 · Android: money, staff, groups, Road Safety Class, WhatsApp, owner overview
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
The remaining Android screens of docs/10. After this stage all 18 exist.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14 section 10)
1. orchestrator
2. mobile-builder      P7-T10 MOB-MONEY and MOB-TXN-FORM
3. mobile-builder      P7-T11 MOB-STAFF
4. mobile-builder      P7-T12 MOB-GROUPS and MOB-SAFETY
5. mobile-builder      P7-T13 MOB-WA-STATUS and MOB-ADMIN-OVERVIEW
6. responsive-checker  Each screen and sheet on both phone sizes
7. code-reviewer
8. orchestrator

READ FIRST
docs/10 section 6 (the seven screens of this stage), sections 1, 7 and 9 · docs/04 sections 4 to 7 ·
docs/06 BR-WA-18 and BR-WA-38 · docs/13 section 9

BUILD, IN DETAIL (each screen exactly as its section of docs/10)
MOB-MONEY (P7-T10)
- Month stepper, the totals Expenses and Other income, the chips All, Expenses, Income, Petrol, the
  list, the round "+" button. A row opens a sheet with every field, the bill picture and "Cancel entry"
  with a reason. Editing is web only.
MOB-TXN-FORM (P7-T10)
- Type, category chips (Salary is not offered), amount, date, method, note, bill photo with "Take
  photo" and "Choose photo". Petrol adds vehicle number (known vehicles as chips), litres, odometer,
  station.
- Camera permission asked the first time, with the reason of docs/10 section 7; if refused, "Choose
  photo" and a link to settings. The picture is compressed before upload.
- A failed upload offers Retry and "Save without photo"; nothing is saved until the user chooses.
- The ODOMETER_LOWER confirm sheet.
MOB-STAFF (P7-T11)
- Month stepper, the totals, the rows; the detail with the months of the year; "Pay" with kind, month,
  amount, method, date and note. The two soft rules open the confirm sheet. With no staff: "Add staff
  on the web app".
MOB-GROUPS (P7-T12)
- The note for students who passed but have no group; groups by period with the status chip and the
  counts; the detail with members and their invite state.
- "New batch period", "Send invites" (dry run sheet, then send), "Share link", "Try again".
- A group that is being created refetches every 15 seconds while the screen is open.
MOB-SAFETY (P7-T12)
- The list, upcoming first. The detail: invitee rows with Present and Absent, "Mark all present", and
  "Save attendance" fixed at the bottom, sending only the changed rows. Leaving with unsaved marks asks.
- Before the class date the buttons are disabled with the screen's line. A cancelled class is read only.
MOB-WA-STATUS (P7-T13)
- The status card, the queue counts, the segments Waiting, Failed, Expired, Sent, the rows; a row opens
  a sheet with the full Malayalam text and the actions "Open in WhatsApp", "Mark as sent", "Try again",
  "Cancel", each offered only when the screen's table says so.
MOB-ADMIN-OVERVIEW (P7-T13) · owner
- Month stepper, the combined card, one card per branch, a WhatsApp card per number, "Cancelled
  payments this month". Tapping a branch card sets the branch and opens the staff tabs.

LEFT FOR A LATER STAGE
- Nothing. The whole-app check is F18.

CHECKS
- Type-check and lint pass.
- On the mock, device script steps 11 to 16 of docs/13 section 9, at both sizes: a petrol expense with
  a camera photo is saved; an advance changes Pending; a group shows its status and invites can be
  sent; attendance marks are saved; the WhatsApp status matches the web screen for the same sample
  data; the owner's totals match the web overview and switching branch works.
- In mock mode the uploaded photo is shown as the mock's placeholder picture (docs/17 section 2.3).
  Say so in the report: the real upload is checked on the real API.
- Malayalam message text renders with the phone's font (docs/10 section 14, point 3). Report what you saw.
- Every failure text of each screen seen with "fail next"; loading, empty and offline seen.
- responsive-checker: every screen and sheet at 360 × 640 and 412 × 915, font 100% and 130%: Present
  and Absent buttons at least the size docs/10 gives; "Save attendance" stays visible; the petrol fields
  fit; no amount is cut. Report: docs/reports/frontend-F17-responsive-checker.md.

DO NOT
- Build what docs/10 section 1 lists as web only: templates, linking a number, limits, bulk import,
  reports, users, settings, refunds, editing an entry, adding staff, creating a Road Safety Class.
- Request the camera permission before the user presses "Take photo".

DONE WHEN
Every check that could be made passes and no `must fix` is open. P7-T10 to P7-T13 are marked [m] for
what was seen. The report is written and the work is committed locally.

REPORT in the format of frontend-prompt.md section 5, with the device, Android version and font sizes.
```

**Look at it yourself**

- As staff, open Money, press "+", choose Petrol, take a photo of any bill and save.
- Open More → Road Safety Class, open a class and mark two students Present.
- Sign in as the owner: both branches are shown one under the other. Tap one to enter it.

### F18 · The whole Android app: checks and fixes

**You will see:** a report on all 18 Android screens on a small and a large phone, with the text size raised, and the defects fixed.

```text
STAGE F18 · The whole Android app: checks and fixes
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
Prove the Android app as a whole on the mock: every screen and sheet on two screen sizes and two text
sizes, the device script from start to end, roles and branch separation, code against docs/10.

AGENTS AND TASKS, IN THIS ORDER
1. orchestrator
2. qa-tester                     The device script of docs/13 section 9, all 18 steps, on the mock
3. responsive-checker            P7-T15: every screen and sheet, both sizes, both text sizes
4. isolation-and-money-reviewer  Roles and branches on the phone
5. code-reviewer                 apps/mobile against docs/10 and the mobile-builder brief
6. mobile-builder                Fixes; each one re-checked by the checker that raised it
7. orchestrator

READ FIRST
docs/13 sections 8 (T-UI-18) and 9 · docs/10 sections 8, 9, 11 and 12 · docs/17 sections 4 and 5 ·
the reports of F15, F16 and F17

WORK, IN DETAIL
qa-tester
- Run the 18 steps of the device script on the mock, at 360 × 640 and at 412 × 915. For each step write
  pass, fail, or "needs the real API" with the reason (for example comparing with staging, the real
  camera upload, a real share target).
- Aeroplane mode (or "Offline" in the mock controls): the banner appears, no save is possible, and
  nothing is sent later by itself.
- The Android Back button on every screen: one step back, never leaving a half-filled form without a
  warning. Rotation stays locked to portrait.
- Report: docs/reports/frontend-F18-qa-tester.md.
responsive-checker (P7-T15)
- All 18 screens of docs/10 and every sheet, at both sizes, at font size 100% and 130%, signed in as
  staff, instructor and owner. Nothing clipped or overlapping; every target at least the size docs/10
  section 11 gives; the +1 button at least its stated height; every icon-only button has a label for
  screen readers; red is never the only signal.
- Put the screen size and font size back to normal when finished.
- Report: docs/reports/frontend-F18-responsive-checker.md, with a screenshot per defect, the coverage
  table (screen × size × font × role), and a clear line on what was seen on a real phone, on an
  emulator, or not at all.
isolation-and-money-reviewer
- As instructor: no amount on any screen; no field ending _paise in any answer; only own students.
- As staff of one branch: only that branch after sign-in; a request sent with the other branch's slug
  in X-Branch is refused with BRANCH_FORBIDDEN.
- The token is kept only in secure storage, and "Sign out" removes it.
- Every money and class request carries an Idempotency-Key and its button is disabled until the answer.
- Report: docs/reports/frontend-F18-isolation-and-money-reviewer.md.
code-reviewer
- apps/mobile against docs/10: screen texts, validation, endpoints, the web-only list; nothing copied
  from packages/shared; no library outside docs/10 section 2. Report: docs/reports/frontend-F18-code-reviewer.md.
Fixes
- One fix task per `must fix`, done by mobile-builder, re-checked by the checker that raised it.

DO NOT
- Pass a screen that was seen at one size only.
- Build an APK or use any build service in this track. P7-T14 waits for the backend track.

DONE WHEN
No `must fix` is open and every re-check passed. P7-T15 is marked [m] with the note "on the mock",
listing the steps that need the real API. The four checker reports and docs/reports/frontend-F18.md
are written. The work is committed locally.

REPORT in the format of frontend-prompt.md section 5, with the device, Android version and font sizes.
```

**Look at it yourself**

- In the phone's settings, set the font size to the largest and open the app again. No text should be cut off.
- Switch on aeroplane mode and try to save a payment. A red banner says there is no internet, and nothing is saved.
- Press the phone's Back button on a half-filled form: it asks before throwing the entries away.

### F19 · Summary and hand-over

**You will see:** one page that says what works, what was checked, what still needs the backend, and what is needed from you next.

```text
STAGE F19 · Summary and hand-over
Repository: this folder. Follow frontend-prompt.md section 5, AGENTS.md and docs/17-frontend-first.md.

GOAL
Close the frontend-first track honestly, and leave the backend track a list it can work from.
No product code is written in this stage.

AGENTS AND TASKS, IN THIS ORDER
1. orchestrator  Read docs/14 (all marks) and every docs/reports/frontend-*.md
2. architect     Record what the track found out, in the documents
3. orchestrator  Write the summary

WORK, IN DETAIL
architect
- For each "verify at build time" point the track met (docs/00-index.md section 7: V-3, V-4, V-10,
  V-14 to V-20, and the points listed at the end of docs/10), write the result in the owning document
  and mark the point as settled, or leave it open with the reason.
- For each place where builders found the documents wrong or silent and a decision was taken, confirm
  the row in docs/16-decisions-log.md and that no document still states the old value.
orchestrator — docs/reports/frontend-summary.md, with these sections
1. What exists: the 19 stages with their result and date.
2. What was checked: test counts (unit, component, mock, end-to-end on the mock), the web coverage
   table (34 screens × roles × widths), the Android coverage table (18 screens × sizes × fonts).
3. Marks: every task marked [x]; every task marked [m] with, beside it, its acceptance line from
   docs/14 that must pass on the real API, and the API tasks it waits for.
4. Not verified: everything any report listed as not seen or not run, in one list.
5. Open findings: each `should fix` still open, with its reason.
6. What the mock does that the real API will do differently (docs/17 section 2.3), so nobody mistakes
   a mock result for a backend result.
7. Needed from the owner before the backend track: the list of docs/14 section 14, "Before Phase 1".
8. Next: the backend track, phase by phase, turning each [m] into [x] as docs/17 section 6 says.
- Then return docs/14 to its normal rule: note under section 16 that the track is closed, with the date.

DO NOT
- Mark anything [x] that was proved only on the mock.
- Write "everything works". Write what was run and what was seen.

DONE WHEN
docs/reports/frontend-summary.md is written, docs/00-index.md section 7 and docs/16 are up to date,
docs/14 section 16 says the track is closed, and the work is committed locally.

REPORT: the eight sections above, shortened to one screen, then the path of the summary file.
```

**Look at it yourself**

- Read `docs/reports/frontend-summary.md`. Section 3 is the honest list: screens that work on sample data and still have to meet the real backend.
- Section 7 is your own list for the next step.

## 7. After the frontend

- A task marked `[m]` works on sample data. It becomes `[x]` only when the same screen passes its check against the real API (`docs/17-frontend-first.md` section 6). Until then nothing is called finished.
- The mock stays in the repository. It becomes the data source for the web app's component tests.
- The backend is built next, phase by phase, from `docs/14-build-plan.md`: databases, sign-in with Google, the API, the WhatsApp gateway. Ask for the backend prompt file when you are ready.
- The Windows `.exe` is packaged after the site is live. It shows exactly the web screens built here.

While the stages run, three things only you can do:

1. Read the nine Malayalam messages on the Templates screen (stage F10) and note what you want reworded.
2. Collect what the backend needs: a Cloudflare account, a Google Cloud project, the second branch's name, default fees for each licence class, staff Gmail addresses.
3. Try the app on your own phone after F14 (web) and F15 to F17 (Android), and write down anything that feels slow or awkward.

## 8. If something goes wrong

| Problem | What to do |
|---|---|
| `pnpm` is not recognised | Install it: `npm install -g pnpm`, then close and reopen Antigravity |
| The agent uses `npm install` or `yarn` | Tell it: "This is a pnpm workspace. Use pnpm." |
| "Port 5173 is in use" | Another copy is still running. Ask the agent to stop the old dev server, or close its terminal |
| The page is blank | Ask the agent to read the browser console and the terminal, fix the first error, and show you the error it found |
| The agent adds a mocking library, a state library or another animation library | Section 5, rule 7. It must remove it or get the architect's decision first |
| The agent starts writing API or database code | Section 5, rule 6. Not in this track |
| The agent says a screen is done but you see a broken layout | Tell it the screen, your screen width and what is wrong, and ask for the `responsive-checker` to check that screen again |
| Expo Go cannot reach the computer | Same Wi-Fi for both; allow Node.js through the Windows firewall when asked; then reload in Expo Go |
| The agent wants to run `eas build` or sign in to Expo | No. Section 5, rule 12 |
| The agent asks to build Android locally with Gradle | Not from this folder: its path has spaces. `docs/17-frontend-first.md` section 4 |
| Two documents disagree | "Act as architect, settle it with the doc-change skill, then continue." |
| A stage was interrupted | New conversation: "Read frontend-prompt.md and continue stage F##. Read docs/reports/frontend-F##.md and docs/14-build-plan.md first." |

