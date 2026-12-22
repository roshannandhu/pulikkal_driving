# Frontend prompts for Antigravity

Pulikkal Motor Driving School ERP. These prompts build the interface first: the **web software** at every screen size (the Windows `.exe` shows the same screens) and the **Android app**. Both run on sample data from a mock API until the backend exists.

There are 19 stages. Each stage has one prompt. Run them in order, one per conversation.

The prompts say who does what and how it is checked. Exact sizes, colours, timings and texts stay in `docs/`. If this file and a document in `docs/` ever differ, the document is right.

> **Continuing in OpenCode?** Antigravity stopped at its usage limit during stage F07. Stages F07 to F19 are now run in small steps, with OpenCode and a free model. Go to **Part B** at the end of this file (search for `PART B`). Sections 1 to 8 below are Part A, kept as they were: Part B was cut from them, and they still work with Antigravity.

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
  pulikkalmotor.pdf (repository root) with a one-off tool run. Nothing is added to package.json for it.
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
- As instructor: no note, document or message on any reachable screen or in any answer, and no amount except each own student's balance and extra class fee and the receipt of a fee they record (D-073).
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
  completed / total. Not completed first, then by name. The only money requested is each student's balance and extra class fee (D-073).
MOB-CLASS-TAP (P7-T05) · instructor for own students, staff, owner
- The large ring with the count, the hours line, the date choice (chips Today and Yesterday for an
  instructor; a date field for staff), the +1 button (full width, at least the height docs/10 gives),
  "Reduce by 1", the history.
- +1: one key per request body (the class date), kept across closing and reopening, and a changed date gets a new key (D-084, D-082), the button disabled until the answer; then M-class-tick, the haptic and the
  toast. The same-day confirm sheet. "Reduce by 1" with a reason. M-course-complete when the answer
  says so. A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it.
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
  sees only own students and no amount but their balances (D-073); +1 moves the ring with a vibration, −1 asks for a reason.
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
- As instructor: no amount on any screen and no field ending _paise in any answer, except each own student's balance and extra class fee and the answer of EP-PAY-09 (D-073); only own students.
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

# PART B · Continuing in OpenCode, step by step

Antigravity reached its usage limit during stage F07. From here the build continues in **OpenCode** with the free DeepSeek model. That model is weaker than the one Antigravity used, so the remaining work is cut into small steps. One step is one new OpenCode session.

Part A (sections 1 to 8 above) is kept unchanged. It is what the steps were cut from, and it still works with Antigravity when its limit is back. Do not run a Part A stage prompt and Part B steps for the same stage.

## B1. Where the build stands

Measured on 21 December 2026, on the files as Antigravity left them.

| Stage | State |
|---|---|
| F01 to F06 | Done and committed (7 local commits). Workspace, shared package, mock API, all 35 design-system components, motion, signature moments. Reports are in `docs/reports/` |
| F07 | **Written, never finished.** About 4,000 lines are uncommitted: the login page in all its variants, sidebar, top bar, bottom navigation, branch switcher, profile menu, guards, the not-found and error views, the mock controls page, one test file. No stage report, no checker report, no marks, no commit |
| F08 to F19 | Not started. Every later address already exists as a guarded "Page not found" placeholder |

| Check, run now | Result |
|---|---|
| `pnpm lint` · `pnpm typecheck` | Both clean |
| `pnpm test` | 16 files, 98 tests passed, 0 failed |
| Production build | Builds. It holds no mock code, no developer page and no local sign-in (T-MOCK-03) |
| Scripted screen check (`pnpm e2e:mock`, new) | 60 cases · 31 pass · **29 fail**, from the six causes below |
| First load (JavaScript, gzipped) | 249.2 kB for the app plus 4.9 kB for the login page = **254.1 kB**. The limit in `docs/08` section 5 is 250 kB |
| Build plan | 16 tasks `[x]` · 1 task `[m]` · 126 open |

The causes behind the 29 failing cases. Each one was tried with its fix before it was written down here.

| # | What is wrong | Where | Step |
|---|---|---|---|
| 1 | A signed-out visitor at an unknown address never sees "Page not found". The loader stays, and the app asks who is signed in over and over | `apps/web/src/features/auth/api.ts` | F07-S02 |
| 2 | The profile button's name for screen readers does not contain the letters drawn on it | `apps/web/src/components/shell/TopBar.tsx` | F07-S02 |
| 3 | Grey text sits directly on the grey page background (contrast 4.47, the rule is 4.5) | `apps/web/src/features/dashboard/pages/home-placeholder.page.tsx` | F07-S02 |
| 4 | A select that shows its placeholder is too pale to read (contrast 2.5) | `apps/web/src/components/ui/Select.tsx` | F07-S03 |
| 5 | A table that scrolls sideways on a phone cannot be reached with the keyboard | `apps/web/src/components/ui/DataTable.tsx` | F07-S03 |
| 6 | On a phone, chips, the small button, narrow options of the segmented control and a checkbox with a hidden label can be tapped only in an area smaller than 44 × 44 px. Every later screen that uses them would fail the same check | `Badge.tsx`, `Button.tsx`, `SegmentedControl.tsx`, `Checkbox.tsx` in `apps/web/src/components/ui` | F07-S04 |

Added for this part, by Claude Code, and not yet committed (step F07-S01 commits it):

| File | What it is |
|---|---|
| `e2e/` | The scripted screen check. It opens every screen in `e2e/screens.ts` in mock mode at 360, 768, 1024, 1280 and 1920 px. It fails on sideways scroll, on the wrong layout for the width, on a control smaller than 44 × 44 px on a phone, and on a serious accessibility fault. It saves a picture of every screen at every width in `docs/reports/screens/` |
| `.opencode/commands/step.md` | The `/step` command |
| `opencode.json` | Keeps your global design skills (`ui-ux-pro-max`, `ckm-…`) out of this project, because they would fight this project's own design system. Refuses `git push`, `git reset --hard` and `git clean` |
| `docs/reports/frontend-steps.md` | The list of steps. The model ticks each one when it is finished |
| Decisions D-069 to D-072 in `docs/16` | Why the work is in steps, the scripted check, and two small corrections the check found |

## B2. How to run a step in OpenCode

1. Open a terminal in `E:\IMP PROJECT 2\driving` and type `opencode`.
2. Choose the model with `/models`. On this computer the free DeepSeek model is listed as `opencode/deepseek-v4.1-flash-free`; that one was tried with this file and found the right parts of it. The Cloudflare one, `cloudflare-workers-ai/@cf/deepseek-ai/deepseek-v4.1-flash-1214`, was not tried; it may need a Cloudflare account.
3. Type `/step next`. The model finds the first unticked step, reads its rules, its card and its recipe, does the work, runs the checks, ticks the step, commits, and prints a short report.
4. Start a **new session** (`/new`) and type `/step next` again. One step, one session: the model works worse as its memory fills.
5. To run one named step: `/step F08-S05`.
6. When the last step of a stage is done, look at the result yourself: the pictures in `docs/reports/screens/`, the stage report `docs/reports/frontend-F##.md`, and the "Look at it yourself" list of that stage in Part A.

If your OpenCode does not show the `/step` command, type this line instead, with the step you want: `Read .opencode/commands/step.md and do what it says for step F08-S05.`

| If this happens | Do this |
|---|---|
| The report says `blocked`, and the reason is a question about the documents | The free model must not decide that. Give the question to a stronger tool (Claude Code, or Antigravity when its limit is back): "Act as architect, settle it with the doc-change skill." Then open `docs/reports/frontend-steps.md`, change that step's `[!]` back to `[ ]`, and type `/step next` |
| The report says `blocked` after the same error twice | New session, `/step <the same step>`. If it fails again, give that one step to a stronger tool. The steps marked ★ in section B5 are the likeliest: F07-S05, F08-S04, F12-S05, F15-S01 |
| The free model's limit is reached in the middle of a step | Later: new session, `/step <the same step>`. The rules tell the model to carry on from the changes that are already there |
| The model changed files it should not have, or made a mess | Look with `git status` and `git diff`. To throw away everything since the last commit, type these yourself (the model is not allowed to): `git restore .` then `git clean -fd` |
| The model starts reading all of `frontend-prompt.md`, or starts the next step by itself | Stop it (Esc), new session, `/step next` |
| "Port 5183 is in use" during the screen check | An old check is still running. Close the terminal that started it, or restart the computer's terminal |
| The model wants to install a package the step does not name, build the backend, or skip a test | Answer no. Rules 7, 8 and 10 of section B3 |
| You want to see the app yourself | `pnpm dev:mock`, then open `http://localhost:5173` in Chrome. Sign in with the "Local sign-in" list |

There are 126 steps. A step takes the free model between a few minutes and half an hour.

## B3. Rules for the model

The model reads this section at the start of every step. The twelve rules of `AGENTS.md` also apply; these add to them.

<!-- RULES -->
**You are doing ONE step of a large build.** Other sessions did the steps before yours and will do the steps after. Your whole job is on your step card.

1. **One step.** Do what your card says. When it is done, stop. Never start the next step.
2. **Look before you start.** Run `git status --short` first. If files are changed but not committed, an earlier attempt at this same step stopped half-way: read `git diff`, then carry on from there. Do not throw those changes away.
3. **Read before you write.** Open and read every file you will change, and every file your card lists under "Imitate". Never guess what a file contains.
4. **Read only what the card names.** `frontend-prompt.md` and the files in `docs/` are long. Open only the sections under "Read only" on your card. Find a section by searching for its heading, for example `### SCR-DUES` in `docs/09-web-app-screens.md`, and read to the next heading of the same level.
5. **The documents decide.** A size, a colour, a label, a field name, an endpoint or an error code comes from the section your card names, never from memory. If the code and a document differ, the document is right. If your card and the document differ on a detail, the document is right too: follow it, and say so under "Needs".
6. **Texts are copied letter for letter.** Every title, label, button, empty-state text, toast and error message is copied from the screen's section in `docs/09` (or `docs/10` for Android). Never write, translate or shorten Malayalam text yourself: it comes from the API answer or from `packages/shared/src/template-defaults.ts`.
7. **No new package.** Run `pnpm add` only when your card says so, and only for the package it names.
8. **Never delete or weaken a test.** No `.skip`, no `.only`, no changed expected value to make a test pass. If a test fails, the code is wrong or the step is not finished.
9. **Stop instead of guessing.** Stop and report `blocked` when: the same command fails twice with the same error; a document is silent; two documents disagree; the card names a file or function that does not exist. Give the exact error or the two places that disagree. Do not change any file in `docs/` to make them agree.
10. **Mock mode only.** Write nothing under `apps/api`, `apps/wa-gateway` or `apps/desktop`, no migration, and nothing that calls a real service. No account, no upload, nothing published.
11. **Stay in your role's folders.** Your card names one role. Change only that role's folders (table below). If another folder needs a change, do not make it: write it under "Needs" in your report. A card may allow one named exception.
12. **Smallest change.** Change only what the card asks for. Edit the lines that must change; never rewrite a whole existing file. Do not rename, reformat or tidy other code. Add no feature, option or setting the card does not name.
13. **"Left out" means left out.** A control listed under "Left out" is built by a later step. Do not build it, and do not draw a switched-off copy of it.
14. **Money.** Amounts are whole paise in fields ending `_paise`. A screen never adds, subtracts or compares amounts itself: that arithmetic is written once in `packages/shared/src/money.ts`, with unit tests, and a screen calls it only for a preview or a check that `docs/09` or `docs/10` names. A screen may compare an amount with zero only to choose a label, or to show, hide or disable a line, a button or a field. Every saved or shown result (totals, balances, statuses, receipt amounts) comes from the API answer or from a refetch, never from a figure the screen computed. A preview is labelled as a before-saving figure and is replaced by the answer. Show an amount with `formatINR` from `@pulikkal/shared`. Rupees become paise in one place only, inside CMP-MoneyField.
15. **Branch and roles.** Never put a branch in a request body or a query: `apps/web/src/lib/api.ts` sets the `X-Branch` header from the address. An instructor never sees an amount and never calls a money endpoint.
16. **No sub-agents and no skills.** Do not start another agent or a task tool. Do not load a skill. Your procedure is the recipe your card names.
17. **Commands.** This folder's path has spaces: put it in quotes whenever you type it. Use `pnpm`, never `npm install` or `yarn`. Never run: `git push`, `git reset`, `git clean`, `git restore`, `git checkout` on a file, `git stash`, `git commit --no-verify`, `rm -rf`, `eas`, `expo login`. Never start `pnpm dev` or `pnpm dev:mock`: they never end, and the checks start their own server.
18. **Hands off these files:** `frontend-prompt.md`, `AGENTS.md`, `opencode.json`, everything in `.opencode/`, `eslint.config.mjs`, `e2e/responsive.spec.ts`, `e2e/support.ts`. In `docs/` you may only tick boxes and write reports, and only when your card says so.
19. **Honest report.** Run the commands and give the numbers. Never write that something works when you did not run it. Say plainly what no test and no script covers, so the owner knows what to look at.
20. **Finishing a step,** in this order:
    1. Run `pnpm lint`, `pnpm typecheck` and `pnpm test`. All three must pass.
    2. Run the other commands under "Done when" on your card.
    3. In `docs/reports/frontend-steps.md` change your step's `- [ ]` to `- [x]` and add today's date at the end of the line.
    4. Commit: `git add -A`, then `git commit -m "<the Commit line of your card>"`.
    5. Print the step report below, and stop.

If you are blocked: change your step's `- [ ]` to `- [!]` in `docs/reports/frontend-steps.md` and add the reason in a few words. Leave your changes in the files, commit nothing, print the report with `Result: blocked`.

Roles and their folders:

| Role | May change |
|---|---|
| `contracts-builder` | `packages/shared/**` (not `permissions.ts`, `tokens.ts`, `template-defaults.ts`) · `packages/mock-api/**` |
| `web-builder` | `apps/web/**` except `src/components/ui`, `src/components/motion` and `src/styles` · its own screens' entries in `e2e/screens.ts` |
| `design-system-builder` | `apps/web/src/components/ui/**` · `apps/web/src/styles/**` |
| `motion-builder` | `apps/web/src/components/motion/**` |
| `mobile-builder` | `apps/mobile/**` |
| `qa-tester` | `e2e/**` (not the two files of rule 18) · test files anywhere |
| `content-writer`, `code-reviewer`, `isolation-and-money-reviewer`, `responsive-checker` | Nothing. They read, and write findings into a report in `docs/reports/` |
| `orchestrator` | `docs/reports/**` · the tick boxes and dates in `docs/14-build-plan.md` |

The brief of each role is `docs/agents/<role>.md`. Read it when your card says so.

The step report:

```text
Step:      F08-S09
Result:    done | blocked
Changed:   one file per line
Commands:  pnpm lint → clean · pnpm typecheck → clean · pnpm test → 131 passed, 0 failed · pnpm e2e:mock --grep SCR-STUDENTS → 10 passed
Not seen:  what no test and no script covers, for the owner to look at
Needs:     nothing | a change needed in another role's folder | the exact question about the documents
Next:      F08-S10
```
<!-- END RULES -->

## B4. Recipes

A recipe is the fixed way to do one kind of step. A card names its recipe. The model reads that recipe and does its numbered points in order.

<!-- RECIPE R-FIX -->
#### R-FIX · change named lines in existing files

1. For each numbered fix on your card: open the file and find the text given as "now". Replace it with the text given as "change to". Change nothing else in that file.
2. Spaces at the start of a line do not matter: keep the indentation the file already has. If the "now" text is not in the file at all, do not search for something similar and do not improvise. The file has changed since the card was written: report `blocked` and quote what you found instead.
3. Write the test your card names, beside the file it tests.
4. Run the commands under "Done when". Then finish as rule 20 says.
<!-- END RECIPE R-FIX -->

<!-- RECIPE R-SCHEMA -->
#### R-SCHEMA · shared schemas and client functions (role: contracts-builder)

Folder: `packages/shared/src`. Imitate `schemas/admin.ts`, `schemas/admin.test.ts`, and the `epAdm…` methods in `client.ts`.

1. Read the parts of `docs/05-api-reference.md` on your card. Also read, in its section 1, the rows Lists, Unknown fields, Money and Dates.
2. Write the schemas in the file your card names (`schemas/<module>.ts`).
   - Start with `import { z } from 'zod';`. Reuse what `schemas/common.ts` already has: `positiveIntIdSchema`, `isoDateSchema`, `monthSchema`, `methodSchema`, `roleSchema`, `refSchema`, `studentRefSchema`, `branchRefSchema`, `auditEntrySchema`, `createListResponseSchema(item)`.
   - One schema for each data shape, each request body, each query and each answer. Every name ends in `Schema`: `studentSchema`, `createStudentRequestSchema`, `studentsQuerySchema`, `studentResponseSchema`.
   - Every object ends with `.strict()`. Field names are exactly those of `docs/05`. A field written `name?` there is `.optional()`. A type written `| null` there is `.nullable()`.
   - A money field ends in `_paise` and is `z.number().int()`.
   - A query arrives as text, so every field of a query schema is a string schema (look at `adminUsersQuerySchema`). A list query also allows `limit` and `cursor`.
   - A limit that `docs/05` writes ("1 to 200", "max 50 per call", "at least 2 characters") goes into the schema.
3. Add one type for each schema to `types.ts`, the way the others are there: import the schema at the top, then `export type Student = z.infer<typeof studentSchema>;`.
4. Export the new file in two places: the line `export * from './schemas/<module>';` in `index.ts`, and the line `"./schemas/<module>": "./src/schemas/<module>.ts"` inside `exports` in `packages/shared/package.json`.
5. Add one client method for each endpoint to `client.ts`, inside the object that `createApiClient` returns, under a comment that names the `docs/05` section.
   - Name: the endpoint ID in camel case. `EP-STU-01` is `epStu01`. `EP-PAY-02` is `epPay02`.
   - Arguments in this order: the path values (`id: number`), then `body` or `query`, then `requestOptions?: RequestOptions`.
   - The call is `request({ method, path, body, schema, requestOptions })`, with `query` in place of `body` for a query. `schema` is the answer's schema.
   - An answer with status 204 has no body: pass `allowNoContent: true` and return `Promise<void>`.
   - The path is the one `docs/05` writes, with the values put in: `` `/api/students/${id}` ``.
   - An endpoint marked "Idem" needs nothing more here. The caller passes `requestOptions.idempotencyKey`.
6. Open `permissions.ts` and check that each endpoint of your card has a row with the roles `docs/05` gives. Do not edit that file. A missing or different row goes under "Needs" in your report.
7. Tests.
   - `schemas/<module>.test.ts`: for each schema, a correct sample parses; the same sample with one extra unknown field is refused; one wrong value is refused (a negative amount, the date `2026-13-40`).
   - `client.test.ts`: for each new method, one test of the HTTP method, the path, and the body or query it sends. Imitate the tests already in that file.
8. Run `pnpm --filter @pulikkal/shared test`. Then finish as rule 20 says.

Not in this recipe: a mock route (that is R-MOCK), a screen, a hook, or any check that `docs/05` does not put in the schema.
<!-- END RECIPE R-SCHEMA -->

<!-- RECIPE R-MOCK -->
#### R-MOCK · mock routes and sample rows (role: contracts-builder)

Folder: `packages/mock-api/src`. Imitate `routes/admin.ts` for a route file, and the top of `mock-api.test.ts` for a test file.

1. Read `docs/17-frontend-first.md` from the heading `## 2. The mock API` to the end of section 2.5. Read the `docs/05` entries and the rows of `docs/13` section 2 that your card names.
2. Data.
   - In `seed.ts`, add the module's lists to `BranchSeed` and fill them inside `buildSeedData(dataset)`. Data set `seed` holds exactly the rows of `docs/13` section 2. Data set `demo` holds `seed` plus the rows `docs/17` section 2.5 lists for this module. Data set `empty` holds none of them.
   - In `store.ts`, add the same lists to `BranchStore`, with a next-ID counter for each list, and copy them in `createStore`.
   - A date written "today + n" in `docs/13` is worked out from the clock, never typed as a fixed date.
3. Routes. Create `routes/<module>.ts` with `export const <module>Routes: RouteEntry[] = [ … ]` and add it to `ROUTES` in `routes/index.ts`. One entry for each endpoint:
   - `ep`, `method`, and `path` exactly as `docs/05` writes it, with `:id` for a path value;
   - `branchScoped: true` for every endpoint of `docs/05` sections 7 to 17;
   - `request` (the body schema) or `query` (the query schema), and `response` (the answer schema);
   - `status: 204` when `docs/05` says the answer is 204;
   - `run(context)`.
4. Inside `run`, keep to `docs/17` section 2.3. The mock is a stand-in for screens, not a second backend.
   - A read is a filter, a sort, a page and a sum over the store. A list takes `limit` (default 50) and `cursor`, and answers `{ items, next_cursor }`.
   - A write does the least that makes the screen right: add or change the row, work out `paid_paise` and `completed_classes` again by adding up the rows, and append an activity entry.
   - Enforce no rule of `docs/04` or `docs/06`. The only errors a route throws itself are `NOT_FOUND` for an unknown ID and what the request schema refuses. Throw as `routes/admin.ts` does: `throw new MockHttpError({ status: errorStatus('NOT_FOUND'), code: 'NOT_FOUND', message: errorMessage('NOT_FOUND') })`. Every other error is shown on a screen with the "fail next" control, not by your code.
   - Session, role and branch are already checked by `handle.ts` before `run` is called. Use `context.branch` (this branch's data), `context.user` and `context.now`.
   - When `context.user.role` is `instructor`, answer with the instructor's shape only: own students, no field ending `_paise`, no notes, no documents. `handle.ts` refuses an answer that breaks this.
   - Where the real endpoint would queue a WhatsApp message, return the `message` value found by the plain look-ups of `docs/17` section 2.3, rule 2.
5. Tests, in a new file `routes/<module>.test.ts`.
   - Copy the `beforeEach` of `mock-api.test.ts` (test clock, no remembered user, `controls.set({ data, speed: 'instant', offline: false, failNext: null })`).
   - T-MOCK-01: for each data set (`seed`, `demo`, `empty`) call each new route once through `handle` with a valid request, as a role that may use it: `headers: { Authorization: 'Bearer mock.staff.a@test' }`. For the owner add `'X-Branch': 'pulikkal'`. Expect a 2xx status. `handle` itself checks every answer against the entry's `response` schema.
   - The numbers your card names, for example a sample student's balance from `docs/13` section 2.
   - In `mock-api.test.ts`, delete from the list `NOT_YET_IMPLEMENTED` the endpoint IDs you built. T-MOCK-02 then proves that each has a route.
6. Run `pnpm --filter @pulikkal/mock-api test`. Then finish as rule 20 says.
<!-- END RECIPE R-MOCK -->

<!-- RECIPE R-LIB -->
#### R-LIB · one helper file with unit tests

1. Read the rule IDs and sections on your card.
2. Write the functions in the file your card names. They are pure: the same input gives the same output, with no network call. A helper in `packages/shared` uses no browser object either.
3. Write the unit tests beside the file. A test names the case it proves in its title: `it('T-IMP-01 maps the headers of the sample file', …)`.
4. A new file in `packages/shared/src` is exported in two places: a line in `index.ts`, and a line in `exports` in `packages/shared/package.json`.
5. Run the package's tests (`pnpm --filter @pulikkal/shared test`, or `pnpm --filter @pulikkal/web test`). Then finish as rule 20 says.
<!-- END RECIPE R-LIB -->

<!-- RECIPE R-SCREEN -->
#### R-SCREEN · one new web screen, or one part of it (role: web-builder)

Everything is under `apps/web/src`.

1. Read the sections on your card. Read the table under `## 2. Conventions` in `docs/09-web-app-screens.md`. A screen's section has the headings Purpose, Roles, Desktop layout, Phone layout, Components, Actions, States, Validation messages: build what each one says.
2. Read the code you will reuse: `lib/api.ts`, `lib/query-keys.ts`, `lib/error-handler.ts`, `lib/idempotency.ts`, `features/auth/api.ts`. For each `CMP-` component the screen names, read its file `components/ui/<Name>.tsx` for its props, and look at how `components/ui/gallery.page.tsx` uses it.
3. Where files go:
   - a screen: `features/<module>/pages/<name>.page.tsx`. A dialog screen: `features/<module>/components/<name>.dialog.tsx`;
   - the module's hooks: `features/<module>/api.ts`. It is the only file of the module that uses `api`;
   - English labels for enum values: `features/<module>/labels.ts`;
   - a part used only by this module: `features/<module>/components/<Name>.tsx`, one component per file;
   - a test sits beside its file: `<name>.page.test.tsx`.
   Import a component from its own file (`../../components/ui/Button`), never from `components/ui/index.ts`.
4. Hooks, in `api.ts`. The branch slug comes from the address, the keys from `queryKeys`, the call from `api`:

   ```ts
   import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
   import { useParams } from 'react-router';
   import { api } from '../../lib/api';
   import { queryKeys } from '../../lib/query-keys';

   // A list that loads page by page
   export function useDues(filters: DuesFilters) {
     const { slug = '' } = useParams();
     return useInfiniteQuery({
       queryKey: queryKeys.branch(slug).dues(filters),
       queryFn: ({ pageParam }) => api.epPay06({ ...filters, cursor: pageParam }),
       initialPageParam: undefined as string | undefined,
       getNextPageParam: (last) => last.next_cursor ?? undefined,
     });
   }

   // One record
   export function useStudent(id: number) {
     const { slug = '' } = useParams();
     return useQuery({
       queryKey: queryKeys.branch(slug).studentDetail(id),
       queryFn: () => api.epStu03(id),
     });
   }

   // A change. Afterwards, refetch every name docs/09 section 2.2 lists for the endpoint.
   export function useArchiveStudent() {
     const { slug = '' } = useParams();
     const queryClient = useQueryClient();
     return useMutation({
       mutationFn: (input: { id: number; reason: string }) =>
         api.epStu05(input.id, { reason: input.reason }),
       onSuccess: () => {
         for (const name of ['students', 'dues', 'dashboard', 'groups']) {
           void queryClient.invalidateQueries({ queryKey: [...queryKeys.branch(slug).all, name] });
         }
       },
     });
   }
   ```

   No endpoint path is typed in a page or a component. A page calls hooks; a hook calls `api`.
5. The page.
   - Filters live in the address: read them with `useSearchParams`, write them with `setSearchParams(next, { replace: true })`. A search box waits 300 ms after the last key before it writes.
   - A list shows the first page of 50, then CMP-LoadMore until `next_cursor` is null.
   - Wherever a student's name is shown, CMP-LPlate stands beside it.
   - What the signed-in person may do comes from the role: `useMe()` gives the user, `isRoleAllowed('EP-WA-03', role)` from `@pulikkal/shared` says whether to show a control.
6. States. Each list has three, with the texts of the screen's "States" line: loading (CMP-Skeleton in the shape of the rows, never a spinner for a list), empty (CMP-EmptyState with the screen's text and button), and failed to load (CMP-EmptyState with "Try again" calling `refetch`). A page for one record whose load answers `NOT_FOUND` shows `NotFoundPage` from `features/errors/pages/not-found.page`.
7. Actions. One row of the screen's "Actions" table is one mutation hook.
   - On an error call `handleApiError(error, context)`. Put the screen's own texts in `ruleMessages` (`{ AMOUNT_EXCEEDS_BALANCE: 'the text from docs/09' }`). `onFieldErrors` puts each message under its field. `onRuleError` shows the message inside the dialog, above the buttons.
   - `onConfirmRequired(items)`: open CMP-ConfirmDialog titled "Please confirm", with the screen's text for each code and the buttons "Go back" and "Continue anyway". "Continue anyway" sends the same request again with `confirm: items.map((item) => item.code)` added to the body.
   - An endpoint marked "Idem" in `docs/05`: take `const idem = useIdempotencyKey()` when the dialog first opens. Send with `withIdempotencyRetry(() => api.epPay02(id, body, { idempotencyKey: idem.getKey() }))`. Keep one key per request body across closing and reopening, call `idem.rotateAfterServerResponse()` only when the key is dropped, and give a changed body a new key (D-084, D-082). A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it.
   - The saving button shows its loading state and is disabled while the request runs. It is also disabled while `useIsOffline()` from `lib/app-status` is true.
   - Never change a number on screen before the answer arrives. Never retry a failed save by itself.
   - After success: the toast text of the Actions row (`toast` from `components/ui/Toast`), then what the row says happens next.
8. Forms use `react-hook-form` with `zodResolver` and the shared request schema of the endpoint. Errors show under the field on blur and on submit. A form that was changed asks "Discard changes?" before it closes.
9. Layout.
   - Build with the components. Do not hand-build a table, a dialog, a field or a badge.
   - Below 768 px CMP-DataTable draws cards from each column's `card` role; the table in `docs/07` section 7 gives the roles for each list. CMP-Dialog becomes a bottom sheet by itself.
   - Colours and sizes come from the existing classes. Type no hex colour and no pixel colour.
   - Text that sits directly on the grey page background uses `text-text` or `text-text-secondary`. `text-text-muted` is only for text inside a white card.
   - Movement: use a pattern only where the screen's section names one, through the files in `components/motion`. Never import `motion/react` in a feature file.
   - A row of chips or buttons that can wrap onto a second line keeps at least 8 px between them (`gap-2`), as `docs/07` section 11, rule 7 asks.
   - Text that came from a person (a name, a note) is rendered as plain text.
10. Route. In `app/router.tsx`, replace the placeholder of this path. Keep the same role list and the same redirect function the placeholder had:

    ```tsx
    {
      path: 'dues',
      lazy: async () => {
        const { DuesPage } = await import('../features/payments/pages/dues.page');
        return {
          Component: () => (
            <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
              <DuesPage />
            </RequireRole>
          ),
        };
      },
    },
    ```

    A dialog screen has no route of its own. It opens from the query string your card names.
11. Screen check. Add the screen to `e2e/screens.ts`, under a comment with the stage: one entry for each role that may open it (`as: 'owner'`, `as: 'staff'`, `as: 'instructor'`; the owner opens branch pages under `/b/pulikkal/…`), with `frame: true` and `ready` set to a selector that is visible when the data is shown, for example `'#main-content h1'`. For a list screen add one more entry with `data: 'empty'`. For a dialog screen, the address includes its query string and `ready` is `'[role="dialog"]'`.
    Run `pnpm e2e:mock --grep <screen ID>`. Every case must pass. A failure names the check: T-UI-01 means something is wider than the window at that width; T-UI-03 lists each control that is too small, with its size; T-UI-16 names the accessibility rule and the element. Fix the screen, never the check.
    One exception. If the failure comes from a component itself, it fails in the component gallery too: run `pnpm e2e:mock --grep DEV-COMPONENTS` to see. Then do not change that component (it belongs to another role). Write the failure under "Needs", and the step counts as done without that one check. The stage's check step fixes it.
12. Tests, beside the page, using `setupMockApp()` and `renderAt(path, email)` from `test-utils.tsx` (step F07-S06 made them): the tests your card names. Reach a failure with the mock control `controls.set({ failNext: { on: 'save', code: 'AMOUNT_EXCEEDS_BALANCE' } })`, an empty list with `data: 'empty'`, a slow load with `speed: 'slow'`.
13. Finish as rule 20 says.
<!-- END RECIPE R-SCREEN -->

<!-- RECIPE R-EXTEND -->
#### R-EXTEND · add controls to a screen that already exists (role: web-builder)

1. Read the whole page file you are going to change, its hooks file `api.ts`, and its test file.
2. Read the sections on your card. In the screen's section of `docs/09`, read again only the parts your card names.
3. Add what the card lists and nothing else. New hooks go into the module's `api.ts`. Follow points 4 to 9 of recipe R-SCREEN for hooks, states, actions, forms and layout.
4. Do not move, rename or rewrite what is already on the screen. Add beside it.
5. Add the tests your card names to the screen's test file. The tests already there must still pass unchanged.
6. Run `pnpm e2e:mock --grep <screen ID>`. If the new control opens a dialog from a query string, add an entry for that address to `e2e/screens.ts`.
7. Finish as rule 20 says.
<!-- END RECIPE R-EXTEND -->

<!-- RECIPE R-CHECK -->
#### R-CHECK · check a finished stage, write its report, mark its tasks (role: orchestrator)

You act as the checkers the stage names. You have no browser: say so in the report, and never write that a screen looks right.

1. Read `docs/17-frontend-first.md` section 5 (heading `## 5. The` …), the stage's row in the table of `docs/14-build-plan.md` section 16, and the "CHECKS" block of the stage in Part A of `frontend-prompt.md` (search for `STAGE F09`, then `CHECKS`).
2. Run and write down the numbers:
   - `pnpm lint` · `pnpm typecheck` · `pnpm test`
   - `pnpm e2e:mock` (the whole screen check)
   - `pnpm --filter @pulikkal/web build`. The first load is the gzip size of `index-….js` plus the gzip size of `login.page-….js`, as the build prints them. The limit is 250 kB.
3. Run each search. Each must find nothing, except what is written beside it:
   - `git grep -n "'/api/" -- apps/web/src/features` · allowed: the one line in `features/auth/pages/login.page.tsx` that opens the desktop finish address
   - `git grep -n "@pulikkal/mock-api" -- apps/web/src` · allowed: `main.tsx`, files in `dev/`, `test-utils.tsx`, files ending `.test.tsx`
   - `git grep -nE "#[0-9a-fA-F]{6}\b" -- apps/web/src/features apps/web/src/components/shell`
   - `git grep -nE "<motion\.|\bmotion\.(div|span|button|li|ul|svg|path|circle|p|g|section)" -- apps/web/src`
   - `git grep -nE "_paise\s*[-+*/]|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/web/src` · money worked out in the web app
   - `git grep -n "localStorage" -- apps/web/src` · allowed: `lib/storage.ts`, `components/motion/MotionProvider.tsx`, test files
   - `git grep -nE "components/ui'|components/ui/index" -- apps/web/src`
   - `git grep -nE "\.(skip|only)\(" -- apps packages e2e`
   - `git grep -nE "console\.log|debugger" -- apps/web/src packages`
   - after the build: search the folder `apps/web/dist` for `__PULIKKAL_MOCK_API__` and for `/api/test/session` (T-MOCK-03)
   - the extra searches on your card
4. A finding is `must fix` when a rule of `AGENTS.md` or a "DO NOT" line of the stage is broken, a test or check fails, or a text differs from `docs/09`. Anything else is `should fix`.
5. A `must fix` that needs fewer than about 20 changed lines inside one role's folders: fix it now, say which role you acted as, and run the checks again. A larger one: do not fix it. Report `blocked` and list the findings.
6. Write `docs/reports/frontend-F##.md`:
   - the stage report in the format of Part A section 5 (search for `Stage:            F04`);
   - one section for each checker the stage row names (`responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer`, `qa-tester`): what was checked and how, then the findings, most serious first, each with file, line and `must fix` or `should fix`;
   - "Pictures to look at": the files in `docs/reports/screens/` for this stage's screens;
   - "Nobody has looked yet": everything a script cannot judge. Copy the stage's "Look at it yourself" list from Part A.
7. Mark the stage's tasks in `docs/14-build-plan.md` as your card says: in the task's row change `| [ ] |` to `| [x] 2026-12-22 |` or `| [m] 2026-12-22 |`, with today's date. Mark nothing while a `must fix` is open.
8. Finish as rule 20 says.
<!-- END RECIPE R-CHECK -->

<!-- RECIPE R-E2E -->
#### R-E2E · end-to-end flows on the mock (role: qa-tester)

Folder: `e2e/`. Read `e2e/support.ts` and `e2e/responsive.spec.ts` first, and reuse their helpers (`signInBeforeLoad`, `goInApp`, `watchErrors`).

1. Read the rows of `docs/13-testing-and-qa.md` section 10 that your card names, and `docs/agents/qa-tester.md`.
2. One file for each flow: `e2e/flows/t-e2e-03.spec.ts`. The test title starts with the ID: `test('T-E2E-03 record a payment, open the receipt, open the print view', …)`.
3. Each test starts on `/dev/mock`, sets the mock with `window.__mock.set({ data: 'seed', speed: 'instant' })`, then moves with `goInApp`. A full reload puts the sample data back.
4. Find elements by role and visible text (`page.getByRole('button', { name: 'Record payment' })`). Do not use CSS class names.
5. Assert what `docs/13` puts in the "Expected" column, no less.
6. A step that one browser tab's mock cannot carry (another signed-in person, a real phone) is not faked: mark that one assertion with `test.fixme` and the reason, and list it in the report.
7. Run `pnpm e2e:mock --grep T-E2E`. Each flow runs at three widths. A test that fails now and then is a defect: find the cause, never add a retry.
8. Finish as rule 20 says.
<!-- END RECIPE R-E2E -->

<!-- RECIPE R-REVIEW -->
#### R-REVIEW · read and report, change nothing

1. Read the brief of your role, `docs/agents/<role>.md`, and the sections on your card.
2. Go through the files your card names, in the order it gives.
3. Write findings into the report file your card names: one row for each finding with file, line, what is wrong, what the document says, and `must fix` or `should fix`. Then list what you checked and found sound. Then what you could not check.
4. Change no code and no document. Finish as rule 20 says (your commit holds only the report and the tick).
<!-- END RECIPE R-REVIEW -->

<!-- RECIPE R-ANDROID-SCREEN -->
#### R-ANDROID-SCREEN · one Android screen (role: mobile-builder)

Everything is under `apps/mobile`. Nobody can see the phone from this tool: the owner looks at each screen in Expo Go.

1. Read the screen's section in `docs/10-mobile-app.md` (heading `### MOB-…`), its sections 9 (Requests and errors) and 11 (Accessibility), `docs/agents/mobile-builder.md` and `.agents/rules/mobile.md`.
2. The file is at the path `docs/10` section 3 gives for the screen. Read the screens already built in `app/` and imitate the newest one.
3. Data: TanStack Query with the client in `src/api.ts`. Schemas, helpers, error texts and tokens are imported from `@pulikkal/shared`. Never copy one into the app.
4. Build with the components of `src/ui`, styled with `StyleSheet` and the shared tokens. Add no styling, form or state library.
5. Saving: a request marked "Idem" takes its key from `src/lib/action-key.ts`. The button is disabled from the press until the answer. Nothing is saved later by itself. The error table of `docs/10` section 9 applies.
6. States: loading (Skeleton), empty (EmptyState with the screen's text), failed, and the offline banner. While offline every saving button is disabled.
7. Sizes: every touch target at least 44 × 44; text with `maxFontSizeMultiplier={1.3}`; an `accessibilityLabel` on every icon-only button.
8. Movement only through `src/motion`, with the haptic `docs/10` section 10 names.
9. What `docs/10` section 1 lists as "Web only" is never built. The screen says "Open the web app for this" where its section says so.
10. Run `pnpm --filter @pulikkal/mobile typecheck`, and `pnpm --filter @pulikkal/mobile exec expo export --platform android` with the environment value `EXPO_NO_TELEMETRY=1`. The export must finish without an error: it proves that every import can be bundled. Under "Not seen" in your report, write the exact things the owner should do on the phone to check this screen (copy them from the device-script rows on your card).
11. Finish as rule 20 says.
<!-- END RECIPE R-ANDROID-SCREEN -->

<!-- RECIPE R-ANDROID-CHECK -->
#### R-ANDROID-CHECK · check an Android stage (role: orchestrator)

1. Read `docs/17-frontend-first.md` sections 4 and 5, and the "CHECKS" block of the stage in Part A (search for `STAGE F16`, then `CHECKS`).
2. Run `pnpm lint`, `pnpm typecheck`, `pnpm test`. Run the searches of recipe R-CHECK point 3 with `apps/mobile` in place of `apps/web/src`, plus:
   - `git grep -nE "nativewind|moti|@shopify/react-native-skia|zustand|redux|formik" -- apps/mobile` · must find nothing
   - `git grep -n "google-signin" -- apps/mobile` · must find nothing in this track: the library comes with real sign-in, in the backend track
   - `git grep -nE "eas build|expo login" -- apps/mobile package.json` · must find nothing
3. Write `docs/reports/frontend-F##.md` in the format of Part A section 5, with a section for each checker the stage names. Under "Seen in browser" write: "Nothing was seen: this tool cannot see a phone."
4. Add a section "For the owner, on the phone": the rows of the device script (`docs/13` section 9) for this stage's screens, as a list to tick, on a small and a large phone and with the font at 100% and at 130%.
5. Mark the stage's tasks `[m]` in `docs/14-build-plan.md` only for what the owner has confirmed seeing. If nobody has looked yet, mark nothing, tick your step, and write "Waiting for the owner to look" as the stage result.
6. Finish as rule 20 says.
<!-- END RECIPE R-ANDROID-CHECK -->

## B5. The step cards

Each card sits between a `STEP` line and an `END STEP` line. A card has these parts:

| Part | Meaning |
|---|---|
| Recipe | The procedure in section B4 to follow |
| Role | Whose folders may be changed (rule 11) |
| Task | The task of `docs/14-build-plan.md` this step belongs to |
| Read only | The document sections to open. Nothing else in `docs/` |
| Build | What to make |
| Files | What to create or change |
| Imitate | Existing files to read first and copy the style of |
| Left out | What a later step builds. Not now |
| Tests | The tests to write |
| Done when | What must be true, and the extra commands to run |
| Commit | The commit message |

A step marked ★ is hard for a small model. If it fails twice, give that one step to a stronger tool.

### Stage F07 · Login, app frame and navigation (finishing)

The code of this stage exists but was never checked. These seven steps check it, fix what the check found, and close the stage.

<!-- STEP F07-S01 -->
#### F07-S01 · Save what exists and record the starting numbers
Recipe: none (this card is complete) · Role: `orchestrator` · Task: P1-T16
Read only: nothing in `docs/`.
Build: no code. Two commits and four numbers.
Do, in this order:
1. `git status --short`. You should see about ten changed files and about fifteen new files or folders. That is expected.
2. `pnpm install`, then `pnpm lint`, `pnpm typecheck`, `pnpm test`. Expected: lint clean, type check clean, 98 tests passed. If `pnpm test` shows a failure, stop and report `blocked` with the failing test's name. Fix nothing in this step.
3. `pnpm e2e:mock`. Expected: 60 cases, 31 passed, 29 failed. The failures are known; steps F07-S02, F07-S03 and F07-S04 fix them. Write down the two numbers you get. Fix nothing in this step.
4. First commit, the tools and documents:
   `git add e2e opencode.json .opencode .gitignore package.json pnpm-lock.yaml docs AGENTS.md frontend-prompt.md .agents`
   `git commit -m "P1-T16: step prompts for OpenCode and the scripted screen check (D-069, D-070)"`
5. Second commit, the unfinished stage:
   `git add -A`
   `git commit -m "P1-T05, P1-T16, P1-T19: login page, app frame, guards, developer pages (saved before checking)"`
Done when: `git status --short` prints nothing after the two commits; your report gives the test count and the two numbers of the screen check.
Commit: `P1-T16: starting numbers recorded`
<!-- END STEP F07-S01 -->

<!-- STEP F07-S02 -->
#### F07-S02 · Fix three faults the screen check found in the app frame
Recipe: R-FIX · Role: `web-builder` · Task: P1-T16
Read only: `docs/09-web-app-screens.md` `### SCR-NOT-FOUND` · `docs/07-design-system.md` section 2.1, only the row `colors.textMuted`.
Fixes:
1. File `apps/web/src/features/auth/api.ts`, inside `useMe()`. A signed-out visitor at an unknown address stays on the loader, because the failed question "who is signed in" is asked again every time a part of the page appears.
   Inside the function `useMe` (not `usePublicBranch`, which has the same line), find the line `staleTime: FIVE_MINUTES_MS,`. Under it add one line, with the same indentation: `retryOnMount: false,`
2. File `apps/web/src/components/shell/TopBar.tsx`, the profile button. Its name for screen readers must come from its content.
   - Delete the line ``aria-label={`Profile menu for ${user.name}`}`` (it is right under the line `data-testid="topbar-avatar-button"`).
   - Right above the line `<Avatar name={user.name} src={user.picture_url} size={32} />` that sits inside that same button, add one line, with the same indentation: `<span className="sr-only">Profile menu for </span>`
3. File `apps/web/src/features/dashboard/pages/home-placeholder.page.tsx`. Grey text may not sit on the grey page background.
   Now: `<p className="mt-1 truncate text-[13px] text-text-muted">{branchLabel}</p>`
   Change to: `<p className="mt-1 truncate text-[13px] text-text-secondary">{branchLabel}</p>`
   Leave the three `dt` lines below it as they are: they are inside a white card.
Tests: in `apps/web/src/components/shell/shell-and-login.test.tsx`, inside the `describe` named 'guards, shell, login, offline and SERVICE_LIMIT', add two tests, imitating the tests beside them:
- `renderAt('/no-such-page', null)` shows the text "Page not found" and a button "Go to sign-in";
- `renderAt('/b/pulikkal', 'staff.a@test')` has exactly one button whose accessible name is "Profile menu for Priya" (`screen.getByRole('button', { name: 'Profile menu for Priya' })`).
Done when: `pnpm e2e:mock --grep "SCR-SHELL|SCR-NOT-FOUND|SCR-LOGIN"` passes every case (45 cases). The 5 cases of `DEV-COMPONENTS` still fail; steps F07-S03 and F07-S04 fix them.
Commit: `P1-T16: not-found page for signed-out visitors, profile button name, subtitle colour`
<!-- END STEP F07-S02 -->

<!-- STEP F07-S03 -->
#### F07-S03 · Fix two faults the screen check found in the components
Recipe: R-FIX · Role: `design-system-builder` · Task: P1-T16
Read only: `docs/07-design-system.md` section 5.2, the paragraph that starts "Common to all fields", and in section 5.4 the row `CMP-DataTable` · `docs/16-decisions-log.md`, the row `D-071`.
Fixes:
1. File `apps/web/src/components/ui/Select.tsx`. A select that shows its placeholder is too pale. The text `'text-text-subtle'` is used for the placeholder in three places:
   - twice the line `className={cn('min-w-0 truncate', !selectedOption && 'text-text-subtle')}`
   - once the line `placeholder && !value && 'text-text-subtle',`
   In these three lines change `'text-text-subtle'` to `'text-text-muted'`. Do not change the other places in the file where `text-text-subtle` is used for a disabled field or for an input's own placeholder.
2. File `apps/web/src/components/ui/DataTable.tsx`. The frame of a `scroll` table must be reachable with the keyboard.
   The file has exactly one line `<div className="overflow-x-auto rounded-md border border-border bg-surface shadow-xs">`. Replace that one line with these five lines, keeping its indentation:
   ```tsx
   <div
     tabIndex={variant === 'scroll' ? 0 : undefined}
     role={variant === 'scroll' ? 'region' : undefined}
     aria-label={variant === 'scroll' ? (ariaLabel ?? 'Table') : undefined}
     className="overflow-x-auto rounded-md border border-border bg-surface shadow-xs"
   >
   ```
   The line under it, `<table aria-label={ariaLabel} …>`, stays as it is.
Tests: in the test file of `components/ui` that already tests these components (search the two files `ui-part1.test.tsx` and `ui-part2.test.tsx` for `Select` and for `DataTable`), add:
- a native select with a placeholder and no value has the class `text-text-muted` and not `text-text-subtle`;
- a `DataTable` with `variant="scroll"` and `aria-label="Sample"` renders a frame with `role="region"`, `tabindex="0"` and the name "Sample"; a table without that variant renders no such region.
Done when: `pnpm e2e:mock --grep DEV-COMPONENTS` passes at 768, 1024, 1280 and 1920 px. At 360 px it still fails, now only on T-UI-03: step F07-S04 fixes that.
Commit: `P1-T16: readable select placeholder, keyboard access to scrolling tables (D-071)`
<!-- END STEP F07-S03 -->

<!-- STEP F07-S04 -->
#### F07-S04 · Make five components big enough to tap on a phone
Recipe: R-FIX · Role: `design-system-builder` · Task: P1-T16
Why: on a phone every control needs a touch area of at least 44 × 44 px, with at least 8 px between neighbours (`docs/07` section 11, rule 7). These components have invisible padding that falls a few pixels short, because the padding is measured inside the 1 px border, and some options are narrower than 44 px. This exact change was tried: afterwards the component gallery passed the screen check at all five widths, and every component test passed unchanged.
Read only: `docs/07-design-system.md` `## 11. Accessibility`, rule 7 · in `### 5.1 CMP-Button`, rule 5 · in `### 5.2 Fields and controls`, the rows `CMP-Checkbox` and `CMP-SegmentedControl`.
Fixes, all in `apps/web/src/components/ui/`. Each "now" text occurs exactly once in its file, except where the fix says otherwise.
1. `Button.tsx`, the small button that keeps 32 px on a phone. Now: `before:-inset-y-[6px]` · Change to: `before:-inset-y-[7px]`
2. `Badge.tsx`, the chip's height: 36 px on a phone, 28 px from 768 px. Now: `chip: 'h-7 px-3 text-[12px]',` · Change to: `chip: 'h-9 px-3 text-[12px] md:h-7',`
3. `Badge.tsx`, the chip that is a button. Now: `before:-inset-y-[8px]` · Change to: `min-w-[44px] justify-center md:min-w-0 before:-inset-y-[5px]`
4. `SegmentedControl.tsx`, each option. Now: `whitespace-nowrap rounded-[6px] px-3` · Change to: `min-w-[44px] whitespace-nowrap rounded-[6px] px-3 md:min-w-0`
5. `Checkbox.tsx`, the row around the box. A checkbox whose label is hidden (as in a table row) needs a row 44 px wide. Now: `'flex min-h-[44px] cursor-pointer items-center gap-2.5 select-none md:min-h-0'` · Change to: `'flex min-h-[44px] min-w-[44px] cursor-pointer items-center gap-2.5 select-none md:min-h-0 md:min-w-0'`
6. `gallery.page.tsx`, the link "Motion gallery" at the top. Now: `className="rounded-[2px] text-[14px] font-semibold text-red underline` · Change to: `className="inline-flex min-h-[44px] items-center rounded-[2px] text-[14px] font-semibold text-red underline md:min-h-0`
7. `gallery-part2.section.tsx`, the row of QR-state chips (waiting, showing, refreshed, timed out, connected). The line `<div className="flex flex-wrap gap-1.5">` occurs twice in this file. Change only the one directly above the line `{(['waiting', 'showing', 'refreshed', 'timed_out', 'connected'] as const).map((st) => (` to `<div className="flex flex-wrap gap-2">`. The other one holds badges that cannot be pressed: leave it.
Tests: no new test file. The scripted screen check on the component gallery is the test for these sizes; `e2e/screens.ts` already runs it.
Done when: `pnpm e2e:mock --grep DEV-COMPONENTS` passes at all five widths; `pnpm --filter @pulikkal/web test` passes with no test file changed; `pnpm e2e:mock` passes all 60 cases.
Commit: `P1-T16: touch areas of 44 px on a phone for chips, small buttons, options and checkboxes`
<!-- END STEP F07-S04 -->

<!-- STEP F07-S05 -->
#### F07-S05 ★ · Load the animation features after the first screen
Recipe: none (this card is complete) · Role: `motion-builder` · Task: P1-T16
Why: the first load is 254 kB gzipped and the limit is 250 kB. `docs/08` section 5 names the remedy: `LazyMotion` with the `m` component. This exact change was tried on a copy: afterwards the first load was 224 kB, all tests passed without any test being changed, and the type check was clean.
Read only: `docs/08-motion-and-react-bits.md` `## 5. Performance budget`.
Allowed outside your folders, for this step only: the import line and the `motion.` tags in the listed files of `components/ui` and `components/shell`. Nothing else in them.
Do, in this order:
1. Create `apps/web/src/components/motion/features.ts` with exactly:
   ```ts
   import { domMax } from 'motion/react';

   export default domMax;
   ```
2. In `apps/web/src/components/motion/MotionProvider.tsx`:
   - change the first line to `import { LazyMotion, MotionConfig } from 'motion/react';`
   - under the line `const REDUCE_MOTION_STORAGE_KEY = 'pm.reduceMotion';` add an empty line and `const loadFeatures = () => import('./features').then((mod) => mod.default);`
   - change `<MotionConfig reducedMotion={userSetting ? 'always' : 'user'}>{children}</MotionConfig>` to:
     ```tsx
     <MotionConfig reducedMotion={userSetting ? 'always' : 'user'}>
       <LazyMotion features={loadFeatures} strict>
         {children}
       </LazyMotion>
     </MotionConfig>
     ```
3. In each of the 24 files below make the same two changes.
   - The import. `import { AnimatePresence, motion } from 'motion/react';` becomes two lines: `import { AnimatePresence } from 'motion/react';` and `import * as m from 'motion/react-m';`. When `motion` is the only name in the braces, the line becomes just `import * as m from 'motion/react-m';`. Every other name (`AnimatePresence`, `type HTMLMotionProps`) stays imported from `'motion/react'`.
   - The tags. Every `motion.` that is followed by a tag name becomes `m.`: `<motion.div` → `<m.div`, `</motion.div>` → `</m.div>`, `motion.button` → `m.button`. Change nothing else on those lines.
   Files, all under `apps/web/src/components/`:
   `motion/ClassTick.tsx` · `motion/Counter.tsx` · `motion/CourseComplete.tsx` · `motion/LoginIntro.tsx` · `motion/PageTransition.tsx` · `motion/PaymentSaved.tsx` · `motion/RowHighlight.tsx` · `motion/Stagger.tsx` · `motion/SuccessCheck.tsx` · `shell/BottomNav.tsx` · `shell/OfflineBanner.tsx` · `shell/Sidebar.tsx` · `ui/Button.tsx` · `ui/Card.tsx` · `ui/ConfirmDialog.tsx` · `ui/Dialog.tsx` · `ui/Drawer.tsx` · `ui/Gauge.tsx` · `ui/IconButton.tsx` · `ui/ProgressBar.tsx` · `ui/ProgressRing.tsx` · `ui/QrCode.tsx` · `ui/SegmentedControl.tsx` · `ui/Tabs.tsx`
   Leave `motion/CountUp.tsx` alone: it imports `animate`, not `motion`.
4. Check that nothing was missed: `git grep -nE "<motion\.|</motion\." -- apps/web/src` must print nothing.
5. `pnpm --filter @pulikkal/web build`. In its output, add the gzip size of `index-….js` and of `login.page-….js`. A new file `features-….js` of about 28 kB must be listed: that is the part now loaded later.
Do not: change any animation value, any `className`, any prop or any test. If a test fails after the change, a `motion.` tag or an import was missed or mistyped: look at the test's file with `git diff`.
Done when: the search of point 4 prints nothing; the first load of point 5 is below 235 kB; `pnpm test` passes with no test file changed; `pnpm e2e:mock` passes all 60 cases.
Commit: `P1-T16: animation features loaded after the first screen (first load back under the limit)`
<!-- END STEP F07-S05 -->

<!-- STEP F07-S06 -->
#### F07-S06 · One shared helper for screen tests, and the missing test of SCR-ERROR
Recipe: none (this card is complete) · Role: `web-builder` · Task: P1-T16
Why: every later screen test needs to open the app at an address as a sample user. The code for that sits inside one test file today.
Read only: `docs/09-web-app-screens.md` `### SCR-ERROR`. Read `apps/web/src/components/shell/shell-and-login.test.tsx` from its top to the end of the first `afterEach`.
Build:
1. Create `apps/web/src/test-utils.tsx` that exports two functions.
   - `renderAt(path: string, userEmail: string | null = null)`: move it from the test file, unchanged in what it does. It returns `{ ...utils, router, queryClient }`.
   - `setupMockApp(data: 'demo' | 'seed' | 'empty' = 'demo'): void`: it calls `beforeEach` and `afterEach` (imported from `vitest`) with exactly the code that is now in the `beforeEach` and `afterEach` of the `describe` named 'guards, shell, login, offline and SERVICE_LIMIT': the patched `Request`, clearing `localStorage`, `appStatus.resetForTests(false)`, `controls.set({ data, speed: 'instant', offline: false, failNext: null })`, `installMockApi` with the remembered email, and the clean-up. The remembered email variable moves into this file too.
2. In `shell-and-login.test.tsx`: delete the local `renderAt`, the local email variable and the two hooks you moved; import `renderAt` and `setupMockApp` from `'../../test-utils'`; call `setupMockApp();` as the first line inside that `describe`. Change no test.
Files: create `apps/web/src/test-utils.tsx`, `apps/web/src/features/errors/components/RouteErrorBoundary.test.tsx` · change `apps/web/src/components/shell/shell-and-login.test.tsx`.
Tests: every test of the file passes exactly as before. One new test file, `apps/web/src/features/errors/components/RouteErrorBoundary.test.tsx`: a child that throws while it renders shows "Something went wrong on this page." with the buttons "Reload" and "Go to home", and pressing "Go to home" calls `onGoHome`. The other two views of SCR-ERROR (the daily-limit page and the offline strip) already have tests in the shell test file.
Done when: `pnpm --filter @pulikkal/web test` shows the earlier number of passed tests plus the new ones, and 0 failed.
Commit: `P1-T16: shared helper for screen tests`
<!-- END STEP F07-S06 -->

<!-- STEP F07-S07 -->
#### F07-S07 · Check stage F07, write its report, mark its tasks
Recipe: R-CHECK · Role: `orchestrator` · Task: P1-T05, P1-T16, P1-T19
Read only: as recipe R-CHECK says, for stage F07.
Checkers to write a section for: `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer`.
Extra checks for this stage:
- The test file `components/shell/shell-and-login.test.tsx` has a passing test for each of these; name the test beside each in the report: an instructor's menu holds only Home and My students; staff do not see the owner-only items; no session → the login page of the area with `?next=`; a staff member of `pulikkal` typing `/b/branch2` comes back to `/b/pulikkal`; an instructor typing `/payments`, `/dues` or `/students` is sent to My students; the owner switching branch clears the query cache; offline shows the strip and "Back online" follows; `SERVICE_LIMIT` shows the full-page message; the error boundary view of SCR-ERROR.
- `git grep -n "X-Branch" -- apps/web/src` · allowed: comments only. The header is set in `packages/shared/src/client.ts` from `getBranch`, which `lib/api.ts` reads from the address.
- `git grep -nE "branch(_slug|_id)?\s*:" -- apps/web/src/features` · look at each line: no request body or query may carry a branch.
- In `components/shell/nav-config.ts`: the instructor's list holds no item for payments, dues, money, staff, WhatsApp, reports or settings.
Marks, when no `must fix` is open: `P1-T16` → `[m]` with today's date · `P1-T19` → `[m]` with today's date · `P1-T05` → `[m] <date> (page only)`.
Done when: `docs/reports/frontend-F07.md` exists with the three checker sections; the three tasks are marked; the report says the first-load size in kB.
Commit: `P1-T05, P1-T16, P1-T19: stage F07 checked and marked`
<!-- END STEP F07-S07 -->

### Stage F08 · Students, import and branch settings

Tasks: P2-T01, P2-T06, P2-T09, P2-T10, P2-T11, P2-T12, P2-T13. First the shapes, then the sample data, then one screen at a time.

<!-- STEP F08-S01 -->
#### F08-S01 · Schemas and client functions: student shapes, list, add, edit, archive, search
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P2-T01 (part 1 of 3)
Read only: `docs/05-api-reference.md` `## 3. Shared data shapes` (the types `StudentMoney`, `ClassProgress`, `Student`, `StudentLite`, `StudentRow`, `Payment`, `MessageResult`) · `## 8. Students (branch)` from `### EP-STU-01` to the table rows `EP-STU-05` and `EP-STU-06` · in `## 7.` the row `EP-DASH-04`.
Build:
- `schemas/students.ts`: `studentMoneySchema`, `classProgressSchema`, `studentSchema`, `studentLiteSchema`, `studentRowSchema`, `messageResultSchema`; the query of EP-STU-01; the request and answer of EP-STU-02, 03, 04, 05, 06; the query and answer of EP-DASH-04.
- `schemas/payments.ts`, a new file holding only `paymentSchema` (the shape `Payment`). EP-STU-02 answers with it. Stage F09 adds the payment endpoints to this file.
- The answers of EP-STU-01 and EP-STU-03 accept two shapes, because an instructor gets `StudentLite`: write them with `z.union([...])` of the staff shape and the instructor shape.
- Client methods `epStu01` to `epStu06` and `epDash04`.
- In `money.ts`, one more helper: `balanceAfter(balancePaise: number, amountPaise: number): number`, the balance left after an amount. Two screens show the line "Balance after this payment" with it, so that no screen subtracts money itself.
Files: create `packages/shared/src/schemas/students.ts`, `schemas/payments.ts`, `schemas/students.test.ts` · change `money.ts`, `money.test.ts`, `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/schemas/admin.ts` · `schemas/admin.test.ts`.
Left out: EP-STU-07 to EP-STU-15 (step F08-S02 and stage F10) · every payment endpoint (stage F09).
Tests: as recipe R-SCHEMA point 7. Also: a `StudentLite` sample with a field `total_fee_paise` added is refused.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P2-T01: student schemas and client functions, part 1`
<!-- END STEP F08-S01 -->

<!-- STEP F08-S02 -->
#### F08-S02 · Schemas and client functions: test dates, import, documents, history
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P2-T01 (part 2 of 3)
Read only: `docs/05-api-reference.md` `## 8. Students (branch)`: the table rows `EP-STU-07` to `EP-STU-14` and the `ImportRow` type under the table · in `## 3.` the types `StudentRef`, `Ref`, `AuditEntry`.
Build, in `schemas/students.ts` (add to the file of step F08-S01):
- request and answer of EP-STU-07 (learner's test passed) and EP-STU-08 (test date);
- `importRowSchema` and the request and answer of EP-STU-09 (at most 200 rows a call) and EP-STU-10 (at most 50 rows a call);
- the document shape and EP-STU-11, 12, 13 (13 answers 204);
- the answer of EP-STU-14: a list of `AuditEntry` with `next_cursor`.
- Client methods `epStu07` to `epStu14`.
Files: change `packages/shared/src/schemas/students.ts`, `schemas/students.test.ts`, `types.ts`, `client.ts`, `client.test.ts`.
Imitate: what step F08-S01 wrote in the same files.
Left out: EP-STU-15, a student's messages (stage F10).
Tests: as recipe R-SCHEMA point 7. Also: EP-STU-09 refuses 201 rows; EP-STU-10 refuses 51 rows; EP-STU-07 refuses an empty `student_ids` list.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P2-T01: student schemas and client functions, part 2`
<!-- END STEP F08-S02 -->

<!-- STEP F08-S03 -->
#### F08-S03 · Schemas and client functions: settings, staff records, files
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P2-T01 (part 3 of 3)
Read only: `docs/05-api-reference.md` `## 7.` rows `EP-SET-01`, `EP-SET-02` · `## 14. Staff and salary (branch)` rows `EP-STF-01` to `EP-STF-04` · `## 17.` rows `EP-FILE-01`, `EP-FILE-02` · in `## 3.` the type `Staff` · `docs/03-data-model.md` section 3.1 (search for `3.1`): the table of setting keys with the shape of each value.
Build:
- `schemas/settings.ts`: one schema for the value of each setting key (`profile`, `class_defaults`, `licence_classes`, `fee_reminder`, `safety_class`, `welcome`, `groups`), the answer of EP-SET-01 (an instructor receives only `profile` and `class_defaults`, so the other keys are optional in the answer), and EP-SET-02.
- `schemas/staff.ts`: `staffSchema` and EP-STF-01 to EP-STF-04.
- `schemas/files.ts`: the answer of EP-FILE-01.
- Client methods `epSet01`, `epSet02(key, value)`, `epStf01` to `epStf04`, `epFile01`, `epFile02`.
- EP-FILE-01 sends a file, not JSON, and EP-FILE-02 answers with a file. In `client.ts`, give the inner `request` function two more optional arguments, `formData?: FormData` and `asBlob?: boolean`:
  - when `formData` is given, set `init.body = args.formData` and do not set the `Content-Type` header (the browser sets it);
  - when `asBlob` is true, after the `res.ok` check return `(await res.blob()) as T`.
  Then:
  ```ts
  epFile01(file: Blob, purpose: 'document' | 'bill', fileName: string, requestOptions?: RequestOptions): Promise<FileUploadResponse> {
    const formData = new FormData();
    formData.append('file', file, fileName);
    formData.append('purpose', purpose);
    return request({ method: 'POST', path: '/api/files', formData, schema: fileUploadResponseSchema, requestOptions });
  },
  epFile02(key: string, requestOptions?: RequestOptions): Promise<Blob> {
    return request({ method: 'GET', path: `/api/files/${key}`, asBlob: true, requestOptions });
  },
  ```
Files: create `packages/shared/src/schemas/settings.ts`, `schemas/staff.ts`, `schemas/files.ts` and a test file for each · change `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/schemas/admin.ts` · the methods already in `client.ts`.
Left out: salary endpoints EP-STF-05 to 08 (stage F12).
Tests: as recipe R-SCHEMA point 7. Also: `epFile01` sends a `FormData` body with the parts `file` and `purpose` and no JSON `Content-Type`; `epFile02` returns a `Blob`.
Done when: `pnpm --filter @pulikkal/shared test` passes; every test that was in `client.test.ts` before still passes unchanged.
Commit: `P2-T01: settings, staff and file schemas and client functions`
<!-- END STEP F08-S03 -->

<!-- STEP F08-S04 -->
#### F08-S04 ★ · Mock data: the sample students, staff and settings of both branches
Recipe: R-MOCK (points 1, 2, 5 and 6 only: this step adds data and two read routes) · Role: `contracts-builder` · Task: P2-T01
Read only: `docs/13-testing-and-qa.md` `## 2. Test data (the seed)`, all of it · `docs/17-frontend-first.md` section 2.5 · `docs/03-data-model.md` section 4 (search for `## 4`): the seeded settings and licence classes · `docs/05` rows `EP-SET-01`, `EP-STF-01`.
Build:
- In `seed.ts` and `store.ts`, for each branch: `students`, `staff`, `settings`, an empty list `payments`, an empty list `documents`, an empty list `activity`, and the next-ID counters.
- The twelve students A01 to A12 of `docs/13` section 2, as full `Student` rows that pass `studentSchema`: code, category, gender, fee, paid, classes done and total, instructor, pass date, test date, the flags `wa_blocked` and `wa_invalid`, and A09 archived. Branch `branch2` holds the same twelve with codes `PM2-00001` to `PM2-00012`.
- For now each student row stores `paid_paise`, `completed_classes`, `group` and `safety` as plain values taken from the table. Stage F09 replaces the first two by adding up payment and class rows; stage F11 takes the last two from group and class rows.
- "today + n" dates are worked out from the clock.
- Staff: read `seed.ts` first. One staff row for every user there whose `staff_id` is set, with that ID, and Suresh (instructor, no login, salary ₹16,000) in each branch. Arun's salary is ₹18,000.
- Settings as `docs/03` section 4 seeds them, for both branches.
- Data set `empty`: staff and settings as above, and no students.
- Two routes in a new file `routes/settings.ts`: EP-SET-01 (an instructor gets only `profile` and `class_defaults`) and, in `routes/staff.ts`, EP-STF-01.
Files: change `packages/mock-api/src/seed.ts`, `store.ts`, `routes/index.ts`, `mock-api.test.ts` · create `routes/settings.ts`, `routes/staff.ts`, `routes/settings.test.ts`.
Imitate: `packages/mock-api/src/seed.ts` (how users and branches are seeded) · `routes/admin.ts`.
Left out: every other route (steps F08-S05 and F08-S06).
Tests: T-MOCK-01 for the two routes in the three data sets. In data set `seed`: `pulikkal` holds 12 students and `branch2` holds 12; every student row passes `studentSchema`; A02 has fee 1,000,000 paise and paid 500,000 paise; A04 has 25 classes of 25; A09 is archived; A10 has `wa_blocked` true; A11 has `wa_invalid` true. In data set `empty` there are no students.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; `EP-SET-01` and `EP-STF-01` are gone from `NOT_YET_IMPLEMENTED`.
Commit: `P2-T01: mock data for students, staff and settings`
<!-- END STEP F08-S04 -->

<!-- STEP F08-S05 -->
#### F08-S05 · Mock routes: students list, add, read, edit, archive, restore, search
Recipe: R-MOCK · Role: `contracts-builder` · Task: P2-T01
Read only: `docs/05-api-reference.md` `### EP-STU-01` to `### EP-STU-04`, rows `EP-STU-05`, `EP-STU-06`, `EP-DASH-04` · `docs/17-frontend-first.md` sections 2.2 and 2.3 · `docs/03-data-model.md` section 5 (search for `## 5`): how a student code and a receipt number are formed · `docs/13-testing-and-qa.md` row `T-MOCK-04`.
Build, in a new file `routes/students.ts`:
- EP-STU-01: the filters of its Query line as plain filters over the rows; `status` defaults to `active`; `limit` and `cursor`. An instructor gets `StudentLite` rows of own students only and may use only `q`.
- EP-STU-02: adds the student with the next code of the branch. With `initial_payment` it also adds a `Payment` row with the next receipt number and sets `paid_paise`. Answers `{ student, payment, message }`.
- EP-STU-03 (an instructor asking for another instructor's student gets `FORBIDDEN`), EP-STU-04, EP-STU-05, EP-STU-06.
- EP-DASH-04: name contains, code, phone digits; at most 8; an instructor searches own students only.
- Each write appends an activity entry (who, when, a one-line summary).
- In `mock-api.test.ts`, the branch checks of T-MOCK-04 use made-up routes today. Change them to call the real `/api/students` route.
Files: create `packages/mock-api/src/routes/students.ts`, `routes/students.test.ts` · change `routes/index.ts`, `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/admin.ts`.
Left out: EP-STU-07 (stage F11, it needs groups) · EP-STU-08 to 14 (step F08-S06) · the `DUPLICATE_PHONE` check and every other rule: screens see them with "fail next".
Tests: T-MOCK-01 for each route in the three data sets. T-MOCK-04, student cases: with no session `EP-AUTH-04` answers 401; `staff.a@test` with `X-Branch: branch2` gets `403 BRANCH_FORBIDDEN`; `owner@test` with no `X-Branch` gets `400 BRANCH_REQUIRED`; `instructor.a@test` gets only Arun's students and no key ending `_paise` anywhere in the answer. Adding a student with an initial payment of ₹2,000 answers a student whose `paid_paise` is 200000.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; `EP-STU-01` to `EP-STU-06` and `EP-DASH-04` are gone from `NOT_YET_IMPLEMENTED`.
Commit: `P2-T01: mock routes for students and search`
<!-- END STEP F08-S05 -->

<!-- STEP F08-S06 -->
#### F08-S06 · Mock routes: test date, import, documents, history, settings, staff, files
Recipe: R-MOCK · Role: `contracts-builder` · Task: P2-T01
Read only: `docs/05-api-reference.md` rows `EP-STU-08` to `EP-STU-14`, `EP-SET-02`, `EP-STF-02` to `EP-STF-04`, `EP-FILE-01`, `EP-FILE-02` · `docs/17-frontend-first.md` section 2.3, rules 3 and 6.
Build:
- In `routes/students.ts`: EP-STU-08; EP-STU-09 (each row checked with `importRowSchema`; a phone already in the store makes the row `duplicate`; the `summary` counts); EP-STU-10 (adds the rows; answers `imported`, `skipped`, `queued`); EP-STU-11, 12, 13 (13 sets `deleted_at` and answers 204); EP-STU-14 (the student's activity entries, newest first).
- In `routes/settings.ts`: EP-SET-02 replaces the whole value of the key. In `routes/staff.ts`: EP-STF-02, 03, 04.
- A new file `routes/files.ts`:
  - EP-FILE-01: `context.body` is a `FormData`. Keep its `file` (a `Blob`) in a `Map` in the branch's store under a key shaped `<purpose>/<yyyy>/<mm>/<uuid>.<ext>`. Answer `{ key, mime, size_bytes }`.
  - EP-FILE-02, path `/api/files/*key`: answer with the stored `Blob` as the body; an unknown key is `NOT_FOUND`.
- Two small changes so that files can pass through the mock:
  - `handle.ts`, function `matchPath`: a pattern whose last part starts with `*` (here `*key`) takes all the rest of the path as that value. Check this before the "same number of parts" test.
  - `install.ts`: when `init?.body` is a `FormData`, pass it to `handle` as `body` unchanged. When the answer's `body` is a `Blob`, return `new Response(answer.body, { status: answer.status, headers: answer.headers })` instead of JSON.
Files: change `packages/mock-api/src/routes/students.ts`, `routes/settings.ts`, `routes/staff.ts`, `routes/index.ts`, `handle.ts`, `install.ts`, `store.ts`, `mock-api.test.ts` and the route test files · create `routes/files.ts`, `routes/files.test.ts`.
Imitate: the routes steps F08-S04 and F08-S05 wrote.
Left out: reading the first bytes of a file, the size limit and the type check: screens see `FILE_TOO_LARGE` and `FILE_TYPE` with "fail next".
Tests: T-MOCK-01 for each new route in the three data sets. A file sent to EP-FILE-01 comes back from EP-FILE-02 with the same size. EP-STU-09 with 3 rows, one of them with the phone of sample student A01, answers one `duplicate`. `matchPath('/api/files/*key', '/api/files/document/2026/12/a.jpg')` gives `key` = `document/2026/12/a.jpg`.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; the only F08 line left in `NOT_YET_IMPLEMENTED` is none (the IDs `EP-SET-02`, `EP-STU-08` to `EP-STU-14`, `EP-STF-02` to `EP-STF-04`, `EP-FILE-01`, `EP-FILE-02` are removed).
Commit: `P2-T01: mock routes for import, documents, settings, staff and files`
<!-- END STEP F08-S06 -->

<!-- STEP F08-S07 -->
#### F08-S07 · CSV reading, header matching and CSV writing
Recipe: R-LIB · Role: `contracts-builder` · Task: P2-T06 (part 1 of 2)
Read only: `docs/04-business-rules.md` rules `BR-IMP-01` and `BR-IMP-02` (search for each ID) · `docs/13-testing-and-qa.md` row `T-IMP-01` · in `driving-school-demo/app.js` only the two functions `parseCSVText` and `autoMapHeaders` (search for each name). The demo is a reference to read, not code to copy whole.
Build, in `packages/shared/src/csv.ts`:
- `parseCSVText(text: string): string[][]`: quoted fields, commas and line breaks inside quotes, doubled quotes, empty lines skipped, a byte-order mark at the start ignored.
- `autoMapHeaders(headers: string[]): Record<string, number | null>`: for each import field, the index of the matching header, using the synonym order of BR-IMP-02.
- `toCSV(rows: string[][]): string`: starts with a byte-order mark, quotes a field that holds a comma, a quote or a line break.
Files: create `packages/shared/src/csv.ts`, `csv.test.ts` · change `index.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/money.ts` and `money.test.ts` for the style of a helper and its tests.
Left out: reading `.xlsx` files (step F08-S08).
Tests: `T-IMP-01` as `docs/13` writes it; a quoted field with a comma; a doubled quote; an empty line; `toCSV` then `parseCSVText` gives the same rows back.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P2-T06: CSV parser, header matching and CSV writer`
<!-- END STEP F08-S07 -->

<!-- STEP F08-S08 -->
#### F08-S08 · Reading a chosen .csv or .xlsx file into rows
Recipe: R-LIB · Role: `web-builder` · Task: P2-T06 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-BULK-IMPORT`, only the "File" step · `docs/00-index.md` section 7, the row `V-4`.
Install: `pnpm --filter @pulikkal/web add read-excel-file` (approved in `docs/02` section 2).
Build, in `apps/web/src/features/students/lib/read-import-file.ts`:
- `readImportFile(file: File): Promise<{ headers: string[]; rows: string[][] }>`.
- A `.csv` file: read its text and use `parseCSVText` from `@pulikkal/shared`.
- An `.xlsx` file: load the reader only when it is needed, with `const { default: readXlsxFile } = await import('read-excel-file');`, and turn every cell into text.
- More than 2,000 data rows, or another file type, throws an error with the text the screen gives for that case.
Files: create `apps/web/src/features/students/lib/read-import-file.ts` and `read-import-file.test.ts`.
Imitate: nothing yet in this folder; keep the file small.
Left out: the import screen (steps F08-S16 and F08-S17).
Tests: a `.csv` `File` made in the test gives its headers and rows; a file with 2,001 rows is refused; a `.txt` file is refused.
Done when: `pnpm --filter @pulikkal/web test` passes; `pnpm --filter @pulikkal/web build` shows that `read-excel-file` is not inside `index-….js` (it gets a file of its own). Under "Not seen" write: "V-4: a real .xlsx saved from Excel has not been tried. The owner tries one on the import screen after step F08-S17."
Commit: `P2-T06: import file reader for .csv and .xlsx`
<!-- END STEP F08-S08 -->

<!-- STEP F08-S09 -->
#### F08-S09 · SCR-STUDENTS, part 1: the list, its filters and its three states
Recipe: R-SCREEN · Role: `web-builder` · Task: P2-T09 (part 1 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-STUDENTS` · `docs/05-api-reference.md` `### EP-STU-01` · `docs/07-design-system.md` section 7, the row for the students list, and section 8 (badge tones) · `docs/13-testing-and-qa.md` section 8, the row `SCR-STUDENTS`.
Build, at `/b/:slug/students` for owner and staff:
- The header with the number loaded and the buttons "Import" (goes to `/b/:slug/students/import`) and "Add student" (sets `?new=1`; the form itself is step F08-S12).
- CMP-FilterBar: search; the All / Licence Only / Learning control; the selects and date fields the screen lists (payment, stage, instructor, learner's test, Road Safety, test date range, WhatsApp, status, sort). Every value lives in the address. "Clear filters" when any is set. The instructor select is filled from `useStaff({ instructors: true })` (EP-STF-01).
- CMP-DataTable with the columns the screen lists: student with avatar, code and CMP-LPlate or the Licence Only badge; WhatsApp with its two warning icons; class and stage; progress; test date; fee with the balance in red; payment status badge; "View" (goes to `/b/:slug/students/<id>`).
- Below 768 px: cards. Search and the category control stay visible; the other filters open behind a button "Filters (n)".
- The first page of 50, then CMP-LoadMore.
- The three states with the screen's texts: loading, empty with no filter, empty with filters.
Files: create `apps/web/src/features/students/api.ts` (hooks `useStudents`, `useStaff`), `features/students/labels.ts`, `features/students/pages/students.page.tsx`, `students.page.test.tsx` · change `app/router.tsx` (the `students` placeholder) and `e2e/screens.ts`.
Imitate: `apps/web/src/features/auth/api.ts` for hooks · `apps/web/src/components/ui/gallery-part2.section.tsx` for how CMP-DataTable and CMP-FilterBar are used.
Left out: the checkbox column and the selection bar (step F08-S10) · the search box in the top bar (step F08-S11) · the Group filter and every bulk action (stage F11) · the rupee button on a row (stage F09).
Tests: choosing "Learning" writes it to the address and the list is asked again with that filter; reloading with a filter in the address shows the filter set; data set `empty` shows the empty text for no filter; a filter with no match shows the other empty text; a student named `<script>alert(1)</script>` is shown as that plain text (T-SEC-01).
Done when: `pnpm e2e:mock --grep SCR-STUDENTS` passes (owner, staff, and the empty data set, at five widths).
Commit: `P2-T09: students list with filters and states`
<!-- END STEP F08-S09 -->

<!-- STEP F08-S10 -->
#### F08-S10 · SCR-STUDENTS, part 2: ticking rows and the selection bar
Recipe: R-EXTEND · Role: `web-builder` · Task: P2-T09 (part 2 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-STUDENTS`, the parts about selection · `docs/07-design-system.md` section 5.4, the row `CMP-DataTable` (the selection column and its bar).
Build:
- The checkbox column, "Select all loaded", and the bar fixed above the bottom edge with "{n} selected" and "Clear". At most 200 rows can be ticked; the screen's text is shown when the limit is reached.
- On a phone the bar sits above the bottom navigation and does not cover the last card.
- The bar has no action buttons yet.
Files: change `apps/web/src/features/students/pages/students.page.tsx` and its test file.
Imitate: the selection example in `apps/web/src/components/ui/gallery-part2.section.tsx`.
Left out: the bar's actions "Mark learner's test passed", "Set test date", "Add to group", "Remind" (stage F11).
Tests: ticking two rows shows "2 selected"; "Clear" unticks them; "Select all loaded" ticks every loaded row; changing a filter clears the selection.
Done when: `pnpm e2e:mock --grep SCR-STUDENTS` still passes.
Commit: `P2-T09: row selection on the students list`
<!-- END STEP F08-S10 -->

<!-- STEP F08-S11 -->
#### F08-S11 · The search box in the top bar (CMP-CommandMenu)
Recipe: R-EXTEND · Role: `web-builder` · Task: P2-T09 (part 3 of 3)
Read only: `docs/09-web-app-screens.md` `### 4.3 Top bar (CMP-TopBar)`, the rows about the search trigger and `CMP-CommandMenu` · `docs/07-design-system.md` section 5.5, the row `CMP-CommandMenu`, and section 5.6, the row `CMP-TopBar` · `docs/05` row `EP-DASH-04`.
Build:
- `components/shell/CommandMenu.tsx`: a dialog built with `cmdk` (already installed). It opens with Ctrl+K (Cmd+K on a Mac) and from the search trigger. Typing 2 or more characters calls EP-DASH-04 after 250 ms and shows up to 8 students: name with CMP-LPlate, code, phone, category badge, "Archived" badge. Enter opens `/b/:slug/students/<id>`.
- With an empty box, owner and staff see one shortcut for now: "Add student" (sets `?new=1` on the students page).
- In `components/shell/TopBar.tsx`: from 768 px the search trigger (placeholder "Search students", hint "Ctrl K"); on phones a search icon button. Not shown in the owner area (`/admin/…`).
- The hook `useStudentSearch(q)` goes in `features/students/api.ts`, with the key `queryKeys.branch(slug).search(q)`.
Files: create `apps/web/src/components/shell/CommandMenu.tsx` and `CommandMenu.test.tsx` · change `components/shell/TopBar.tsx`, `components/shell/AppShell.tsx` (to hold the open state), `features/students/api.ts`.
Imitate: `apps/web/src/components/shell/ProfileMenu.tsx` for a shell part with its own state · the `cmdk` use inside `apps/web/src/components/ui/Select.tsx`.
Left out: the shortcuts "Record payment" (stage F09) and "Add expense" (stage F12) · what Enter does for an instructor (stage F09).
Tests: Ctrl+K opens the dialog; typing one character sends no request; typing "pri" lists matching students; Enter navigates to the profile address; in the owner area there is no search trigger.
Done when: `pnpm e2e:mock --grep SCR-SHELL` passes at all five widths, and the first load printed by `pnpm --filter @pulikkal/web build` is still below 250 kB.
Commit: `P2-T09: student search in the top bar`
<!-- END STEP F08-S11 -->

<!-- STEP F08-S12 -->
#### F08-S12 · SCR-STUDENT-FORM, part 1: adding a student
Recipe: R-SCREEN · Role: `web-builder` · Task: P2-T10 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-STUDENT-FORM` · `docs/05-api-reference.md` `### EP-STU-02`, row `EP-SET-01` · `docs/04-business-rules.md` rules `BR-STU-02` to `BR-STU-06` · `docs/07-design-system.md` section 6 (Forms).
Install: `pnpm --filter @pulikkal/web add react-hook-form @hookform/resolvers` (approved in `docs/02` section 2, D-072).
Build, as a dialog opened by `?new=1` on `/b/:slug/students`:
- Two large choice cards first, "Licence Only" and "Learning". Then the form in two columns (one column on a phone).
- The licence classes come from the settings (`useSettings()`, EP-SET-01). For Learning, a class whose Learning fee is 0 is left out.
- Total fee is filled from the class and the category, and filled again when the class changes, until the person types in it.
- "First payment (optional)": amount, method, reference, and the line "Balance after this payment", worked out with `balanceAfter` from `@pulikkal/shared`.
- Every text of the screen's "Validation messages" table.
- `CONFIRM_REQUIRED` with `DUPLICATE_PHONE` opens the confirm dialog listing the students who share the number; "Continue anyway" sends again with `confirm`.
- EP-STU-02 is marked Idem: one key when the dialog opens.
- After saving: the toast, the line for each `message` value the screen lists, then the profile address `/b/:slug/students/<id>` opens.
Files: create `apps/web/src/features/students/components/student-form.dialog.tsx` and its test file, `features/settings/api.ts` (hook `useSettings`) · change `features/students/api.ts` (hook `useCreateStudent`), `features/students/pages/students.page.tsx` (render the dialog when `?new=1`), `e2e/screens.ts` (entry with the address `/b/pulikkal/students?new=1`).
Imitate: `apps/web/src/features/auth/pages/login.page.tsx` for a form with an error area · `apps/web/src/components/ui/ConfirmDialog.tsx`.
Left out: editing (step F08-S13).
Tests: "Learning" leaves out a class whose Learning fee is 0; changing the class refills the fee until the fee was typed; "fail next" with `CONFIRM_REQUIRED` and `soft: ['DUPLICATE_PHONE']` shows the confirm dialog and "Continue anyway" saves; a missing name shows the screen's message; a double click on Save sends one request.
Done when: `pnpm e2e:mock --grep SCR-STUDENT-FORM` passes.
Commit: `P2-T10: add-student form`
<!-- END STEP F08-S12 -->

<!-- STEP F08-S13 -->
#### F08-S13 · SCR-STUDENT-FORM, part 2: editing a student
Recipe: R-EXTEND · Role: `web-builder` · Task: P2-T10 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-STUDENT-FORM`, the parts about editing · `docs/05-api-reference.md` `### EP-STU-04` · `docs/04-business-rules.md` rules `BR-STU-07` to `BR-STU-09`.
Build:
- The same dialog opened by `?edit=<id>`: no choice cards, no first payment, the fields filled from the student.
- "Change category", as the screen describes it.
- A required reason when the fee changes, and a required reason when the total classes change.
- Only the changed fields are sent to EP-STU-04.
- The screen's text for each of `FEE_BELOW_PAID`, `HAS_CLASSES`, `CLASS_COUNT_OUT_OF_RANGE`, `STUDENT_ARCHIVED`.
Files: change `apps/web/src/features/students/components/student-form.dialog.tsx` and its test file, `features/students/api.ts` (hook `useUpdateStudent`), `features/students/pages/students.page.tsx` (render the dialog when `?edit=<id>`).
Imitate: what step F08-S12 wrote.
Left out: nothing of this screen.
Tests: opening `?edit=<id>` fills the fields; changing the fee without a reason shows the reason's message; "fail next" with `FEE_BELOW_PAID` shows the screen's text inside the dialog; an unchanged form sends nothing.
Done when: `pnpm e2e:mock --grep SCR-STUDENT-FORM` still passes.
Commit: `P2-T10: edit-student form`
<!-- END STEP F08-S13 -->

<!-- STEP F08-S14 -->
#### F08-S14 · SCR-STUDENT-PROFILE, part 1: header, actions and the Overview tab
Recipe: R-SCREEN · Role: `web-builder` · Task: P2-T11 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-STUDENT-PROFILE` · `docs/05-api-reference.md` `### EP-STU-03`, `### EP-STU-04`, rows `EP-STU-05`, `EP-STU-06` · `docs/07-design-system.md` section 4 (signature elements: the ring, the L plate, the stepper) · `docs/13-testing-and-qa.md` section 8, the row `SCR-STUDENT-PROFILE`.
Build, at `/b/:slug/students/:id?tab=`:
- The header card: avatar, name with CMP-LPlate, code, badges, WhatsApp link, enrolment date, instructor. The red banner for a number that is not on WhatsApp. The grey banner for an archived student.
- Actions: "Edit" (opens the form of step F08-S13 with `?edit=<id>`), and inside "More": the "Do not message" switch (EP-STU-04 with `wa_blocked`), "Archive" with a required reason (EP-STU-05), or "Restore" (EP-STU-06). On a phone the header actions collapse into a menu.
- Tabs kept in `?tab=`, scrolling inside their own bar: Overview, Documents, History. Documents and History show a short "Coming in the next step" line for now.
- Overview: the details list, and the cards Fee, Classes (CMP-ProgressRing), Licence progress (the seven stages as a read-only CMP-Stepper with "Change stage", which saves with EP-STU-04), Group, Road Safety Class.
- An unknown ID shows SCR-NOT-FOUND. For an archived student the actions the screen lists are disabled.
Files: create `apps/web/src/features/students/pages/student-profile.page.tsx` and its test file · change `features/students/api.ts` (hooks `useStudent`, `useArchiveStudent`, `useRestoreStudent`), `app/router.tsx` (the `students/:id` placeholder), `e2e/screens.ts` (entries for sample student 2 as owner and as staff: `/b/pulikkal/students/2`).
Imitate: `apps/web/src/features/students/pages/students.page.tsx` for the page frame.
Left out: the Payments and Classes tabs, "Record payment", "Refund", "Open classes" (stage F09) · the Messages tab (stage F10) · "Mark learner's test passed", "Set test date", "Add to group", "Remind" (stage F11).
Tests: an unknown ID shows "Page not found"; an archived student shows the grey banner and disabled actions; "Archive" without a reason is refused with the screen's message; the tab in the address is the tab shown.
Done when: `pnpm e2e:mock --grep SCR-STUDENT-PROFILE` passes.
Commit: `P2-T11: student profile header, actions and overview`
<!-- END STEP F08-S14 -->

<!-- STEP F08-S15 -->
#### F08-S15 · SCR-STUDENT-PROFILE, part 2: the Documents and History tabs
Recipe: R-EXTEND · Role: `web-builder` · Task: P2-T11 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-STUDENT-PROFILE`, the Documents and History parts and their Actions rows · `docs/05-api-reference.md` rows `EP-STU-11` to `EP-STU-14`, `EP-FILE-01`, `EP-FILE-02` · `docs/12-security-and-permissions.md` `## 8. Files`.
Build:
- `lib/image-compress.ts`: `compressImage(file: File): Promise<Blob>` makes a picture at most 1600 px on its long side, JPEG quality 80, using a canvas. A PDF is passed through unchanged.
- Documents tab: "Add document" opens a dialog with Type (the six kinds the screen lists) and a file. A picture is reduced first, then uploaded with `purpose: "document"` (EP-FILE-01), then attached (EP-STU-12). "View" reads the file with `api.epFile02(key)` and opens it in a new tab from an object URL. "Delete" asks first (EP-STU-13).
- The screen's texts for `FILE_TOO_LARGE` and `FILE_TYPE`, and "Could not open the file."
- History tab: CMP-Timeline of EP-STU-14 with CMP-LoadMore; a row opens to show each changed field with its old and new value.
Files: create `apps/web/src/lib/image-compress.ts` and `image-compress.test.ts` · change `features/students/pages/student-profile.page.tsx` and its test file, `features/students/api.ts` (hooks for documents and history).
Imitate: the Overview tab of step F08-S14.
Left out: the tabs Payments, Classes and Messages (stages F09 and F10).
Tests: a non-picture file is passed through `compressImage` unchanged; "fail next" with `FILE_TOO_LARGE` shows the screen's text; deleting asks first; a history row opens to its old and new values.
Done when: `pnpm e2e:mock --grep SCR-STUDENT-PROFILE` still passes. Under "Not seen" write that the canvas reduction of a real photo was not seen in a browser.
Commit: `P2-T11: documents and history on the student profile`
<!-- END STEP F08-S15 -->

<!-- STEP F08-S16 -->
#### F08-S16 · SCR-BULK-IMPORT, part 1: the file and the columns
Recipe: R-SCREEN · Role: `web-builder` · Task: P2-T12 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-BULK-IMPORT` · `docs/04-business-rules.md` section 8 (search for `## 8`) · `docs/13-testing-and-qa.md` section 8, the row `SCR-BULK-IMPORT`.
Build, at `/b/:slug/students/import`:
- CMP-Stepper with four steps: File, Columns, Check, Import. Steps 3 and 4 show a short "Coming in the next step" line for now.
- File: category; the switch "existing students (opening figures)" with its explanation; one `.csv` or `.xlsx` of at most 2,000 rows through CMP-Dropzone and `readImportFile` (step F08-S08); "Download template", which saves a CSV made with `toCSV`.
- Columns: each import field against a select of the file's headers, already matched by `autoMapHeaders`, with the first three values of that column shown. "Next" needs Name and WhatsApp to be matched.
- The step's state is kept in the page (not in the address): leaving loses it, and that is expected.
Files: create `apps/web/src/features/students/pages/bulk-import.page.tsx` and its test file · change `app/router.tsx` (the `students/import` placeholder), `e2e/screens.ts`.
Imitate: `apps/web/src/features/students/pages/students.page.tsx`.
Left out: the Check and Import steps (step F08-S17) · the time-estimate line (stage F10).
Tests: a chosen CSV shows its headers in the selects with Name and WhatsApp already matched; "Next" is disabled until both are matched; a file of the wrong type shows the screen's text.
Done when: `pnpm e2e:mock --grep SCR-BULK-IMPORT` passes.
Commit: `P2-T12: import screen, file and column steps`
<!-- END STEP F08-S16 -->

<!-- STEP F08-S17 -->
#### F08-S17 · SCR-BULK-IMPORT, part 2: the check and the import
Recipe: R-EXTEND · Role: `web-builder` · Task: P2-T12 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-BULK-IMPORT`, the Check and Import steps and the Actions table · `docs/05-api-reference.md` rows `EP-STU-09`, `EP-STU-10`.
Build:
- Check: the rows are sent to EP-STU-09 in calls of 200, one after another, with CMP-ProgressBar. Then the four counts, chips to show one status, the table (cards on a phone, scrolling inside their own box), "Also import duplicates", and "Send the welcome message to these students".
- Import: an `import_uid` (a UUID) is made once, on entering the step. The rows go to EP-STU-10 in chunks of 50, one after another, with progress. A chunk that fails is repeated as the screen says, then "Resume" is offered. At the end the summary, with "Download skipped rows" (a CSV made with `toCSV`).
- Leaving while the import runs asks first.
- After the import the students lists are refetched (`docs/09` section 2.2, row "import chunk").
Files: change `apps/web/src/features/students/pages/bulk-import.page.tsx` and its test file, `features/students/api.ts` (hooks `useValidateImport`, `useCommitImport`).
Imitate: what step F08-S16 wrote.
Left out: the line "{n} messages. They will take about …" under the welcome tick (stage F10).
Tests: a file of 10 rows with 1 invalid and 1 duplicate shows the counts 8, 1 and 1 (flow T-E2E-06); 120 valid rows are sent as three calls of 50, 50 and 20 with the same `import_uid`; a failed chunk offers "Resume".
Done when: `pnpm e2e:mock --grep SCR-BULK-IMPORT` still passes.
Commit: `P2-T12: import screen, check and import steps`
<!-- END STEP F08-S17 -->

<!-- STEP F08-S18 -->
#### F08-S18 · SCR-SETTINGS
Recipe: R-SCREEN · Role: `web-builder` · Task: P2-T13
Read only: `docs/09-web-app-screens.md` `### SCR-SETTINGS` · `docs/05-api-reference.md` rows `EP-SET-01`, `EP-SET-02` · `docs/03-data-model.md` section 3.1, the keys `profile`, `class_defaults`, `licence_classes` · `docs/13-testing-and-qa.md` section 8, the row `SCR-SETTINGS`.
Build, at `/b/:slug/settings` for owner and staff:
- Three cards, each with its own "Save": branch details; classes for new Learning students; licence classes and default fees. A class's code is fixed once saved. A row is switched off, never deleted.
- Each "Save" sends only its own key to EP-SET-02. A control the signed-in role may not change is read-only: `canWriteSettingKey(key, role)` from `@pulikkal/shared`.
- The fee table becomes cards on a phone.
- Leaving with an unsaved card asks "Discard changes?".
Files: create `apps/web/src/features/settings/pages/settings.page.tsx` and its test file · change `features/settings/api.ts` (hook `useSaveSetting`), `app/router.tsx` (the `settings` placeholder), `e2e/screens.ts`.
Imitate: `apps/web/src/features/students/components/student-form.dialog.tsx` for a form with react-hook-form.
Left out: the keys `fee_reminder`, `safety_class`, `welcome`, `groups`: they belong to SCR-WA-SETTINGS (stage F11).
Tests: saving the class defaults sends only the key `class_defaults`; a saved class code cannot be edited; a changed card asks before leaving.
Done when: `pnpm e2e:mock --grep SCR-SETTINGS` passes.
Commit: `P2-T13: branch settings screen`
<!-- END STEP F08-S18 -->

<!-- STEP F08-S19 -->
#### F08-S19 · Check stage F08, write its report, mark its tasks
Recipe: R-CHECK · Role: `orchestrator` · Task: P2-T01, P2-T06, P2-T09, P2-T10, P2-T11, P2-T12, P2-T13
Read only: as recipe R-CHECK says, for stage F08.
Checkers to write a section for: `responsive-checker`, `code-reviewer`.
Extra checks for this stage:
- `pnpm --filter @pulikkal/mock-api test` and `pnpm --filter @pulikkal/shared test`, with their numbers.
- A test exists and passes for each of these; name it in the report: the filters and the three list states of SCR-STUDENTS; the duplicate-phone confirm flow; the reason fields of the edit form; the import's column step and its counts 8, 1, 1; an instructor cannot open `/b/pulikkal/students`.
- `git grep -nE "balance_paise\s*=|payment_status\s*=|class_status\s*=" -- apps/web/src` · must find nothing: a screen never works these out.
- `git grep -n "useState" -- apps/web/src/features/students/pages/students.page.tsx` · look at each line: no filter value is kept only in component state.
Marks, when no `must fix` is open: `P2-T01` and `P2-T06` → `[x]` · `P2-T09`, `P2-T10`, `P2-T11`, `P2-T12`, `P2-T13` → `[m]`.
Done when: `docs/reports/frontend-F08.md` exists with the two checker sections; the seven tasks are marked. The report repeats under "Needs from owner": try a real `.xlsx` saved from Excel on the import screen (V-4).
Commit: `P2-T01, P2-T06, P2-T09 to P2-T13: stage F08 checked and marked`
<!-- END STEP F08-S19 -->

### Stage F09 · Classes and fees

Tasks: P3-T01, P3-T09, P3-T10, P3-T11, P3-T12, P3-T13, P3-T14, P3-T15. Money and class actions are the heart of the product: each one must show clearly what it did, and none may happen twice.

<!-- STEP F09-S01 -->
#### F09-S01 · Schemas and client functions: classes, payments, refunds, cancelling, receipt, dues
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P3-T01 (part 1 of 2)
Read only: `docs/05-api-reference.md` `## 9. Classes (branch)` · `## 10. Payments and dues (branch)`, rows `EP-PAY-01` to `EP-PAY-06` and the "Errors" line under the table · in `## 3.` the types `ClassEntry`, `Payment`, `StudentMoney`, `ClassProgress`, `MessageResult`.
Build:
- `schemas/classes.ts`: `classEntrySchema`; the answer of EP-CLS-01; the request of EP-CLS-02 (`action` is `complete`, `reduce` or `correct`) and its answer.
- `schemas/payments.ts` (add to the file of stage F08): the query and answer of EP-PAY-01 with `totals`; the requests and answers of EP-PAY-02, 03, 04, 05; the query and answer of EP-PAY-06 with `totals`.
- Client methods `epCls01`, `epCls02`, `epPay01` to `epPay06`.
Files: create `packages/shared/src/schemas/classes.ts`, `schemas/classes.test.ts`, `schemas/payments.test.ts` · change `schemas/payments.ts`, `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/schemas/students.ts`.
Left out: EP-PAY-07 and EP-PAY-08, the reminders (stage F11).
Tests: as recipe R-SCHEMA point 7. Also: EP-CLS-02 refuses an unknown `action`; EP-PAY-02 refuses an amount that is not a whole number.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P3-T01: class and payment schemas and client functions`
<!-- END STEP F09-S01 -->

<!-- STEP F09-S02 -->
#### F09-S02 · Schemas and client functions: the two dashboards
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P3-T01 (part 2 of 2)
Read only: `docs/05-api-reference.md` `## 7.`, rows `EP-DASH-01` and `EP-DASH-02` · the two types `MonthFigures` and `NowFigures` (search for `type MonthFigures`; they are written in section 5) · in `## 3.` the types `StudentRow`, `StudentLite`, `AuditEntry`.
Build, in a new file `schemas/dashboard.ts`: `monthFiguresSchema`, `nowFiguresSchema`, the answer of EP-DASH-01 (with `tests_soon`, `activity`, `trend`, `expense_breakdown`) and of EP-DASH-02. Client methods `epDash01(query)` and `epDash02()`.
Files: create `packages/shared/src/schemas/dashboard.ts`, `schemas/dashboard.test.ts` · change `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/schemas/students.ts`.
Left out: EP-DASH-03, the alerts (stage F12).
Tests: as recipe R-SCHEMA point 7. Also: the EP-DASH-02 answer refuses a field ending `_paise`.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P3-T01: dashboard schemas and client functions`
<!-- END STEP F09-S02 -->

<!-- STEP F09-S03 -->
#### F09-S03 · Mock: classes, with the class history behind each sample student
Recipe: R-MOCK · Role: `contracts-builder` · Task: P3-T01
Read only: `docs/05-api-reference.md` `## 9. Classes (branch)` · `docs/13-testing-and-qa.md` `## 2.`, the column "Classes" of the student table · `docs/17-frontend-first.md` section 2.3, rules 1 and 2.
Build:
- In the store, a list `classLog` for each branch. In data set `seed`, class rows that give each sample student the count in `docs/13` (A02 has 12, A03 has 24, A04 has 25, A07 has 5, A10 has 3), dated on past days, with the student's instructor.
- From now on a student's `completed_classes` and `class_status` are worked out by adding up that student's class rows. Remove the stored number that step F08-S04 put there.
- A new file `routes/classes.ts`: EP-CLS-01 (progress and entries, newest first) and EP-CLS-02 (`complete` adds +1, `reduce` adds −1, `correct` adds `delta`; answers `{ entry, progress, completed_course }`, where `completed_course` is true when this entry brings the count to the total).
- An instructor may use only `complete` and `reduce`, and only for own students: otherwise `FORBIDDEN`.
Files: create `packages/mock-api/src/routes/classes.ts`, `routes/classes.test.ts` · change `seed.ts`, `store.ts`, `routes/index.ts`, `routes/students.ts` (to add up), `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/students.ts`.
Left out: the same-day rule and the range rule: screens see `SAME_DAY_CLASS` and `CLASS_COUNT_OUT_OF_RANGE` with "fail next".
Tests: T-MOCK-01 for both routes in the three data sets. In `seed`: A02 still shows 12 of 25 through EP-STU-03; after one `complete` it shows 13; A03 at 24 answers `completed_course: true` on the next `complete`; an instructor sending `correct` gets `FORBIDDEN`.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; `EP-CLS-01` and `EP-CLS-02` are gone from `NOT_YET_IMPLEMENTED`.
Commit: `P3-T01: mock routes and sample rows for classes`
<!-- END STEP F09-S03 -->

<!-- STEP F09-S04 -->
#### F09-S04 · Mock: payments, refunds, cancelling, the receipt and dues
Recipe: R-MOCK · Role: `contracts-builder` · Task: P3-T01
Read only: `docs/05-api-reference.md` `## 10.`, rows `EP-PAY-01` to `EP-PAY-06` · `docs/13-testing-and-qa.md` `## 2.`, the column "Paid" of the student table, and the row `T-MOCK-04` · `docs/03-data-model.md` `## 5. Generated identifiers`, the receipt number · `docs/17-frontend-first.md` section 2.3, rule 2.
Build:
- In data set `seed`, payment rows that give each sample student the paid amount in `docs/13`: A02 two payments of ₹3,000 and ₹2,000; A12 a payment of ₹8,000 and a refund of ₹2,000; the others one payment of the paid amount. Each has a receipt number in the format of `docs/03` section 5.
- From now on a student's `paid_paise`, `balance_paise` and `payment_status` are worked out by adding up that student's payment rows that are not cancelled (a refund counts as minus). Remove the stored number of step F08-S04.
- A new file `routes/payments.ts`: EP-PAY-01 (filters and `totals` for the filter), EP-PAY-02, EP-PAY-03, EP-PAY-04 (everything the receipt page needs), EP-PAY-05 (sets `voided_at`, the person and the reason), EP-PAY-06 (students with a balance, nearest test first, with `test_soon`, `overdue`, `last_reminded_on` and `totals`).
- The `message` value of EP-PAY-02, 03 and 05 by the look-ups of `docs/17` section 2.3, rule 2.
Files: create `packages/mock-api/src/routes/payments.ts`, `routes/payments.test.ts` · change `seed.ts`, `store.ts`, `routes/index.ts`, `routes/students.ts` (to add up), `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/classes.ts`.
Left out: every money rule: screens see `AMOUNT_EXCEEDS_BALANCE`, `REFUND_EXCEEDS_PAID`, `BACKDATE_NOTE_REQUIRED`, `ALREADY_VOIDED`, `VOID_WOULD_GO_NEGATIVE` with "fail next" · EP-PAY-07 and 08 (stage F11).
Tests: T-MOCK-01 for each route in the three data sets. In `seed`: A02's balance is ₹5,000 and A12's paid amount is ₹6,000; a new payment of ₹1,000 for A02 lowers the balance to ₹4,000; cancelling it brings ₹5,000 back; EP-PAY-06 lists A05 before A04 (the nearer test first) and never A03 or A06 (no balance) or A09 (archived). T-MOCK-04 in full: `instructor.a@test` calling EP-PAY-01 gets `403 FORBIDDEN`.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; `EP-PAY-01` to `EP-PAY-06` are gone from `NOT_YET_IMPLEMENTED`.
Commit: `P3-T01: mock routes and sample rows for payments and dues`
<!-- END STEP F09-S04 -->

<!-- STEP F09-S05 -->
#### F09-S05 · Mock: the two dashboards
Recipe: R-MOCK · Role: `contracts-builder` · Task: P3-T01
Read only: `docs/05-api-reference.md` rows `EP-DASH-01`, `EP-DASH-02` · `docs/17-frontend-first.md` section 2.3, rule 3, and section 2.5, the row "Dashboard trend" · `docs/04-business-rules.md` `## 9. Dashboards and alerts`, rules `BR-DSH-01` to `BR-DSH-04`.
Build, in a new file `routes/dashboard.ts`:
- EP-DASH-01: every figure is a sum over the store for the month asked (`?month=YYYY-MM`): fee income from payments, the change against last month, outstanding, active students, classes this month; `tests_soon` (tests in the next 7 days with a balance); `activity` (the newest entries); `trend` (in `demo` the fixed five earlier months of `docs/17` plus the current month added up; in `seed` and `empty` the current month only); `expense_breakdown` (empty until stage F12). Expense and other-income figures are 0 until stage F12.
- EP-DASH-02, for an instructor: the four counts and `items` as `StudentLite`, own students only.
Files: create `packages/mock-api/src/routes/dashboard.ts`, `routes/dashboard.test.ts` · change `routes/index.ts`, `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/payments.ts`.
Left out: EP-DASH-03 and the expense figures (stage F12).
Tests: T-MOCK-01 for both routes in the three data sets. In `seed`: a new payment of ₹1,000 dated today raises `fee_income_paise` of this month by 100000; `tests_soon` holds A04, A05 and A10 and not A03 (no balance); the EP-DASH-02 answer for Arun holds no key ending `_paise`.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; `EP-DASH-01` and `EP-DASH-02` are gone from `NOT_YET_IMPLEMENTED`.
Commit: `P3-T01: mock routes for the dashboards`
<!-- END STEP F09-S05 -->

<!-- STEP F09-S06 -->
#### F09-S06 · SCR-MY-STUDENTS, part 1: the cards and "+1 class"
Recipe: R-SCREEN · Role: `web-builder` · Task: P3-T09 (part 1 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-MY-STUDENTS` · `docs/05-api-reference.md` `### EP-STU-01`, `### EP-CLS-02` · `docs/04-business-rules.md` `## 2. Classes` · `docs/08-motion-and-react-bits.md` `### 4.2 M-class-tick` and `### 4.4 M-course-complete` · `docs/13-testing-and-qa.md` section 8, the row `SCR-DASH-INSTRUCTOR`, `SCR-MY-STUDENTS`.
Build, at `/b/:slug/my-students`, for an instructor only:
- One card for each student, one card a row at 360 px: CMP-ProgressRing with "12 / 25", name with CMP-LPlate, code, licence class, stage badge, the hours line, the test date, and the large button "+1 class" (at least 48 px tall). A completed student shows the green badge instead.
- "+1 class": one idempotency key made at the tap; the button shows loading; nothing on the card changes until the answer. On success `ClassTick` from `components/motion` and the toast. When the answer says `completed_course`, `CourseComplete`.
- `CONFIRM_REQUIRED` with `SAME_DAY_CLASS` opens the confirm dialog with the screen's text.
- When no answer came, the same key is kept for the next tap on that student, as the screen says.
- "+1 class" is disabled at the total.
- Nothing on this screen shows an amount, and no money endpoint is called.
Files: create `apps/web/src/features/classes/api.ts` (hooks `useMyStudents`, `useMarkClass`), `features/classes/components/MyStudentCard.tsx`, `features/classes/pages/my-students.page.tsx` and its test file · change `app/router.tsx` (the `my-students` placeholder), `e2e/screens.ts` (as `instructor`, and with the `empty` data set).
Imitate: `apps/web/src/features/students/pages/students.page.tsx` · `apps/web/src/components/motion/ClassTick.tsx` and how `components/motion/gallery.page.tsx` uses it.
Left out: the "−1" button, the "Class date" control and the drawer (step F09-S07).
Tests: a tap on "+1 class" sends one request with an `Idempotency-Key`, and a second tap while it runs sends none; the count changes only after the answer; "fail next" with `SAME_DAY_CLASS` shows the confirm dialog; the page's requests hold no path with `payments` or `dues`; a staff member opening this address is sent to Students.
Done when: `pnpm e2e:mock --grep SCR-MY-STUDENTS` passes.
Commit: `P3-T09: my students with one-tap class counting`
<!-- END STEP F09-S06 -->

<!-- STEP F09-S07 -->
#### F09-S07 · SCR-MY-STUDENTS, part 2: "−1", the class date and the student drawer
Recipe: R-EXTEND · Role: `web-builder` · Task: P3-T09 (part 2 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-MY-STUDENTS`, the parts about −1, "Class date" and the drawer · `docs/05-api-reference.md` `### EP-CLS-01`, `### EP-CLS-02`.
Build:
- "−1" on each card: a dialog showing the count now and the count after, with a required reason (EP-CLS-02 with `action: "reduce"`). Disabled at 0.
- "Class date": Today or Yesterday. It goes back to Today when the page is reloaded. The chosen date is sent as `class_date`.
- The drawer, opened by pressing a card: contact links, the details, and the class history as CMP-Timeline (EP-CLS-01).
Files: change `apps/web/src/features/classes/pages/my-students.page.tsx`, `features/classes/components/MyStudentCard.tsx`, `features/classes/api.ts`, the test file · create `features/classes/components/reduce-class.dialog.tsx`, `features/classes/components/MyStudentDrawer.tsx`.
Imitate: what step F09-S06 wrote · `apps/web/src/components/ui/Drawer.tsx`.
Left out: correction and changing the total (staff only, step F09-S09).
Tests: "−1" without a reason shows the screen's message; with a reason it sends `action: "reduce"`; choosing Yesterday sends yesterday's date; the drawer lists the class history, newest first.
Done when: `pnpm e2e:mock --grep SCR-MY-STUDENTS` still passes.
Commit: `P3-T09: reduce a class, class date and the student drawer`
<!-- END STEP F09-S07 -->

<!-- STEP F09-S08 -->
#### F09-S08 · SCR-DASH-INSTRUCTOR, and the branch home chosen by role
Recipe: R-SCREEN · Role: `web-builder` · Task: P3-T09 (part 3 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-DASH-INSTRUCTOR` · `docs/05-api-reference.md` row `EP-DASH-02`.
Build:
- `features/dashboard/pages/dash-instructor.page.tsx`: the greeting, four CMP-StatCard figures from EP-DASH-02, the "Class date" control, and the same student cards as SCR-MY-STUDENTS (reuse `MyStudentCard` and its dialogs).
- `features/dashboard/pages/branch-home.page.tsx`: the page for `/b/:slug`. It reads the user with `useMe()`. An instructor gets the instructor dashboard. Owner and staff keep the placeholder card for now (step F09-S15 replaces it).
- In `app/router.tsx` the index route of `/b/:slug` becomes a lazy route to `BranchHomePage`.
Files: create the two page files and a test file · change `app/router.tsx`, `e2e/screens.ts` (add entries with the ID `SCR-DASH-INSTRUCTOR` for `/b/pulikkal` as instructor, one of them with the `empty` data set; leave the `SCR-SHELL` entries as they are).
Imitate: `apps/web/src/features/classes/pages/my-students.page.tsx`.
Left out: SCR-DASH for owner and staff (step F09-S15).
Tests: an instructor at `/b/pulikkal` sees the greeting and the four figures; no amount and no "₹" appears anywhere on the page; staff at the same address still see the placeholder.
Done when: `pnpm e2e:mock --grep "SCR-DASH-INSTRUCTOR|SCR-SHELL"` passes.
Commit: `P3-T09: instructor dashboard`
<!-- END STEP F09-S08 -->

<!-- STEP F09-S09 -->
#### F09-S09 · The Classes tab of the student profile
Recipe: R-EXTEND · Role: `web-builder` · Task: P3-T10
Read only: `docs/09-web-app-screens.md` `### SCR-STUDENT-PROFILE`, the Classes tab and its Actions rows · `docs/05-api-reference.md` `## 9. Classes (branch)`, and in `### EP-STU-04` the fields `total_classes` and `classes_change_reason`.
Build, as a new tab "Classes" on the profile, for Learning students only:
- The large ring, "−1" and "+1 class", a class date field (from the enrolment date to today), an instructor select.
- "Correction": change by, a required reason, and the line "Now n, after m" (EP-CLS-02 with `action: "correct"`).
- "Change total classes": the new total and a required reason (EP-STU-04).
- The class history as CMP-Timeline.
- "−1" is disabled at 0 and "+1 class" at the total.
Files: create `apps/web/src/features/classes/components/ClassesTab.tsx` and its test file, `features/classes/components/class-correction.dialog.tsx`, `features/classes/components/change-total.dialog.tsx` · change `features/students/pages/student-profile.page.tsx` (add the tab), `features/classes/api.ts`.
Imitate: `apps/web/src/features/classes/pages/my-students.page.tsx` for the +1 and −1 flows (reuse its hooks and its reduce dialog).
Left out: nothing of this tab.
Tests: a correction without a reason is refused with the screen's message; "Now n, after m" follows the number typed; "−1" is disabled at 0 and "+1 class" at the total; a Licence Only student has no Classes tab.
Done when: `pnpm e2e:mock --grep SCR-STUDENT-PROFILE` passes; add one entry for the address `/b/pulikkal/students/2?tab=classes`.
Commit: `P3-T10: classes tab on the student profile`
<!-- END STEP F09-S09 -->

<!-- STEP F09-S10 -->
#### F09-S10 · SCR-PAYMENT-FORM, part 1: recording a payment
Recipe: R-SCREEN · Role: `web-builder` · Task: P3-T11 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-PAYMENT-FORM` · `docs/05-api-reference.md` rows `EP-PAY-02`, `EP-DASH-04`, `### EP-STU-03` · `docs/04-business-rules.md` `## 3. Fees`, rules `BR-FEE-02` to `BR-FEE-05` · `docs/13-testing-and-qa.md` section 8, the row `SCR-PAYMENT-FORM`.
Build, as a dialog opened by `?pay=1` (pick a student) or `?pay=<student id>` (student fixed):
- The student picker searches with EP-DASH-04. For a fixed student it is not shown.
- The box with total fee, paid and balance, above the amount.
- Amount in CMP-MoneyField (numeric keypad on a phone) with the chips "Full balance" and "Half of balance".
- Method as CMP-SegmentedControl, starting on the last method used (`getLastPaymentMethod` and `setLastPaymentMethod` in `lib/storage.ts`). Reference. Date. A note, required when the date is more than three days back.
- The line "Balance after this payment" follows the amount typed. It is worked out with `balanceAfter` from `@pulikkal/shared`, never with a minus sign in the screen.
- A student with no balance, and an archived student, show the screen's two messages in place of the form.
- EP-PAY-02 is marked Idem: one key when the dialog opens. Every text of the screen's tables.
- After a successful save, for now: the toast, then the dialog closes. Step F09-S11 adds the saved view.
- The dialog is rendered by the app shell, so `?pay=` works on every branch page.
Files: create `apps/web/src/features/payments/api.ts` (hook `useRecordPayment`), `features/payments/labels.ts`, `features/payments/components/payment-form.dialog.tsx` and its test file · change `components/shell/AppShell.tsx` (render the dialog when the address has `pay`), `e2e/screens.ts` (entry `/b/pulikkal/students?pay=2`, as staff).
Imitate: `apps/web/src/features/students/components/student-form.dialog.tsx`.
Left out: the saved view, the refund dialog and the cancel dialog (step F09-S11).
Tests: "Full balance" fills the balance; a date five days back without a note shows the screen's message; "fail next" with `AMOUNT_EXCEEDS_BALANCE` shows the screen's text above the buttons; a double click on "Save payment" sends one request; an archived student shows the message and no form.
Done when: `pnpm e2e:mock --grep SCR-PAYMENT-FORM` passes, including the case at 360 px.
Commit: `P3-T11: payment form`
<!-- END STEP F09-S10 -->

<!-- STEP F09-S11 -->
#### F09-S11 · SCR-PAYMENT-FORM, part 2: the saved view, refund and cancel
Recipe: R-EXTEND · Role: `web-builder` · Task: P3-T11 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-PAYMENT-FORM`, the saved view and the refund and cancel dialogs · `docs/05-api-reference.md` rows `EP-PAY-03`, `EP-PAY-05` · `docs/08-motion-and-react-bits.md` `### 4.3 M-payment-saved`.
Build:
- After saving, the dialog shows the saved view: receipt number, amount, Paid and Balance from the answer, the fee bar, the line for each `message` value the screen lists, and the buttons "Print receipt" (opens `/b/:slug/payments/<id>/receipt`), "Record another" and "Done". Motion: `PaymentSaved` from `components/motion`.
- "Record another" starts the form again with a new idempotency key.
- The refund dialog: amount, method, a required reason, reference, date (EP-PAY-03).
- The cancel dialog: a required reason (EP-PAY-05). The toast differs by the `message` value, as the screen's table says.
- The screen's text for each of `REFUND_EXCEEDS_PAID`, `ALREADY_VOIDED`, `VOID_WOULD_GO_NEGATIVE`, `VOID_WOULD_EXCEED_FEE`, `STUDENT_ARCHIVED`.
Files: change `apps/web/src/features/payments/components/payment-form.dialog.tsx` and its test file, `features/payments/api.ts` · create `features/payments/components/refund.dialog.tsx`, `features/payments/components/cancel-payment.dialog.tsx` with a test file each.
Imitate: what step F09-S10 wrote · `apps/web/src/components/motion/PaymentSaved.tsx` and its use in `components/motion/gallery.page.tsx`.
Left out: where the refund and cancel dialogs are opened from (steps F09-S12 and F09-S16).
Tests: the saved view shows the receipt number and the balance from the answer; "Record another" sends the next payment with a different `Idempotency-Key`; a refund without a reason is refused; "fail next" with `ALREADY_VOIDED` shows the screen's text.
Done when: `pnpm e2e:mock --grep SCR-PAYMENT-FORM` still passes.
Commit: `P3-T11: saved view, refund and cancel dialogs`
<!-- END STEP F09-S11 -->

<!-- STEP F09-S12 -->
#### F09-S12 · SCR-PAYMENTS, and the Payments tab of the profile
Recipe: R-SCREEN · Role: `web-builder` · Task: P3-T12
Read only: `docs/09-web-app-screens.md` `### SCR-PAYMENTS`, and in `### SCR-STUDENT-PROFILE` the Payments tab · `docs/05-api-reference.md` row `EP-PAY-01` · `docs/07-design-system.md` section 7, the row for the payments list · `docs/13-testing-and-qa.md` section 8, the row `SCR-PAYMENTS`.
Build, at `/b/:slug/payments` for owner and staff:
- Four figures from the answer's `totals`. The filter bar the screen lists, kept in the address. "Record payment" sets `?pay=1`.
- The table: a refund with a minus sign; a cancelled row with its amount struck through, a "Cancelled" badge and its reason; the row actions "Receipt" and "Cancel" (the cancel dialog of step F09-S11).
- The Payments tab of the profile: the same table for one student (`student_id` in the query), as a new tab.
Files: create `apps/web/src/features/payments/pages/payments.page.tsx` and its test file, `features/payments/components/PaymentsTable.tsx` · change `features/payments/api.ts` (hook `usePayments`), `features/students/pages/student-profile.page.tsx` (add the tab), `app/router.tsx` (the `payments` placeholder), `e2e/screens.ts` (owner, staff, and `empty`).
Imitate: `apps/web/src/features/students/pages/students.page.tsx`.
Left out: nothing of this screen.
Tests: the four figures equal the answer's `totals` (they are not added up from the rows); a cancelled row has its amount struck through and shows its reason; a filter writes the address; an instructor opening this address is sent to My students.
Done when: `pnpm e2e:mock --grep SCR-PAYMENTS` passes.
Commit: `P3-T12: payments list and the profile's payments tab`
<!-- END STEP F09-S12 -->

<!-- STEP F09-S13 -->
#### F09-S13 · SCR-RECEIPT
Recipe: R-SCREEN · Role: `web-builder` · Task: P3-T13
Read only: `docs/09-web-app-screens.md` `### SCR-RECEIPT` · `docs/05-api-reference.md` row `EP-PAY-04` · `docs/13-testing-and-qa.md` section 8, the row `SCR-RECEIPT`. Read the file `apps/web/src/styles/print.css` (do not change it: it belongs to `design-system-builder`).
Build, at `/b/:slug/payments/:id/receipt`:
- A toolbar with Back, Print and Share, over an A5 sheet with the branch details, the student, the receipt number, the amount, Paid and Balance, all from EP-PAY-04.
- A cancelled entry carries CANCELLED across the sheet and the cancel line.
- Print calls `window.print()`. With the classes `print.css` already gives, the print view shows no app frame and no toolbar.
- Share uses `navigator.share` when the browser has it. Otherwise a WhatsApp link, with the text the screen gives.
- An unknown ID shows SCR-NOT-FOUND. The sheet fits a 360 px screen without sideways scroll.
Files: create `apps/web/src/features/payments/pages/receipt.page.tsx` and its test file · change `features/payments/api.ts` (hook `useReceipt`), `app/router.tsx` (the `payments/:id/receipt` placeholder), `e2e/screens.ts` (a receipt of a sample payment, as staff).
Imitate: `apps/web/src/features/students/pages/student-profile.page.tsx` for a page of one record.
Left out: nothing of this screen.
Tests: the sheet shows the receipt number and the amount of the answer; a cancelled payment shows CANCELLED and its reason; an unknown ID shows "Page not found"; without `navigator.share` the Share button is a link that starts with `https://wa.me/`.
Done when: `pnpm e2e:mock --grep SCR-RECEIPT` passes. Under "Not seen": the printed page (A5, no navigation) has not been looked at.
Commit: `P3-T13: printable receipt`
<!-- END STEP F09-S13 -->

<!-- STEP F09-S14 -->
#### F09-S14 · SCR-DUES, without the remind actions
Recipe: R-SCREEN · Role: `web-builder` · Task: P3-T14
Read only: `docs/09-web-app-screens.md` `### SCR-DUES` · `docs/05-api-reference.md` row `EP-PAY-06` · `docs/07-design-system.md` section 8, the dues flags · `docs/13-testing-and-qa.md` section 8, the row `SCR-DUES`.
Build, at `/b/:slug/dues` for owner and staff:
- The header line "{students} students owe {outstanding}", from the answer's `totals`.
- The filters search, category and "Test within", kept in the address.
- The table: student with CMP-LPlate, the test badge ("Test in 3 days", "Test date passed", "No test date") built with `formatDuesFlagBadge` from `components/ui/badge-tones`, balance, paid of total, last reminded. The row action "Record payment" sets `?pay=<student id>`. Cards below 768 px.
- The order is the one the API returns: nearest test first. Do not sort in the page.
- The three states with the screen's texts.
Files: create `apps/web/src/features/payments/pages/dues.page.tsx` and its test file · change `features/payments/api.ts` (hook `useDues`), `app/router.tsx` (the `dues` placeholder), `e2e/screens.ts` (owner, staff, and `empty`).
Imitate: `apps/web/src/features/payments/pages/payments.page.tsx`.
Left out: every "Remind" control and the Group filter (stage F11).
Tests: the filters write the address; the empty text with data set `empty`; a student flagged `test_soon` shows the test badge and one flagged `overdue` shows "Test date passed"; the rows keep the order of the answer.
Done when: `pnpm e2e:mock --grep SCR-DUES` passes.
Commit: `P3-T14: dues list`
<!-- END STEP F09-S14 -->

<!-- STEP F09-S15 -->
#### F09-S15 · SCR-DASH, first version
Recipe: R-SCREEN · Role: `web-builder` · Task: P3-T15
Read only: `docs/09-web-app-screens.md` `### SCR-DASH` · `docs/05-api-reference.md` row `EP-DASH-01` · `docs/08-motion-and-react-bits.md` `### 4.1 General patterns`, the rows `M-count-up` and `M-list-stagger` · `docs/13-testing-and-qa.md` section 8, the row `SCR-DASH`.
Build, at `/b/:slug` for owner and staff (through `branch-home.page.tsx` of step F09-S08):
- The title, the branch short name, the month field (in the address as `?month=`); the quick actions "Add student" (`?new=1` on the students page) and "Record payment" (`?pay=1`).
- The CMP-StatCard "Fee income" with its change against last month.
- "Tests in the next 7 days with fees due" (cards on a phone), "Recent activity", and the small cards "Active students" and "Classes this month".
- Numbers count up (`CountUp` from `components/motion`) on the first load and on a month change, never on the 60-second refetch.
- The dashboard query refetches every 60 seconds.
- This replaces the placeholder card. Delete `features/dashboard/pages/home-placeholder.page.tsx` only if nothing imports it any more; the owner area still does until stage F13, so leave it.
Files: create `apps/web/src/features/dashboard/api.ts` (hook `useDashboard`), `features/dashboard/pages/dash.page.tsx` and its test file · change `features/dashboard/pages/branch-home.page.tsx`, `e2e/screens.ts` (add entries with the ID `SCR-DASH` for `/b/pulikkal` as owner and as staff, and one with the `empty` data set; leave the `SCR-SHELL` entries as they are).
Imitate: `apps/web/src/features/dashboard/pages/dash-instructor.page.tsx` · `apps/web/src/components/motion/DashboardMotion.tsx`.
Left out: the cards Other income, Expenses and Net, the gauge, the six-month chart, expenses by category, "Salary pending", "Add expense", the alerts bell (stage F12) · "Remind" on the tests-soon rows (stage F11).
Tests: the Fee income figure equals `month.fee_income_paise` of the answer; changing the month writes the address and asks again; a refetch with the same month does not replay the count-up.
Done when: `pnpm e2e:mock --grep "SCR-DASH"` passes.
Commit: `P3-T15: branch dashboard, first version`
<!-- END STEP F09-S15 -->

<!-- STEP F09-S16 -->
#### F09-S16 · Wire the payment and class controls that stage F08 left out
Recipe: R-EXTEND · Role: `web-builder` · Task: P3-T11
Read only: `docs/09-web-app-screens.md`: in `### SCR-STUDENTS` the row action with the rupee icon; in `### SCR-STUDENT-PROFILE` the actions "Record payment", "Refund" and "Open classes"; in `### 4.3 Top bar` the shortcuts of `CMP-CommandMenu` and what Enter does for an instructor.
Build:
- SCR-STUDENTS: the rupee button on a row sets `?pay=<student id>`.
- SCR-STUDENT-PROFILE: "Record payment" (sets `?pay=<id>`) and "Refund" (the refund dialog of step F09-S11) in the header actions; "Open classes" on the Overview's Classes card switches to the Classes tab.
- CMP-CommandMenu: the shortcut "Record payment" (sets `?pay=1`). For an instructor, Enter on a student opens that student's drawer on SCR-MY-STUDENTS.
Files: change `apps/web/src/features/students/pages/students.page.tsx`, `features/students/pages/student-profile.page.tsx`, `components/shell/CommandMenu.tsx`, and the test file of each.
Imitate: the controls already on those screens.
Left out: "Remind" on the profile's fee card (stage F11) · the shortcut "Add expense" (stage F12).
Tests: the rupee button puts `pay=<id>` in the address; "Refund" opens the refund dialog; the command menu shows "Record payment" for staff and not for an instructor.
Done when: `pnpm e2e:mock --grep "SCR-STUDENTS|SCR-STUDENT-PROFILE|SCR-SHELL"` passes.
Commit: `P3-T11: payment and class controls on the students screens`
<!-- END STEP F09-S16 -->

<!-- STEP F09-S17 -->
#### F09-S17 · Check stage F09, write its report, mark its tasks
Recipe: R-CHECK · Role: `orchestrator` · Task: P3-T01, P3-T09, P3-T10, P3-T11, P3-T12, P3-T13, P3-T14, P3-T15
Read only: as recipe R-CHECK says, for stage F09.
Checkers to write a section for: `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer`.
Extra checks for this stage:
- A test exists and passes for each of these; name it in the report: one request for a double click on "Save payment"; one request for a double tap on "+1 class"; the count changes only after the answer; the reason rules; the disabled states at 0 and at the total; the cancelled row; the saved view of the payment form.
- The instructor's screens: `git grep -nE "formatINR|_paise|₹" -- apps/web/src/features/classes apps/web/src/features/dashboard/pages/dash-instructor.page.tsx` · must find nothing.
- `git grep -nE "epPay|epTxn|epStf0[5-8]|epRep" -- apps/web/src/features/classes` · must find nothing.
- `git grep -n "idempotencyKey" -- apps/web/src/features` · every hook for EP-STU-02, EP-CLS-02, EP-PAY-02 and EP-PAY-03 must appear.
- Every hit of the money search of recipe R-CHECK is a `must fix`. "Balance after this payment" uses `balanceAfter` from `@pulikkal/shared`.
Marks, when no `must fix` is open: `P3-T01` → `[x]` · `P3-T09` to `P3-T15` → `[m]`.
Done when: `docs/reports/frontend-F09.md` exists with the three checker sections; the eight tasks are marked.
Commit: `P3-T01, P3-T09 to P3-T15: stage F09 checked and marked`
<!-- END STEP F09-S17 -->

### Stage F10 · WhatsApp screens

Tasks: P4-T01, P4-T02, P4-T15, P4-T16, P4-T17. Nothing is ever sent in this track. The mock only shows states. No code in this stage contacts WhatsApp.

<!-- STEP F10-S01 -->
#### F10-S01 · Schemas and client functions: WhatsApp numbers and their limits
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P4-T01 (part 1 of 2)
Read only: `docs/05-api-reference.md` `## 5. Super Admin: central data`, rows `EP-ADM-10` to `EP-ADM-17` · in `## 3.` the type `Sender` · `docs/06-whatsapp-automation.md` `## 7. Safety limits`, only the table of limits with their lowest and highest values.
Build, in a new file `schemas/wa.ts`: `senderSchema`; the answer of EP-ADM-10 (with `gateway`); the requests and answers of EP-ADM-11 to EP-ADM-16 (the limits of EP-ADM-13 with the ranges `docs/06` section 7 gives); EP-ADM-17 answers 204. Client methods `epAdm10` to `epAdm17`.
Files: create `packages/shared/src/schemas/wa.ts`, `schemas/wa.test.ts` · change `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/schemas/admin.ts`.
Left out: templates, the message log, the estimate (step F10-S02).
Tests: as recipe R-SCHEMA point 7. Also: a limit below its lowest value is refused; `method` of EP-ADM-14 accepts only `qr` and `code`.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P4-T01: WhatsApp number schemas and client functions`
<!-- END STEP F10-S01 -->

<!-- STEP F10-S02 -->
#### F10-S02 · Schemas and client functions: templates, status, message log, estimate
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P4-T01 (part 2 of 2)
Read only: `docs/05-api-reference.md` `## 16. WhatsApp (branch)`, rows `EP-WA-01` to `EP-WA-09` and `EP-WA-12` · in `## 8.` the row `EP-STU-15` · in `## 3.` the types `OutboxItem`, `Estimate` · `## 6. Gateway (VPS only)`, both endpoints.
Build:
- In `schemas/wa.ts`: `outboxItemSchema`, `estimateSchema`; the answers of EP-WA-01 and EP-WA-02; the requests and answers of EP-WA-03 and EP-WA-04; the query and answer of EP-WA-06; the answers of EP-WA-07, 08, 09; the query and answer of EP-WA-12.
- In `schemas/students.ts`: the answer of EP-STU-15.
- A new file `schemas/gateway.ts` with the request and answer shapes of EP-GW-01 and EP-GW-02. They get no client method and no mock route: no app calls them.
- Client methods `epWa01` to `epWa04`, `epWa06` to `epWa09`, `epWa12`, `epStu15`.
Files: create `packages/shared/src/schemas/gateway.ts`, `schemas/gateway.test.ts` · change `schemas/wa.ts`, `schemas/wa.test.ts`, `schemas/students.ts`, `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: what step F10-S01 wrote.
Left out: EP-WA-10 and EP-WA-11, announcements and resending (stage F11).
Tests: as recipe R-SCHEMA point 7. Also: EP-WA-12 refuses a `count` of 0 and of 5001; an unknown outbox `status` is refused.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P4-T01: template, message log and gateway schemas`
<!-- END STEP F10-S02 -->

<!-- STEP F10-S03 -->
#### F10-S03 · The template renderer
Recipe: R-LIB · Role: `contracts-builder` · Task: P4-T02
Read only: `docs/06-whatsapp-automation.md` `## 5. Templates` (rules `BR-WA-21`, `BR-WA-22`, `BR-WA-23` and the table of variables for each kind in section 5.2) · `docs/13-testing-and-qa.md` rows `T-WA-17` and `T-WA-18`. Read `packages/shared/src/template-defaults.ts` and do not change it.
Build, in `packages/shared/src/templates.ts`:
- `variablesFor(kind)`: the list of variable names for a template kind, exactly as `docs/06` section 5.2.
- `renderTemplate(body, values)`: puts the values in place of the variables, with the empty-line rule of BR-WA-22 and the money and date formats of BR-WA-23.
- A variable that the kind does not have is reported, not silently dropped, as BR-WA-21 says.
Files: create `packages/shared/src/templates.ts`, `templates.test.ts` · change `index.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/dates.ts` and its test file.
Left out: any change to the Malayalam texts. They stay as they are until the owner has read them.
Tests: `T-WA-17` and `T-WA-18` as `docs/13` writes them (copy the expected Malayalam words character for character from those two rows; type none yourself); for every kind, `variablesFor(kind)` equals the list of `docs/06` section 5.2; a line holding only an empty variable is removed.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P4-T02: template renderer`
<!-- END STEP F10-S03 -->

<!-- STEP F10-S04 -->
#### F10-S04 · Mock: WhatsApp numbers, linking and limits
Recipe: R-MOCK · Role: `contracts-builder` · Task: P4-T01
Read only: `docs/05-api-reference.md` rows `EP-ADM-10` to `EP-ADM-17` · `docs/13-testing-and-qa.md` `## 2.`, the line about "Sender 1" · `docs/17-frontend-first.md` section 2.3, rule 4, and section 2.5, the row "Senders (central)".
Build:
- In the central part of the store: a list `senders`. In `seed`: sender 1 "Test number", `connected`, default limits, serving `pulikkal`. In `demo` also "Spare number", `unlinked`. In `empty`: none.
- A new file `routes/wa-admin.ts` (central routes: no `branchScoped`): EP-ADM-10 with `gateway: { online: true, … }`; EP-ADM-11 to EP-ADM-17.
- The two timed changes of `docs/17` section 2.3, rule 4, worked out from the clock when the sender is read, with no timer: a link request stores the time; a read 8 seconds or more later finds the seed's sender `connected`; the spare number is back to `unlinked` after 10 seconds. Until then the sender carries a `qr_payload` (any text) or a `pairing_code` (eight characters) and `link_expires_at`.
- EP-ADM-16 pauses or resumes every sender. EP-ADM-03 already exists: check that choosing a number for a branch shows in the sender's `branches`.
Files: create `packages/mock-api/src/routes/wa-admin.ts`, `routes/wa-admin.test.ts` · change `seed.ts`, `store.ts`, `routes/index.ts`, `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/admin.ts`.
Left out: `SENDER_IN_USE` and every other rule: screens see them with "fail next".
Tests: T-MOCK-01 for each route in the three data sets. With the test clock: after EP-ADM-14 the sender is not yet connected; with the clock moved 9 seconds on it is `connected`; the spare number, 11 seconds on, is `unlinked` again.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; `EP-ADM-10` to `EP-ADM-17` are gone from `NOT_YET_IMPLEMENTED`.
Commit: `P4-T01: mock routes for WhatsApp numbers`
<!-- END STEP F10-S04 -->

<!-- STEP F10-S05 -->
#### F10-S05 · Mock: templates, status, the message log and the estimate
Recipe: R-MOCK · Role: `contracts-builder` · Task: P4-T01
Read only: `docs/05-api-reference.md` rows `EP-WA-01` to `EP-WA-09`, `EP-WA-12`, `EP-STU-15` · `docs/17-frontend-first.md` section 2.3, rules 2 and 5, and section 2.5, the row "Messages" · `docs/03-data-model.md` `### 3.9 WhatsApp`, only the list of outbox statuses.
Build:
- In each branch's store: `templates` (the nine kinds, with the default texts of `template-defaults.ts`, all switched on) and `outbox`. In `demo`: for students of the seed, one message in each status, across at least four template kinds, with bodies made by `renderTemplate`. In `seed` and `empty`: no messages.
- A new file `routes/wa.ts`: EP-WA-01 (the branch's sender, the gateway state, today's and this hour's counts, the three queue counts); EP-WA-02; EP-WA-03; EP-WA-04 (renders the given or stored body for sample data or for a student); EP-WA-06 with its filters; EP-WA-07, 08, 09 (each changes the row's status as the endpoint's name says); EP-WA-12 (20 seconds a message from now; `minutes` is −1 when the branch's sender is paused); and in `routes/students.ts`, EP-STU-15.
- `manual_link` is set for a message to a phone (`https://wa.me/91…?text=…`) and is null for a message to a group.
- From now on a route that would queue a message also appends a `pending` row to `outbox`: go back to EP-STU-02, EP-PAY-02, EP-PAY-03 and EP-PAY-05 and add that one line where their `message` value is `queued`.
Files: create `packages/mock-api/src/routes/wa.ts`, `routes/wa.test.ts` · change `seed.ts`, `store.ts`, `routes/index.ts`, `routes/students.ts`, `routes/payments.ts`, `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/payments.ts`.
Left out: any sending, any scheduler, `WRONG_STATUS` and the other rules (seen with "fail next") · EP-WA-10 and EP-WA-11 (stage F11).
Tests: T-MOCK-01 for each route in the three data sets. In `demo` the outbox holds at least one row in each status; a row's `manual_link` starts with `https://wa.me/91`; EP-WA-12 with `count=30` answers 10 minutes; a payment recorded for A02 adds one `pending` row to the outbox.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; `EP-WA-01` to `EP-WA-09`, `EP-WA-12` and `EP-STU-15` are gone from `NOT_YET_IMPLEMENTED`.
Commit: `P4-T01: mock routes for templates and the message log`
<!-- END STEP F10-S05 -->

<!-- STEP F10-S06 -->
#### F10-S06 · SCR-ADMIN-WA, part 1: the numbers page
Recipe: R-SCREEN · Role: `web-builder` · Task: P4-T15 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-ADMIN-WA` · `docs/05-api-reference.md` rows `EP-ADM-10`, `EP-ADM-11`, `EP-ADM-13`, `EP-ADM-15`, `EP-ADM-16`, `EP-ADM-17`, `EP-ADM-03` · `docs/06-whatsapp-automation.md` `## 2. Senders and linking` · `docs/13-testing-and-qa.md` section 8, the row `SCR-ADMIN-WA`.
Build, at `/admin/whatsapp`, for the owner only:
- The header: the gateway chip (online, or offline since a time), "Pause all" with its confirm dialog (EP-ADM-16), "Add number" (EP-ADM-11).
- One card for each number: the label (edited in place, EP-ADM-13), phone, status badge (`SENDER_STATUS_BADGE` in `components/ui/badge-tones`), the paused badge with its reason, the branches it serves, the two meters (this hour, today) as CMP-ProgressBar, the last error, and the buttons Link or "Link again", "Log out" (EP-ADM-15), Pause or Resume (EP-ADM-13), Limits, Delete (EP-ADM-17, asks first). "Link", "Link again" and "Limits" open nothing yet.
- The card "Which branch uses which number": one select for each branch (EP-ADM-03 with `wa_sender_id`).
- The empty state; the screen's text for `SENDER_IN_USE`.
- Queries use the keys `queryKeys.admin.senders`. These calls send no `X-Branch`.
Files: create `apps/web/src/features/admin/api.ts`, `features/admin/pages/admin-wa.page.tsx` and its test file, `features/admin/components/SenderCard.tsx` · change `app/router.tsx` (the `/admin/whatsapp` placeholder), `e2e/screens.ts` (as owner, and with `empty`).
Imitate: `apps/web/src/features/payments/pages/payments.page.tsx`.
Left out: the link dialog and the limits dialog (step F10-S07).
Tests: the label is saved on leaving the field; "Delete" asks first; "fail next" with `SENDER_IN_USE` shows the screen's text; staff typing `/admin/whatsapp` come back to their branch.
Done when: `pnpm e2e:mock --grep SCR-ADMIN-WA` passes.
Commit: `P4-T15: WhatsApp numbers page`
<!-- END STEP F10-S06 -->

<!-- STEP F10-S07 -->
#### F10-S07 · SCR-ADMIN-WA, part 2: linking a number, and its limits
Recipe: R-EXTEND · Role: `web-builder` · Task: P4-T15 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-ADMIN-WA`, the link dialog, the limits dialog and the "Validation messages" table · `docs/05-api-reference.md` rows `EP-ADM-12`, `EP-ADM-13`, `EP-ADM-14` · `docs/06-whatsapp-automation.md` `## 7. Safety limits` · `docs/08-motion-and-react-bits.md`, the row `M-qr-pulse` (search for it).
Build:
- The link dialog with two tabs.
  - "Scan QR": a waiting skeleton, then CMP-QrCode (at least 220 px, fully visible at 360 px) with the three steps. The sender is read again every 2 seconds (EP-ADM-12) until it is `connected`: then "Linked to …" and the dialog can close. Or "Timed out. Try again."
  - "Use a code": the number, "Get code", then the pairing code in two groups of four (at least 24 px) with its steps.
  - With the gateway offline both tabs show the offline message and send no request.
- The limits dialog: the seven fields, in one column on a phone; the line "With these settings: about … an hour, at most … a day" from the values typed; the four lines of advice. Every text of the "Validation messages" table.
- CMP-QrCode loads the `qrcode` library by itself; do not import `qrcode` in the page.
Files: create `apps/web/src/features/admin/components/link-sender.dialog.tsx`, `features/admin/components/sender-limits.dialog.tsx` with a test file each · change `features/admin/pages/admin-wa.page.tsx`, `features/admin/components/SenderCard.tsx`, `features/admin/api.ts`.
Imitate: `apps/web/src/features/payments/components/refund.dialog.tsx` · the CMP-QrCode example in `apps/web/src/components/ui/gallery-part2.section.tsx`.
Left out: nothing of this screen.
Tests (use fake timers and move the mock's clock): after "Link" the QR is shown, and once the sender reads `connected` the dialog says "Linked to"; the spare number ends with "Timed out. Try again."; with the gateway offline no link request is sent; a limit outside its range shows the screen's message.
Done when: `pnpm e2e:mock --grep SCR-ADMIN-WA` still passes, and `pnpm --filter @pulikkal/web build` shows `qrcode` outside `index-….js`.
Commit: `P4-T15: link dialog and limits dialog`
<!-- END STEP F10-S07 -->

<!-- STEP F10-S08 -->
#### F10-S08 · SCR-WA-TEMPLATES, part 1: the list and the editor
Recipe: R-SCREEN · Role: `web-builder` · Task: P4-T16 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-WA-TEMPLATES` · `docs/05-api-reference.md` rows `EP-WA-02`, `EP-WA-03` · `docs/06-whatsapp-automation.md` `## 5. Templates` · `docs/13-testing-and-qa.md` section 8, the row `SCR-WA-TEMPLATES`.
Build, at `/b/:slug/whatsapp/templates`. The owner edits; staff read.
- Left: the nine kinds with their English labels and an on or off dot.
- Middle: "Sent when", the switch "Send this message", the editor (CMP-Textarea, at least 8 lines tall at 360 px) in the Malayalam font with `lang="ml"` and the character counter, the variable chips (`variablesFor(kind)`) that insert at the cursor and wrap, "Last changed by", and the buttons Save (EP-WA-03), "Reset to default" and "Copy from other branch".
- "Reset to default" puts the text of `template-defaults.ts` into the box and saves nothing.
- "Copy from other branch", for the owner, exactly as its Actions row says: a dialog with the other branch and a tick list of kinds, with the screen's warning line. For each ticked kind, read the other branch's templates with `api.epWa02({ branch: <other slug> })` (the one call here that names another branch, in its header), then save here with EP-WA-03, keeping this branch's own on or off value. Then the toast "{n} messages copied."
- Staff see the text read-only with the line "Only the owner can change these messages."
- The Malayalam font is loaded only here: import `styles/malayalam-font.css` in this page file, not in `main.tsx`.
- The screen's text for `TEMPLATE_UNKNOWN_VARIABLE`. Leaving an unsaved message asks first.
Files: create `apps/web/src/features/whatsapp/api.ts`, `features/whatsapp/labels.ts`, `features/whatsapp/pages/wa-templates.page.tsx` and its test file · change `app/router.tsx` (the `whatsapp/templates` placeholder), `e2e/screens.ts` (as owner and as staff).
Imitate: `apps/web/src/features/settings/pages/settings.page.tsx`.
Left out: the preview on the right, and the phone layout with its own editor view (step F10-S09).
Tests: a chip inserts its variable at the cursor position; staff see no Save button and the read-only line; "Reset to default" changes the box and sends no request; "fail next" with `TEMPLATE_UNKNOWN_VARIABLE` shows the screen's text; no Malayalam text is typed in the test file itself (read it from `template-defaults.ts`).
Done when: `pnpm e2e:mock --grep SCR-WA-TEMPLATES` passes.
Commit: `P4-T16: message templates, list and editor`
<!-- END STEP F10-S08 -->

<!-- STEP F10-S09 -->
#### F10-S09 · SCR-WA-TEMPLATES, part 2: the preview and the phone layout
Recipe: R-EXTEND · Role: `web-builder` · Task: P4-T16 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-WA-TEMPLATES`, the preview and the "Phone layout" line · `docs/05-api-reference.md` row `EP-WA-04` · `docs/07-design-system.md` section 5.3, the row `CMP-WaPreview`.
Build:
- Right: CMP-WaPreview with the choice "sample data / a student". It asks EP-WA-04 again 500 ms after the last key, with the text in the box.
- On a phone: the list first; choosing a kind opens the editor as its own view with a back arrow; the preview sits under the editor and shows the Malayalam in full.
Files: change `apps/web/src/features/whatsapp/pages/wa-templates.page.tsx` and its test file, `features/whatsapp/api.ts`.
Imitate: what step F10-S08 wrote.
Left out: nothing of this screen.
Tests: typing sends one preview request 500 ms after the last key, not one for each key; choosing "a student" sends that student's ID; at phone width choosing a kind shows the editor and the back arrow returns to the list.
Done when: `pnpm e2e:mock --grep SCR-WA-TEMPLATES` still passes.
Commit: `P4-T16: message preview and phone layout`
<!-- END STEP F10-S09 -->

<!-- STEP F10-S10 -->
#### F10-S10 · SCR-WA-LOG
Recipe: R-SCREEN · Role: `web-builder` · Task: P4-T17 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-WA-LOG` · `docs/05-api-reference.md` rows `EP-WA-01`, `EP-WA-06` to `EP-WA-09` · `docs/06-whatsapp-automation.md` rule `BR-WA-18` (search for it) · `docs/07-design-system.md` section 12 (Interface text) · `docs/13-testing-and-qa.md` section 8, the row `SCR-WA-LOG`.
Build, at `/b/:slug/whatsapp` for owner and staff:
- The status card: number, status, paused reason, the gateway chip, CMP-Gauge for today and CMP-ProgressBar for this hour, the sending hours as clock times, and the three counts. The button "Templates".
- The filter bar: status chips, type, dates, search, all kept in the address. The table (`OUTBOX_STATUS_BADGE`); pressing a row's text opens it in CMP-WaPreview. Malayalam text carries `lang="ml"`, wraps, and is never cut.
- The row actions by status, exactly as the screen's table: Cancel (EP-WA-08), Retry (EP-WA-07), "Open in WhatsApp" (only when `manual_link` is not null; for a group "Copy text" instead), "Mark as sent" (EP-WA-09). On a card all of them can be reached.
- With no number linked: the empty state, with one wording for the owner and another for staff.
- The words "outbox", "lease" and "void" never appear on screen.
Files: create `apps/web/src/features/whatsapp/pages/wa-log.page.tsx` and its test file, `features/whatsapp/components/MessagesTable.tsx` · change `features/whatsapp/api.ts`, `app/router.tsx` (the `whatsapp` placeholder), `e2e/screens.ts` (owner, staff, and `empty`).
Imitate: `apps/web/src/features/payments/pages/payments.page.tsx`.
Left out: "New announcement" and its composer, the "Automation settings" link (stage F11).
Tests: for each status, exactly the row actions the screen's table gives; "Open in WhatsApp" is a link starting with `https://wa.me/91`; a group message offers "Copy text"; "fail next" with `WRONG_STATUS` shows the screen's text; the empty state differs for owner and staff.
Done when: `pnpm e2e:mock --grep SCR-WA-LOG` passes.
Commit: `P4-T17: message log`
<!-- END STEP F10-S10 -->

<!-- STEP F10-S11 -->
#### F10-S11 · The Messages tab of the profile, and the import's time estimate
Recipe: R-EXTEND · Role: `web-builder` · Task: P4-T17 (part 2 of 2)
Read only: `docs/09-web-app-screens.md`: in `### SCR-STUDENT-PROFILE` the Messages tab; in `### SCR-BULK-IMPORT` step 3, the line under the welcome tick · `docs/05-api-reference.md` rows `EP-STU-15`, `EP-WA-12`.
Build:
- A new tab "Messages" on the student profile: the same table and row actions as SCR-WA-LOG for one student (reuse `MessagesTable`), reading EP-STU-15.
- SCR-BULK-IMPORT, step 3: when the welcome tick is on, the line "{n} messages. They will take about … and finish around …" from EP-WA-12, and the paused wording when `minutes` is −1.
Files: change `apps/web/src/features/students/pages/student-profile.page.tsx`, `features/students/pages/bulk-import.page.tsx`, `features/students/api.ts`, `features/whatsapp/api.ts`, and the two test files.
Imitate: the Payments tab of step F09-S12.
Left out: "Resend welcome" on the Messages tab (stage F11).
Tests: the Messages tab lists that student's messages only; with the tick on and 30 valid rows the line shows 30 messages; with `minutes` −1 the line is the paused wording.
Done when: `pnpm e2e:mock --grep "SCR-STUDENT-PROFILE|SCR-BULK-IMPORT"` passes; add an entry for `/b/pulikkal/students/2?tab=messages`.
Commit: `P4-T17: messages tab and the import's time estimate`
<!-- END STEP F10-S11 -->

<!-- STEP F10-S12 -->
#### F10-S12 · Check stage F10, write its report, mark its tasks
Recipe: R-CHECK · Role: `orchestrator` · Task: P4-T01, P4-T02, P4-T15, P4-T16, P4-T17
Read only: as recipe R-CHECK says, for stage F10.
Checkers to write a section for: `responsive-checker`, `code-reviewer`.
Extra checks for this stage:
- `git grep -niE "baileys|whatsapp-web|wa-gateway" -- apps/web packages` · must find nothing: no code that contacts WhatsApp.
- `git grep -nE ">[^<]*\b(outbox|lease|void)\b[^<]*<" -- apps/web/src/features` · look at each line: these words may not be shown on screen.
- `git grep -n "malayalam-font" -- apps/web/src` · allowed: the pages that show Malayalam (templates, message log, the profile's Messages tab). Not `main.tsx`.
- `git grep -nP "[\x{0D00}-\x{0D7F}]" -- apps/web/src packages/mock-api` · must find nothing: Malayalam text lives only in `packages/shared/src/template-defaults.ts`.
- A test exists and passes for each of these; name it in the report: the row actions for each status; the staff read-only view; inserting a variable at the cursor; the limits form's field rules.
Marks, when no `must fix` is open: `P4-T01` and `P4-T02` → `[x]` · `P4-T15`, `P4-T16`, `P4-T17` → `[m]`.
Done when: `docs/reports/frontend-F10.md` exists with the two checker sections; the five tasks are marked. Under "Needs from owner": read the nine Malayalam messages on the Templates screen.
Commit: `P4-T01, P4-T02, P4-T15 to P4-T17: stage F10 checked and marked`
<!-- END STEP F10-S12 -->

### Stage F11 · Groups, Road Safety Class, reminders and announcements

Tasks: P5-T01, P5-T10, P5-T11, P5-T12, P5-T13, P5-T14. This stage also adds the controls that earlier stages left out because they needed these endpoints. The Road Safety Class is never called an exam.

<!-- STEP F11-S01 -->
#### F11-S01 · Schemas and client functions: groups
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P5-T01 (part 1 of 2)
Read only: `docs/05-api-reference.md` `## 11. Groups (branch)` · in `## 3.` the types `Group`, `GroupMember`, `Queued`, `Estimate`, `SkipReason`.
Build, in a new file `schemas/groups.ts`: `groupSchema`, `groupMemberSchema`, `queuedSchema`, `skipReasonSchema`; the query and answer of EP-GRP-01; the requests and answers of EP-GRP-02, 03, 04, 05, 07, 08; EP-GRP-06 answers 204. Client methods `epGrp01` to `epGrp08`.
Files: create `packages/shared/src/schemas/groups.ts`, `schemas/groups.test.ts` · change `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/schemas/payments.ts`.
Left out: the Road Safety Class and the reminders (step F11-S02).
Tests: as recipe R-SCHEMA point 7. Also: EP-GRP-05 refuses 201 student IDs; an unknown `wa_status` is refused.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P5-T01: group schemas and client functions`
<!-- END STEP F11-S01 -->

<!-- STEP F11-S02 -->
#### F11-S02 · Schemas and client functions: Road Safety Class, reminders, announcements
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P5-T01 (part 2 of 2)
Read only: `docs/05-api-reference.md` `## 12. Road Safety Class (branch)` · in `## 10.` rows `EP-PAY-07`, `EP-PAY-08` · in `## 16.` rows `EP-WA-10`, `EP-WA-11` · in `## 3.` the types `Reminder`, `SafetyClass`, `Attendance`.
Build:
- A new file `schemas/safety.ts`: `reminderSchema`, `safetyClassSchema`, `attendanceSchema`, and EP-SAF-01 to EP-SAF-10 (07 answers 204).
- In `schemas/payments.ts`: the answer of EP-PAY-07 and the request and answer of EP-PAY-08.
- In `schemas/wa.ts`: the requests and answers of EP-WA-10 and EP-WA-11.
- Client methods `epSaf01` to `epSaf10`, `epPay07`, `epPay08`, `epWa10`, `epWa11`.
Files: create `packages/shared/src/schemas/safety.ts`, `schemas/safety.test.ts` · change `schemas/payments.ts`, `schemas/wa.ts`, their test files, `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/schemas/groups.ts`.
Left out: nothing. After this step every endpoint of `docs/05` sections 10 to 12 and 16 has a schema.
Tests: as recipe R-SCHEMA point 7. Also: EP-PAY-08 refuses an unknown `scope`; a reminder time `25:00` is refused.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P5-T01: Road Safety Class, reminder and announcement schemas`
<!-- END STEP F11-S02 -->

<!-- STEP F11-S03 -->
#### F11-S03 · Mock: groups, and "learner's test passed"
Recipe: R-MOCK · Role: `contracts-builder` · Task: P5-T01
Read only: `docs/05-api-reference.md` `## 11. Groups (branch)`, and in `## 8.` the row `EP-STU-07` · `docs/13-testing-and-qa.md` `## 2.`, the lines about the batch period and its two groups · `docs/17-frontend-first.md` section 2.3, rules 3, 4 and 5 · `docs/03-data-model.md` `### 3.1`, the setting key `groups` (the name pattern).
Build:
- In each branch's store: `groups` and `groupMembers`. In `seed`, for `pulikkal`: the batch period 2026-12-01 to 2026-12-31 with "Pulikkal Boys Dec 2026" (member A02) and "Pulikkal Girls Dec 2026" (members A03 and A04), both `ready` with invite links. `branch2` and data set `empty` have no groups.
- From now on a student's `group` is taken from the member rows. Remove the stored value of step F08-S04.
- A new file `routes/groups.ts`: EP-GRP-01 to EP-GRP-08.
  - EP-GRP-02 makes two groups for the period, named from the `groups` setting's pattern, with status `creating`. A read 5 seconds or more after creation finds them `ready` with an invite link (worked out from the clock, no timer).
  - EP-GRP-08 with `dry_run: true` answers `queued: 0`, the skipped list from the students' flags, and an estimate of 20 seconds a message. With `dry_run: false` it marks the invites as sent and adds `pending` rows to the outbox.
- In `routes/students.ts`: EP-STU-07. It sets `learners_passed_on`; places each student in the group of the right gender whose period holds the pass date; answers `placed`, `unplaced` (with `no_group` or `no_gender`) and the rest of the shape `docs/05` gives.
Files: create `packages/mock-api/src/routes/groups.ts`, `routes/groups.test.ts` · change `seed.ts`, `store.ts`, `routes/index.ts`, `routes/students.ts`, `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/wa-admin.ts` for a change that happens after some seconds.
Left out: `GROUP_PERIOD_OVERLAP`, `GROUP_NOT_READY`, `GROUP_NAME_LOCKED`, `GENDER_MISMATCH` and every other rule: screens see them with "fail next".
Tests: T-MOCK-01 for each route in the three data sets. In `seed`: A02 reads back with the group "Pulikkal Boys Dec 2026"; EP-STU-07 for A01 (male) with a pass date in December places A01 in the Boys group; for A08 (no gender) it answers `unplaced` with `no_gender`; a new batch period is `creating`, and `ready` with the clock moved 6 seconds on.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; `EP-GRP-01` to `EP-GRP-08` and `EP-STU-07` are gone from `NOT_YET_IMPLEMENTED`.
Commit: `P5-T01: mock routes for groups and learner's test passed`
<!-- END STEP F11-S03 -->

<!-- STEP F11-S04 -->
#### F11-S04 · Mock: Road Safety Class, reminders, announcements, resending
Recipe: R-MOCK · Role: `contracts-builder` · Task: P5-T01
Read only: `docs/05-api-reference.md` `## 12. Road Safety Class (branch)`, rows `EP-PAY-07`, `EP-PAY-08`, `EP-WA-10`, `EP-WA-11` · `docs/13-testing-and-qa.md` `## 2.`, the two lines about a Road Safety Class · `docs/17-frontend-first.md` section 2.3, rules 2 and 5.
Build:
- In each branch's store: `safetyClasses` and `attendance`. In `seed`, for `pulikkal`: the class of 2026-12-13 at 09:00, `done`, with A04 `present` and A03 `absent`; the class of today + 1 at 09:00, `scheduled`, with reminders `[{1,"18:00"},{0,"07:00"}]` and A02 and A03 `invited`.
- From now on a student's `safety` value is taken from the attendance rows. Remove the stored value of step F08-S04.
- A new file `routes/safety.ts`: EP-SAF-01 to EP-SAF-10. EP-SAF-08 saves the marks it is given and counts again. EP-SAF-09 makes the next class and invites the students who were absent or not marked.
- In `routes/payments.ts`: EP-PAY-07 (the `message` value by the look-ups of `docs/17` section 2.3 rule 2, with `already_today` when a balance reminder for that student is already stored for today; it stores today in `last_reminded_on`) and EP-PAY-08 (`dry_run: true` answers the count, the skipped list with reasons and the estimate; `false` stores the reminders).
- In `routes/wa.ts`: EP-WA-10 (announcement, with a dry run) and EP-WA-11 (resend a template to students).
Files: create `packages/mock-api/src/routes/safety.ts`, `routes/safety.test.ts` · change `seed.ts`, `store.ts`, `routes/index.ts`, `routes/payments.ts`, `routes/wa.ts`, `routes/students.ts`, `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/groups.ts`.
Left out: `ATTENDANCE_TOO_EARLY`, `CLASS_NOT_EDITABLE`, `INVITEE_MARKED`, `NO_BALANCE`, `WA_NO_SENDER` and every other rule: screens see them with "fail next". No reminder is ever sent by itself.
Tests: T-MOCK-01 for each route in the three data sets. In `seed`: reminding A02 twice answers `queued`, then `already_today`; reminding A10 answers `blocked` and A11 answers `invalid_number`; EP-PAY-08 with `dry_run: true` and scope `all` queues nothing and lists A10 and A11 as skipped; EP-SAF-09 on the class of 2026-12-13 invites A03 and not A04.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; no F11 line is left in `NOT_YET_IMPLEMENTED`.
Commit: `P5-T01: mock routes for Road Safety Class, reminders and announcements`
<!-- END STEP F11-S04 -->

<!-- STEP F11-S05 -->
#### F11-S05 · SCR-GROUPS
Recipe: R-SCREEN · Role: `web-builder` · Task: P5-T10 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-GROUPS` · `docs/05-api-reference.md` rows `EP-GRP-01`, `EP-GRP-02`, `EP-GRP-04`, `EP-GRP-07` · `docs/04-business-rules.md` `## 4. Groups` · `docs/13-testing-and-qa.md` section 8, the row `SCR-GROUPS`, `SCR-GROUP-DETAIL`.
Build, at `/b/:slug/groups` for owner and staff:
- "Show archived" (in the address) and "New batch period". The banner when students have passed and are in no group.
- One card for each batch period with two tiles, Boys and Girls, always together. Each tile: name, status chip (`GROUP_STATUS_BADGE`), the members and invited counts, and exactly the buttons the screen's status table gives for that status.
- The new-batch-period dialog: start date, end date, and a preview of the two names made from the name pattern in the settings. After creating, the dialog about students already placed, when the answer's `placed` is more than 0.
- "Create on WhatsApp" and "Try again" (EP-GRP-07), "Paste link" and "Archive" (EP-GRP-04), "Copy link".
- While any group is `creating`, the list is read again every 5 seconds. The spinner is the only movement.
- The screen's texts for `GROUP_PERIOD_OVERLAP`, `WA_NO_SENDER` and the others in its table.
Files: create `apps/web/src/features/groups/api.ts`, `features/groups/labels.ts`, `features/groups/pages/groups.page.tsx` and its test file, `features/groups/components/GroupTile.tsx`, `features/groups/components/new-batch.dialog.tsx` · change `app/router.tsx` (the `groups` placeholder), `e2e/screens.ts` (owner, staff, and `empty`).
Imitate: `apps/web/src/features/admin/pages/admin-wa.page.tsx` for cards with status and buttons.
Left out: the group's own page (step F11-S06).
Tests: for each status, exactly the buttons the screen's table gives; "fail next" with `GROUP_PERIOD_OVERLAP` shows the screen's text; a `creating` group makes the list read again; the two tiles of a period are in one card.
Done when: `pnpm e2e:mock --grep "SCR-GROUPS"` passes.
Commit: `P5-T10: groups screen`
<!-- END STEP F11-S05 -->

<!-- STEP F11-S06 -->
#### F11-S06 · SCR-GROUP-DETAIL
Recipe: R-SCREEN · Role: `web-builder` · Task: P5-T10 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-GROUP-DETAIL` · `docs/05-api-reference.md` rows `EP-GRP-03` to `EP-GRP-06`, `EP-GRP-08`, `EP-STU-01`.
Build, at `/b/:slug/groups/:id`:
- The header card with the invite link (a long link shortens, with "Copy") and the buttons "Send invites", "Add students", "Edit". "Post in group" is added in step F11-S14.
- "Send invites" in two steps: first the dry run (EP-GRP-08 with `dry_run: true`) showing the count, the skipped list with reasons and the time line; then "Send" (the same call with `dry_run: false`, one idempotency key for the dialog).
- "Add students": a picker that scrolls inside the dialog (EP-STU-01), then EP-GRP-05. `CONFIRM_REQUIRED` with `GENDER_MISMATCH` opens the confirm dialog.
- The members table with "Resend", "Move" and "Remove" (EP-GRP-06, asks first).
- "Edit": the name can be changed only while the group is not created or has failed (`GROUP_NAME_LOCKED` otherwise).
- An unknown ID shows SCR-NOT-FOUND. The empty text for no members.
Files: create `apps/web/src/features/groups/pages/group-detail.page.tsx` and its test file, `features/groups/components/send-invites.dialog.tsx`, `features/groups/components/add-students.dialog.tsx` · change `features/groups/api.ts`, `app/router.tsx` (the `groups/:id` placeholder), `e2e/screens.ts` (group 1, as staff).
Imitate: `apps/web/src/features/students/pages/student-profile.page.tsx`.
Left out: "Post in group" (step F11-S14).
Tests: "Send invites" shows the count, the skipped students and the time before anything is sent; "Send" is a second request with `dry_run: false`; the name field is read-only for a `ready` group; removing a member asks first.
Done when: `pnpm e2e:mock --grep SCR-GROUP-DETAIL` passes.
Commit: `P5-T10: group page with members and invites`
<!-- END STEP F11-S06 -->

<!-- STEP F11-S07 -->
#### F11-S07 · Students list: "Mark learner's test passed", "Set test date", the Group filter
Recipe: R-EXTEND · Role: `web-builder` · Task: P5-T11 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-STUDENTS`, the selection bar's actions and the Group filter · `docs/05-api-reference.md` rows `EP-STU-07`, `EP-STU-08`, `EP-GRP-01` · `docs/04-business-rules.md` rules `BR-STU-11`, `BR-STU-12`.
Build, on SCR-STUDENTS:
- In the selection bar: "Mark learner's test passed": a dialog with the date, then the result dialog with the lists Placed in a group, Not placed (with the reason), Skipped, and the invites line, all from the answer of EP-STU-07.
- In the selection bar: "Set test date": a date, and "Clear the test date" (EP-STU-08 with `test_date: null`). `CONFIRM_REQUIRED` with `TEST_BEFORE_30_DAYS` opens the confirm dialog with the screen's text. The skipped list from the answer.
- Both are marked Idem: one key for each dialog.
- The Group filter in the filter bar, filled from EP-GRP-01, with the value `none` for passed students in no group.
Files: create `apps/web/src/features/students/components/learners-passed.dialog.tsx`, `features/students/components/test-date.dialog.tsx` with a test file each · change `features/students/pages/students.page.tsx`, `features/students/api.ts`.
Imitate: `apps/web/src/features/groups/components/send-invites.dialog.tsx` for a dialog that ends with a result list.
Left out: "Add to group" and "Remind" in the bar, and the same actions on the profile (step F11-S08).
Tests: two ticked students and a date send both IDs in one request; the result dialog shows the group each one joined, from the answer (flow T-E2E-07); "fail next" with `TEST_BEFORE_30_DAYS` shows the confirm dialog; "Clear the test date" sends `test_date: null`.
Done when: `pnpm e2e:mock --grep SCR-STUDENTS` passes.
Commit: `P5-T11: learner's test passed and test date for many students`
<!-- END STEP F11-S07 -->

<!-- STEP F11-S08 -->
#### F11-S08 · "Add to group" and "Remind" on the list, and the same actions on the profile
Recipe: R-EXTEND · Role: `web-builder` · Task: P5-T11 (part 2 of 2)
Read only: `docs/09-web-app-screens.md`: in `### SCR-STUDENTS` the bar's actions "Add to group" and "Remind"; in `### SCR-STUDENT-PROFILE` the actions "Mark learner's test passed", "Set test date", "Add to group", "Remind" and "Resend welcome"; in `### SCR-DUES` the result texts of a reminder · `docs/05-api-reference.md` rows `EP-GRP-05`, `EP-PAY-07`, `EP-PAY-08`, `EP-WA-11`.
Build:
- SCR-STUDENTS, selection bar: "Add to group" (choose a group, then EP-GRP-05) and "Remind" (EP-PAY-08 with scope `students`: first the dry run with the count, the skipped list and the time, then the send).
- SCR-STUDENT-PROFILE: "Mark learner's test passed" and "Set test date" (the dialogs of step F11-S07 for one student), "Add to group", "Remind" on the fee card (EP-PAY-07, one toast for each result value with the texts SCR-DUES gives), and "Resend welcome" on the Messages tab (EP-WA-11).
Files: create `apps/web/src/features/groups/components/add-to-group.dialog.tsx`, `features/payments/components/remind-many.dialog.tsx` with a test file each · change `features/students/pages/students.page.tsx`, `features/students/pages/student-profile.page.tsx`, `features/payments/api.ts`, `features/whatsapp/api.ts`.
Imitate: the dialogs of step F11-S07.
Left out: reminders on SCR-DUES and on the dashboard (step F11-S12).
Tests: "Remind" for three ticked students shows the count and the time before anything is queued; on the profile "Remind" twice shows the queued text, then the "already reminded today" text; a student marked "Do not message" shows the blocked text.
Done when: `pnpm e2e:mock --grep "SCR-STUDENTS|SCR-STUDENT-PROFILE"` passes.
Commit: `P5-T11: add to group and reminders from the students screens`
<!-- END STEP F11-S08 -->

<!-- STEP F11-S09 -->
#### F11-S09 · SCR-SAFETY
Recipe: R-SCREEN · Role: `web-builder` · Task: P5-T12 (part 1 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-SAFETY` · `docs/05-api-reference.md` rows `EP-SAF-01`, `EP-SAF-02`, `EP-SAF-10`, `EP-GRP-01` · `docs/04-business-rules.md` `## 5. Road Safety Class` · `docs/13-testing-and-qa.md` section 8, the row `SCR-SAFETY`, `SCR-SAFETY-DETAIL`.
Build, at `/b/:slug/safety-classes` for owner and staff:
- "Upcoming" as cards with the three counts; "Past" as a table.
- The create dialog: name, date, time, place, note; up to four reminder rows, each showing the moment it will go, or "Ignored: this is after the class starts"; invitees "By group" or "Pick students" (EP-SAF-10; the picker scrolls inside the dialog); "Also invite students who have already attended"; the line "{n} students will be invited."
- EP-SAF-02 is marked Idem. After creating, the class's page opens.
- Use the words "Road Safety Class" everywhere. Never "exam" or "test" for this class.
Files: create `apps/web/src/features/safety/api.ts`, `features/safety/labels.ts`, `features/safety/pages/safety.page.tsx` and its test file, `features/safety/components/safety-class.dialog.tsx` · change `app/router.tsx` (the `safety-classes` placeholder), `e2e/screens.ts` (owner, staff, and `empty`).
Imitate: `apps/web/src/features/groups/pages/groups.page.tsx`.
Left out: the class's own page (steps F11-S10 and F11-S11).
Tests: a reminder that falls after the class starts shows "Ignored: this is after the class starts"; a fifth reminder row cannot be added; the invited line follows the groups chosen; the page holds no word "exam".
Done when: `pnpm e2e:mock --grep "SCR-SAFETY"` passes.
Commit: `P5-T12: Road Safety Class list and create dialog`
<!-- END STEP F11-S09 -->

<!-- STEP F11-S10 -->
#### F11-S10 · SCR-SAFETY-DETAIL, part 1: the header and its actions
Recipe: R-SCREEN · Role: `web-builder` · Task: P5-T12 (part 2 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-SAFETY-DETAIL` · `docs/05-api-reference.md` rows `EP-SAF-03` to `EP-SAF-07`, `EP-SAF-09`.
Build, at `/b/:slug/safety-classes/:id`:
- The header with the class details and the three counts, which stay in view while the list scrolls.
- "Edit" (the dialog of step F11-S09 filled in; EP-SAF-04) and "Cancel class" (EP-SAF-05). Each offers "Tell the invited students … on WhatsApp" when the screen says so, sent as `notify`.
- "Add students" (EP-SAF-06) and removing an invitee (EP-SAF-07).
- "Create next class": date, time and the number of absent or unmarked students who will be invited (EP-SAF-09).
- The invitee list, read-only in this step.
- A cancelled class shows every control disabled except "Create next class". An unknown ID shows SCR-NOT-FOUND.
- The screen's texts for `CLASS_NOT_EDITABLE` and `INVITEE_MARKED`.
Files: create `apps/web/src/features/safety/pages/safety-detail.page.tsx` and its test file, `features/safety/components/next-class.dialog.tsx` · change `features/safety/api.ts`, `app/router.tsx` (the `safety-classes/:id` placeholder), `e2e/screens.ts` (class 1 and class 2, as staff).
Imitate: `apps/web/src/features/groups/pages/group-detail.page.tsx`.
Left out: marking attendance, the reminders card and the card "Reminder did not reach" (step F11-S11).
Tests: cancelling with the notify tick sends `notify: true`; a cancelled class has only "Create next class" enabled; "fail next" with `CLASS_NOT_EDITABLE` shows the screen's text.
Done when: `pnpm e2e:mock --grep SCR-SAFETY-DETAIL` passes.
Commit: `P5-T12: Road Safety Class page, header and actions`
<!-- END STEP F11-S10 -->

<!-- STEP F11-S11 -->
#### F11-S11 · SCR-SAFETY-DETAIL, part 2: attendance and reminders
Recipe: R-EXTEND · Role: `web-builder` · Task: P5-T12 (part 3 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-SAFETY-DETAIL`, the attendance part, the reminders card and "Reminder did not reach" · `docs/05-api-reference.md` rows `EP-SAF-03`, `EP-SAF-08`, `EP-WA-09`.
Build:
- Attendance: one row for each invitee with Present and Absent (each at least 44 px), "Mark all present", and "Save attendance". Only the rows that were changed are sent (EP-SAF-08).
- Before the class day the controls are disabled, with the line "Attendance opens on the class day."
- The reminders card, with the counts for each reminder from `reminders_sent`.
- The card "Reminder did not reach": Call (a `tel:` link), "Open in WhatsApp" and "Mark as sent" (EP-WA-09).
- Leaving with unsaved marks asks first. The screen's text for `ATTENDANCE_TOO_EARLY`.
Files: change `apps/web/src/features/safety/pages/safety-detail.page.tsx` and its test file, `features/safety/api.ts` · create `features/safety/components/AttendanceList.tsx`.
Imitate: what step F11-S10 wrote.
Left out: nothing of this screen.
Tests: marking two of five invitees and saving sends exactly two marks (flow T-E2E-08, the attendance part); "Mark all present" marks every row; before the class day the buttons are disabled and the line is shown.
Done when: `pnpm e2e:mock --grep SCR-SAFETY-DETAIL` still passes, including the touch-target check at 360 px.
Commit: `P5-T12: attendance and reminders on the Road Safety Class page`
<!-- END STEP F11-S11 -->

<!-- STEP F11-S12 -->
#### F11-S12 · Reminders on SCR-DUES and on the dashboard
Recipe: R-EXTEND · Role: `web-builder` · Task: P5-T13 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-DUES`, every "Remind" control and the Group filter; in `### SCR-DASH` the Actions row "Remind (tests soon row)" · `docs/05-api-reference.md` rows `EP-PAY-07`, `EP-PAY-08` · `docs/04-business-rules.md` rules `BR-FEE-10` to `BR-FEE-14`.
Build:
- SCR-DUES: "Remind" on a row (EP-PAY-07), with one toast for each result value, using the screen's texts.
- SCR-DUES: the "Remind…" button and its dialog in two steps: who (all, a group, or the ticked students), then the dry-run result with the count, the skipped list with reasons and the time line; then the send. Reuse `remind-many.dialog.tsx` of step F11-S08.
- The Group filter of SCR-DUES.
- SCR-DASH: "Remind" on each row of "Tests in the next 7 days with fees due".
- An estimate whose `minutes` is −1 shows "Sending is paused. The messages will wait."
Files: change `apps/web/src/features/payments/pages/dues.page.tsx`, `features/payments/components/remind-many.dialog.tsx`, `features/dashboard/pages/dash.page.tsx`, `features/payments/api.ts`, and their test files.
Imitate: the reminder controls of step F11-S08.
Left out: the settings that decide when reminders go by themselves (step F11-S13).
Tests: the bulk dialog shows the count, the skipped students and the time before the send button can be pressed; who is skipped and how long it takes come from the answer, never from the page; `minutes` −1 shows the paused wording; "fail next" with `NO_BALANCE` shows the screen's text.
Done when: `pnpm e2e:mock --grep "SCR-DUES|SCR-DASH"` passes.
Commit: `P5-T13: balance reminders for one student and for many`
<!-- END STEP F11-S12 -->

<!-- STEP F11-S13 -->
#### F11-S13 · SCR-WA-SETTINGS
Recipe: R-SCREEN · Role: `web-builder` · Task: P5-T13 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-WA-SETTINGS` · `docs/05-api-reference.md` rows `EP-SET-01`, `EP-SET-02` · `docs/03-data-model.md` `### 3.1`, the keys `fee_reminder`, `safety_class`, `welcome`, `groups` · `docs/13-testing-and-qa.md` section 8, the row `SCR-WA-SETTINGS`.
Build, at `/b/:slug/whatsapp/settings`, for the owner only:
- Four cards, each with its own "Save", stacked on a phone: balance reminders, Road Safety Class, welcome message, groups (the name pattern with its live example).
- Each "Save" sends only its own key to EP-SET-02. Leaving with an unsaved card asks first.
- On SCR-WA-LOG, for the owner, the link "Automation settings" to this page.
Files: create `apps/web/src/features/whatsapp/pages/wa-settings.page.tsx` and its test file · change `features/whatsapp/pages/wa-log.page.tsx`, `app/router.tsx` (the `whatsapp/settings` placeholder), `e2e/screens.ts` (as owner).
Imitate: `apps/web/src/features/settings/pages/settings.page.tsx` (reuse `useSettings` and `useSaveSetting`).
Left out: nothing of this screen.
Tests: saving the groups card sends only the key `groups`; the example follows the pattern typed; staff typing this address are sent to `/b/pulikkal/whatsapp`.
Done when: `pnpm e2e:mock --grep "SCR-WA-SETTINGS|SCR-WA-LOG"` passes.
Commit: `P5-T13: WhatsApp automation settings`
<!-- END STEP F11-S13 -->

<!-- STEP F11-S14 -->
#### F11-S14 · The announcement composer
Recipe: R-EXTEND · Role: `web-builder` · Task: P5-T14
Read only: `docs/09-web-app-screens.md` `### SCR-WA-LOG`, "New announcement" and the composer; in `### SCR-GROUP-DETAIL` the control "Post in group" · `docs/05-api-reference.md` row `EP-WA-10` · `docs/06-whatsapp-automation.md` rules `BR-WA-44` to `BR-WA-49` (search for `BR-WA-44`).
Build:
- "New announcement" on SCR-WA-LOG opens the composer: the message in the Malayalam font with the counter and the three variable chips; To: chosen students, a group, or all active students; for a group the choice "Post once in the group chat", offered only when the group is `ready`; the preview in CMP-WaPreview.
- "Check" runs the dry run (EP-WA-10 with `dry_run: true`) and shows the count, the skipped list and the time. Only then "Send to {count}" can be pressed. One idempotency key for the dialog.
- "Post in group" on the group's page opens the composer with that group chosen.
- The screen's text for `TEMPLATE_UNKNOWN_VARIABLE` and `GROUP_NOT_READY`.
Files: create `apps/web/src/features/whatsapp/components/announcement.dialog.tsx` and its test file · change `features/whatsapp/pages/wa-log.page.tsx`, `features/groups/pages/group-detail.page.tsx`, `features/whatsapp/api.ts`.
Imitate: `apps/web/src/features/payments/components/remind-many.dialog.tsx` for the check-then-send flow · `features/whatsapp/pages/wa-templates.page.tsx` for the editor with chips.
Left out: nothing. After this step no control of these screens is missing.
Tests: "Send to" cannot be pressed before "Check"; the group-chat choice is offered for a `ready` group and not for a `creating` one; "Post in group" opens the composer with the group chosen; the dry-run numbers shown are the answer's.
Done when: `pnpm e2e:mock --grep "SCR-WA-LOG|SCR-GROUP-DETAIL"` passes.
Commit: `P5-T14: announcement composer`
<!-- END STEP F11-S14 -->

<!-- STEP F11-S15 -->
#### F11-S15 · Check stage F11, write its report, mark its tasks
Recipe: R-CHECK · Role: `orchestrator` · Task: P5-T01, P5-T10, P5-T11, P5-T12, P5-T13, P5-T14
Read only: as recipe R-CHECK says, for stage F11.
Checkers to write a section for: `responsive-checker`, `code-reviewer`.
Extra checks for this stage:
- `git grep -niE "\bexam\b" -- apps/web/src` · must find nothing.
- `pnpm --filter @pulikkal/mock-api test`: the list `NOT_YET_IMPLEMENTED` holds only the F12 lines.
- A test exists and passes for each of these; name it in the report: the buttons offered for each group status; the overlap error; the invite dialog with its estimate; the bulk-remind dialog showing count, skipped and time before sending; attendance sends only changed rows; each settings card saves only its own key; the composer offers the group chat only for a ready group.
- `git grep -nE "skipped\s*=|estimate\s*=|minutes\s*[*/+-]" -- apps/web/src/features` · look at each line: who is skipped and how long sending takes always come from the answer.
Marks, when no `must fix` is open: `P5-T01` → `[x]` · `P5-T10`, `P5-T11`, `P5-T12`, `P5-T13`, `P5-T14` → `[m]`.
Done when: `docs/reports/frontend-F11.md` exists with the two checker sections; the six tasks are marked.
Commit: `P5-T01, P5-T10 to P5-T14: stage F11 checked and marked`
<!-- END STEP F11-S15 -->

### Stage F12 · Money, staff, the full dashboard and reports

Tasks: P6-T01, P6-T09, P6-T10, P6-T11, P6-T13. After this stage every endpoint an app calls has a mock route.

<!-- STEP F12-S01 -->
#### F12-S01 · Schemas and client functions: expenses, income, categories, vehicles
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P6-T01 (part 1 of 2)
Read only: `docs/05-api-reference.md` `## 13. Money (branch)` · in `## 3.` the types `Category`, `Transaction`.
Build, in a new file `schemas/money.ts`: `categorySchema`, `transactionSchema`; the query and answer of EP-TXN-01; the requests and answers of EP-TXN-02, 03, 04; EP-TXN-05, 06, 07; the answer of EP-TXN-08. Client methods `epTxn01` to `epTxn08`.
Files: create `packages/shared/src/schemas/money.ts`, `schemas/money.test.ts` · change `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/schemas/payments.ts`.
Left out: salary, reports, alerts, overview, audit (step F12-S02).
Tests: as recipe R-SCHEMA point 7. Also: `litres_milli` must be a whole number; EP-TXN-03 refuses the field `type`.
Done when: `pnpm --filter @pulikkal/shared test` passes. Note: the file `packages/shared/src/money.ts` (helpers) already exists; the new file is `schemas/money.ts`.
Commit: `P6-T01: money schemas and client functions`
<!-- END STEP F12-S01 -->

<!-- STEP F12-S02 -->
#### F12-S02 · Schemas and client functions: salary, reports, alerts, owner overview, activity log
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P6-T01 (part 2 of 2)
Read only: `docs/05-api-reference.md` `## 14. Staff and salary (branch)`, rows `EP-STF-05` to `EP-STF-08` · `## 15. Reports (branch)` · in `## 7.` the row `EP-DASH-03` · in `## 5.` the row `EP-ADM-07` · in `## 17.` the row `EP-AUD-01` · in `## 3.` the types `SalaryMonth`, `Alert`, `AuditEntry`.
Build:
- A new file `schemas/salary.ts`: `salaryMonthSchema` and EP-STF-05 to EP-STF-08.
- A new file `schemas/reports.ts`, for EP-REP-01: the eleven kinds as an enum, the query, and the answer `{ kind, from, to, columns, rows, totals }`. `rows` is a list of objects whose values are text, a number or null.
- In `schemas/dashboard.ts`: `alertSchema` and the answer of EP-DASH-03.
- In `schemas/admin.ts`: the query and answer of EP-ADM-07.
- A new file `schemas/audit.ts`: the query and answer of EP-AUD-01.
- Client methods `epStf05` to `epStf08`, `epRep01(kind, query)`, `epDash03`, `epAdm07`, `epAud01`.
Files: create `packages/shared/src/schemas/salary.ts`, `schemas/reports.ts`, `schemas/audit.ts` and a test file for each · change `schemas/dashboard.ts`, `schemas/admin.ts`, `types.ts`, `index.ts`, `client.ts`, `client.test.ts`, `packages/shared/package.json`.
Imitate: `packages/shared/src/schemas/money.ts`.
Left out: nothing. After this step every endpoint in `permissions.ts`, except the two gateway ones and EP-AUTH-02, has a client method.
Tests: as recipe R-SCHEMA point 7. Also: a twelfth report kind is refused; a column `type` outside text, money, number, date is refused.
Done when: `pnpm --filter @pulikkal/shared test` passes.
Commit: `P6-T01: salary, report, alert, overview and audit schemas`
<!-- END STEP F12-S02 -->

<!-- STEP F12-S03 -->
#### F12-S03 · Mock: expenses, petrol, other income, categories, vehicles
Recipe: R-MOCK · Role: `contracts-builder` · Task: P6-T01
Read only: `docs/05-api-reference.md` `## 13. Money (branch)` · `docs/17-frontend-first.md` section 2.5, the rows "Expenses, this month" and "Other income, this month" · `docs/03-data-model.md` `## 4. Seed rows`, the expense and income categories.
Build:
- In each branch's store: `categories` (as `docs/03` section 4 seeds them, in every data set, with the system categories Salary and Petrol) and `transactions` (in `demo` only: one entry in each seeded expense category except Salary and Petrol, two Petrol entries for vehicle `KL10AB1234` with litres and rising odometer readings, and one other-income entry, all dated this month).
- A new file `routes/money.ts`: EP-TXN-01 (filters, with totals when `docs/05` gives them), EP-TXN-02, 03, 04 (cancel sets `voided_at`, the person and the reason), EP-TXN-05, 06, 07, and EP-TXN-08 (each vehicle with its last odometer reading and date, from the Petrol entries).
- In `routes/dashboard.ts`: the month's `expenses_paise`, `other_income_paise`, `net_paise` and `expense_breakdown` are now sums over `transactions` that are not cancelled.
Files: create `packages/mock-api/src/routes/money.ts`, `routes/money.test.ts` · change `seed.ts`, `store.ts`, `routes/index.ts`, `routes/dashboard.ts`, `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/payments.ts`.
Left out: `ODOMETER_LOWER`, `CATEGORY_NOT_ALLOWED`, `USE_SALARY_ENDPOINT`, `ALREADY_VOIDED`: screens see them with "fail next" · salary payments (step F12-S04).
Tests: T-MOCK-01 for each route in the three data sets. In `demo`: EP-TXN-08 lists `KL10AB1234` with the higher of its two odometer readings; a new expense of ₹500 dated today raises the dashboard's `expenses_paise` by 50000; cancelling it brings the old figure back.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; `EP-TXN-01` to `EP-TXN-08` are gone from `NOT_YET_IMPLEMENTED`.
Commit: `P6-T01: mock routes for expenses, income and categories`
<!-- END STEP F12-S03 -->

<!-- STEP F12-S04 -->
#### F12-S04 · Mock: salary, alerts, the owner overview and the activity log
Recipe: R-MOCK · Role: `contracts-builder` · Task: P6-T01
Read only: `docs/05-api-reference.md` rows `EP-STF-05` to `EP-STF-08`, `EP-DASH-03`, `EP-ADM-07`, `EP-AUD-01` · `docs/17-frontend-first.md` section 2.3, rule 3, and section 2.5, the row "Salary" · `docs/04-business-rules.md` `## 7. Salary` and `## 9. Dashboards and alerts`.
Build:
- In `demo`: an advance to Arun in the current month, and a full salary to Suresh for the previous month, as `transactions` in the Salary category with `staff`, `salary_kind` and `salary_month`.
- In `routes/staff.ts`: EP-STF-05 (the twelve months of a year for one staff member: payable, paid, pending, bonus, note and the month's payments), EP-STF-06 (sets a month's payable and note), EP-STF-07 (adds a salary, advance or bonus payment as a transaction), EP-STF-08 (every staff member for one month). Paid, pending and bonus are sums over the store.
- In `routes/dashboard.ts`: EP-DASH-03. Return an alert only for a kind of `docs/04` section 9 that is a plain filter over stored rows (for example students with a test within 7 days and a balance; failed messages; a number that is not connected).
- In `routes/admin.ts`: EP-ADM-07. For each branch the month figures and the now figures added up from that branch's store, their sums, each sender with its usage, and the cancelled payments of the month. It is a central route: it names no branch.
- A new file `routes/audit.ts`: EP-AUD-01, the branch's activity entries with their filters, newest first.
Files: create `packages/mock-api/src/routes/audit.ts`, `routes/audit.test.ts` · change `seed.ts`, `routes/staff.ts`, `routes/dashboard.ts`, `routes/admin.ts`, `routes/index.ts`, their test files, `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/money.ts`.
Left out: `SALARY_EXCEEDS_PAYABLE`, `STAFF_INACTIVE` (seen with "fail next") · the reports (step F12-S05).
Tests: T-MOCK-01 for each route in the three data sets. In `demo`: Arun's pending amount this month is ₹18,000 minus the advance; a new advance of ₹1,000 lowers it by ₹1,000 and raises the dashboard's expenses by ₹1,000; EP-ADM-07's combined fee income equals the sum of the two branches' figures; EP-AUD-01 as staff answers `403 FORBIDDEN`.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; the only ID left in `NOT_YET_IMPLEMENTED` is `EP-REP-01`.
Commit: `P6-T01: mock routes for salary, alerts, overview and activity log`
<!-- END STEP F12-S04 -->

<!-- STEP F12-S05 -->
#### F12-S05 ★ · Mock: the eleven reports
Recipe: R-MOCK · Role: `contracts-builder` · Task: P6-T01
Read only: `docs/05-api-reference.md` `## 15. Reports (branch)`, the whole table of kinds · `docs/09-web-app-screens.md` `### SCR-REPORTS`, only the table of kinds with their titles · `docs/17-frontend-first.md` section 2.3, rule 3.
Build, in a new file `routes/reports.ts`, the one route EP-REP-01 with `:kind` in its path:
- One small function for each of the eleven kinds. It takes the branch's store and the query, and returns `columns`, `rows` and `totals`.
- Each report is a filter and a sum over rows already in the store. Rows: what the "Rows" column of the table in `docs/05` says. Extra filter: the one that table names.
- `columns`: one for each value shown, with a `key`, an English `label` and a `type` of text, money, number or date. Money values are whole paise.
- `from` and `to` are required, except for the kind `dues`.
- Do the kinds in this order, running the tests after each: `collections`, `dues`, `students`, `classes`, `expenses`, `petrol`, `salary`, `income-statement`, `voids`, `messages`, `safety-attendance`.
Files: create `packages/mock-api/src/routes/reports.ts`, `routes/reports.test.ts` · change `routes/index.ts`, `mock-api.test.ts`.
Imitate: `packages/mock-api/src/routes/dashboard.ts` for sums over the store.
Left out: any figure the store cannot give by a plain sum. If a kind needs one, leave that column out and say so in your report.
Tests: T-MOCK-01 for each of the eleven kinds in the three data sets. In `seed`: `collections` for this month has a totals row whose amount equals the sum of its rows; `dues` lists the same students as EP-PAY-06; an unknown kind answers `VALIDATION` or `NOT_FOUND` as the schema decides.
Done when: `pnpm --filter @pulikkal/mock-api test` passes; the list `NOT_YET_IMPLEMENTED` in `mock-api.test.ts` is empty (T-MOCK-02).
Commit: `P6-T01: mock route for the eleven reports`
<!-- END STEP F12-S05 -->

<!-- STEP F12-S06 -->
#### F12-S06 · SCR-MONEY
Recipe: R-SCREEN · Role: `web-builder` · Task: P6-T09 (part 1 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-MONEY` · `docs/05-api-reference.md` rows `EP-TXN-01`, `EP-TXN-04`, `EP-TXN-05`, `EP-FILE-02` · `docs/04-business-rules.md` `## 6. Money` · `docs/13-testing-and-qa.md` section 8, the row `SCR-MONEY`, `SCR-TXN-FORM`.
Build, at `/b/:slug/money?tab=` for owner and staff:
- The month field, "Categories", and "Add entry", whose label follows the tab. The two buttons open nothing yet.
- Three tabs kept in the address: Expenses, Petrol (with vehicle, litres, price per litre, odometer, station), Other income. Each with its strip of totals from the answer, its filters and its table (cards on a phone).
- A cancelled entry is shown with its amount struck through, or hidden, as the screen's filter says. "Cancel" on a row asks for a reason (EP-TXN-04).
- A salary row carries the "Salary" badge, and its "Edit" goes to the staff page `/b/:slug/staff/<id>`.
- The bill icon reads the file with `api.epFile02(key)` and opens it in a new tab.
Files: create `apps/web/src/features/money/api.ts`, `features/money/labels.ts`, `features/money/pages/money.page.tsx` and its test file · change `app/router.tsx` (the `money` placeholder), `e2e/screens.ts` (owner, staff, and `empty`).
Imitate: `apps/web/src/features/payments/pages/payments.page.tsx`.
Left out: the entry form (step F12-S07) and the category manager (step F12-S08).
Tests: the Petrol tab shows the petrol columns and the other tabs do not; a cancelled entry has its amount struck through; the totals strip equals the answer's totals; the tab in the address is the tab shown.
Done when: `pnpm e2e:mock --grep SCR-MONEY` passes.
Commit: `P6-T09: expenses, petrol and other income lists`
<!-- END STEP F12-S06 -->

<!-- STEP F12-S07 -->
#### F12-S07 · SCR-TXN-FORM
Recipe: R-SCREEN · Role: `web-builder` · Task: P6-T09 (part 2 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-TXN-FORM` · `docs/05-api-reference.md` rows `EP-TXN-02`, `EP-TXN-03`, `EP-TXN-05`, `EP-TXN-08`, `EP-FILE-01` · `docs/12-security-and-permissions.md` `## 8. Files`.
Build, as a dialog on `/b/:slug/money`, opened by "Add entry" and by a row's "Edit":
- Category (the Salary category is not offered), amount, date, method, note, bill photo.
- For Petrol: vehicle number (suggestions from EP-TXN-08, upper case, no spaces), litres, odometer with the hint "Last reading …", station. These fields appear only for Petrol and fit at 360 px.
- The bill: a picture is reduced with `compressImage` from `lib/image-compress.ts` and uploaded at once with `purpose: "bill"` (EP-FILE-01). "Save" waits for a running upload. The preview does not push "Save" off the screen. On a phone the field opens the camera or the gallery (`accept="image/*"` with `capture`).
- `CONFIRM_REQUIRED` with `ODOMETER_LOWER` opens the confirm dialog.
- EP-TXN-02 is marked Idem. The screen's texts for `FILE_TOO_LARGE`, `FILE_TYPE`, `CATEGORY_NOT_ALLOWED`, `USE_SALARY_ENDPOINT`.
Files: create `apps/web/src/features/money/components/txn-form.dialog.tsx` and its test file · change `features/money/pages/money.page.tsx`, `features/money/api.ts`, `e2e/screens.ts` (an entry for the address that opens the form, as the screen's section names it).
Imitate: `apps/web/src/features/payments/components/payment-form.dialog.tsx` · the upload of step F08-S15.
Left out: the category manager (step F12-S08).
Tests: the petrol fields appear only for the Petrol category; the Salary category is not in the list; "Save" is disabled while an upload runs; "fail next" with `ODOMETER_LOWER` shows the confirm dialog; a vehicle number typed as `kl 10 ab 1234` is sent as `KL10AB1234`.
Done when: `pnpm e2e:mock --grep SCR-TXN-FORM` passes.
Commit: `P6-T09: expense and income form with bill photo`
<!-- END STEP F12-S07 -->

<!-- STEP F12-S08 -->
#### F12-S08 · The category manager
Recipe: R-EXTEND · Role: `web-builder` · Task: P6-T09 (part 3 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-MONEY`, the category manager and its Actions rows · `docs/05-api-reference.md` rows `EP-TXN-05`, `EP-TXN-06`, `EP-TXN-07`.
Build, as CMP-Drawer opened by "Categories" on SCR-MONEY:
- The list of categories: rename in place, an active switch, order buttons (EP-TXN-07).
- The system categories (Salary, Petrol) are locked.
- "Add category" (EP-TXN-06). The screen's text for `EXISTS`.
Files: create `apps/web/src/features/money/components/CategoryDrawer.tsx` and its test file · change `features/money/pages/money.page.tsx`, `features/money/api.ts`.
Imitate: `apps/web/src/features/classes/components/MyStudentDrawer.tsx`.
Left out: deleting a category: it is switched off, never deleted.
Tests: a system category has no rename field and no switch; renaming saves on leaving the field; "fail next" with `EXISTS` shows the screen's text.
Done when: `pnpm e2e:mock --grep SCR-MONEY` still passes.
Commit: `P6-T09: expense category manager`
<!-- END STEP F12-S08 -->

<!-- STEP F12-S09 -->
#### F12-S09 · SCR-STAFF
Recipe: R-SCREEN · Role: `web-builder` · Task: P6-T10 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-STAFF` · `docs/05-api-reference.md` rows `EP-STF-01`, `EP-STF-02`, `EP-STF-04`, `EP-STF-07`, `EP-STF-08` · `docs/04-business-rules.md` `## 7. Salary` · `docs/13-testing-and-qa.md` section 8, the row `SCR-STAFF`, `SCR-STAFF-DETAIL`.
Build, at `/b/:slug/staff` for owner and staff:
- The month field, "Add staff", the strip Payable, Paid, Pending, Bonus from the answer, and the table with "Pay" and "Open".
- The staff dialog (add and edit): the fields the screen lists (EP-STF-02, EP-STF-04).
- The pay dialog: kind (Salary, Advance, Bonus), month, the line "Payable · Paid · Pending", the amount already filled with the pending amount for Salary, method, date, note (EP-STF-07, marked Idem). It is a bottom sheet on a phone.
- `CONFIRM_REQUIRED` with `SALARY_EXCEEDS_PAYABLE` or `STAFF_INACTIVE` opens the confirm dialog.
Files: create `apps/web/src/features/staff/api.ts`, `features/staff/labels.ts`, `features/staff/pages/staff.page.tsx` and its test file, `features/staff/components/staff.dialog.tsx`, `features/staff/components/pay-salary.dialog.tsx` · change `app/router.tsx` (the `staff` placeholder), `e2e/screens.ts` (owner, staff, and `empty`).
Imitate: `apps/web/src/features/money/pages/money.page.tsx` · `features/payments/components/payment-form.dialog.tsx`.
Left out: the staff member's own page (step F12-S10).
Tests: for Salary the amount starts as the pending amount of the answer; for Advance it starts empty; "fail next" with `SALARY_EXCEEDS_PAYABLE` shows the confirm dialog; the strip equals the answer's totals.
Done when: `pnpm e2e:mock --grep "SCR-STAFF"` passes.
Commit: `P6-T10: staff and salary list with the pay dialog`
<!-- END STEP F12-S09 -->

<!-- STEP F12-S10 -->
#### F12-S10 · SCR-STAFF-DETAIL
Recipe: R-SCREEN · Role: `web-builder` · Task: P6-T10 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-STAFF-DETAIL` · `docs/05-api-reference.md` rows `EP-STF-03`, `EP-STF-05`, `EP-STF-06`, `EP-TXN-03`, `EP-TXN-04`.
Build, at `/b/:slug/staff/:id`:
- The header with the login line (email, role, active) when the staff member has one; "Pay" and "Edit" (the dialogs of step F12-S09). For an instructor, the card "Students assigned".
- The year table, with a year select: one row for each month with Payable (and its pencil, EP-STF-06 with a note), Paid, Pending, Bonus, Note. A row opens to that month's payments, each with "Edit" (EP-TXN-03) and "Cancel" (EP-TXN-04, asks for a reason).
- A year before the joining year shows "No months in this year." An unknown ID shows SCR-NOT-FOUND.
Files: create `apps/web/src/features/staff/pages/staff-detail.page.tsx` and its test file · change `features/staff/api.ts`, `app/router.tsx` (the `staff/:id` placeholder), `e2e/screens.ts` (staff member 1, as owner).
Imitate: `apps/web/src/features/groups/pages/group-detail.page.tsx`.
Left out: nothing of this screen.
Tests: the pencil opens the payable field and saves the month's key; a month row opens to its payments; cancelling a payment asks for a reason; the figures are the answer's, not added up in the page.
Done when: `pnpm e2e:mock --grep SCR-STAFF-DETAIL` passes.
Commit: `P6-T10: staff member page with the salary year`
<!-- END STEP F12-S10 -->

<!-- STEP F12-S11 -->
#### F12-S11 · SCR-DASH in full
Recipe: R-EXTEND · Role: `web-builder` · Task: P6-T11 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-DASH` · `docs/05-api-reference.md` row `EP-DASH-01` · `docs/08-motion-and-react-bits.md` `## 5. Performance budget` and `### 6.3 Screen areas`, the row "Dashboard charts" · `docs/07-design-system.md` section 4 (the gauge).
Install: `pnpm --filter @pulikkal/web add recharts` (approved in `docs/02` section 2).
Build, on the dashboard of step F09-S15:
- Row B: the four CMP-StatCard figures Fee income, Other income, Expenses, Net, each with its change against last month (hidden when last month is 0). Net is red when negative.
- Row C: "Collection" with CMP-Gauge (`collection_ratio`), "Outstanding ₹…" and the link "View dues"; "Income and expenses, last 6 months" as grouped bars; "Expenses by category" with the five largest and "Other".
- The charts are one component in its own file, loaded with `React.lazy`, so that Recharts is not in the first load. Chart colours in the order `docs/08` section 6.3 gives, taken from the tokens. The chart's entry animation is off below 768 px. The chart is 220 px high on a phone and stays inside its card.
- The small card "Salary pending" and the quick action "Add expense" (goes to `/b/:slug/money?tab=expenses` and opens the form).
- Count-up and the gauge sweep run on the first load and on a month change only.
Files: create `apps/web/src/features/dashboard/components/DashboardCharts.tsx` and its test file · change `features/dashboard/pages/dash.page.tsx` and its test file.
Imitate: the cards step F09-S15 built · `apps/web/src/components/ui/Gauge.tsx` and its use in the gallery.
Left out: the alerts bell (step F12-S12).
Tests: each of the four figures equals its field of the answer; Net below zero has the red class; a refetch with the same month replays no animation.
Done when: `pnpm e2e:mock --grep "SCR-DASH"` passes; `pnpm --filter @pulikkal/web build` shows Recharts in a file of its own and the first load still below 250 kB.
Commit: `P6-T11: full dashboard with gauge and charts`
<!-- END STEP F12-S11 -->

<!-- STEP F12-S12 -->
#### F12-S12 · The alerts bell and the alerts drawer
Recipe: R-EXTEND · Role: `web-builder` · Task: P6-T11 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### 4.3 Top bar (CMP-TopBar)`, the row `CMP-AlertsDrawer` · `docs/07-design-system.md` section 5.5, the row `CMP-AlertsDrawer` · `docs/05-api-reference.md` row `EP-DASH-03`.
Build:
- `components/shell/AlertsDrawer.tsx`: for owner and staff inside a branch. It reads EP-DASH-03, again every 60 seconds and when the window gets focus back. Each row: the level's colour, `message`, `count`; pressing it goes to `link`. Empty text: "Nothing needs attention". Full width on a phone.
- In `TopBar.tsx`: the bell with the number of alerts whose level is `warning` or `danger`. Not shown to an instructor, and not in the owner area.
- In `CommandMenu.tsx`: the shortcut "Add expense".
- The hook `useAlerts()` goes in `features/dashboard/api.ts` with the key `queryKeys.branch(slug).alerts`.
Files: create `apps/web/src/components/shell/AlertsDrawer.tsx` and its test file · change `components/shell/TopBar.tsx`, `components/shell/AppShell.tsx`, `components/shell/CommandMenu.tsx`, `features/dashboard/api.ts`.
Imitate: `apps/web/src/components/shell/CommandMenu.tsx`.
Left out: nothing of the app frame. After this step the top bar is complete.
Tests: the bell's number counts only `warning` and `danger`; pressing a row navigates to its `link`; an instructor sees no bell; with no alerts the drawer shows "Nothing needs attention".
Done when: `pnpm e2e:mock --grep SCR-SHELL` passes at all five widths.
Commit: `P6-T11: alerts bell and drawer`
<!-- END STEP F12-S12 -->

<!-- STEP F12-S13 -->
#### F12-S13 · SCR-REPORTS, part 1: the grid and a report's table
Recipe: R-SCREEN · Role: `web-builder` · Task: P6-T13 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-REPORTS` · `docs/05-api-reference.md` `## 15. Reports (branch)` · `docs/13-testing-and-qa.md` section 8, the row `SCR-REPORTS`.
Build:
- `/b/:slug/reports`: a grid of eleven CMP-Card, three in a row on desktop and one on a phone, each with the title and the line of the screen's table.
- `/b/:slug/reports/:kind`: "Back to reports", the title, the CMP-Select of ranges (Today, This week, This month, Last month, Custom; all worked out in Indian time with the date helpers of `@pulikkal/shared`; the default is This month), the from and to fields (enabled for Custom), and the kind's extra filter, filled from EP-GRP-01, EP-STF-01, EP-TXN-05 or EP-TXN-08. Everything is kept in the address.
- Under it CMP-DataTable with `variant="scroll"`, built from the answer's `columns`: `money` right-aligned as rupees, `number` right-aligned, `date` as `20 Dec 2026`, `text` left-aligned, and the totals row. On a phone it scrolls inside its own frame with the first column fixed.
- The validation message "The end date must be on or after the start date." The empty text. An unknown kind shows SCR-NOT-FOUND. No animation in a report table.
Files: create `apps/web/src/features/reports/api.ts`, `features/reports/labels.ts` (the eleven kinds with title and line), `features/reports/pages/reports.page.tsx`, `features/reports/pages/report-kind.page.tsx` and a test file for each · change `app/router.tsx` (the `reports` and `reports/:kind` placeholders), `e2e/screens.ts` (the grid as owner and staff; the kinds `collections` and `income-statement` as staff).
Imitate: `apps/web/src/features/payments/pages/payments.page.tsx`.
Left out: "Export CSV" and "Print" (step F12-S14).
Tests: "This week" sends Monday of this week to today; Custom with an end before the start shows the message and sends nothing; a `money` column shows rupees; an unknown kind shows "Page not found".
Done when: `pnpm e2e:mock --grep SCR-REPORTS` passes, including the 360 px cases.
Commit: `P6-T13: reports grid and report tables`
<!-- END STEP F12-S13 -->

<!-- STEP F12-S14 -->
#### F12-S14 · SCR-REPORTS, part 2: export and print
Recipe: R-EXTEND · Role: `web-builder` · Task: P6-T13 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-REPORTS`, the lines "Export CSV" and "Print". Read `apps/web/src/styles/print.css` (do not change it).
Build:
- `lib/csv-export.ts`: `reportToCsv(columns, rows)` returns the text built with `toCSV` from `@pulikkal/shared`: a heading row of the labels, money as rupees with 2 decimals and no symbol, dates as `YYYY-MM-DD`. `downloadCsv(fileName, text)` saves it. The file name is `{slug}-{kind}-{from}-to-{to}.csv`.
- "Export CSV" on a report page saves the rows already loaded, then the toast "File saved."
- "Print" calls `window.print()`. The print view has a heading with the branch name, the report title, the range and the time of printing, and the table without the app frame.
Files: create `apps/web/src/lib/csv-export.ts`, `csv-export.test.ts` · change `features/reports/pages/report-kind.page.tsx` and its test file.
Imitate: `packages/shared/src/csv.ts` for what `toCSV` gives.
Left out: any PDF or Excel file. Reports print from the browser and export CSV only.
Tests: the CSV text of a small table starts with a byte-order mark, shows 500050 paise as `5000.50` and a date as `2026-12-20`; the file name follows the pattern; "Export CSV" sends no request.
Done when: `pnpm e2e:mock --grep SCR-REPORTS` still passes. Under "Not seen": the printed page (A4 landscape) and opening the CSV in a spreadsheet program.
Commit: `P6-T13: report export and print`
<!-- END STEP F12-S14 -->

<!-- STEP F12-S15 -->
#### F12-S15 · Check stage F12, write its report, mark its tasks
Recipe: R-CHECK · Role: `orchestrator` · Task: P6-T01, P6-T09, P6-T10, P6-T11, P6-T13
Read only: as recipe R-CHECK says, for stage F12.
Checkers to write a section for: `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer`.
Extra checks for this stage:
- `pnpm --filter @pulikkal/mock-api test`: T-MOCK-02 passes with an empty `NOT_YET_IMPLEMENTED` list.
- The build: Recharts, `qrcode` and `read-excel-file` each sit outside `index-….js`; the first load is at most 250 kB. Write the number.
- `git grep -nE "reduce\(|\.sum\(" -- apps/web/src/features/dashboard apps/web/src/features/money apps/web/src/features/staff apps/web/src/features/reports` · look at each line: no total on a screen is added up in the page.
- `git grep -niE "jspdf|pdfmake|xlsx|exceljs|chart\.js|d3|dayjs|moment|date-fns" -- apps/web/package.json` · allowed: `read-excel-file` only.
- A test exists and passes for each of these; name it in the report: the petrol fields only for Petrol; the pay dialog's pre-filled amount; the CSV text; the dashboard figures equal the answer; no animation replays on refetch; an instructor reaches none of these screens.
Marks, when no `must fix` is open: `P6-T01` → `[x]` · `P6-T09`, `P6-T10`, `P6-T11`, `P6-T13` → `[m]`.
Done when: `docs/reports/frontend-F12.md` exists with the three checker sections; the five tasks are marked.
Commit: `P6-T01, P6-T09 to P6-T11, P6-T13: stage F12 checked and marked`
<!-- END STEP F12-S15 -->

### Stage F13 · The owner's area

Tasks: P1-T17, P6-T12. Only the Super Admin sees these screens. The two branches never mix on any screen except the overview, where they stand side by side.

<!-- STEP F13-S01 -->
#### F13-S01 · SCR-ADMIN-BRANCHES
Recipe: R-SCREEN · Role: `web-builder` · Task: P1-T17 (part 1 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-ADMIN-BRANCHES` · `docs/05-api-reference.md` rows `EP-ADM-01`, `EP-ADM-02`, `EP-ADM-03`, `EP-ADM-10` · `docs/13-testing-and-qa.md` section 8, the row `SCR-ADMIN-BRANCHES`.
Build, at `/admin/branches`:
- The table (cards on a phone): name (edited in place), slug, code prefix, the two bindings, the WhatsApp number select (filled from EP-ADM-10), the Active switch with its confirm text, and "Open" (clears the query cache, then goes to `/b/<slug>`).
- "Add branch" with its five fields, as a bottom sheet on a phone (EP-ADM-02).
- The screen's texts for `EXISTS` and `UNKNOWN_BINDING`. A branch is switched off, never deleted.
- These calls send no `X-Branch`. Keys: `queryKeys.admin.branches`. After a change, refetch `queryKeys.admin.all`.
Files: create `apps/web/src/features/admin/pages/admin-branches.page.tsx` and its test file · change `features/admin/api.ts`, `app/router.tsx` (the `/admin/branches` placeholder), `e2e/screens.ts` (as owner).
Imitate: `apps/web/src/features/admin/pages/admin-wa.page.tsx`.
Left out: nothing of this screen.
Tests: the name is saved on leaving the field; switching Active off asks first with the screen's text; "fail next" with `EXISTS` puts the message under the field; "Open" clears the cache before navigating.
Done when: `pnpm e2e:mock --grep SCR-ADMIN-BRANCHES` passes.
Commit: `P1-T17: branches screen`
<!-- END STEP F13-S01 -->

<!-- STEP F13-S02 -->
#### F13-S02 · SCR-ADMIN-USERS
Recipe: R-SCREEN · Role: `web-builder` · Task: P1-T17 (part 2 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-ADMIN-USERS` · `docs/05-api-reference.md` rows `EP-ADM-04`, `EP-ADM-05`, `EP-ADM-06`, `EP-STF-01` · `docs/12-security-and-permissions.md` `## 2. Roles and what they can do` · `docs/13-testing-and-qa.md` section 8, the row `SCR-ADMIN-USERS`.
Build, at `/admin/users`:
- The filters branch, role and active, kept in the address. The table with the Active switch and "Edit". A long email shortens but can be read in full.
- The dialog: Gmail address, name, role (Owner, Branch staff, Instructor), branch (hidden for Owner), and for an instructor the staff record.
- The staff-record list is read from the chosen branch: `api.epStf01({ instructors: '1' }, { branch: <the chosen branch's slug> })`. This is the one call in the owner area that names a branch, and it names exactly the branch chosen in the dialog. It lists only that branch's instructors who have no login yet.
- The toast after a role or branch change says the person was signed out. The screen's texts for `EXISTS` and `LAST_SUPER_ADMIN`. A user is switched off, never deleted.
Files: create `apps/web/src/features/admin/pages/admin-users.page.tsx` and its test file, `features/admin/components/user.dialog.tsx` · change `features/admin/api.ts`, `app/router.tsx` (the `/admin/users` placeholder), `e2e/screens.ts` (as owner).
Imitate: `apps/web/src/features/admin/pages/admin-branches.page.tsx`.
Left out: nothing of this screen.
Tests: the staff-record field appears only for an instructor; that request carries the chosen branch in `X-Branch`; the Branch field is hidden for Owner; "fail next" with `LAST_SUPER_ADMIN` shows the screen's text.
Done when: `pnpm e2e:mock --grep SCR-ADMIN-USERS` passes.
Commit: `P1-T17: users screen`
<!-- END STEP F13-S02 -->

<!-- STEP F13-S03 -->
#### F13-S03 · SCR-ADMIN-AUDIT and SCR-AUDIT
Recipe: R-SCREEN · Role: `web-builder` · Task: P1-T17 (part 3 of 3) and P6-T12 (part 1 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-ADMIN-AUDIT` and `### SCR-AUDIT` · `docs/05-api-reference.md` rows `EP-ADM-08`, `EP-AUD-01` · `docs/12-security-and-permissions.md` `## 6. Audit log` · `docs/13-testing-and-qa.md` section 8, the row `SCR-ADMIN-AUDIT`, `SCR-AUDIT`.
Build:
- One shared part `features/audit/components/AuditTable.tsx`: the table, a row that opens to show each changed field with its old and new value (scrolling inside its own box), long summaries that wrap, and CMP-LoadMore.
- `/admin/audit` (owner): a filter bar with a date range and the action, reading EP-ADM-08.
- `/b/:slug/audit` (owner only): the same, plus search, reading EP-AUD-01; a row links to its student.
- The empty texts of each screen.
Files: create `apps/web/src/features/audit/api.ts`, `features/audit/components/AuditTable.tsx`, `features/audit/pages/audit.page.tsx`, `features/admin/pages/admin-audit.page.tsx` and a test file for each page · change `features/admin/api.ts`, `app/router.tsx` (the `/admin/audit` and `audit` placeholders), `e2e/screens.ts` (both as owner).
Imitate: the History tab of step F08-S15.
Left out: nothing of these two screens.
Tests: a row opens to its old and new values; the filters write the address; staff typing `/b/pulikkal/audit` are sent to `/b/pulikkal`.
Done when: `pnpm e2e:mock --grep "SCR-ADMIN-AUDIT|SCR-AUDIT"` passes.
Commit: `P1-T17, P6-T12: the two activity logs`
<!-- END STEP F13-S03 -->

<!-- STEP F13-S04 -->
#### F13-S04 · SCR-ADMIN-OVERVIEW
Recipe: R-SCREEN · Role: `web-builder` · Task: P6-T12 (part 2 of 2)
Read only: `docs/09-web-app-screens.md` `### SCR-ADMIN-OVERVIEW` · `docs/05-api-reference.md` rows `EP-ADM-07`, `EP-ADM-16` · `docs/04-business-rules.md` rule `BR-DSH-05` · `docs/13-testing-and-qa.md` section 8, the row `SCR-ADMIN-OVERVIEW`.
Build, at `/admin`:
- The header: the month field and the switch "Pause all WhatsApp sending" with its confirm dialog (EP-ADM-16).
- Row 1: four combined CMP-StatCard figures. Row 2: one card for each branch, side by side on desktop and stacked on a phone, with "Open branch", the month figures, CMP-Gauge, outstanding, active students, classes this month, salary pending and up to five alerts. Row 3: "WhatsApp numbers" with the two meters for each number. Row 4: "Cancelled payments this month" with a link for each branch.
- A branch whose alerts hold `RECONCILE_MISMATCH` shows the red banner the screen describes.
- "Open branch" clears the query cache, then opens that branch.
- The combined figures are the answer's. Never add the two branches together in the page. The page is read with one request that names no branch.
- This replaces the placeholder card. `features/dashboard/pages/home-placeholder.page.tsx` is now unused: delete it and its import in `app/router.tsx`.
Files: create `apps/web/src/features/admin/pages/admin-overview.page.tsx` and its test file · change `features/admin/api.ts`, `app/router.tsx` (the `/admin` index route), `e2e/screens.ts` (add entries with the ID `SCR-ADMIN-OVERVIEW` as owner; leave the `SCR-SHELL` entries as they are).
Imitate: `apps/web/src/features/dashboard/pages/dash.page.tsx`.
Left out: nothing. After this step all 34 web screens exist.
Tests: each combined figure equals the answer's combined field; "Open branch" clears the cache and goes to `/b/branch2`; an alert `RECONCILE_MISMATCH` shows the red banner; the page sends no `X-Branch`.
Done when: `pnpm e2e:mock --grep "SCR-ADMIN-OVERVIEW|SCR-SHELL"` passes.
Commit: `P6-T12: owner overview of both branches`
<!-- END STEP F13-S04 -->

<!-- STEP F13-S05 -->
#### F13-S05 · Check stage F13, write its report, mark its tasks
Recipe: R-CHECK · Role: `orchestrator` · Task: P1-T17, P6-T12
Read only: as recipe R-CHECK says, for stage F13.
Checkers to write a section for: `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer`.
Extra checks for this stage:
- `git grep -n "branch:" -- apps/web/src/features/admin` · allowed: the one staff-record call in `user.dialog.tsx` and the "Copy from other branch" call is not in this folder. Every other hit is a `must fix`.
- `git grep -nE "queryClient\.clear\(\)" -- apps/web/src` · must include the branch switcher, "Open branch", "Open" on the branches screen, and sign-out.
- `git grep -nE "db_binding|r2_binding" -- apps/web/src/features` · allowed: files in `features/admin` only.
- A test exists and passes for each of these; name it in the report: the staff-record field only for an instructor; Branch hidden for Owner; an audit row opens to its old and new values; staff typing an `/admin` address come back to `/b/pulikkal`.
- Count the screens: every one of the 34 screen IDs of `docs/09` section 5 has at least one entry in `e2e/screens.ts`. List any that is missing.
Marks, when no `must fix` is open: `P1-T17` and `P6-T12` → `[m]`.
Done when: `docs/reports/frontend-F13.md` exists with the three checker sections; the two tasks are marked.
Commit: `P1-T17, P6-T12: stage F13 checked and marked`
<!-- END STEP F13-S05 -->

### Stage F14 · The whole web app: checks and fixes

Tasks: P8-T02, P1-T18, P8-T03, P8-T04 (web half). No new screen is built in this stage.

<!-- STEP F14-S01 -->
#### F14-S01 · End-to-end flows T-E2E-01 to T-E2E-05
Recipe: R-E2E · Role: `qa-tester` · Task: P8-T02
Read only: `docs/13-testing-and-qa.md` `## 10. End-to-end flows`, rows `T-E2E-01` to `T-E2E-05`, and in `## 1.` the six rules for all automated tests.
Build:
- In `e2e/playwright.mock.config.ts`, three more projects under the `screens` project, each with `testMatch: 'flows/**/*.spec.ts'` and its own viewport: `flows-360` (360 × 740), `flows-768` (768 × 1024), `flows-1280` (1280 × 800). Change nothing else in that file.
- A helper `e2e/flows/start.ts`: `startFlow(page, email)` fixes the date with `await page.clock.install({ time: new Date('2026-12-20T04:30:00Z') })` (time then runs on from that moment), signs the user in with `signInBeforeLoad`, opens `/dev/mock`, and sets `window.__mock.set({ data: 'seed', speed: 'instant' })`.
- One spec file for each of the five flows.
Files: create `e2e/flows/start.ts`, `e2e/flows/t-e2e-01.spec.ts` to `t-e2e-05.spec.ts` · change `e2e/playwright.mock.config.ts`.
Imitate: `e2e/responsive.spec.ts` and `e2e/support.ts`.
Left out: the other flows (steps F14-S02 and F14-S03).
Tests: the five flows themselves, each at three widths.
Done when: `pnpm e2e:mock --grep "T-E2E-0[1-5]"` passes 15 cases, and `pnpm e2e:mock --grep "SCR-LOGIN"` still runs the screen check once, not three times.
Commit: `P8-T02: end-to-end flows 01 to 05 on the mock`
<!-- END STEP F14-S01 -->

<!-- STEP F14-S02 -->
#### F14-S02 · End-to-end flows T-E2E-06 to T-E2E-10
Recipe: R-E2E · Role: `qa-tester` · Task: P8-T02
Read only: `docs/13-testing-and-qa.md` `## 10. End-to-end flows`, rows `T-E2E-06` to `T-E2E-10`.
Build: one spec file for each of the five flows, using `startFlow`.
- T-E2E-06 uploads a CSV made in the test (10 rows, 1 invalid, 1 duplicate) with `page.setInputFiles` and a buffer.
- T-E2E-09 uploads a small picture made in the test as the bill.
- T-E2E-10, last step: "the switched-off user's next click returns to the login page" needs a second signed-in person. One browser tab's mock cannot carry it: mark that one assertion with `test.fixme` and the reason "needs the real API".
Files: create `e2e/flows/t-e2e-06.spec.ts` to `t-e2e-10.spec.ts`.
Imitate: the specs of step F14-S01.
Left out: the last four flows (step F14-S03).
Tests: the five flows themselves, each at three widths.
Done when: `pnpm e2e:mock --grep "T-E2E-(06|07|08|09|10)"` passes 15 cases (the one marked `fixme` is reported as such).
Commit: `P8-T02: end-to-end flows 06 to 10 on the mock`
<!-- END STEP F14-S02 -->

<!-- STEP F14-S03 -->
#### F14-S03 · End-to-end flows T-E2E-11 to T-E2E-14
Recipe: R-E2E · Role: `qa-tester` · Task: P8-T02
Read only: `docs/13-testing-and-qa.md` `## 10. End-to-end flows`, rows `T-E2E-11` to `T-E2E-14`.
Build: one spec file for each of the four flows, using `startFlow`.
- T-E2E-11: on the mock a number reaches "Connected" 8 seconds after the link request. Wait for the text with a timeout of 15 seconds. The mock stands in for the "fake gateway" of the flow's text.
- T-E2E-12, second half: call the students endpoint from the page with `page.evaluate(() => fetch('/api/students', { headers: { 'X-Branch': 'branch2' } }))` and expect status 403 with the code `BRANCH_FORBIDDEN`.
- T-E2E-13: read the downloaded CSV with `page.waitForEvent('download')` and check its first bytes are the byte-order mark.
Files: create `e2e/flows/t-e2e-11.spec.ts` to `t-e2e-14.spec.ts`.
Imitate: the specs of step F14-S02.
Left out: nothing. All fourteen flows now exist.
Tests: the four flows themselves, each at three widths.
Done when: `pnpm e2e:mock --grep "T-E2E"` passes all 42 cases, except assertions marked `fixme` with their reason. Write the counts: passed, failed, skipped.
Commit: `P8-T02: end-to-end flows 11 to 14 on the mock`
<!-- END STEP F14-S03 -->

<!-- STEP F14-S04 -->
#### F14-S04 · Every screen, every role, every width
Recipe: R-REVIEW (you also add entries to one file) · Role: `responsive-checker` · Task: P8-T02
Read only: `docs/13-testing-and-qa.md` `## 8. Responsive and accessibility checklist` · `docs/09-web-app-screens.md` `## 3. Route table` · `docs/agents/responsive-checker.md`.
Allowed for this step: adding entries to `e2e/screens.ts`.
Do:
1. Make a table of the 34 screens of `docs/09` section 5 against the roles that may open each (the route table). For each pair, `e2e/screens.ts` must hold an entry. For each list screen there must be an entry with `data: 'empty'`. Add what is missing.
2. Add entries for the states a screen has behind its address: each tab (`?tab=`) and each dialog that opens from a query string (`?new=1`, `?edit=2`, `?pay=2`).
3. Run `pnpm e2e:mock`. Write down the numbers.
4. Write `docs/reports/frontend-F14-responsive-checker.md`: the findings table (screen, role, width, the failed check, `must fix`), then the coverage table (screen × role, with the widths run), then "Not checked by the script": T-UI-04 to T-UI-15 and the "look for" line of each screen, copied from the table in `docs/13` section 8, as a list for the owner to tick.
Do not: fix a screen in this step. Do not remove or loosen an entry to make the run pass.
Done when: the report exists; every screen and role pair has an entry; the run's numbers are in the report.
Commit: `P8-T02: all screens at every width, report`
<!-- END STEP F14-S04 -->

<!-- STEP F14-S05 -->
#### F14-S05 · Wording review
Recipe: R-REVIEW · Role: `content-writer` · Task: P1-T18
Read only: `docs/07-design-system.md` `## 12. Interface text` · `docs/agents/content-writer.md` · for each screen you read, its section in `docs/09`.
Do, one feature folder of `apps/web/src/features` at a time, then `components/shell`, then `packages/shared/src/errors.ts`:
- Compare every title, label, button, empty-state text, toast and error message in the code with the text `docs/09` gives for that screen.
- Look for: a capital letter in the middle of a label; a button that does not start with a verb; the words void, outbox, lease, exam, license; any "Pural"; an error that does not say what to do next.
- Write `docs/reports/frontend-F14-content-writer.md`: a table with the file and line, the text now, the text of `docs/09` (or your proposed text when `docs/09` has none), and the reason. A text that differs from `docs/09` is `must fix`. A proposal to change a text that `docs/09` fixes is not a finding: list it under "For the owner to decide".
Do not: change any code or any document.
Done when: the report exists and names how many texts were compared in each folder.
Commit: `P1-T18: wording review of the web app`
<!-- END STEP F14-S05 -->

<!-- STEP F14-S06 -->
#### F14-S06 · Roles, branches, money, and code against the documents
Recipe: R-REVIEW · Role: `isolation-and-money-reviewer`, then `code-reviewer` · Task: P8-T02
Read only: `docs/agents/isolation-and-money-reviewer.md` · `docs/agents/code-reviewer.md` · `docs/12-security-and-permissions.md` `## 3. Field-level rules` and `## 12. Reviewer checklist` · `docs/17-frontend-first.md` section 2.3.
Do:
1. Run every search of recipe R-CHECK point 3 and of the stage-check cards F07-S07, F09-S17, F12-S15 and F13-S05. Each hit is a finding or is explained.
2. Check by reading: every branch query key starts `['b', slug, …]` (`lib/query-keys.ts`); the cache is cleared on branch switch and on sign-out; local storage holds only the keys `pm.lastLogin`, `pm.reduceMotion`, `pm.lastMethod`; no token is stored by the app.
3. Check that every hook for an endpoint marked "Idem" in `docs/05` passes `idempotencyKey`. List the endpoints marked Idem and the hook for each.
4. In `packages/mock-api`: no route enforces a rule of `docs/04` or `docs/06` beyond its request schema; nothing happens by itself except the two timed changes of `docs/17` section 2.3, rule 4.
5. Code review of `apps/web`, `packages/shared`, `packages/mock-api`, under the five headings of the `code-reviewer` brief: names equal the documents; nothing built that no document asks for; folders respected; no dead code or debug output; the mock inside its boundaries.
6. Write `docs/reports/frontend-F14-isolation-and-money-reviewer.md` and `docs/reports/frontend-F14-code-reviewer.md`.
Do not: change any code or any document.
Done when: both reports exist, each with its findings table and its list of what was checked and found sound.
Commit: `P8-T02: role, branch, money and code reviews of the web app`
<!-- END STEP F14-S06 -->

<!-- STEP F14-S07 -->
#### F14-S07 · Fix the findings (run this step again until none is left)
Recipe: none (this card is complete) · Role: the owner of each file, one at a time · Task: P8-T03
Read only: the four reports `docs/reports/frontend-F14-responsive-checker.md`, `-content-writer.md`, `-isolation-and-money-reviewer.md`, `-code-reviewer.md`, and for each finding the document section it cites.
Do:
1. Open `docs/reports/frontend-F14-fixes.md` (create it the first time, with one line for every `must fix` of the four reports, each starting `- [ ]`).
2. Take the first three lines that still start `- [ ]`. For each: read the finding, read the document section, make the smallest change in the file's owner's folders (rule 11: say which role you act as), add or correct a test, and change the line to `- [x]` with the commit's subject.
3. Run `pnpm e2e:mock` and the tests after the three fixes.
4. If lines starting `- [ ]` remain, do NOT tick this step in `docs/reports/frontend-steps.md`: commit, report how many are left, and stop. The owner runs `/step F14-S07` again. Tick the step only when no `- [ ]` line is left.
Do not: add a feature while fixing. Do not change a test until it passes: fix the screen. A fix that needs a document to change is not yours: mark the line `- [!]` with the question.
Done when: `docs/reports/frontend-F14-fixes.md` has no line starting `- [ ]`; `pnpm e2e:mock` and `pnpm test` pass.
Commit: `P8-T03: fixes from the web checks`
<!-- END STEP F14-S07 -->

<!-- STEP F14-S08 -->
#### F14-S08 · First-load size
Recipe: none (this card is complete) · Role: `web-builder` · Task: P8-T04 (web half)
Read only: `docs/08-motion-and-react-bits.md` `## 5. Performance budget` · `docs/13-testing-and-qa.md` rows `T-OPS-10` to `T-OPS-13` (search for `T-OPS-10`).
Do:
1. `pnpm --filter @pulikkal/web build`. Write down the gzip size of `index-….js` and of `login.page-….js`. Their sum is the first load. The limit is 250 kB.
2. Check in the build's file list that each of these has a file of its own and is not inside `index-….js`: Recharts, `qrcode`, `read-excel-file`, the Malayalam font, and every feature folder's pages.
3. In `app/router.tsx`: every screen route uses `lazy`. A route that imports its page at the top of the file is changed to `lazy`, in the pattern of recipe R-SCREEN point 10.
4. If the first load is over 250 kB after point 3, report `blocked` with the two sizes and the ten largest modules. Do not remove a feature, and do not change `packages/shared`, to get under the limit: that decision belongs to the `architect`.
Tests: none new.
Done when: the first load is at most 250 kB and the number is in your report; `pnpm test` and `pnpm e2e:mock` pass. Under "Not seen": the speed checks T-OPS-11 and T-OPS-13 need a real browser with a slowed-down profile.
Commit: `P8-T04: first-load size within the limit (web half)`
<!-- END STEP F14-S08 -->

<!-- STEP F14-S09 -->
#### F14-S09 · Check stage F14, write its report, mark its tasks
Recipe: R-CHECK · Role: `orchestrator` · Task: P1-T18, P8-T02, P8-T03, P8-T04
Read only: as recipe R-CHECK says, for stage F14.
Checkers: no new sections. Link the four checker reports of steps F14-S04 to F14-S06 and the fixes file.
Extra checks for this stage:
- `pnpm e2e:mock`: the counts for the screen check and for the fourteen flows, with the list of assertions marked `fixme` and their reasons.
- `docs/reports/frontend-F14-fixes.md` has no line starting `- [ ]` or `- [!]`.
- The coverage table of the responsive report lists all 34 screens.
Marks, when no `must fix` is open: `P1-T18` → `[x]` · `P8-T02`, `P8-T03`, `P8-T04` → `[m] <date> (web half, on the mock)`.
Done when: `docs/reports/frontend-F14.md` exists with the test counts, the coverage table and the list of open `should fix` items; the four tasks are marked. Under "Needs from owner": open the app on your own phone with `pnpm --filter @pulikkal/web dev:mock --host`, go through a normal day, and read the wording report.
Commit: `P1-T18, P8-T02 to P8-T04: stage F14 checked and marked`
<!-- END STEP F14-S09 -->

### Stage F14B · Instructor fees, extra classes and the branch UPI QR (D-073)

Tasks: P3-T17, P3-T21, P3-T22. The decision is D-073 in `docs/16-decisions-log.md`. Every screen of this stage already exists: the steps add controls to them. This stage may run while F14 waits for the architect (`docs/14-build-plan.md` section 16, the note on F14B). Run its steps by their IDs, for example `/step F14B-S01`: `/step next` stops at the blocked F14 steps.

<!-- STEP F14B-S01 -->
#### F14B-S01 · Schemas, client functions, money helper and permission rows (D-073)
Recipe: R-SCHEMA · Role: `contracts-builder` · Task: P3-T17 (part 1 of 2)
Read only: `docs/16-decisions-log.md` the row `D-073` · `docs/05-api-reference.md`: in `## 3.` the types `StudentLite`, `Payment`, `CashHandover`; in `## 7.` the rows `EP-SET-01` and `EP-SET-03`; in `## 9.` the block `EP-CLS-03`; in `## 10.` the rows `EP-PAY-01` and `EP-PAY-09` to `EP-PAY-12`; in `## 17.` the row `EP-FILE-01` · `docs/03-data-model.md` `### 3.1`: the rows `licence_classes` and `payment_qr` of the settings table and of the rules table · `docs/06-whatsapp-automation.md` `### 5.1 Kinds`, `### 5.2 Variables`, and in `## 6.` the block `extra_classes` · `docs/09-web-app-screens.md` in `### SCR-WA-TEMPLATES` the table of kinds.
Build:
- `schemas/students.ts`: `studentLiteSchema` gains `balance_paise` and `extra_class_fee_paise` (whole numbers, 0 or more).
- `schemas/payments.ts`: `paymentSchema` gains `collected_by` (a `Ref` or null) and `handed_over_on` (a date or null); `cashHandoverSchema`; the query of EP-PAY-01 gains `collected_by_staff_id`; the request and answer of EP-PAY-09 (method `cash` or `upi` only; the schema refuses `paid_on` and `note`); the answer of EP-PAY-10; the request and answer of EP-PAY-11 (`payment_ids` 1 to 200); the query and answer of EP-PAY-12.
- `schemas/classes.ts`: the request and answer of EP-CLS-03 (`count` 1 to 20; `fee_per_class_paise` optional, 0 to 100,000,000).
- `schemas/settings.ts`: each licence class gains `extra_class_fee_paise`; the key `payment_qr` with `{ file_key: string | null }`; an instructor's answer of EP-SET-01 has `profile`, `class_defaults` and `payment_qr`.
- `schemas/files.ts`: the upload `purpose` gains `payment_qr`.
- `money.ts`: `extraClassesSummary({ count, feePerClassPaise, balancePaise, totalClasses })` returning `{ addedFeePaise, newBalancePaise, newTotalClasses }`, so no screen works out paise itself.
- `permissions.ts`: rows `EP-SET-03` (SA ST IN), `EP-CLS-03` (SA ST IN), `EP-PAY-09` (IN), `EP-PAY-10`, `EP-PAY-11`, `EP-PAY-12` (SA ST); staff and the Super Admin may write the setting key `payment_qr`.
- `template-defaults.ts` and `templates.ts`: the kind `extra_classes` with the body of `docs/06` section 6, copied exactly, and its variables `{extra_classes}`, `{extra_fee}`, `{total_classes}`; `{extra_fee}` renders empty when it is 0.
- `client.ts`: `epSet03` (answers a Blob), `epCls03`, `epPay09` to `epPay12`.
- So that the workspace still builds before step F14B-S02: add the six new IDs to `NOT_YET_IMPLEMENTED` in `packages/mock-api/src/mock-api.test.ts`; add the label "Extra classes added" and the line "Extra classes are added." to the two maps in `apps/web/src/features/whatsapp/labels.ts` (as `web-builder`); and wherever `pnpm typecheck` fails only because an object of a changed shape lacks a new field (mock routes, test fixtures), add the field with a neutral value: `balance_paise: 0`, `extra_class_fee_paise: 0`, `collected_by: null`, `handed_over_on: null`. List each such file in the report.
Files: change `packages/shared/src/schemas/students.ts`, `payments.ts`, `classes.ts`, `settings.ts`, `files.ts` and their test files, `money.ts`, `money.test.ts`, `permissions.ts`, `permissions.test.ts`, `template-defaults.ts`, `templates.ts` and their test files, `types.ts`, `index.ts`, `client.ts`, `client.test.ts` · `packages/mock-api/src/mock-api.test.ts` · `apps/web/src/features/whatsapp/labels.ts` · the files the typecheck names.
Imitate: the rows and schemas already in the same files (`EP-PAY-02` for a request with a key, `EP-FILE-02` for an answer that is a file).
Left out: mock routes (step F14B-S02); screens (steps F14B-S03 to S06).
Tests: as recipe R-SCHEMA point 7. Also: EP-PAY-09 refuses `method: "bank"` and a `paid_on` field; EP-CLS-03 refuses `count` 0 and 21; `extraClassesSummary` for 2 classes at ₹500 with balance ₹5,500 and total 25 gives ₹1,000, ₹6,500 and 27; the `extra_classes` body rendered with `extra_fee` 0 has no fee line; `permissions.ts` has 110 rows.
Done when: `pnpm test` and `pnpm typecheck` pass.
Commit: `P3-T17: schemas, client and permissions for instructor fees and extra classes`
<!-- END STEP F14B-S01 -->

<!-- STEP F14B-S02 -->
#### F14B-S02 · Mock: fees taken by instructors, cash hand-overs, extra classes, the UPI QR
Recipe: R-MOCK · Role: `contracts-builder` · Task: P3-T17 (part 2 of 2)
Read only: `docs/04-business-rules.md` the rows `BR-STU-13`, `BR-CLS-11`, `BR-FEE-15`, `BR-FEE-16`, `BR-FEE-17` · `docs/05-api-reference.md` the rows and blocks named in step F14B-S01 · `docs/17-frontend-first.md` section 2.2 step 7, section 2.3 rule 1, and section 2.5 the rows "Fees taken by instructors" and "UPI QR" · `docs/03-data-model.md` the default licence classes table (column "Extra class fee").
Build:
- Settings in every data set: each licence class gets its `extra_class_fee_paise` from the defaults table; `payment_qr` is `{ "file_key": null }`, except in `demo` for `pulikkal`, where it names a sample picture kept in the store.
- The instructor's `StudentLite` (EP-STU-01 and EP-DASH-02 for an instructor): `balance_paise` = fee − paid; `extra_class_fee_paise` from the student's licence class.
- `routes/payments.ts`: every `Payment` carries `collected_by` and `handed_over_on`. EP-PAY-09: an own Learning student only (`403 FORBIDDEN` for another instructor's student); a new payment with the next receipt number, `paid_on` today, `collected_by_staff_id` = the instructor, a `payment_received` message, the answer of `docs/05`. EP-PAY-10: the instructors' cash payments that are not cancelled and not handed over, grouped by instructor. EP-PAY-11: a hand-over with its items; its payments get `handed_over_on`. EP-PAY-12: the hand-overs, newest first, with the filters. EP-PAY-01: the `collected_by_staff_id` filter.
- `routes/classes.ts`: EP-CLS-03 raises `total_classes` and the fee, queues an `extra_classes` message rendered with `template-defaults.ts`, and answers as `docs/05`. An instructor sending `fee_per_class_paise` gets `403 FORBIDDEN`.
- `routes/settings.ts`: EP-SET-03 answers the picture, or `404 NOT_FOUND` when `file_key` is null (the sample may be a small built-in PNG); EP-SET-02 saves `payment_qr`; EP-SET-01 gives an instructor `payment_qr` too.
- `routes/files.ts`: EP-FILE-01 takes `purpose: payment_qr` for pictures.
- The `demo` rows of `docs/17` section 2.5: three collections by Arun (one handed over), and the QR in `pulikkal` only.
Files: change `packages/mock-api/src/seed.ts`, `store.ts`, `routes/payments.ts`, `routes/classes.ts`, `routes/settings.ts`, `routes/files.ts`, `routes/students.ts`, `routes/dashboard.ts`, their test files, `mock-api.test.ts` (remove the six IDs from `NOT_YET_IMPLEMENTED`), and any other file of `packages/mock-api/src` that builds these shapes.
Imitate: EP-PAY-02 in `packages/mock-api/src/routes/payments.ts` (a new payment with its message).
Left out: rule refusals the mock does not enforce (`docs/17` section 2.3 rule 1): `AMOUNT_EXCEEDS_BALANCE`, `WRONG_STATUS` and `CLASS_COUNT_OUT_OF_RANGE` reach the screens only through "fail next".
Tests: T-MOCK-01 for the six new routes in the three data sets. In `seed`: Arun collects ₹2,000 in cash from A02, then A02's balance is 3,000 and one `payment_received` message is queued; EP-PAY-10 lists Arun with ₹2,000 and 1 receipt; EP-PAY-11 with that payment empties EP-PAY-10 and sets its `handed_over_on`; a UPI collection never appears in EP-PAY-10; EP-CLS-03 with 2 for A04 gives total 27 and fee 10,500; as Arun, EP-PAY-09 for A07 gives 403; EP-SET-03 gives 404 in `seed` and a picture in `demo` for `pulikkal`.
Done when: `pnpm --filter @pulikkal/mock-api test` and `pnpm typecheck` pass; `NOT_YET_IMPLEMENTED` is empty again.
Commit: `P3-T17: mock routes for instructor fees, hand-overs, extra classes and the UPI QR`
<!-- END STEP F14B-S02 -->

<!-- STEP F14B-S03 -->
#### F14B-S03 · Instructor screens: "Collect" and "Add extra class"
Recipe: R-EXTEND · Role: `web-builder` · Task: P3-T21
Read only: `docs/09-web-app-screens.md` `### SCR-MY-STUDENTS`: the card's balance line, "Add extra class" in the place of "+1 class", the drawer's two buttons, the rows "Collect → Save" and "Add extra class → Add", and the validation table · `### SCR-DASH-INSTRUCTOR` its "Actions" line · in `## 2.` the invalidation rows for EP-PAY-09 and EP-CLS-03 · `docs/04-business-rules.md` the rows `BR-FEE-15` and `BR-CLS-11`.
Build:
- `MyStudentCard`: the line "Balance ₹…" when `balance_paise` is above 0 (`formatINR`); for a completed student, the button "Add extra class" (primary, lg) instead of the disabled "+1 class".
- `MyStudentDrawer`: the balance, then "Collect" (primary, hidden at balance 0) and "Add extra class" (secondary).
- `features/settings/components/PaymentQr.tsx` with a hook `usePaymentQr` in `features/settings/api.ts`: reads EP-SET-01, fetches EP-SET-03 only when `payment_qr.file_key` is set, shows the picture with the caption "Scan to pay", and shows nothing on 404 or when none is set. Step F14B-S04 reuses it.
- `features/classes/components/collect.dialog.tsx`: the fields and texts of the row "Collect → Save"; Cash / UPI; with UPI, `PaymentQr` and the optional reference; "Balance after" with `balanceAfter` from `@pulikkal/shared`; the key through `sendWithKey` of `lib/idempotency.ts`, one key per request body, kept across closing and reopening, and a changed body gets a new key (D-084, D-082); the message line of SCR-PAYMENT-FORM (reuse the function the payment form uses). A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it.
- `features/classes/components/extra-class.dialog.tsx`: Number of classes 1 to 20 (default 1) and the line of the row "Add extra class → Add", with the amounts from `extraClassesSummary`; `sendWithKey`.
- Hooks `useCollectFee` (EP-PAY-09) and `useAddExtraClasses` (EP-CLS-03) in `features/classes/api.ts`, with the invalidations of `docs/09` section 2. Add `cash` to `lib/query-keys.ts`.
- SCR-DASH-INSTRUCTOR shows the same cards, so it gets the controls with no other change: check it.
- `e2e/flows/t-e2e-05.spec.ts`: the check `not.toContain('₹')` becomes "every `₹` on the page is inside a "Balance ₹…" line" (`docs/13` T-E2E-05 changed with D-073).
- `features/dashboard/pages/dash-instructor.page.test.tsx` checks `not.toContain('₹')`. D-073 changed the document, so this one existing assertion may change (an exception to recipe R-EXTEND point 5): every `₹` must sit in a "Balance ₹…" line, and `_paise` must still never appear as text. Change nothing else in that test.
Files: change `apps/web/src/features/classes/components/MyStudentCard.tsx`, `MyStudentDrawer.tsx`, `features/classes/api.ts`, `features/classes/pages/my-students.page.tsx` (only if the dialogs open from the page), `features/settings/api.ts`, `lib/query-keys.ts`, `features/dashboard/pages/dash-instructor.page.test.tsx` (the one assertion above), `e2e/flows/t-e2e-05.spec.ts`, and their test files · create `features/settings/components/PaymentQr.tsx`, `features/classes/components/collect.dialog.tsx`, `extra-class.dialog.tsx`, and a test file for each.
Imitate: `features/payments/components/payment-form.dialog.tsx` (amount, chip, method, message line) and `features/classes/components/reduce-class.dialog.tsx` (a small dialog opened from a card).
Left out: everything for staff (steps F14B-S04 to S06).
Tests: the Collect dialog shows the QR only when one is set; "Full balance" fills the balance; a second "Save" after no answer sends the same key (spy on `fetch` as `payment-form.dialog.test.tsx` does); a completed student's card shows "Add extra class"; for count 2 at ₹500 the line reads "₹500 per class · ₹1,000 will be added to the fee · new total 27 classes".
Done when: `pnpm test`, `pnpm lint` and `pnpm typecheck` pass; `pnpm e2e:mock --grep "SCR-MY-STUDENTS|SCR-DASH-INSTRUCTOR|T-E2E-05"` passes.
Commit: `P3-T21: instructor collect and extra class`
<!-- END STEP F14B-S03 -->

<!-- STEP F14B-S04 -->
#### F14B-S04 · Settings: the extra class fee and the UPI QR card; the QR on the payment form
Recipe: R-EXTEND · Role: `web-builder` · Task: P3-T22 (part 1 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-SETTINGS`: the third card's new column, the fourth card, the rows "Upload / Replace (UPI QR)" and "Remove (UPI QR)" · `### SCR-PAYMENT-FORM` the sentence that starts "With UPI chosen" · `docs/04-business-rules.md` the row `BR-FEE-16` · `docs/03-data-model.md` the rules row `payment_qr.file_key`.
Build:
- SCR-SETTINGS, card 3: the column "Extra class fee" (CMP-MoneyField), saved with the rest of `licence_classes`; on a phone, one more field on each class's card.
- SCR-SETTINGS, card 4 "UPI QR code": `PaymentQr` (240 px) or the empty text; "Upload" ("Replace" when set): reduce the picture to 1600 px with the helper the document upload uses, EP-FILE-01 with `purpose: "payment_qr"`, then EP-SET-02 `payment_qr` with `{ file_key }`; "Remove" with its confirm text, then `{ file_key: null }`; the toasts and the two file texts of `docs/09`.
- SCR-PAYMENT-FORM: with UPI chosen, `PaymentQr` (220 px) under the method; nothing with the other methods or when none is set.
Files: change `apps/web/src/features/settings/pages/settings.page.tsx`, `features/settings/api.ts`, `features/payments/components/payment-form.dialog.tsx`, and their test files.
Imitate: the document upload in `features/students/pages/student-profile.page.tsx` (picture reduction, then EP-FILE-01).
Left out: the profile, the payments list and staff detail (steps F14B-S05 and S06).
Tests: card 4 shows the empty text when no QR is set and the picture when one is; "Remove" asks first, then saves `null`; the payment form shows the QR only with UPI and only when one is set; a PDF chosen for the QR shows "Use a picture (JPG, PNG, WebP)."
Done when: `pnpm test`, `pnpm lint` and `pnpm typecheck` pass; `pnpm e2e:mock --grep "SCR-SETTINGS|SCR-PAYMENT-FORM"` passes.
Commit: `P3-T22: extra class fee and UPI QR in settings; QR on the payment form`
<!-- END STEP F14B-S04 -->

<!-- STEP F14B-S05 -->
#### F14B-S05 · Profile: "Add extra classes" and "Collected by"
Recipe: R-EXTEND · Role: `web-builder` · Task: P3-T22 (part 2 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-STUDENT-PROFILE`: the Data line, the Classes tab line, the row "Add extra classes → Add", the three new validation rows, and the Payments tab line ("Recorded by") · `docs/04-business-rules.md` the row `BR-CLS-11`.
Build:
- Classes tab: the secondary button "Add extra classes" before "Correction"; a dialog `add-extra-classes.dialog.tsx` with Number of classes (1 to 20, default 1), Fee per class (CMP-MoneyField, starting at the student's licence class's `extra_class_fee_paise` from EP-SET-01, may be changed), and the line of `docs/09` with the amounts from `extraClassesSummary`; it sends `{ count, fee_per_class_paise }` with `useAddExtraClasses` of step F14B-S03 and `sendWithKey`.
- Payments tab: "Recorded by" reads "Collected by {name}" when `collected_by` is set; for a cash collection, the badge "With instructor" while `handed_over_on` is null, else "Handed in {date}". Put this in one small component, because step F14B-S06 reuses it on the payments list.
Files: change `apps/web/src/features/classes/components/ClassesTab.tsx`, the component that draws the Payments tab rows (`features/payments/components/PaymentsTable.tsx`, or `features/students/pages/student-profile.page.tsx` if the tab draws its own rows), and their test files · create `features/classes/components/add-extra-classes.dialog.tsx` and its test.
Imitate: `features/classes/components/change-total.dialog.tsx`.
Left out: the payments list and staff detail (step F14B-S06).
Tests: the dialog starts at the licence class's fee; changing the fee changes the line; it sends `fee_per_class_paise`; the row of a collection shows "Collected by Arun" and "With instructor".
Done when: `pnpm test`, `pnpm lint` and `pnpm typecheck` pass; `pnpm e2e:mock --grep SCR-STUDENT-PROFILE` passes.
Commit: `P3-T22: add extra classes on the student profile`
<!-- END STEP F14B-S05 -->

<!-- STEP F14B-S06 -->
#### F14B-S06 · Payments: "Cash with instructors" and "Mark received"; staff detail: "Cash handed in"
Recipe: R-EXTEND · Role: `web-builder` · Task: P3-T22 (part 3 of 3)
Read only: `docs/09-web-app-screens.md` `### SCR-PAYMENTS`: Purpose, Data, the cash card, the filter "Collected by", the row "Mark received → Save", the two new validation rows, and the phone layout sentence on the cash card · `### SCR-STAFF-DETAIL`: Data and the card "Cash handed in" · `docs/04-business-rules.md` the row `BR-FEE-17`.
Build:
- SCR-PAYMENTS: the card "Cash with instructors" from EP-PAY-10, shown only when it has items; "Mark received" opens `mark-received.dialog.tsx` (the receipts with checkboxes, all ticked; Received on; Note; the total line; the button "Mark ₹… received"; `sendWithKey`; on `WRONG_STATUS` its text and a refetch); the filter "Collected by" (`collected_by_staff_id`; instructors from EP-STF-01 with `instructors=1`); in the rows, the "Collected by" component of step F14B-S05.
- SCR-STAFF-DETAIL, for an instructor: the card "Cash handed in" with the line "With {name} now: ₹…" (EP-PAY-10) and the hand-overs (EP-PAY-12 with `instructor_staff_id`); the empty text.
- Hooks `useCashWithInstructors`, `useMarkCashReceived`, `useCashHandovers` in `features/payments/api.ts`, with the invalidations of `docs/09` section 2. The total line adds the ticked amounts with a helper in `packages/shared/src/money.ts` (add `sumPaise(list)` with a test if none exists, acting as `contracts-builder`).
Files: change `apps/web/src/features/payments/pages/payments.page.tsx`, `features/payments/api.ts`, `features/payments/components/PaymentsTable.tsx`, `features/staff/pages/staff-detail.page.tsx`, and their test files · create `features/payments/components/mark-received.dialog.tsx` and its test.
Imitate: `features/payments/components/remind-many.dialog.tsx` (a list with checkboxes in a dialog).
Left out: nothing of D-073 on the web remains after this step.
Tests: the card is hidden when EP-PAY-10 is empty; unticking a receipt lowers the total; saving sends the ticked IDs only; `WRONG_STATUS` shows its text; the staff detail card lists a hand-over.
Done when: `pnpm test`, `pnpm lint` and `pnpm typecheck` pass; `pnpm e2e:mock --grep "SCR-PAYMENTS|SCR-STAFF-DETAIL"` passes.
Commit: `P3-T22: cash with instructors and hand-overs`
<!-- END STEP F14B-S06 -->

<!-- STEP F14B-S07 -->
#### F14B-S07 · End-to-end flow T-E2E-15 and the screen check
Recipe: R-E2E · Role: `qa-tester` · Task: P3-T21, P3-T22 (acceptance)
Read only: `docs/13-testing-and-qa.md` section 10, the rows `T-E2E-05` and `T-E2E-15` · `e2e/flows/users.ts` · `e2e/screens.ts`.
Build:
- `e2e/flows/t-e2e-15.spec.ts`: the flow of `docs/13` T-E2E-15 on data `seed`. Change from Arun to Priya with `switchUser` of `e2e/flows/users.ts`.
- `e2e/screens.ts`: an entry for SCR-SETTINGS as `staff.a@test` on data `demo`, so the QR card is seen with its picture; and an entry for any new dialog that opens from an address.
Files: create `e2e/flows/t-e2e-15.spec.ts` · change `e2e/screens.ts`.
Imitate: `e2e/flows/t-e2e-14.spec.ts` (two people in one flow).
Tests: the flow at three widths.
Done when: `pnpm e2e:mock --grep "T-E2E-05|T-E2E-15"` passes at 360, 768 and 1280 px, and the whole `pnpm e2e:mock` has no new failure. T-E2E-06 still fails until F14-Q-01 is answered: that is known, not new.
Commit: `P3-T21, P3-T22: end-to-end flow T-E2E-15`
<!-- END STEP F14B-S07 -->

<!-- STEP F14B-S08 -->
#### F14B-S08 · Check stage F14B, write its report, mark its tasks
Recipe: R-CHECK · Role: `orchestrator` · Task: P3-T17, P3-T21, P3-T22
Read only: as recipe R-CHECK says, for stage F14B. This stage has no block in Part A: use the checks on this card in place of a Part A "CHECKS" block, and copy no "Look at it yourself" list; write your own in "Nobody has looked yet".
Checkers to write a section for: `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer`.
Extra checks for this stage:
- `isolation-and-money-reviewer`: answer `docs/12-security-and-permissions.md` section 12, questions 3, 4 and 11, for the mock and the web app. In the mock, as `instructor.a@test`: EP-PAY-09 and EP-CLS-03 for A07 answer 403; EP-CLS-03 with `fee_per_class_paise` answers 403; EP-PAY-01, 10, 11 and 12 answer 403; EP-STU-01 items have exactly the `StudentLite` keys.
- `git grep -nE "_paise\s*[-+*/]|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/web/src` finds nothing new.
- `git grep -n "createIdempotencyKey()" -- apps/web/src` finds only `lib/idempotency.ts` and `features/students/pages/bulk-import.page.tsx`: every new dialog sends its key through `sendWithKey`.
- The texts of the new controls equal `docs/09` word for word (the rows named in steps F14B-S03 to S06).
Marks, when no `must fix` is open: `P3-T17` → `[x]`; `P3-T21` and `P3-T22` → `[m]`.
Done when: `docs/reports/frontend-F14B.md` exists with the three checker sections; the three tasks are marked.
Commit: `P3-T17, P3-T21, P3-T22: stage F14B checked and marked`
<!-- END STEP F14B-S08 -->

### Stage F15 · Android: set-up, component kit, sign-in and navigation

Tasks: P7-T01, P7-T03, P7-T02, P7-T04. The app runs in Expo Go in mock mode. This tool cannot see a phone: after every Android step the owner opens the app in Expo Go and looks. Before starting: Expo Go on the phone, phone and computer on the same Wi-Fi.

To look at the app, the owner types this in a terminal of their own (not the model): `pnpm --filter @pulikkal/mobile start`, then scans the QR code with Expo Go.

<!-- STEP F15-S01 -->
#### F15-S01 ★ · The Expo project, in mock mode
Recipe: none (this card is complete) · Role: `mobile-builder` · Task: P7-T01
Read only: `docs/10-mobile-app.md` `## 2. Stack` and `## 3. Folder structure` · `docs/17-frontend-first.md` `## 4. Mock mode in the Android app` · `docs/15-setup-deploy-operations.md` section 8 (search for `## 8`), only the `eas.json` example · `docs/agents/mobile-builder.md` · `.agents/rules/mobile.md`.
Do, in this order. Set the environment value `EXPO_NO_TELEMETRY=1` for every Expo command.
1. Create the project with the newest stable Expo SDK: `pnpm create expo-app apps/mobile --template blank-typescript`. If it asks to install with another package manager, answer no. Use no Expo account.
2. In `apps/mobile/package.json`: name `@pulikkal/mobile`; add the script `"typecheck": "tsc --noEmit"`; add the dependencies `"@pulikkal/shared": "workspace:*"` and `"@pulikkal/mock-api": "workspace:*"`. Then `pnpm install` in the repository root.
3. Add the libraries of `docs/10` section 2 that this step needs, with Expo's own installer so the versions fit the SDK: `pnpm --filter @pulikkal/mobile exec expo install expo-router react-native-safe-area-context react-native-screens expo-linking expo-constants expo-secure-store expo-crypto expo-font @tanstack/react-query`. Set up expo-router as its own guide for the installed version says (the `main` entry in `package.json`, the `scheme` in the app config).
4. `app.config.ts`: name "Pulikkal Motor", package `in.pulikkalmotor.erp`, portrait only, the expo-router plugin.
5. `eas.json` as `docs/15` section 8 shows it. Run no `eas` command.
6. `apps/mobile/.env.development` with the single line `EXPO_PUBLIC_API_MODE=mock`.
7. `src/api.ts`: the typed client `createApiClient({ client: 'android', baseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '', getToken, getBranch })`. Before the first request, when `process.env.EXPO_PUBLIC_API_MODE === 'mock'`, load `@pulikkal/mock-api` and call `installMockApi()`.
8. `app/_layout.tsx` with the query client, and `app/index.tsx`, a first screen that reads EP-AUTH-06 (`api.epAuth06()`) and shows the answer as text.
9. The folders of `docs/10` section 3, empty where nothing is built yet: `src/ui`, `src/motion`, `src/lib`.
10. Check without a phone: `pnpm --filter @pulikkal/mobile typecheck`, and `pnpm --filter @pulikkal/mobile exec expo export --platform android`. The export must finish without an error: it proves that every import, including the two workspace packages, can be bundled.
Do not: run `eas`, sign in to Expo, run a Gradle build, add NativeWind, Moti, Skia, a state library or a form library. Do not copy any file of `packages/shared` into the app.
Done when: both commands of point 10 pass. In your report, under "Needs", write for the `architect` to record: the Expo SDK version installed (V-3); whether the workspace packages bundled without a change to the install layout (V-15); which env file Expo read (V-18). Under "Not seen": the first screen on a phone.
Commit: `P7-T01: Expo project in mock mode`
<!-- END STEP F15-S01 -->

<!-- STEP F15-S02 -->
#### F15-S02 · Component kit, part 1: the plain components
Recipe: R-ANDROID-SCREEN (points 1, 4, 7, 10 and 11) · Role: `mobile-builder` · Task: P7-T03 (part 1 of 2)
Read only: `docs/10-mobile-app.md` `## 3. Folder structure` (the line `src/ui`), `## 11. Accessibility` · `docs/07-design-system.md` `## 2. Tokens` (colours, type, space, radius) and `### 5.1 CMP-Button`. Read `packages/shared/src/tokens.ts`.
Build, in `apps/mobile/src/ui`, one file for each: `Button` (the variants and sizes of the web button that the Android screens use, with a loading state), `Card`, `Field` (label, input, error text), `DateField` (with `@react-native-community/datetimepicker`), `Badge`, `Banner`, `Skeleton`, `EmptyState`.
- Styled with `StyleSheet` and the values of `tokens.ts`. No colour or size typed by hand.
- The fonts Barlow Condensed and Inter are loaded with `expo-font` from `assets/fonts` in `app/_layout.tsx`. Copy the font files from `node_modules/@fontsource/…` only if they are `.ttf`; if they are not, write under "Needs" that the owner must add the `.ttf` files, and use the system font for now.
- A screen `app/dev-kit.tsx` that shows every component in every variant, reachable only in mock mode.
Install: `pnpm --filter @pulikkal/mobile exec expo install @react-native-community/datetimepicker`.
Files: create the eight component files and `app/dev-kit.tsx` · change `app/_layout.tsx`.
Imitate: the web component of the same name in `apps/web/src/components/ui` for its variants and states, not for its code.
Left out: Ring, Gauge, Sheet, Toast and the motion patterns (step F15-S03).
Done when: `pnpm --filter @pulikkal/mobile typecheck` and the `expo export` of step F15-S01 pass. Under "Not seen": each component at font size 100% and 130% on a small and a large phone.
Commit: `P7-T03: Android component kit, part 1`
<!-- END STEP F15-S02 -->

<!-- STEP F15-S03 -->
#### F15-S03 · Component kit, part 2: ring, gauge, sheet, toast and the motion patterns
Recipe: R-ANDROID-SCREEN (points 1, 4, 7, 8, 10 and 11) · Role: `mobile-builder` · Task: P7-T03 (part 2 of 2)
Read only: `docs/10-mobile-app.md` `## 10. Motion on Android` · `docs/08-motion-and-react-bits.md` `## 8. Android equivalents` and `## 2. Motion tokens` · `docs/07-design-system.md` `## 4. Signature elements`.
Install: `pnpm --filter @pulikkal/mobile exec expo install react-native-reanimated react-native-worklets react-native-svg expo-haptics react-native-gesture-handler`.
Build:
- In `src/ui`: `Ring` and `Gauge` (with `react-native-svg`), `Sheet` (a bottom sheet for forms and confirmations), `Toast`.
- In `src/motion`: one file for each pattern `docs/10` section 10 lists, written with Reanimated as `docs/08` section 8 says, with the durations of the shared tokens and the haptic named there.
- `src/motion/reduce.ts`: one hook that is true when the phone's "Remove animations" setting or the in-app switch is on. With it on, every pattern is an instant change and a count-up shows its final number.
- Only `transform`, `opacity` and the SVG stroke are animated.
- Add the new components and a replay button for each pattern to `app/dev-kit.tsx`.
Files: create the files named above · change `app/dev-kit.tsx`, `app/_layout.tsx` (the gesture-handler root), `babel.config.js` only if the installed Reanimated's own guide asks for it.
Imitate: `apps/mobile/src/ui/Button.tsx`.
Left out: every screen.
Done when: `pnpm --filter @pulikkal/mobile typecheck` and the `expo export` pass. Under "Needs", for the `architect`: the name of Reanimated's reduced-motion hook in the installed version (`docs/10` section 14, point 4), and whether Expo Go carries every library installed so far (V-17). Under "Not seen": every pattern on a phone, with animations on and off.
Commit: `P7-T03: Android component kit, part 2, and motion patterns`
<!-- END STEP F15-S03 -->

<!-- STEP F15-S04 -->
#### F15-S04 · MOB-LOGIN, the session and the no-internet banner
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T02
Read only: `docs/10-mobile-app.md` `## 4. Signing in`, `### MOB-LOGIN`, `## 8. No internet`, `## 9. Requests and errors` · `docs/17-frontend-first.md` `## 4. Mock mode in the Android app`, the rows Google library and Local sign-in · `docs/13-testing-and-qa.md` section 9, step 1.
Build:
- `src/session.ts`: the token in `expo-secure-store` only; the current user and branches from EP-AUTH-04; the chosen branch for an owner.
- `src/api.ts`: `getToken` reads the session's token; every request carries it. A `401 UNAUTHENTICATED` deletes the token and returns to the login screen.
- `app/login.tsx` (MOB-LOGIN): black background, the logo, the name, the Google button, the app version. In mock mode the Google button is shown but disabled, and under it the local sign-in list: the users of `docs/13` section 2. Tapping one calls the test route with `{ email, client: 'android' }` and stores the returned `token`.
- The Google sign-in library is not installed and not imported in this track. The real sign-in function is a stub that says so.
- After sign-in, route by role: owner → `/(admin)/overview`, staff → `/(staff)/(tabs)`, instructor → `/(instructor)/(tabs)`. Each is a one-line placeholder screen for now.
- `src/lib/online.ts` and the red banner "No internet connection" under the header on every screen: a request that fails with a network error sets the app offline; EP-AUTH-06 is called every 10 seconds and on return to the foreground; the first success clears it. Mutations use `retry: 0` and `networkMode: 'always'`.
- `src/lib/action-key.ts`: one UUID from `expo-crypto` for each form opening or first press, following the client rule of `docs/05` section 1.
- The error table of `docs/10` section 9, in one place in `src/api.ts`.
Files: create `apps/mobile/src/session.ts`, `src/lib/online.ts`, `src/lib/action-key.ts`, `app/login.tsx`, the three placeholder routes · change `src/api.ts`, `app/_layout.tsx` (the session gate), `app/index.tsx`.
Imitate: `apps/web/src/dev/local-sign-in.panel.tsx` for the list of sample users, not for its code.
Left out: real Google sign-in and a development build (backend track).
Done when: `pnpm --filter @pulikkal/mobile typecheck` and the `expo export` pass; `git grep -n "google-signin" -- apps/mobile` finds nothing. Under "Not seen": device script step 1 on the mock (sign in as staff, instructor and owner; each lands on its own home), and the banner with the mock's Offline control.
Commit: `P7-T02: Android sign-in, session and no-internet banner`
<!-- END STEP F15-S04 -->

<!-- STEP F15-S05 -->
#### F15-S05 · Navigation by role
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T04 (part 1 of 2)
Read only: `docs/10-mobile-app.md` `## 5. Navigation` and `## 3. Folder structure`.
Build:
- `app/(staff)/_layout.tsx` (guard: staff, or an owner with a chosen branch), `app/(staff)/(tabs)/_layout.tsx` with the five tabs Home, Students, Payments, Money, More.
- `app/(instructor)/_layout.tsx` (guard: instructor) and its two tabs, My students and More.
- `app/(admin)/overview.tsx` stays a placeholder; tapping a branch there sets the branch in the session and opens the staff tabs.
- Tab bar height 64, labels 11, icons 22, active colour `colors.red`, as `docs/10` section 5.
- For an owner every tab header shows a chip with the branch name; tapping it returns to the overview. Branch requests then carry `X-Branch` with the chosen slug (`getBranch` in `src/api.ts`).
- The "Mock data" badge in every tab header in mock mode.
- Every tab's screen is a one-line placeholder for now.
Files: create the layout files and the placeholder tab screens at the paths of `docs/10` section 3 · change `src/api.ts`, `src/session.ts`.
Imitate: `apps/mobile/app/login.tsx`.
Left out: MOB-HOME and MOB-MORE (step F15-S06) and every other screen.
Done when: `pnpm --filter @pulikkal/mobile typecheck` and the `expo export` pass. Under "Not seen": the tabs for each of the three roles, and the branch chip for the owner.
Commit: `P7-T04: Android navigation by role`
<!-- END STEP F15-S05 -->

<!-- STEP F15-S06 -->
#### F15-S06 · MOB-HOME and MOB-MORE
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T04 (part 2 of 2)
Read only: `docs/10-mobile-app.md` `### MOB-HOME`, `### MOB-MORE` · `docs/17-frontend-first.md` `## 4.`, the row Controls · `docs/05-api-reference.md` rows `EP-DASH-01`, `EP-DASH-03`, `EP-AUTH-03` · `docs/13-testing-and-qa.md` section 9, steps 2 and 17.
Build:
- `app/(staff)/(tabs)/index.tsx` (MOB-HOME): the alert strip, four figure cards, the collection gauge, quick actions, "Test soon, balance due", recent activity; pull to refresh. Every figure is the answer's.
- One component `MoreScreen` used by `app/(staff)/(tabs)/more.tsx` and `app/(instructor)/(tabs)/more.tsx` (MOB-MORE): profile, the links to the screens reached from More (each a placeholder until its step), the switch "Reduce animations", the app version, "Sign out" (EP-AUTH-03, then the token is deleted).
- In mock mode MOB-MORE also shows the group "Mock controls": Data, Speed, Offline, Fail next (a code from a list), Reset data, using `controls` from `@pulikkal/mock-api`.
Files: create `apps/mobile/src/screens/MoreScreen.tsx` · change the three tab files named above.
Imitate: `apps/mobile/app/login.tsx` · `apps/web/src/dev/mock-controls.page.tsx` for which controls exist.
Left out: every other screen (stages F16 and F17).
Done when: `pnpm --filter @pulikkal/mobile typecheck` and the `expo export` pass. Under "Not seen": device script steps 2 and 17 on the mock (the figures equal the web dashboard's for the same sample data; "Sign out" returns to MOB-LOGIN).
Commit: `P7-T04: Android home and more screens`
<!-- END STEP F15-S06 -->

<!-- STEP F15-S07 -->
#### F15-S07 · Check stage F15 with the owner
Recipe: R-ANDROID-CHECK · Role: `orchestrator` · Task: P7-T01, P7-T02, P7-T03, P7-T04
Read only: as recipe R-ANDROID-CHECK says, for stage F15.
Checkers to write a section for: `responsive-checker`, `code-reviewer`.
For the owner, on the phone: device script steps 1, 2 and 17; MOB-LOGIN, MOB-HOME and MOB-MORE at font size 100% and 130%; the dev-kit screen; "Reduce animations" stops movement; with "Offline" on in the mock controls the banner appears.
Marks: `P7-T01`, `P7-T02`, `P7-T03`, `P7-T04` → `[m]`, only for what the owner has confirmed seeing.
Done when: `docs/reports/frontend-F15.md` exists with the list for the owner and the points for the `architect` (V-3, V-15, V-17, V-18).
Commit: `P7-T01 to P7-T04: stage F15 report`
<!-- END STEP F15-S07 -->

### Stage F16 · Android: instructor screens, students and payments

Tasks: P7-T05, P7-T06, P7-T07, P7-T08, P7-T09. The instructor's flow comes first: open the app, find the student, tap +1, in under 10 seconds.

<!-- STEP F16-S01 -->
#### F16-S01 · MOB-MY-STUDENTS
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T05 (part 1 of 2)
Read only: `docs/10-mobile-app.md` `### MOB-MY-STUDENTS` · `docs/05-api-reference.md` `### EP-STU-01`, row `EP-DASH-02` · `docs/13-testing-and-qa.md` section 9, step 9.
Build, at `app/(instructor)/(tabs)/index.tsx`: four small figures; a search box that filters the loaded list in memory; rows with a ring showing completed of total, and "Balance ₹…" in `colors.red` when `balance_paise` is above 0 (D-073). Not completed first, then by name. Tapping a row opens `app/(instructor)/students/[id].tsx` (a placeholder until step F16-S02). The balance line is the only money shown.
Files: change `apps/mobile/app/(instructor)/(tabs)/index.tsx` · create `app/(instructor)/students/[id].tsx` (placeholder).
Imitate: `apps/mobile/app/(staff)/(tabs)/index.tsx`.
Left out: the class counter, "Collect" and "Add extra class" (step F16-S02).
Done when: typecheck and the `expo export` pass; `git grep -nE "total_fee_paise|paid_paise|epPay0[1-8]|epPay1[0-2]" -- "apps/mobile/app/(instructor)"` finds nothing. Under "Not seen": device script step 9.
Commit: `P7-T05: Android my students`
<!-- END STEP F16-S01 -->

<!-- STEP F16-S02 -->
#### F16-S02 · MOB-CLASS-TAP
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T05 (part 2 of 2)
Decisions: D-080 (the Call and WhatsApp buttons are icon buttons), D-082 (a changed body gets a new key).
Read only: `docs/10-mobile-app.md` `### MOB-CLASS-TAP`, `## 10. Motion on Android` · `docs/05-api-reference.md` `## 9. Classes (branch)` (with `EP-CLS-03`), the rows `EP-PAY-09` and `EP-SET-03` · `docs/04-business-rules.md` `## 2. Classes` (with `BR-CLS-11`), the row `BR-FEE-15` · `docs/13-testing-and-qa.md` section 9, step 10.
Build, as one component `ClassTapScreen` used by `app/(instructor)/students/[id].tsx` and `app/(staff)/students/[id]/classes.tsx`:
- The large ring with the count, the hours line, the date choice (the chips Today and Yesterday for an instructor; a date field for staff), the +1 button (full width, at least 64 high), "Reduce by 1", the history.
- +1: one key at the press, the button disabled until the answer, nothing changes before the answer; then M-class-tick, the medium haptic and the toast. `CONFIRM_REQUIRED` with `SAME_DAY_CLASS` opens the confirm sheet. "Reduce by 1" asks for a reason. M-course-complete when the answer says `completed_course`.
- The disabled states and the three error cases of the screen's "States" line.
- For an instructor (D-073): under "Reduce by 1", the balance and "Collect" (hidden at 0), a sheet with the amount and "Full balance", Cash or UPI, with UPI the branch QR picture from EP-SET-03 when EP-SET-01 says `payment_qr.file_key` is set (nothing otherwise) and an optional reference; EP-PAY-09 with one key per request body, kept across closing and reopening the sheet, and a changed body gets a new key (D-084, D-082) (`expo-crypto` `randomUUID`); the success haptic and the toast of `docs/10`. A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it.
- "Add extra class": a sheet with a stepper from 1 to 20 and the line of `docs/10` (amounts from `extraClassesSummary` of `@pulikkal/shared`); EP-CLS-03 with `{ count }`; one key per request body, kept across closing and reopening, and a changed body gets a new key (D-084, D-082). A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it. When the course is completed, it stands in the +1 place with the same size and colour.
Files: create `apps/mobile/src/screens/ClassTapScreen.tsx`, `app/(staff)/students/[id]/classes.tsx` · change `app/(instructor)/students/[id].tsx`.
Imitate: `apps/mobile/app/(instructor)/(tabs)/index.tsx`.
Left out: class correction and changing the total: web only. A typed fee per extra class: web only.
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 10, and the time for "open the app → find a student → +1 saved", three times (the target is under 10 seconds).
Commit: `P7-T05: Android class counter`
<!-- END STEP F16-S02 -->

<!-- STEP F16-S03 -->
#### F16-S03 · MOB-STUDENTS
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T06 (part 1 of 2)
Read only: `docs/10-mobile-app.md` `### MOB-STUDENTS` · `docs/05-api-reference.md` `### EP-STU-01` · `docs/13-testing-and-qa.md` section 9, step 3.
Build, at `app/(staff)/(tabs)/students.tsx`: the search box (300 ms after typing stops), the four chips, rows with the L plate, the balance in red or "Paid", a small ring for Learning students, the warning dot for a number that is not on WhatsApp, and the round "+" button (opens `students/new`). The next page loads on scroll.
Files: change `apps/mobile/app/(staff)/(tabs)/students.tsx`.
Imitate: `apps/mobile/app/(instructor)/(tabs)/index.tsx`.
Left out: the profile and the form (steps F16-S04 and F16-S05).
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 3 (search by name, code and phone gives the same results as the web app).
Commit: `P7-T06: Android students list`
<!-- END STEP F16-S03 -->

<!-- STEP F16-S04 -->
#### F16-S04 · MOB-STUDENT-PROFILE
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T06 (part 2 of 2)
Decisions: D-080 (the Call and WhatsApp buttons are icon buttons), D-078 (the balance label shows only on a zero test), D-079 (gives this card a Vitest test for image.ts).
Read only: `docs/10-mobile-app.md` `### MOB-STUDENT-PROFILE`, `## 7. Camera and photos` · `docs/05-api-reference.md` `### EP-STU-03`, rows `EP-PAY-01`, `EP-PAY-07`, `EP-STU-07`, `EP-STU-08`, `EP-STU-11`, `EP-STU-12`, `EP-FILE-01` · `docs/13-testing-and-qa.md` section 9, step 5.
Install: `pnpm --filter @pulikkal/mobile exec expo install expo-image-picker expo-image-manipulator`.
Build, at `app/(staff)/students/[id]/index.tsx`:
- The header card, the money card, the class card with "Open class counter", the details, and the tabs Payments, Classes, Documents.
- The actions: Record payment, Send balance reminder, Mark learner's test passed, Set test date, Edit details, Add document (camera or gallery; the picture is made at most 1600 on its long side, JPEG quality 80, in `src/lib/image.ts`; then EP-FILE-01, then EP-STU-12), and tapping a payment (opens its receipt).
- The camera permission is asked the first time "Take photo" is pressed, with the reason of `docs/10` section 7. If it is refused: "Choose photo" and a link to the phone's settings.
- An archived student: the grey banner and no action buttons.
Files: create `apps/mobile/app/(staff)/students/[id]/index.tsx`, `src/lib/image.ts`.
Imitate: `apps/mobile/app/(staff)/(tabs)/students.tsx`.
Left out: archive and restore, fee change, category change, "Do not message", the Messages and History tabs, deleting a document, PDF documents: web only.
Done when: typecheck and the `expo export` pass, and the Vitest test `apps/mobile/src/lib/image.test.ts` passes (D-079). Under "Not seen": device script step 5; and that in mock mode an uploaded photo is shown as the mock's placeholder picture.
Commit: `P7-T06: Android student profile`
<!-- END STEP F16-S04 -->

<!-- STEP F16-S05 -->
#### F16-S05 · MOB-STUDENT-FORM
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T07
Read only: `docs/10-mobile-app.md` `### MOB-STUDENT-FORM` · `docs/05-api-reference.md` `### EP-STU-02`, `### EP-STU-04`, row `EP-SET-01` · `docs/04-business-rules.md` rules `BR-STU-02` to `BR-STU-07` · `docs/13-testing-and-qa.md` section 9, step 4.
Build, as one component `StudentFormScreen` used by `app/(staff)/students/new.tsx` and `app/(staff)/students/[id]/edit.tsx`:
- Add: step 1 the two large cards; step 2 the fields in the order `docs/10` gives, "More details", and Save fixed at the bottom, above the keyboard.
- Edit: only the fields `docs/10` lists. Fee, class totals, category and "Do not message" stay on the web.
- Values are checked with the shared schemas of the endpoint. No form library.
- `CONFIRM_REQUIRED` with `DUPLICATE_PHONE` opens the confirm sheet. EP-STU-02 keeps one key for the same request body until a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it: a 409 `CONFIRM_REQUIRED` drops it, and "Continue anyway", which sends a changed body, gets a new key (D-082, D-084).
- A changed form asks "Discard changes?" before going back.
Files: create `apps/mobile/src/screens/StudentFormScreen.tsx`, `app/(staff)/students/new.tsx`, `app/(staff)/students/[id]/edit.tsx`.
Imitate: `apps/mobile/app/(staff)/students/[id]/index.tsx`.
Left out: fee, category and class totals on edit: web only.
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 4 (saved once; the duplicate warning when expected; the keyboard never hides the field being typed).
Commit: `P7-T07: Android student form`
<!-- END STEP F16-S05 -->

<!-- STEP F16-S06 -->
#### F16-S06 · MOB-PAYMENT-FORM and MOB-RECEIPT
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T08
Decisions: D-078 (the balance after the payment comes from money.ts), D-079 (a Vitest test for receipt.ts).
Read only: `docs/10-mobile-app.md` `### MOB-PAYMENT-FORM`, `### MOB-RECEIPT` · `docs/05-api-reference.md` rows `EP-PAY-02`, `EP-PAY-04`, `EP-PAY-05`, `EP-SET-03` · `docs/04-business-rules.md` `## 3. Fees` · `docs/13-testing-and-qa.md` section 9, steps 6 and 7.
Install: `pnpm --filter @pulikkal/mobile exec expo install expo-print expo-sharing`.
Build:
- `app/(staff)/students/[id]/pay.tsx`: the balance large, the amount with "Full balance" and "Half", method, reference, date, note, and the button "Save ₹…". With UPI chosen and a QR set (EP-SET-01 `payment_qr`), the picture from EP-SET-03, 240 wide, captioned "Scan to pay"; nothing when none is set (BR-FEE-16, D-073). The line of the balance after the payment uses `balanceAfter` from `@pulikkal/shared`. On success M-payment-saved, the success haptic, then the receipt.
- `app/(staff)/payments/[id].tsx`: the receipt card; a cancelled payment with the red band and its reason; Share (a PDF made from the receipt's HTML in `src/lib/receipt.ts`), Print, Done; and in the menu "Cancel payment" with a reason (EP-PAY-05).
- One key for each opening of the form; the button disabled from the press until the answer.
Files: create the two route files and `apps/mobile/src/lib/receipt.ts`.
Imitate: `apps/mobile/src/screens/StudentFormScreen.tsx`.
Left out: refunds: web only.
Done when: typecheck and the `expo export` pass, and the Vitest test `apps/mobile/src/lib/receipt.test.ts` passes (D-079). Under "Not seen": device script steps 6 and 7 (a double tap on Save gives one payment; the receipt is offered to share).
Commit: `P7-T08: Android payment form and receipt`
<!-- END STEP F16-S06 -->

<!-- STEP F16-S07 -->
#### F16-S07 · MOB-DUES
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T09
Read only: `docs/10-mobile-app.md` `### MOB-DUES` · `docs/05-api-reference.md` rows `EP-PAY-01`, `EP-PAY-06`, `EP-PAY-07`, `EP-PAY-08` · `docs/04-business-rules.md` rules `BR-FEE-11` to `BR-FEE-14` · `docs/13-testing-and-qa.md` section 9, step 8.
Build, at `app/(staff)/(tabs)/payments.tsx`: two segments, "Dues" and "Received". Dues rows with the test marks, "Reminded …", and the buttons Remind (EP-PAY-07) and Pay. "Remind all" in two steps: the dry-run sheet with the count, the time and the reasons for those left out (EP-PAY-08 with `dry_run: true`), then the send. Who is left out and how long it takes come from the answer.
Files: change `apps/mobile/app/(staff)/(tabs)/payments.tsx`.
Imitate: `apps/mobile/app/(staff)/(tabs)/students.tsx`.
Left out: nothing of this screen.
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 8 ("already today" the second time; count and time shown before a bulk send).
Commit: `P7-T09: Android dues and reminders`
<!-- END STEP F16-S07 -->

<!-- STEP F16-S08 -->
#### F16-S08 · Check stage F16 with the owner
Recipe: R-ANDROID-CHECK · Role: `orchestrator` · Task: P7-T05, P7-T06, P7-T07, P7-T08, P7-T09
Read only: as recipe R-ANDROID-CHECK says, for stage F16.
Checkers to write a section for: `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer`.
Extra searches: `git grep -nE "_paise|formatINR|₹" -- "apps/mobile/app/(instructor)" apps/mobile/src/screens/ClassTapScreen.tsx` · must find nothing · `git grep -n "SecureStore" -- apps/mobile` · the token is read and written in `src/session.ts` only.
For the owner, on the phone: device script steps 3 to 10, on a small and a large phone, at font size 100% and 130%; the +1 button at least 64 high and reachable with one thumb; the form's Save stays above the keyboard; as the instructor no amount anywhere.
Marks: `P7-T05` to `P7-T09` → `[m]`, only for what the owner has confirmed seeing.
Done when: `docs/reports/frontend-F16.md` exists with the list for the owner.
Commit: `P7-T05 to P7-T09: stage F16 report`
<!-- END STEP F16-S08 -->

### Stage F17 · Android: money, staff, groups, Road Safety Class, WhatsApp, owner overview

Tasks: P7-T10, P7-T11, P7-T12, P7-T13. After this stage all 18 Android screens exist.

<!-- STEP F17-S01 -->
#### F17-S01 · MOB-MONEY
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T10 (part 1 of 2)
Read only: `docs/10-mobile-app.md` `### MOB-MONEY` · `docs/05-api-reference.md` rows `EP-TXN-01`, `EP-TXN-04`, `EP-FILE-02` · `docs/04-business-rules.md` `## 6. Money`.
Build, at `app/(staff)/(tabs)/money.tsx`: the month stepper, the totals Expenses and Other income, the chips All, Expenses, Income, Petrol, the list, and the round "+" button (opens `money/new`). A row opens a sheet with every field, the bill picture and "Cancel entry" with a reason (EP-TXN-04).
Files: change `apps/mobile/app/(staff)/(tabs)/money.tsx`.
Imitate: `apps/mobile/app/(staff)/(tabs)/payments.tsx`.
Left out: editing an entry and expense categories: web only · the form (step F17-S02).
Done when: typecheck and the `expo export` pass. Under "Not seen": the list and the sheet on a phone; whether the bill picture loads with the sign-in header (`docs/10` section 14, point 7).
Commit: `P7-T10: Android money list`
<!-- END STEP F17-S01 -->

<!-- STEP F17-S02 -->
#### F17-S02 · MOB-TXN-FORM
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T10 (part 2 of 2)
Read only: `docs/10-mobile-app.md` `### MOB-TXN-FORM`, `## 7. Camera and photos` · `docs/05-api-reference.md` rows `EP-TXN-02`, `EP-TXN-05`, `EP-TXN-08`, `EP-FILE-01` · `docs/13-testing-and-qa.md` section 9, step 11.
Build, at `app/(staff)/money/new.tsx`: type, category chips (Salary is not offered), amount, date, method, note, the bill photo with "Take photo" and "Choose photo". Petrol adds the vehicle number (known vehicles as chips), litres, odometer and station.
- The camera permission is asked only when "Take photo" is first pressed. The picture is made smaller with `src/lib/image.ts` before the upload.
- A failed upload offers Retry and "Save without photo". Nothing is saved until the person chooses.
- `CONFIRM_REQUIRED` with `ODOMETER_LOWER` opens the confirm sheet. One key for each opening of the form.
Files: create `apps/mobile/app/(staff)/money/new.tsx`.
Imitate: `apps/mobile/src/screens/StudentFormScreen.tsx`.
Left out: nothing of this screen.
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 11. In mock mode the photo is shown as the mock's placeholder picture; the real upload is checked on the real API.
Commit: `P7-T10: Android expense form with photo`
<!-- END STEP F17-S02 -->

<!-- STEP F17-S03 -->
#### F17-S03 · MOB-STAFF
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T11
Read only: `docs/10-mobile-app.md` `### MOB-STAFF` · `docs/05-api-reference.md` rows `EP-STF-05`, `EP-STF-07`, `EP-STF-08` · `docs/04-business-rules.md` `## 7. Salary` · `docs/13-testing-and-qa.md` section 9, step 12.
Build, at `app/(staff)/staff/index.tsx` and `app/(staff)/staff/[id].tsx`: the month stepper, the totals, the rows; the detail with the months of the year; "Pay" with kind, month, amount, method, date and note. The two soft rules `SALARY_EXCEEDS_PAYABLE` and `STAFF_INACTIVE` open the confirm sheet. With no staff: "Add staff on the web app".
Files: create the two route files.
Imitate: `apps/mobile/app/(staff)/(tabs)/money.tsx`.
Left out: adding or editing staff, changing a month's payable: web only.
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 12 (an advance changes Pending).
Commit: `P7-T11: Android staff and salary`
<!-- END STEP F17-S03 -->

<!-- STEP F17-S04 -->
#### F17-S04 · MOB-GROUPS
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T12 (part 1 of 2)
Read only: `docs/10-mobile-app.md` `### MOB-GROUPS` · `docs/05-api-reference.md` rows `EP-GRP-01`, `EP-GRP-02`, `EP-GRP-03`, `EP-GRP-07`, `EP-GRP-08` · `docs/04-business-rules.md` `## 4. Groups` · `docs/13-testing-and-qa.md` section 9, step 13.
Build, at `app/(staff)/groups/index.tsx` and `app/(staff)/groups/[id].tsx`: the note for students who passed and have no group; the groups by period with the status chip and the counts; the detail with the members and their invite state. "New batch period", "Send invites" (the dry-run sheet, then the send), "Share link", "Try again". A group that is being created is read again every 15 seconds while the screen is open.
Files: create the two route files.
Imitate: `apps/mobile/app/(staff)/staff/index.tsx`.
Left out: creating a group on WhatsApp for the first time, pasting a link, renaming, dates, archiving, adding, moving or removing members, resending to one member: web only.
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 13.
Commit: `P7-T12: Android groups`
<!-- END STEP F17-S04 -->

<!-- STEP F17-S05 -->
#### F17-S05 · MOB-SAFETY
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T12 (part 2 of 2)
Read only: `docs/10-mobile-app.md` `### MOB-SAFETY` · `docs/05-api-reference.md` rows `EP-SAF-01`, `EP-SAF-03`, `EP-SAF-08` · `docs/04-business-rules.md` `## 5. Road Safety Class` · `docs/13-testing-and-qa.md` section 9, step 14.
Build, at `app/(staff)/safety/index.tsx` and `app/(staff)/safety/[id].tsx`: the list, upcoming first. The detail: invitee rows with Present and Absent (each at least 44 × 44), "Mark all present", and "Save attendance" fixed at the bottom, sending only the changed rows. Leaving with unsaved marks asks. Before the class date the buttons are disabled with the screen's line. A cancelled class is read only. Never call the class an exam.
Files: create the two route files.
Imitate: `apps/mobile/app/(staff)/groups/index.tsx`.
Left out: creating, editing, cancelling or copying a class, and its invitees: web only.
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 14.
Commit: `P7-T12: Android Road Safety Class attendance`
<!-- END STEP F17-S05 -->

<!-- STEP F17-S06 -->
#### F17-S06 · MOB-WA-STATUS
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T13 (part 1 of 2)
Read only: `docs/10-mobile-app.md` `### MOB-WA-STATUS` · `docs/05-api-reference.md` rows `EP-WA-01`, `EP-WA-06` to `EP-WA-09` · `docs/06-whatsapp-automation.md` rules `BR-WA-18` and `BR-WA-38` (search for each) · `docs/13-testing-and-qa.md` section 9, step 15.
Build, at `app/(staff)/whatsapp.tsx`: the status card, the queue counts, the segments Waiting, Failed, Expired, Sent, the rows. A row opens a sheet with the full Malayalam text and the actions "Open in WhatsApp", "Mark as sent", "Try again", "Cancel", each offered only when the screen's table says so. The Malayalam text comes from the answer and is never typed in the code.
Files: create `apps/mobile/app/(staff)/whatsapp.tsx`.
Imitate: `apps/mobile/app/(staff)/(tabs)/payments.tsx`.
Left out: announcements, resending templates, templates, linking a number, limits: web only.
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 15; and whether Malayalam text renders with the phone's font (`docs/10` section 14, point 3).
Commit: `P7-T13: Android WhatsApp status`
<!-- END STEP F17-S06 -->

<!-- STEP F17-S07 -->
#### F17-S07 · MOB-ADMIN-OVERVIEW
Recipe: R-ANDROID-SCREEN · Role: `mobile-builder` · Task: P7-T13 (part 2 of 2)
Read only: `docs/10-mobile-app.md` `### MOB-ADMIN-OVERVIEW` · `docs/05-api-reference.md` row `EP-ADM-07` · `docs/13-testing-and-qa.md` section 9, step 16.
Build, at `app/(admin)/overview.tsx`, for the owner: the month stepper, the combined card, one card for each branch, a WhatsApp card for each number, "Cancelled payments this month". Tapping a branch card sets the branch and opens the staff tabs. The combined figures are the answer's: never add the branches together in the app. This request names no branch.
Files: change `apps/mobile/app/(admin)/overview.tsx`.
Imitate: `apps/mobile/app/(staff)/(tabs)/index.tsx`.
Left out: users, branches, settings, the activity log: web only.
Done when: typecheck and the `expo export` pass. Under "Not seen": device script step 16 (the totals match the web overview; switching branch works).
Commit: `P7-T13: Android owner overview`
<!-- END STEP F17-S07 -->

<!-- STEP F17-S08 -->
#### F17-S08 · Check stage F17 with the owner
Recipe: R-ANDROID-CHECK · Role: `orchestrator` · Task: P7-T10, P7-T11, P7-T12, P7-T13
Read only: as recipe R-ANDROID-CHECK says, for stage F17.
Checkers to write a section for: `responsive-checker`, `code-reviewer`.
Extra check: count the screens. Each of the 18 headings `### MOB-…` of `docs/10` section 6 has its route file at the path of `docs/10` section 3. List any that is missing.
For the owner, on the phone: device script steps 11 to 16, on a small and a large phone, at font size 100% and 130%; Present and Absent at least 44 × 44; "Save attendance" stays visible; the petrol fields fit; no amount is cut.
Marks: `P7-T10` to `P7-T13` → `[m]`, only for what the owner has confirmed seeing.
Done when: `docs/reports/frontend-F17.md` exists with the list for the owner.
Commit: `P7-T10 to P7-T13: stage F17 report`
<!-- END STEP F17-S08 -->

### Stage F18 · The whole Android app: checks and fixes

Task: P7-T15. No APK is built in this track; P7-T14 waits for the backend track.

<!-- STEP F18-S01 -->
#### F18-S01 · The device script, as a sheet for the owner
Recipe: R-REVIEW · Role: `qa-tester` · Task: P7-T15
Read only: `docs/13-testing-and-qa.md` `## 9. Android device script`, all 18 steps · `docs/10-mobile-app.md` `## 12. Testing`.
Do: write `docs/reports/frontend-F18-qa-tester.md` as a sheet the owner fills in on the phone.
- One row for each of the 18 steps, twice: small phone (about 360 wide) and large phone. Columns: step, screen, what to do, what to expect, then empty boxes for "100% font" and "130% font", and a column "needs the real API" already filled where the step cannot be judged on the mock (comparing with staging, the real camera upload, a real share target), with the reason.
- Under the table: aeroplane mode (the banner appears, no save is possible, nothing is sent later by itself); the Android Back button on every screen (one step back, never leaving a half-filled form without a warning); rotation stays in portrait.
Do not: fill in any box yourself. Nobody has looked yet.
Done when: the sheet exists with 36 rows and the three extra checks.
Commit: `P7-T15: device script sheet for the owner`
<!-- END STEP F18-S01 -->

<!-- STEP F18-S02 -->
#### F18-S02 · Android reviews, and the fixes from the owner's sheet
Recipe: none (this card is complete) · Role: `isolation-and-money-reviewer`, `code-reviewer`, then `mobile-builder` · Task: P7-T15
Decisions: D-079 (Vitest tests for action-key.ts and online.ts), D-082 (a changed body gets a new key).
Read only: `docs/agents/isolation-and-money-reviewer.md` · `docs/agents/code-reviewer.md` · `docs/10-mobile-app.md` `## 1. Purpose and scope` (the "Web only" column), `## 9.`, `## 11.` · the owner's filled sheet `docs/reports/frontend-F18-qa-tester.md`.
Do:
1. As `isolation-and-money-reviewer`, by reading and by search: as instructor no amount on any screen but own students' balances, extra class fees and the receipt of a collection, and no money endpoint called other than EP-PAY-09 and EP-CLS-03, within BR-FEE-15 and BR-CLS-11 (D-073); a staff member's requests name no other branch; the token is kept only in secure storage and "Sign out" deletes it; every money and class request carries an idempotency key and its button is disabled until the answer. Write `docs/reports/frontend-F18-isolation-and-money-reviewer.md`.
2. As `code-reviewer`: `apps/mobile` against `docs/10`: screen texts, validation, endpoints, nothing from the "Web only" list built, nothing copied from `packages/shared`, no library outside `docs/10` section 2. Write `docs/reports/frontend-F18-code-reviewer.md`.
3. As `mobile-builder`: for every `must fix` of the two reports, and every row the owner marked as failed on the sheet, make the smallest change. List each fix in `docs/reports/frontend-F18-fixes.md` with a line starting `- [x]`. A row the owner has not filled in yet is not a finding.
4. If the owner's sheet is still empty, do points 1 and 2 only, do not tick this step, and say "Waiting for the owner's sheet".
Done when: the two reports exist; every `must fix` and every failed row has a `- [x]` line; typecheck and the `expo export` pass; the Vitest tests `apps/mobile/src/lib/action-key.test.ts` and `apps/mobile/src/lib/online.test.ts` pass (D-079).
Commit: `P7-T15: Android reviews and fixes`
<!-- END STEP F18-S02 -->

<!-- STEP F18-S03 -->
#### F18-S03 · Check stage F18 with the owner
Recipe: R-ANDROID-CHECK · Role: `orchestrator` · Task: P7-T15
Read only: as recipe R-ANDROID-CHECK says, for stage F18.
Checkers: link the reports of steps F18-S01 and F18-S02.
For the owner, on the phone: every row of the sheet that was failed and then fixed, once more.
Marks: `P7-T15` → `[m] <date> (on the mock)`, with the list of device-script steps that need the real API. Only when the owner's sheet is filled in.
Done when: `docs/reports/frontend-F18.md` exists with the coverage table (screen × phone size × font size × role) copied from the owner's sheet, and a clear line on what was seen on a real phone and what was not.
Commit: `P7-T15: stage F18 report`
<!-- END STEP F18-S03 -->

### Stage F19 · Summary and hand-over

<!-- STEP F19-S01 -->
#### F19-S01 · The summary page
Recipe: none (this card is complete) · Role: `orchestrator` · Task: none (the last stage of `docs/14` section 16)
Read only: `docs/14-build-plan.md` (every mark) · every file `docs/reports/frontend-*.md` · `docs/17-frontend-first.md` section 2.3 and `## 6.` · `docs/14-build-plan.md` section 14 (search for `## 14`), "Before Phase 1".
Do: write `docs/reports/frontend-summary.md` with these eight sections. No product code is written in this step.
1. What exists: the 19 stages with their result and date.
2. What was checked: the test counts (unit, component, mock, end-to-end on the mock), the web coverage table (34 screens × roles × widths), the Android coverage table (18 screens × sizes × fonts).
3. Marks: every task marked `[x]`; every task marked `[m]`, and beside it its acceptance line from `docs/14` that must pass on the real API.
4. Not verified: everything any report listed as not seen or not run, in one list.
5. Open findings: each `should fix` still open, with its reason.
6. What the mock does that the real API will do differently (`docs/17` section 2.3).
7. Needed from the owner before the backend track: the list of `docs/14` section 14, "Before Phase 1".
8. Next: the backend track, phase by phase, turning each `[m]` into `[x]` as `docs/17` section 6 says.
Also list, under a heading "For the architect", every point that step reports put under "Needs" for the documents: V-3, V-4, V-15, V-17, V-18, the points of `docs/10` section 14, and every question that blocked a step. Do not write them into `docs/00`, `docs/10` or `docs/16` yourself.
Do not: mark anything `[x]` that was proved only on the mock. Do not write "everything works": write what was run and what was seen.
Done when: `docs/reports/frontend-summary.md` exists with the eight sections and the list for the architect. Under "Needs": the `architect` records the settled points and closes the track in `docs/14` section 16.
Commit: `Frontend-first track: summary and hand-over`
<!-- END STEP F19-S01 -->

## B6. When something goes wrong

| Problem | What to do |
|---|---|
| `pnpm` is not recognised | Install it: `npm install -g pnpm`, then open a new terminal |
| The model uses `npm install` or `yarn` | Stop it. "This is a pnpm workspace. Rule 17." |
| A step's check fails and the model wants to change the check | No. Rule 8 and rule 18. The screen is fixed, not the check |
| The screen check says T-UI-01 | Something is wider than the window at that width. Open the picture `docs/reports/screens/<screen>-<name>-<width>.png` and look for what sticks out on the right |
| The screen check says T-UI-03 | The message lists each control that is too small, with its size. On a phone a control needs at least 44 × 44 px |
| The screen check says T-UI-16 | The message names the accessibility rule and the element. The two commonest: grey text on the grey page background (use `text-text-secondary`), and an icon button without a name |
| The first load is over 250 kB | Something large is imported at the top of a file the app frame uses. It must be loaded with `lazy` instead. If that does not help, it is a question for a stronger tool |
| The model reports that two documents disagree | Do not let it choose. Ask a stronger tool to act as `architect` and settle it with the `doc-change` skill, then run the step again |
| A step was half done when the session ended | New session, the same `/step`. Rule 2 tells the model to carry on from the changed files |
| You want to undo a whole step that was committed | `git log --oneline` shows the commits. `git revert <commit>` undoes one. Then change that step's `[x]` back to `[ ]` in `docs/reports/frontend-steps.md` |
| Expo Go cannot reach the computer | Same Wi-Fi for both. Allow Node.js through the Windows firewall when asked. Then reload in Expo Go |
| The model wants to run `eas build`, sign in to Expo, or build with Gradle | No. Rule 17, and `docs/17-frontend-first.md` section 4: this folder's path has spaces |
| Antigravity's limit is back and you want to use it again | Use it for whole stages with Part A, but only for a stage none of whose steps is ticked. For a stage already begun in steps, finish it in steps |
