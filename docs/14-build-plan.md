# 14 · Build plan

Phases 0 to 8, broken into tasks an agent can finish in one session. Owners follow the folder ownership table in `agents/README.md`. Acceptance refers to the test cases in `13`.

## 1. How to use this plan

1. The `orchestrator` reads this file and takes the **first unticked task whose "Depends on" tasks are all ticked**. A task whose dependencies are not ticked is passed over for now, not skipped for good.
2. It writes the hand-off (`agents/README.md` section 4) by copying "Read first", "Produces" and "Acceptance" from the row, and gives it to the owner named in the row. A row with two owners is handed to the first; the second is started when the first reports, with the same task ID.
3. The owner builds only in its own folders and reports in the format of `agents/README.md` section 4.
4. The `orchestrator` ticks the box only when the report shows the acceptance line met: the named cases pass with output shown, or the observable result was demonstrated. It writes the date beside the tick: `[x] 2026-12-27`.
5. After the last task of a phase it runs the phase gate (the `phase-gate` skill) with the checkers named in the gate row. The next phase starts only when no `must fix` finding is open.
6. Every task also meets the definition of done in `13` section 13.
7. A new task, or a change to a task, needs the `architect`'s approval. Tick boxes and one-line notes are the only edits the `orchestrator` makes here.
8. While the frontend-first track is open (section 16), the `orchestrator` takes the stages there in order instead of applying rule 1, and marks tasks as `17` section 5 says.

## 2. Task format

| Column | Meaning |
|---|---|
| ✓ | `[ ]` open, `[m] date` done on the mock API (`17` section 5), `[x] date` done |
| ID | `P<phase>-T<number>`. Never renumbered. Commit subjects start with it |
| Task | What is built, in one sentence |
| Owner | The agent that builds it |
| Read first | Document sections and IDs to read before starting, besides the agent's brief |
| Produces | Files or folders created or changed |
| Acceptance | Test case IDs from `13` that must pass, or a result someone can observe |
| Depends on | Tasks (or a gate) that must be ticked first |

Until `P4-T04` and `P4-T05` are done, services that will later send a message call a stub of `enqueue()` that inserts nothing and returns `off`. Cases that assert on `wa_outbox` are therefore assigned to Phase 4 or later.

## 3. Phase 0 · Repository and tooling

Goal: an empty but working workspace where lint, type checks and tests run, and the shared package holds the names everything else uses.

| ✓ | ID | Task | Owner | Read first | Produces | Acceptance | Depends on |
|---|---|---|---|---|---|---|---|
| [x] 2026-12-20 | P0-T01 | Workspace skeleton: pnpm workspace, root scripts `dev`, `test`, `lint`, `typecheck`, base TypeScript settings, ignore rules for `.env*`, `.dev.vars` and `data/`, and a local `wrangler.jsonc` with the three database bindings, two bucket bindings and the static-assets settings *(wrangler.jsonc with P0-T09)* | `devops-release` | `02` §3, §12 · `AGENTS.md` Commands · `15` §5 | `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.editorconfig`, `.gitignore`, `apps/api/wrangler.jsonc` | `pnpm install` and `pnpm typecheck` succeed on the empty workspace | — |
| [x] 2026-12-20 | P0-T02 | Lint and format, with a rule that fails on `DB_BRANCH_` or `FILES_` anywhere in `apps/api/src` except `middleware/branch.ts` and `env.ts`, and a rule that fails on `dangerouslySetInnerHTML` | `devops-release` | `02` §4.1 · `12` §5 (S1, S5) | Lint and format configuration at the root | T-ISO-06 | P0-T01 |
| [x] 2026-12-23 | P0-T03 | CI on every push (install, lint, typecheck, test) and a pre-commit check that refuses a string in the gateway-secret format | `devops-release` | `12` §9 | `.github/workflows/ci.yml`, pre-commit hook | A push runs the four steps; a commit holding a fake secret is refused; the static scan of T-SEC-04 runs as a lint step | P0-T02 |
| [x] 2026-12-20 | P0-T04 | Shared package with the error table | `contracts-builder` | `05` §1, §2 | `packages/shared/package.json`, `src/errors.ts` | A unit test proves every code in `05` §2 has an English message | P0-T01 |
| [x] 2026-12-20 | P0-T05 | Shared helpers ported from the demo: paise and `formatINR`, phone cleaning, IST dates | `contracts-builder` | `00` §5 · `04` BR-STU-03, BR-GEN-01 · `06` BR-WA-23 · `driving-school-demo/app.js`, `data.js` | `packages/shared/src/money.ts`, `phone.ts`, `dates.ts` | Unit tests cover the values of T-STU-03, T-WA-18 and T-DSH-08 | P0-T04 |
| [x] 2026-12-20 | P0-T06 | Design tokens for web and Android | `design-system-builder` | `07` §2 · `08` §2 | `packages/shared/src/tokens.ts` | A unit test checks each value against `07` §2 and `08` §2 | P0-T04 |
| [x] 2026-12-20 | P0-T07 | Permission table with all 104 endpoint IDs and their roles | `auth-security-builder` | `05` §4 to §17 · `12` §2 | `packages/shared/src/permissions.ts` | A unit test finds 104 unique IDs, each with the roles `05` gives it | P0-T04 |
| [x] 2026-12-20 | P0-T08 | Typed client, and the schemas for sign-in and central admin | `contracts-builder` | `05` §1 to §5 | `packages/shared/src/client.ts`, `types.ts`, `schemas/auth.ts`, `schemas/admin.ts` | Unit tests with a mocked `fetch`: `X-Branch`, `X-Client`, `X-Requested-With` and `Idempotency-Key` are sent; an error body becomes a typed error, including `CONFIRM_REQUIRED` with its list | P0-T04 |
| [x] 2026-12-23 | P0-T09 | API skeleton: Hono app, binding types, a clock tests can set, the `uid` helper, `EP-AUTH-06`, and Vitest in the Workers pool with local D1 (pool version confirmed here) | `api-builder` | `02` §3, §5 · `05` EP-AUTH-06 · `13` §1 | `apps/api/package.json`, `vitest.config.ts`, `src/index.ts`, `src/env.ts`, `src/lib/time.ts`, `src/lib/ids.ts` | `GET /api/health` answers `{ ok: true }` in a Workers-pool test | P0-T01 |
| [x] 2026-12-23 | P0-T10 | Web skeleton: Vite, React 19, Tailwind 4, router and providers with a placeholder page; dev proxy for `/api` | `web-builder` | `09` §1 · `02` §12 · `15` §5 | `apps/web/package.json`, `vite.config.ts`, `index.html`, `src/app/router.tsx`, `src/app/providers.tsx`, `public/brand/` (the logo files of `07` §1) | `pnpm dev` shows a page that displays the answer of `/api/health`; `pnpm --filter web build` succeeds | P0-T09 |
| [x] 2026-12-20 | P0-T11 | Default template bodies: the nine Malayalam drafts, byte for byte | `content-writer` | `06` §5, §6 | `packages/shared/src/template-defaults.ts` | A unit test compares each body with its block in `06` §6 | P0-T04 |
| [x] 2026-12-20 | P0-T12 | Mock API core: the request handler, the three data sets, the controls, the test sign-in route, and the routes for the sign-in and central admin endpoints (`EP-AUTH-01` to `06`, `EP-ADM-01` to `06`, `EP-ADM-08`) | `contracts-builder` | `17` §2 · `13` §2, §15 · `05` §1, §2, §4, §5 · `12` §3 | `packages/mock-api/` | T-MOCK-01, 02, 04 for the routes that exist | P0-T07, P0-T08 |
| [x] 2026-12-20 | P0-T13 | Mock mode in the web app: `.env.mock`, the install step before the first render, the `/dev` route group for the developer pages; root scripts `dev:mock` and `e2e:mock` | `web-builder`, `devops-release` (scripts) | `17` §3 · `09` §1, §3 | `apps/web/.env.mock`, `src/main.tsx`, `src/app/router.tsx`; root `package.json` | `pnpm dev:mock` opens the placeholder page showing the mock's answer to `/api/health`; T-MOCK-03 | P0-T10, P0-T12 |
| [x] 2026-12-23 | P0-GATE | Gate *(backend-B00-code-reviewer.md, backend-B00.md)* | `code-reviewer` | — | `docs/reports/phase-0-code-reviewer.md`, `phase-0-summary.md` | No open `must fix` | P0-T01 to P0-T13 |

## 4. Phase 1 · Foundations

Goal: people can sign in with Google, every request is tied to one branch and one role, the Super Admin can add users, and the design system exists. The `.exe` sign-in risk is settled.

| ✓ | ID | Task | Owner | Read first | Produces | Acceptance | Depends on |
|---|---|---|---|---|---|---|---|
| [ ] | P1-T01 | Accounts and cloud resources: Google OAuth client of type "Web application", the staging and production databases and buckets, their bindings, variables and secrets | `devops-release` with the owner | `15` §1, §3, §4 · `02` §9 · `12` §9 | Staging and production blocks in `apps/api/wrangler.jsonc`; resources in Cloudflare and Google Cloud | `wrangler d1 list` and `wrangler r2 bucket list` show every database and bucket named in `15` §4; `<GOOGLE_WEB_CLIENT_ID>` is set in both environments | P0-GATE |
| [x] 2026-12-23 | P1-T02 | Central database: tables, seed rows, typed schema, and the command that adds the first Super Admin | `database-builder` | `03` §2, §7 · `15` §4 | `apps/api/migrations/central/0001_init.sql`, `0002_seed.sql`, `src/db/central.schema.ts`, `scripts/` (`seed:super-admin`) | The central part of T-OPS-01; the command adds a Super Admin locally | P0-GATE |
| [x] 2026-12-23 | P1-T03 | Branch database: tables, triggers, seed rows (template bodies generated from `template-defaults.ts`), typed schema *(folds P2-T15 and P3-T18 into 0001_init–0003_seed)* | `database-builder` | `03` §3 to §7 · `06` §6 | `apps/api/migrations/branch/0001_init.sql`, `0002_triggers.sql`, `0003_seed.sql`, `src/db/branch.schema.ts` | T-OPS-01 · T-VAL-05 · T-FEE-11 · T-CLS-11 | P1-T02, P0-T11 |
| [x] 2026-12-23 | P1-T04 | Sessions and request guards: token and hash, error shape, security headers, cross-site check, session lookup with sliding expiry, `EP-AUTH-03` to `EP-AUTH-05`, and the test sign-in route that exists only when `ENV` is `local` | `auth-security-builder` | `02` §5, §6.6 · `05` §1, §2, EP-AUTH-03 to 05 · `12` §4, §10 · `13` §1 | `apps/api/src/lib/session.ts`, `middleware/error.ts`, `headers.ts`, `session.ts`, `modules/auth/` | T-AUTH-05, 07, 10, 12, 14 · T-SEC-02 · T-VAL-01 · the API part of T-OPS-07 | P1-T02, P0-T08 |
| [m] 2026-12-21 (page only) | P1-T05 | Google sign-in: `EP-AUTH-01` for web, Android and desktop, `EP-AUTH-02`, and the login page in its admin, branch and desktop variants. Check the Google lines of the Content-Security-Policy against Google's current guidance | `auth-security-builder` (API), `web-builder` (page) | `02` §6.1 to §6.4 · `05` EP-AUTH-01, EP-AUTH-02 · `12` §4, §10 · `09` SCR-LOGIN · `15` §3 | `apps/api/src/lib/google.ts`, `modules/auth/`; `apps/web/src/features/auth/pages/login.page.tsx` | T-AUTH-01 to 04, 08, 09 · T-E2E-01 · a real Google sign-in works on a local run | P1-T01, P1-T04, P1-T09, P1-T11 |
| [x] 2026-12-23 | P1-T06 | Role guard: reads `permissions.ts` by endpoint ID; a route cannot be registered without an ID | `auth-security-builder` | `02` §5 · `05` §1 · `12` §2 | `apps/api/src/middleware/role.ts` | T-ROLE-01, 02 on the routes that exist | P1-T04, P0-T07 |
| [x] 2026-12-23 | P1-T07 | Branch resolver: the `X-Branch` rules, `c.var.db` and `c.var.files`, the audit row for a forbidden attempt | `auth-security-builder` | `02` §4 · `12` §1, §5 (S1) | `apps/api/src/middleware/branch.ts` | T-ISO-01 to 03 on the routes that exist · T-ISO-06 | P1-T03, P1-T06 |
| [x] 2026-12-23 | P1-T08 | Idempotency: the header, the `idempotency_keys` row written inside the caller's batch, replay and conflict answers | `auth-security-builder` | `05` §1 · `04` BR-GEN-07 · `03` §3.1 | `apps/api/src/middleware/idempotency.ts` | On a test route: a repeat returns the first answer with `Idempotent-Replay: true`; no header gives `400 VALIDATION`; two at once produce one result | P1-T07 |
| [x] 2026-12-20 | P1-T09 | Design system, part 1: CMP-Button in every variant, size and state, CMP-IconButton, the form fields (Input, Select, DateField, MoneyField, PhoneField, Textarea, Checkbox, Switch, SegmentedControl), Badge, LPlate, Card, StatCard, Avatar, Skeleton, EmptyState, and the component gallery page | `design-system-builder` | `07` §1, §2, §5, §6, §8 to §11 · `17` §3 | `apps/web/src/components/ui/` | Component tests for each Button variant, size and state and for field errors; T-UI-03, 09, 10, 11, 16 hold for every component | P1-T20, P1-T11 |
| [x] 2026-12-20 | P1-T10 | Design system, part 2: Dialog (bottom sheet on phones), ConfirmDialog (also the soft-rule dialog), Drawer, Toast, Tabs, DataTable with cards on phones, FilterBar, LoadMore, Stepper, Dropzone, Timeline, ProgressBar, ProgressRing, Gauge, LaneDivider, WaPreview, QrCode, and `print.css` | `design-system-builder` | `07` §3, §4, §5, §7 | `apps/web/src/components/ui/`, `src/styles/print.css` | Component tests: a table is cards below 768 px; a dialog is a sheet below 768 px, keeps focus inside and returns it (T-UI-05, 06, 09) | P1-T09 |
| [x] 2026-12-20 | P1-T11 | Motion primitives: `MotionProvider` with the "reduce animations" setting, the general patterns, M-login-intro, M-lane-bg, the React Bits components CountUp, SpotlightCard and ShinyText, and the motion gallery page | `motion-builder` | `08` §1 to §4.1, §4.5, §4.6, §5, §6, §7 · `17` §3 | `apps/web/src/components/motion/` | T-UI-12 for every primitive; the checks of `08` §9 that apply | P1-T20 |
| [ ] | P1-T12 | Desktop sign-in hand-off proved in a minimal `.exe` (settles V-6) | `desktop-packager` | `11` §5, §13 · `02` §6.4 | `apps/desktop/` (minimal shell) | On a Windows test PC the `.exe` opens the system browser, the Google sign-in completes against staging and the window ends signed in. The result for V-6 is reported to `architect` | P1-T05, P1-T15 |
| [x] 2026-12-23 | P1-T13 | Central admin endpoints `EP-ADM-01` to `EP-ADM-06` and `EP-ADM-08`, with the audit helpers for the central and branch logs | `api-builder` | `05` §5 · `12` §6 · `03` §2, §3.10 | `apps/api/src/modules/admin/`, `src/lib/audit.ts` | T-AUTH-06, 11, 13 · T-ISO-10 · T-ROLE-09 | P1-T06, P1-T03 |
| [x] 2026-12-23 | P1-T14 | Matrix suites and the test seed | `qa-tester` | `13` §2, §3 | `apps/api/test/seed.ts`, `test/matrix/isolation.test.ts`, `test/matrix/roles.test.ts` | T-ISO-01 to 03 and T-ROLE-01, 02 run over every registered route; a route added without a permission row fails the suite | P1-T03, P1-T07, P1-T13 |
| [ ] | P1-T15 | Staging deploy: script, migrations on the three staging databases, first Super Admin | `devops-release` | `15` §4, §6 · `02` §9, §12 | `ops/` deploy script | T-OPS-06 on staging; the owner signs in with Google at the staging `/admin/login` | P1-T05 |
| [m] 2026-12-21 | P1-T16 | App shell: route guards, sidebar, top bar, bottom navigation, branch switcher, profile menu, offline banner, error handling, SCR-NOT-FOUND, SCR-ERROR | `web-builder` | `09` §2, §3, §4, SCR-SHELL, SCR-NOT-FOUND, SCR-ERROR · `07` §3 | `apps/web/src/app/guards.tsx`, `src/components/shell/`, `src/lib/api.ts` | T-E2E-12 · T-UI-02 · each role sees only its own navigation items · the `SERVICE_LIMIT` page of T-OPS-07 | P1-T05, P1-T10 |
| [m] 2026-12-21 | P1-T17 | Super Admin screens: SCR-ADMIN-BRANCHES, SCR-ADMIN-USERS, SCR-ADMIN-AUDIT | `web-builder` | `09` those three screens | `apps/web/src/features/admin/` | The user part of T-E2E-10 | P1-T13, P1-T16 |
| [x] 2026-12-21 | P1-T18 | Wording review, pass 1: error messages, sign-in and shell text | `content-writer` | `07` §12 · `05` §2 · `09` SCR-LOGIN, SCR-SHELL | `docs/reports/phase-1-content-writer.md` | Every finding is closed by the owner of the file it concerns | P1-T16 |
| [m] 2026-12-21 | P1-T19 | Developer pages: the mock controls page `/dev/mock`, the "Mock data" badge in the top bar and on the login card, the "Developer pages" item in the profile menu | `web-builder` | `17` §2.4, §3 | `apps/web/src/dev/mock-controls.page.tsx`, `src/components/shell/` | Each control changes what the next request does, seen in the shell and on the login page; none of it is in a production build (T-MOCK-03) | P1-T16, P0-T13 |
| [x] 2026-12-20 | P1-T20 | Design-system set-up: shadcn with `components.json` (including the React Bits registry of `08` §6.2), `tokens.css`, `globals.css`, the three font families | `design-system-builder` | `07` §2 · `08` §2, §6.2 · `00` §7 (V-10) | `apps/web/components.json`, `src/styles/tokens.css`, `globals.css` | A page styled only with token utilities builds and shows the three fonts; no colour utility outside the tokens exists | P0-T06, P0-T10 |
| [ ] | P1-GATE | Gate | `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer`, `responsive-checker` | `12` §12 | `docs/reports/phase-1-*.md` | No open `must fix` | P1-T01 to P1-T20 |

## 5. Phase 2 · Students

Goal: staff can add, find, edit, archive and bulk-import students and change branch settings.

| ✓ | ID | Task | Owner | Read first | Produces | Acceptance | Depends on |
|---|---|---|---|---|---|---|---|
| [x] 2026-12-21 | P2-T01 | Schemas and client functions: students, import rows, settings, staff records, files, search | `contracts-builder` | `05` §3, §7, §8, §14, §17 | `packages/shared/src/schemas/students.ts`, `settings.ts`, `staff.ts`, `files.ts` | Schemas are strict (the rule of T-VAL-01); types compile in `apps/api` and `apps/web` | P1-GATE |
| [ ] | P2-T02 | Settings endpoints `EP-SET-01`, `EP-SET-02` with the per-key roles | `api-builder` | `03` §3.1 · `05` §7 | `apps/api/src/modules/settings/` | T-DSH-10 · T-ROLE-07, 10 | P2-T01 |
| [ ] | P2-T03 | Staff records `EP-STF-01` to `EP-STF-04` (salary comes in `P6-T03`) | `api-builder` | `05` §14 · `03` §3.2 · `04` BR-STU-03 | `apps/api/src/modules/staff/` | T-SAL-08 | P2-T01 |
| [ ] | P2-T04 | Students: create, read, update (`EP-STU-02` to `EP-STU-04`), with the counter pattern and the initial payment | `api-builder` | `04` §0, §1 (BR-STU-01 to 09, 14) · `05` EP-STU-02 to 04 · `03` §3.3, §3.4, §5 | `apps/api/src/modules/students/` | T-STU-01 to 09 · T-VAL-02, 03 | P2-T01, P1-T08 |
| [ ] | P2-T05 | Students: list with filters, search, archive, restore, history, stages and test date (`EP-STU-01`, `05`, `06`, `08`, `14`, `EP-DASH-04`) and the instructor's shape | `api-builder` | `04` BR-STU-10, 12, 13 · `05` §7, §8 · `12` §3 | `apps/api/src/modules/students/` | T-STU-10, 13, 14, 15, 17, 20 · the history part of T-STU-19 · T-ROLE-03, 04, 11 · T-ISO-04 | P2-T04, P2-T03 |
| [x] 2026-12-21 | P2-T06 | Import file reading in the browser, `.csv` and `.xlsx` (settles V-4): the CSV parser and header mapping with the synonym order, and the reader that turns a chosen file into rows | `contracts-builder` (`csv.ts`), `web-builder` (file reading) | `04` BR-IMP-01, 02 · `driving-school-demo/app.js` (`parseCSVText`, `autoMapHeaders`) · `00` §7 (V-4) | `packages/shared/src/csv.ts`; `apps/web/src/features/students/` (file reader) | T-IMP-01; an `.xlsx` saved from Excel is read in the built app, or the V-4 fallback is reported to `architect` | P2-T01 |
| [ ] | P2-T07 | Import validate and commit endpoints with chunking (settles V-2): `EP-STU-09`, `EP-STU-10`, opening mode, the repeat-safe chunk | `api-builder` | `04` §8 · `05` EP-STU-09, EP-STU-10 · `03` §3.3 (`bulk_imports`) · `00` §7 (V-2) | `apps/api/src/modules/students/` (import) | T-IMP-02 to 06, 08, 09 · T-VAL-04; the chunk size D1 accepts is reported to `architect` | P2-T04 |
| [ ] | P2-T08 | Files: `EP-FILE-01`, `EP-FILE-02` (student documents removed, D-101) | `api-builder` | `05` §17 · `12` §8 | `apps/api/src/modules/files/`, `src/lib/r2.ts` | T-FILE-01, 02 · T-ISO-05 | P2-T04 |
| [m] 2026-12-21 | P2-T09 | Students list and the search box in the top bar: SCR-STUDENTS, command menu | `web-builder` | `09` SCR-STUDENTS, §4 · `07` §7 | `apps/web/src/features/students/`, `src/components/shell/` | Component tests for filters and the three list states; T-UI-01 to 07 for this screen at 360 and 1280 px; T-SEC-01 | P2-T05 |
| [m] 2026-12-21 | P2-T10 | Student form: SCR-STUDENT-FORM with the category choice, the duplicate-phone confirmation and the initial payment | `web-builder` | `09` SCR-STUDENT-FORM · `04` BR-STU-02 to 06 | `apps/web/src/features/students/` | T-E2E-02 without its Messages-tab check; a component test of the confirm flow | P2-T04, P2-T03 |
| [m] 2026-12-21 | P2-T11 | Student profile: SCR-STUDENT-PROFILE with Overview and History, the stage and test-date actions, archive and restore | `web-builder` | `09` SCR-STUDENT-PROFILE | `apps/web/src/features/students/` | The profile opens with each tab on the mock (the Documents tab was removed by D-101) | P2-T05, P2-T08 |
| [m] 2026-12-21 | P2-T12 | Bulk import screen: SCR-BULK-IMPORT with mapping, preview, chunked commit, opening mode and the welcome tick (the time-estimate line under the tick is wired in P4-T17, when `EP-WA-12` exists) | `web-builder` | `09` SCR-BULK-IMPORT · `04` §8 | `apps/web/src/features/students/` | T-E2E-06 | P2-T06, P2-T07 |
| [m] 2026-12-21 | P2-T13 | Settings screen: SCR-SETTINGS | `web-builder` | `09` SCR-SETTINGS | `apps/web/src/features/settings/` | The staff part of T-E2E-14 | P2-T02 |
| [ ] | P2-T14 | Phase 2 suites: every case named in this phase written under its ID, and the end-to-end flows | `qa-tester` | `13` §4, §5.1, §5.7, §6.4, §10 | `apps/api/test/students/`, `e2e/students.spec.ts` | All Phase 2 cases pass; the matrix suites pass with the new routes | P2-T02 to P2-T13 |
| [ ] | P2-T15 | D-090 to D-097 database: the three student types, `licence_no`, `licence_issued_on`, `discount_paise` and `discount_reason`, the five instructor permission switches on `staff`, `wa_added_at` on `group_members`, the class trigger for the two types with classes, the licence number index; seed rows A13 to A16 and the permission seed *(columns/tables/triggers/indexes folded into `0001_init.sql` at `P1-T03`; confirm in B03)* | `database-builder` | `03` §3.2, §3.3, §3.6 · `13` §2 | `apps/api/migrations/`, `apps/api/src/db/` | The migration applies to an empty and to a seeded database; the checks refuse a discount without a reason and classes on a Licence Only row | P2-T04 |
| [ ] | P2-T16 | Student types, standard fee, discount and past students: `EP-STU-01`, `EP-STU-02`, `EP-STU-04` changed, `EP-STU-16`, `EP-STU-17` new (BR-STU-02, 05, 09, 15, 16; BR-FEE-18) | `api-builder` | `04` BR-STU-15, 16, BR-FEE-18 · `05` §8 · `03` §3.3 | `apps/api/src/modules/students/` | T-STU-21 to T-STU-28 · T-DSH-13 | P2-T15, P2-T05 |
| [m] | P2-T17 | D-090 to D-097 contracts and mock: the shared rule file `student-rules.ts`, `vcard.ts`, the discount helper, schemas and client functions for the changed and new endpoints (EP-STU-16 to 19, EP-GRP-09, EP-WA-13, EP-WA-14), the permission rows, mock routes and the seed rows of `13` §2 | `contracts-builder` | `04` §1, §4 · `05` §3, §8, §11, §14, §16 · `13` §2 | `packages/shared/src/`, `packages/mock-api/src/` | T-MOCK-01 and T-MOCK-02 for the new routes; the rule file has a test; schemas strict | P2-T01, P3-T17 |
| [m] | P2-T18 | Web screens for the types, the standard fee, the discount, the licence fields and Past students: SCR-STUDENT-FORM, SCR-STUDENTS, SCR-STUDENT-PROFILE, SCR-PAST-STUDENTS, SCR-SETTINGS (third fee), SCR-BULK-IMPORT, SCR-DUES, SCR-DASH, labels | `web-builder` | `09` those screens · `04` BR-STU-15, 16, BR-FEE-18 | `apps/web/src/features/`, `app/router.tsx`, `components/shell/` | T-E2E-16 | P2-T17 |
| [ ] | P2-T19 | D-105 to D-107 contracts and mock (stage F22): `dob` required in the two schemas that add a student; `learners_test_date` in `Student`, `StudentRow` and `StudentLite`; the skip reason `no_app_no` and the error `APP_NO_REQUIRED`; `EP-STU-21` with its client function and permission row; `tests: { learners, driving }` in `EP-DASH-01`; the setting `test_reminder`; the two template kinds with their variables and default texts; the day helper in `student-rules.ts`; the mock routes and the seed of `13` §2 | `contracts-builder`, `content-writer` (the two default texts), `auth-security-builder` (the permission row) | `04` BR-STU-20, 21, BR-DSH-08 · `05` §2, §3, §7, §8 · `06` §5, §6 · `13` §2 · `17` §2.3, §2.5 | `packages/shared/src/`, `packages/mock-api/src/` | T-MOCK-01 and T-MOCK-02 for `EP-STU-21`; the helper part of T-DSH-16; the template test of `P0-T11` passes with twelve kinds; schemas strict | P2-T17 |
| [ ] | P2-T20 | Web screens for D-105 to D-107 (stage F22): the date of birth on SCR-STUDENT-FORM and on the instructor's "Add student"; "Set learner's test date" on SCR-STUDENTS and SCR-STUDENT-PROFILE, the skipped line and the `APP_NO_REQUIRED` texts; the two test lists on SCR-DASH and SCR-DASH-INSTRUCTOR; the two new kinds on SCR-WA-TEMPLATES; the "Test reminders" card on SCR-WA-SETTINGS (the Android screens are `P7-T18`) | `web-builder` | `09` those screens and SCR-MY-STUDENTS · `04` BR-STU-20, 21, BR-DSH-08 | `apps/web/src/features/students/`, `features/classes/`, `features/dashboard/`, `features/whatsapp/` | T-E2E-20, 21 · the screen part of T-DSH-16 | P2-T19 |
| [ ] | P2-T21 | D-105 to D-107 database: `students.learners_test_date` with its index, the two new kinds in the check of `wa_templates` with their seeded bodies, the setting `test_reminder`; the seed of `13` §2 (dates of birth, application numbers, A08 with no date of birth, A11 with no application number, the learner's test dates of A07 and A12) | `database-builder` | `03` §3.1, §3.3, §3.9, §4, §7 · `13` §2 | `apps/api/migrations/`, `apps/api/src/db/` | T-OPS-01 with 9 settings keys and 12 templates; the migrations apply to an empty and to a seeded database | P2-T15 |
| [ ] | P2-GATE | Gate | `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer`, `responsive-checker` | `12` §12 | `docs/reports/phase-2-*.md` | No open `must fix` | P2-T01 to P2-T21 |

## 6. Phase 3 · Classes and fees

Goal: instructors count classes; staff take payments, cancel, refund and print receipts; the dashboard shows fee income.

| ✓ | ID | Task | Owner | Read first | Produces | Acceptance | Depends on |
|---|---|---|---|---|---|---|---|
| [x] | P3-T01 | Schemas and client functions: classes, payments, refunds, dues, dashboard | `contracts-builder` | `05` §3, §7, §9, §10 | `packages/shared/src/schemas/classes.ts`, `payments.ts`, `dashboard.ts` | Schemas are strict; types compile | P2-GATE | 2026-12-21 |
| [ ] | P3-T02 | Class log: `EP-CLS-01`, `EP-CLS-02`, and the total-classes change through `EP-STU-04` | `api-builder` | `04` §2 · `05` §9 · `03` §3.5 | `apps/api/src/modules/classes/` | T-CLS-01 to 10, 12, 13 · T-ROLE-05, 06 | P3-T01 |
| [ ] | P3-T03 | Instructor dashboard `EP-DASH-02` | `api-builder` | `04` BR-DSH-04 · `05` §7 | `apps/api/src/modules/dashboard/` | T-DSH-04 | P3-T02 |
| [ ] | P3-T04 | Payment list, receipt data and dues: `EP-PAY-01`, `EP-PAY-04`, `EP-PAY-06` | `api-builder` | `04` BR-FEE-08, 14 · `05` §10 | `apps/api/src/modules/payments/` | T-FEE-14, 19, 20 · T-VAL-06 | P3-T01 |
| [ ] | P3-T05 | Record a payment: `EP-PAY-02` | `api-builder` | `04` BR-FEE-01 to 05 · `05` EP-PAY-02 · `03` §3.4, §5 | `apps/api/src/modules/payments/{routes,service,queries}.ts` | T-FEE-01 to 06 · T-FEE-18, 21 | P3-T01 |
| [ ] | P3-T06 | Cancel and refund: `EP-PAY-05`, `EP-PAY-03` | `api-builder` | `04` BR-FEE-06, 07, 09 · `05` §10 · `03` §3.4 | `apps/api/src/modules/payments/` | T-FEE-07, 08, 10, 12, 13 | P3-T05 |
| [ ] | P3-T07 | Dashboard, first version: `EP-DASH-01` with fee income, student counts, outstanding and recent activity (the two test lists, which replaced "tests soon", are `P6-T16`; D-107) | `api-builder` | `04` BR-DSH-01 to 03, BR-FEE-09 · `05` §7 · `12` §6.3 | `apps/api/src/modules/dashboard/` | T-DSH-02 without its test lists, T-DSH-03; the fee figures of T-DSH-01 | P3-T05 |
| [x] 2026-12-20 | P3-T08 | Signature moments: M-class-tick (with the React Bits Counter), M-payment-saved, M-course-complete | `motion-builder` | `08` §3, §4.2 to §4.4, §5 | `apps/web/src/components/motion/` | T-UI-12 for each moment; the checks of `08` §9 | P1-T11 |
| [m] | P3-T09 | Instructor screens: SCR-DASH-INSTRUCTOR, SCR-MY-STUDENTS with +1 and −1 | `web-builder` | `09` those two screens · `04` §2 | `apps/web/src/features/classes/`, `features/dashboard/` | T-E2E-05 · T-OPS-13 | P3-T02, P3-T03, P3-T08 | 2026-12-21 |
| [m] | P3-T10 | Profile Classes tab: history, correction, extra classes | `web-builder` | `09` SCR-STUDENT-PROFILE (Classes tab) | `apps/web/src/features/classes/` | Component tests for the reason rules and the disabled states at 0 and at the total | P3-T02 | 2026-12-21 |
| [m] | P3-T11 | Payment form: SCR-PAYMENT-FORM for payment, refund and cancel with a reason | `web-builder` | `09` SCR-PAYMENT-FORM · `04` §3 | `apps/web/src/features/payments/` | The payment part of T-E2E-03 · T-E2E-04 | P3-T05, P3-T06, P3-T08 | 2026-12-21 |
| [m] | P3-T12 | Payments list and the profile Payments tab: SCR-PAYMENTS | `web-builder` | `09` SCR-PAYMENTS | `apps/web/src/features/payments/` | Component tests for filters, totals and the cancelled row (amount struck through) | P3-T04 | 2026-12-21 |
| [m] | P3-T13 | Receipt page: SCR-RECEIPT, printable | `web-builder` | `09` SCR-RECEIPT · `07` (print rules) | `apps/web/src/features/payments/` | The receipt part of T-E2E-03; the print view of a cancelled receipt shows CANCELLED | P3-T04 | 2026-12-21 |
| [m] | P3-T14 | Dues list: SCR-DUES without the remind actions (added in `P5-T13`) | `web-builder` | `09` SCR-DUES | `apps/web/src/features/payments/` | The order and flags of T-FEE-14 appear on the screen | P3-T04 | 2026-12-21 |
| [m] | P3-T15 | Dashboard screen, first version: SCR-DASH with fee and student cards, tests soon (replaced by the two test lists in `P2-T20`, D-107), recent activity | `web-builder` | `09` SCR-DASH | `apps/web/src/features/dashboard/` | Figures equal `EP-DASH-01`; numbers count up once per load and not on refetch | P3-T07 | 2026-12-21 |
| [ ] | P3-T16 | Phase 3 suites | `qa-tester` | `13` §5.2, §5.3, §10 | `apps/api/test/classes/`, `test/payments/`, `e2e/fees.spec.ts`, `e2e/classes.spec.ts` | All Phase 3 cases pass; T-E2E-03 to 05 and T-E2E-15 at three widths | P3-T02 to P3-T15, P3-T17 to P3-T22 |
| [x] | P3-T17 | D-073 contracts and mock: schemas and client functions for EP-PAY-09 to 12, EP-CLS-03 and EP-SET-03; the `StudentLite` and `Payment` additions; `licence_classes[].extra_class_fee_paise` and `payment_qr`; the `extra_classes` template kind and text; the permission rows; mock routes and demo rows | `contracts-builder` | `05` §3, §7, §9, §10, §17 · `03` §3.1 · `06` §5, §6 · `17` §2 | `packages/shared/src/`, `packages/mock-api/src/` | T-MOCK-01 and T-MOCK-02 for the six new routes; schemas strict | P3-T01 | 2026-12-21 |
| [ ] | P3-T18 | Migration for D-073: `payments.collected_by_staff_id` with its check and guard, `cash_handovers` and `cash_handover_items` with their triggers, the `extra_classes` template kind, the new setting defaults *(columns/tables/triggers/defaults folded into `0001_init.sql`–`0003_seed.sql` at `P1-T03`; confirm in B04)* | `database-builder` | `03` §3.1, §3.4, §3.9, §4 | `apps/api/migrations/`, `apps/api/src/db/` | T-FEE-26 · T-OPS-01 | P3-T05 |
| [ ] | P3-T19 | Fees taken by instructors and cash hand-overs: EP-PAY-09 to EP-PAY-12, and the `collected_by_staff_id` filter of EP-PAY-01 | `api-builder` | `04` BR-FEE-15, 17 · `05` §10 · `12` §2, S17 | `apps/api/src/modules/payments/` | T-FEE-22 to 24 · T-ROLE-13 | P3-T18 |
| [ ] | P3-T20 | Extra classes and the branch QR: EP-CLS-03, EP-SET-03, `StudentLite` with `balance_paise` and `extra_class_fee_paise`, `payment_qr` in EP-SET-01 and EP-FILE-01 | `api-builder`, `auth-security-builder` (permission rows) | `04` BR-CLS-11, BR-FEE-16, BR-STU-13 · `05` §7, §9, §17 | `apps/api/src/modules/classes/`, `settings/`, `students/`, `files/` | T-CLS-14, 15 · T-FEE-25, 27 · T-ROLE-04, 10, 13 | P3-T18 |
| [m] | P3-T21 | Instructor screens for D-073: "Collect" and "Add extra class" on SCR-MY-STUDENTS and SCR-DASH-INSTRUCTOR | `web-builder` | `09` SCR-MY-STUDENTS, SCR-DASH-INSTRUCTOR · `04` BR-FEE-15, BR-CLS-11 | `apps/web/src/features/classes/`, `features/dashboard/` | The instructor half of T-E2E-15 · T-E2E-05 | P3-T17, P3-T19, P3-T20 | 2026-12-21 |
| [m] | P3-T22 | Office screens for D-073: "Add extra classes" on the profile; "Cash with instructors" and "Collected by" on SCR-PAYMENTS; "Cash handed in" on SCR-STAFF-DETAIL; the QR on SCR-PAYMENT-FORM; the extra class fee and the UPI QR card on SCR-SETTINGS | `web-builder` | `09` those screens · `04` BR-CLS-11, BR-FEE-16, 17 | `apps/web/src/features/` (classes, payments, staff, settings) | The office half of T-E2E-15 | P3-T17, P3-T19, P3-T20 | 2026-12-21 |
| [ ] | P3-T23 | Instructor permissions, stage and enrolment: the five switches in `EP-STF-04` (Super Admin only), `instructor` in `EP-AUTH-04`, the switch checks in `EP-PAY-09` and `EP-CLS-03`, `EP-STU-18`, `EP-STU-19`, `enrol_options` in `EP-SET-01`, the instructor's list without past students | `api-builder`, `auth-security-builder` (the permission checks) | `04` BR-STU-17 to 19 · `05` §4, §7, §8, §14 · `12` §2 | `apps/api/src/modules/` (students, staff, auth) | T-ROLE-14 to 17 · T-STU-29, 30 · T-FEE-28 | P3-T19, P3-T20, P2-T16 |
| [m] | P3-T24 | Web screens for D-092 to D-094: the permissions card on SCR-STAFF-DETAIL; "Update progress" and "Add student" on SCR-MY-STUDENTS; "Collect" and "Add extra class" shown only when switched on | `web-builder` | `09` SCR-STAFF-DETAIL, SCR-MY-STUDENTS · `04` BR-STU-17 to 19 | `apps/web/src/features/staff/`, `features/classes/` | T-E2E-17 · T-E2E-05 | P2-T17, P3-T21 |
| [ ] | P3-GATE | Gate | `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer`, `responsive-checker` | `12` §12 | `docs/reports/phase-3-*.md` | No open `must fix` | P3-T01 to P3-T24 |

## 7. Phase 4 · WhatsApp core

Goal: a number is linked, a welcome and every payment message reach a real phone inside the safety limits, and the school can see and manage what was sent.

| ✓ | ID | Task | Owner | Read first | Produces | Acceptance | Depends on |
|---|---|---|---|---|---|---|---|
| [x] 2026-12-21 | P4-T01 | Schemas and client functions: senders, limits, templates, outbox, the gateway protocol | `contracts-builder` | `05` §3, §5, §6, §16 | `packages/shared/src/schemas/wa.ts`, `gateway.ts` | Schemas are strict; types compile in `apps/api`, `apps/web` and `apps/wa-gateway` | P3-GATE |
| [x] 2026-12-21 | P4-T02 | Template renderer with the variable list per kind | `contracts-builder` | `06` §5 (BR-WA-21 to 23) | `packages/shared/src/templates.ts` | T-WA-17, 18 as unit tests; each kind's variables equal `06` §5.2 | P4-T01 |
| [ ] | P4-T03 | Senders and limits: `EP-ADM-10` to `EP-ADM-17` | `whatsapp-automation` | `06` §2, §7 · `05` §5 · `03` §2 | `apps/api/src/wa/` (sender routes) | T-WA-LIM-01, 08; link and log-out requests set `desired` | P4-T01 |
| [ ] | P4-T04 | `enqueue()`: results, dedupe keys, priorities, lifetimes, the in-batch token replacement | `whatsapp-automation` | `06` §3, §5.1 · `03` §3.9, §5 | `apps/api/src/wa/enqueue.ts` | T-WA-06, 07 for the keys that exist so far | P4-T02, P4-T03 |
| [ ] | P4-T05 | Messages wired into students and payments: welcome, payment received, payment cancelled, refund, the "Do not message" switch, the import's welcome tick; and the student's message list `EP-STU-15` | `api-builder` | `06` BR-WA-40 to 43 · `04` BR-STU-14, BR-FEE-06, BR-IMP-08 · `05` EP-STU-15 | `apps/api/src/modules/students/`, `modules/payments/` | T-WA-19, 22, 23 · T-FEE-09 · T-STU-16 · T-IMP-07 · the messages part of T-STU-19 | P4-T04 |
| [ ] | P4-T06 | Limits: what a sender may send now, `estimate()`, and the estimate endpoint `EP-WA-12` | `whatsapp-automation` | `06` §7 · `05` EP-WA-12 | `apps/api/src/wa/limits.ts`, `wa.routes.ts` | T-WA-LIM-09 and unit tests for caps, hours and pause | P4-T03 |
| [ ] | P4-T07 | Gateway authentication for `/api/gateway/*` | `auth-security-builder` | `05` §1, §6 · `12` §5 (S9) | `apps/api/src/middleware/gateway-auth.ts` | T-GW-01 · T-ROLE-12 | P4-T01 |
| [ ] | P4-T08 | Pull and acknowledge: `EP-GW-01`, `EP-GW-02` with leases, results, retries, skips, expiry, counts and automatic pause | `whatsapp-automation` | `06` §3, §4.1, §4.2, §7 · `05` §6 | `apps/api/src/wa/gateway.routes.ts`, `outbox.ts` | T-WA-01 to 05, 09, 10, 12, 15; the back-off part of T-WA-11 · T-WA-LIM-02 to 07, 11 · T-ISO-07 · T-GW-02, 11 | P4-T04, P4-T06, P4-T07 |
| [ ] | P4-T09 | Gateway service: puller, session manager, provider interface, fake provider, journal, logs, configuration, and the test-only `CRASH_AFTER_SEND` switch used by T-WA-DEV-12 | `gateway-builder` | `06` §4.3, §4.4, §12 · `15` §5 | `apps/wa-gateway/` | T-GW-03 to 05, 07, 08, 10, 12 · T-WA-LIM-10 · T-WA-27 | P4-T08 |
| [ ] | P4-T10 | WhatsApp linking runbook and phone habits for the owner (settles V-8) | `devops-release` | `06` §2, §7 (BR-WA-39), §11 · `00` §7 (V-8) | `15` §11 (linking, pausing, relinking, what each alert means) | The owner links a number on staging by following the runbook alone; the finding of T-WA-DEV-16 is in the runbook and reported to `architect` | P4-T20 |
| [ ] | P4-T11 | Baileys provider: link by QR and by code, state, number check, send, disconnect codes, SQLite session store | `gateway-builder` | `06` §2, §4.3, §12 | `apps/wa-gateway/src/baileys-provider.ts` | T-GW-06 with simulated closes; T-WA-DEV-01, 02 on staging | P4-T09, P4-T12 |
| [ ] | P4-T12 | VPS: Node 22, service user, systemd unit, firewall, nightly copy of the session files, update command | `devops-release` | `15` §7 · `12` §5 (S10) | `ops/` (service and set-up files) | T-OPS-09; the firewall shows no inbound port open except SSH | P4-T09 |
| [ ] | P4-T13 | Templates: `EP-WA-02` to `EP-WA-04` | `whatsapp-automation` | `06` §5 · `05` §16 | `apps/api/src/wa/wa.routes.ts` | T-WA-16, 20, 21 · T-ROLE-08 | P4-T02 |
| [ ] | P4-T14 | Outbox endpoints and housekeeping: `EP-WA-01`, `EP-WA-06` to `EP-WA-09`, and the scheduler's first two steps (the `scheduled()` hook in `index.ts` is added by `api-builder`) | `whatsapp-automation` | `06` §3, §10 · `05` §16 · `02` §8 | `apps/api/src/wa/wa.routes.ts`, `scheduler.ts` | T-WA-08, 11, 13, 14, 29; steps 1 and 2 of T-WA-28 | P4-T08 |
| [m] 2026-12-21 | P4-T15 | WhatsApp admin screen: SCR-ADMIN-WA with the link dialog, limits and advice, pause all, gateway state | `web-builder` | `09` SCR-ADMIN-WA · `06` §2, §7 | `apps/web/src/features/admin/` | The link part of T-E2E-11 · T-WA-LIM-12 | P4-T03, P4-T08 |
| [m] 2026-12-21 | P4-T16 | Templates screen: SCR-WA-TEMPLATES with variables, preview, on/off, reset, copy from the other branch | `web-builder` | `09` SCR-WA-TEMPLATES · `06` §5 | `apps/web/src/features/whatsapp/` | The owner part of T-E2E-14 | P4-T13 |
| [m] 2026-12-21 | P4-T17 | Message log: SCR-WA-LOG and the profile Messages tab, with retry, cancel, "Open in WhatsApp" and "Mark as sent"; and the welcome time estimate on SCR-BULK-IMPORT (`EP-WA-12`) | `web-builder` | `09` SCR-WA-LOG, SCR-STUDENT-PROFILE (Messages tab), SCR-BULK-IMPORT step 3 · `06` BR-WA-18 | `apps/web/src/features/whatsapp/`, `features/students/` | The log part of T-E2E-11; the Messages-tab check of T-E2E-02 | P4-T14 |
| [ ] | P4-T18 | Malayalam templates, review pass 1: wording, variables, the empty-line rule | `content-writer` | `06` §5, §6 | `packages/shared/src/template-defaults.ts`; `06` §6 with `architect` | The test of `P0-T11` passes after any change; the seed and "Reset to default" give the same text | P4-T13 |
| [ ] | P4-T19 | Phase 4 suites | `qa-tester` | `13` §6 | `apps/api/test/wa/`, `e2e/whatsapp.spec.ts` | All Phase 4 cases pass; T-E2E-11 at three widths | P4-T02 to P4-T18 except P4-T10 |
| [ ] | P4-T20 | Real-phone tests on staging: T-WA-DEV-01 to 05 and 09 to 14, 16 | `qa-tester` with the owner | `13` §7 | `docs/reports/phase-4-qa-tester.md` | Each listed case passes, with the time recorded | P4-T11, P4-T12, P4-T15 to P4-T17 |
| [ ] | P4-T21 | The `extra_classes` message (BR-WA-62, D-073): seeded body, queued by EP-CLS-03, the owner's reading of the Malayalam text | `whatsapp-automation`, `content-writer` (wording) | `06` §5, §6, BR-WA-62 | `apps/api/src/wa/`, `packages/shared/src/template-defaults.ts` | T-WA-30 | P4-T05, P3-T20 |
| [ ] | P4-T22 | Branch staff link their branch's number: `EP-WA-13`, `EP-WA-14` (creates the sender for a branch that has none, refuses while connected) | `whatsapp-automation`, `auth-security-builder` (the role rows) | `06` BR-WA-07 · `05` §16 · `12` §2 | `apps/api/src/wa/` | T-WA-31, T-WA-32 | P4-T03 |
| [m] | P4-T23 | "Connect WhatsApp" on SCR-WA-LOG for branch staff, with the link dialog reused | `web-builder` | `09` SCR-WA-LOG, SCR-ADMIN-WA | `apps/web/src/features/whatsapp/`, `features/admin/components/` | The connect step of T-E2E-11 as staff | P2-T17, P4-T15 |
| [ ] | P4-GATE | Gate | `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer`, `responsive-checker` | `12` §12 | `docs/reports/phase-4-*.md` | No open `must fix` | P4-T01 to P4-T23 |

## 8. Phase 5 · Groups, Road Safety Class, reminders

Goal: batch periods create the two WhatsApp groups; passing the learner's test places a student and adds them to the WhatsApp group, or sends the link when WhatsApp does not allow the add (D-103); the Road Safety Class reminds and records attendance; balance reminders go out by rule and by hand.

| ✓ | ID | Task | Owner | Read first | Produces | Acceptance | Depends on |
|---|---|---|---|---|---|---|---|
| [x] 2026-12-21 | P5-T01 | Schemas and client functions: groups, Road Safety Class, reminders, announcements | `contracts-builder` | `05` §3, §10 to §12, §16 | `packages/shared/src/schemas/groups.ts`, `safety.ts` | Schemas are strict; types compile | P4-GATE |
| [ ] | P5-T02 | WhatsApp group creation job (settles V-1 and V-7): the job on batch creation and on `EP-GRP-07`, the first member, the answer that makes a group `ready` or `failed`, the pasted link; in the gateway `createGroup`, the invite code and the group metadata cache | `whatsapp-automation` (API), `gateway-builder` (gateway) | `06` §9, BR-WA-50 to 53 · `04` BR-GRP-02 · `00` §7 (V-1, V-7) | `apps/api/src/wa/`; `apps/wa-gateway/src/baileys-provider.ts` | T-GRP-01, 03, 13 · T-GW-09 · T-WA-DEV-06, whose result is reported to `architect` | P5-T03, P4-T11 |
| [ ] | P5-T03 | Batch periods and members: `EP-GRP-01` to `EP-GRP-06` | `api-builder` | `04` §4 (BR-GRP-01, 05, 07 to 10) · `05` §11 · `03` §3.6 | `apps/api/src/modules/groups/` | T-GRP-02, 07, 09, 11, 12; the groups and names of T-GRP-01 | P5-T01 |
| [ ] | P5-T04 | Learner's test passed and placement (D-100, D-103): `EP-STU-07` with the group chosen for each gender and the `step` of each placed student, `EP-STU-20`, the `placement` in the answer of `EP-STU-18`, `EP-GRP-08` for chosen members, `EP-WA-11`. The member is brought into the group by the one rule BR-GRP-04 | `api-builder` | `04` BR-STU-11, 17, BR-GRP-03, 04, 06, 08, 12 · `06` BR-WA-46 · `05` EP-STU-07, 18, 20, EP-GRP-08, EP-WA-11 | `apps/api/src/modules/students/`, `modules/groups/` | T-STU-11, 12 · T-GRP-04, 05, 06, 08, 10, 23, 31 · T-WA-24, 26 | P5-T03, P5-T02 |
| [ ] | P5-T05 | Road Safety Class: `EP-SAF-01` to `EP-SAF-10` | `api-builder` | `04` §5 · `05` §12 · `03` §3.7 | `apps/api/src/modules/safety/` | T-SAF-01, 02, 06, 07, 10, 11, 12; the status changes of T-SAF-08, 09 | P5-T01 |
| [ ] | P5-T06 | Road Safety reminders and notices: scheduler step 4, the change stamp, the changed and cancelled messages | `whatsapp-automation` | `06` BR-WA-47, 48 · `04` BR-SAF-06, 07 | `apps/api/src/wa/scheduler.ts` | T-SAF-03, 04, 05, 08, 09, 13 | P5-T05 |
| [ ] | P5-T07 | Automatic balance reminders: scheduler step 3 | `whatsapp-automation` | `06` BR-WA-44, §10 · `04` BR-FEE-10, 13 | `apps/api/src/wa/scheduler.ts` | T-FEE-17 · T-ISO-09 | P4-GATE |
| [ ] | P5-T08 | Manual and bulk balance reminders: `EP-PAY-07`, `EP-PAY-08` with the dry run and estimate | `api-builder` | `04` BR-FEE-11 to 13 · `06` BR-WA-45, §7.1 · `05` §10 | `apps/api/src/modules/payments/` | T-FEE-15, 16 | P5-T01 |
| [ ] | P5-T09 | Announcements: `EP-WA-10`, including the post to a group chat | `whatsapp-automation` | `06` BR-WA-49 · `05` §16 | `apps/api/src/wa/wa.routes.ts` | T-WA-25 | P5-T02 |
| [m] 2026-12-21 | P5-T10 | Groups screens: SCR-GROUPS, SCR-GROUP-DETAIL | `web-builder` | `09` those two screens · `04` §4 | `apps/web/src/features/groups/` | Component tests for the status badges, the overlap error and the invite dialog with its estimate | P5-T03, P5-T04 |
| [m] 2026-12-21 | P5-T11 | "Learner's test passed" and "Set test date" on SCR-STUDENTS (many at once) and on the profile, with the result dialog | `web-builder` | `09` SCR-STUDENTS, SCR-STUDENT-PROFILE · `04` BR-STU-11, 12 | `apps/web/src/features/students/` | T-E2E-07 | P5-T04 |
| [m] 2026-12-21 | P5-T12 | Road Safety screens: SCR-SAFETY, SCR-SAFETY-DETAIL with attendance, change with notify, cancel, "create next class" | `web-builder` | `09` those two screens · `04` §5 | `apps/web/src/features/safety/` | T-E2E-08 | P5-T05, P5-T06 |
| [m] 2026-12-21 | P5-T13 | Reminders on SCR-DUES (one student, bulk with the dry-run dialog) and SCR-WA-SETTINGS | `web-builder` | `09` SCR-DUES, SCR-WA-SETTINGS · `03` §3.1 | `apps/web/src/features/payments/`, `features/whatsapp/` | The bulk dialog shows the count, the skipped students and the estimate before sending; settings save by key with the right roles | P5-T08 |
| [m] 2026-12-21 | P5-T14 | Announcement composer on SCR-WA-LOG | `web-builder` | `09` SCR-WA-LOG | `apps/web/src/features/whatsapp/` | A dry run is shown before a send; the group-chat option is offered only for a `ready` group | P5-T09 |
| [ ] | P5-T15 | Phase 5 suites | `qa-tester` | `13` §5.3 to §5.5, §6.1, §10 | `apps/api/test/groups/`, `test/safety/`, `test/reminders/`, `e2e/groups.spec.ts`, `e2e/safety.spec.ts` | All Phase 5 cases pass, including T-WA-28 in full; T-E2E-07, 08 at three widths | P5-T02 to P5-T14 |
| [ ] | P5-T16 | Real-phone tests on staging: T-WA-DEV-06, 07, 08, 15, and T-WA-DEV-17 on the spare number | `qa-tester` with the owner | `13` §7 | `docs/reports/phase-5-qa-tester.md` | Each listed case passes, with the time recorded; where direct adding does not work on the spare number, the fallback of V-22 is taken and recorded (`13` §7) | P5-T02, P5-T10 to P5-T14, P5-T19 |
| [ ] | P5-T17 | Groups that fill themselves (D-100, D-103): the source chosen for each group, a period with no longest length (D-102), a member brought in by BR-GRP-04 when placed, added or moved and when a group becomes usable (here: the steps that wait, leave it to staff, and queue the link while `adds_per_day` is 0), `wa_added_at`, `waiting_count`, `added_count`, `direct_add`, `brought_in` of `EP-GRP-04`, `EP-GRP-08` for chosen members, `EP-GRP-09`, the alert `GROUP_TO_ADD`; settles V-21 on the gateway | `api-builder`, `gateway-builder` (V-21) | `04` BR-GRP-01 to 06, 08, 11 · `05` §11 · `06` BR-WA-46, 50, 53 | `apps/api/src/modules/groups/`, `apps/wa-gateway/` | T-GRP-02, 14 to 22, 28 · T-DSH-12 | P5-T03, P5-T04, P2-T15 |
| [m] | P5-T18 | SCR-GROUP-DETAIL by hand: To add and In the group, "Save contacts", "Mark as added", "Send link", the counts on SCR-GROUPS, the alert text | `web-builder` | `09` SCR-GROUPS, SCR-GROUP-DETAIL · `04` BR-GRP-11 | `apps/web/src/features/groups/` | T-E2E-18 | P2-T17, P5-T10 |
| [ ] | P5-T19 | Adding students directly (D-103): the `add_member` job and its acks, `adds_per_day` with the count `wa_send_counts.adds`, the step that queues the add in BR-GRP-04, `EP-GRP-10`; in the gateway `addToGroup`, for a group's JID and for a pasted link. Settles V-23, and for V-22 whether a refused add is told apart, on the spare number before any number of the school; the seven days of V-22 are `P5-T21` | `whatsapp-automation` (the job and its acks), `api-builder` (`EP-GRP-10`), `gateway-builder` (the gateway) | `06` BR-WA-30, 52, 54, §4.3, §4.4 · `04` BR-GRP-04, 13 · `05` EP-GRP-10, EP-GW-01, EP-GW-02, EP-ADM-13 · `00` §7 (V-22, V-23) · `12` §5 (S19) | `apps/api/src/wa/`, `apps/api/src/modules/groups/`, `apps/wa-gateway/src/baileys-provider.ts` | T-GRP-24 to 27, 29, 30 · T-WA-27 · T-WA-LIM-01 · T-WA-DEV-17, whose result is reported to `architect` | P5-T17, P4-T11 |
| [m] 2026-12-23 | P5-T20 | The group at the learner's test, and "Add on WhatsApp" (stage F21, D-102, D-103): the group field in the staff dialog and the group shown to the instructor, the step in the result, "Adding" and the reason on the group page, "Direct adds a day" in the limits dialog, the adds count on the WhatsApp pages, the batch form without the 120-day check; the web app (the Android screens are `P7-T17`) | `web-builder` | `09` SCR-STUDENTS, SCR-MY-STUDENTS, SCR-STUDENT-PROFILE, SCR-GROUPS, SCR-GROUP-DETAIL, SCR-ADMIN-WA, SCR-WA-LOG · `04` BR-GRP-12, 13 | `apps/web/src/features/students/`, `features/classes/`, `features/groups/`, `features/admin/`, `features/whatsapp/` | T-E2E-07, 19 | P5-T11, P5-T18 |
| [ ] | P5-T21 | The seven days of direct adding on the spare number (settles V-22): T-WA-DEV-18. It starts when T-WA-DEV-17 has passed and takes seven days. It does not hold back P5-GATE or any later phase: it is closed in whichever stage is open when the seven days end. Until it is closed every number of the school stays at `adds_per_day` = 0 | `qa-tester` with the owner | `13` §7 · `00` §7 (V-22) · `12` §5 (S19) | `docs/reports/phase-5-qa-tester.md` | T-WA-DEV-18, or the fallback of V-22 taken and recorded; the result is reported to `architect` | P5-T19 |
| [ ] | P5-T22 | Compulsory fields and the learner's test date in the API (D-105, D-106): `dob` required in `EP-STU-02` and `EP-STU-19` and never removed by `EP-STU-04`; the application number rule BR-STU-20, as `no_app_no` in `EP-STU-07` and `EP-STU-08` and as `APP_NO_REQUIRED` in `EP-STU-04` and `EP-STU-18`; `EP-STU-21` with its stage moves and audit row; `learners_test_date` in `Student`, `StudentRow` and `StudentLite` | `api-builder` | `04` BR-STU-02, 07, 09, 11, 12, 17, 19, 20, 21 · `05` §2, §3, §8 · `12` §6 | `apps/api/src/modules/students/` | T-STU-31 to 35 · T-DSH-15 · T-ISO-01 and T-ROLE-01 for `EP-STU-21` | P2-T21, P2-T16, P3-T23, P5-T04 |
| [ ] | P5-T23 | Test reminders (D-107): scheduler step 5 (BR-WA-63), after the Road Safety Class reminders, with the keys `ltest:` and `dtest:` and the expiry at 09:00 IST on the test date; the setting `test_reminder` in `EP-SET-01` and `EP-SET-02`, saved by the Super Admin only; the two new kinds in `EP-WA-02` to `EP-WA-04`; the owner's reading of the two Malayalam texts | `whatsapp-automation`, `api-builder` (the setting), `content-writer` (wording) | `06` BR-WA-20, 60, 63, §3.1, §5, §6 · `03` §3.1 · `05` §7, §16 | `apps/api/src/wa/scheduler.ts`, `apps/api/src/modules/settings/`, `packages/shared/src/template-defaults.ts` | T-WA-33 to 35 · T-WA-07, 16 and 28 with the new counts | P5-T22, P5-T06, P5-T07 |
| [ ] | P5-GATE | Gate | `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer`, `responsive-checker` | `12` §12 | `docs/reports/phase-5-*.md` | No open `must fix` | P5-T01 to P5-T20, P5-T22, P5-T23 |

## 9. Phase 6 · Money, staff, dashboards, reports

Goal: expenses, petrol and salary are recorded once and counted once; the owner sees each branch and both together; reports can be exported and printed.

| ✓ | ID | Task | Owner | Read first | Produces | Acceptance | Depends on |
|---|---|---|---|---|---|---|---|
| [x] 2026-12-21 | P6-T01 | Schemas and client functions: transactions, categories, salary, reports, alerts, overview, audit | `contracts-builder` | `05` §3, §5, §7, §13 to §15, §17 | `packages/shared/src/schemas/money.ts`, `salary.ts`, `reports.ts` | Schemas are strict; types compile | P5-GATE |
| [ ] | P6-T02 | Transactions and categories: `EP-TXN-01` to `EP-TXN-08` | `api-builder` | `04` §6 · `05` §13 · `03` §3.8 | `apps/api/src/modules/transactions/` | T-TXN-01 to 08 | P6-T01 |
| [ ] | P6-T03 | Salary: `EP-STF-05` to `EP-STF-08` | `api-builder` | `04` §7 · `05` §14 · `03` §3.8 | `apps/api/src/modules/staff/` | T-SAL-01 to 07 | P6-T02 |
| [ ] | P6-T04 | Dashboard in full and alerts: every figure of `EP-DASH-01`, the trend, the expense breakdown, `EP-DASH-03` | `api-builder` | `04` §9 · `05` §7 | `apps/api/src/modules/dashboard/` | T-DSH-01, 07, 08 | P6-T02, P6-T03 |
| [ ] | P6-T05 | Super Admin overview: `EP-ADM-07` | `api-builder` | `04` BR-DSH-05 · `05` §5 · `02` §4.3 | `apps/api/src/modules/admin/` | T-DSH-05 · T-ISO-08 | P6-T04 |
| [ ] | P6-T06 | Reports: `EP-REP-01` with its eleven kinds | `api-builder` | `05` §15 · `04` BR-FEE-09, BR-TXN-06 | `apps/api/src/modules/reports/` | T-DSH-09 | P6-T02, P6-T03 |
| [ ] | P6-T07 | Nightly check and clean-up: the two cache queries, the mismatch row, deletion of old keys, counts, sessions and hand-offs (called from the scheduler's daily step) | `database-builder` | `03` §6 · `04` BR-DSH-06 · `06` BR-WA-61 · `02` §8 | `apps/api/src/db/` (reconcile) | T-DSH-06 | P5-GATE |
| [ ] | P6-T08 | Branch audit endpoint `EP-AUD-01` | `api-builder` | `05` §17 · `12` §6 | `apps/api/src/modules/audit/` | T-DSH-11 | P6-T01 |
| [m] 2026-12-21 | P6-T09 | Money screens: SCR-MONEY, SCR-TXN-FORM with the petrol fields, the bill photo and the category manager | `web-builder` | `09` those two screens · `04` §6 · `12` §8 | `apps/web/src/features/money/` | The expense part of T-E2E-09 · T-FILE-03 | P6-T02 |
| [m] 2026-12-21 | P6-T10 | Staff screens: SCR-STAFF, SCR-STAFF-DETAIL with the payable amount and the pay dialog | `web-builder` | `09` those two screens · `04` §7 | `apps/web/src/features/staff/` | The salary part of T-E2E-09 | P6-T03 |
| [m] 2026-12-21 | P6-T11 | Dashboard screen in full: SCR-DASH with income, expenses and net, the gauge, the trend, the breakdown; the alerts drawer in the shell | `web-builder` | `09` SCR-DASH, §4 · `07` §4 | `apps/web/src/features/dashboard/`, `src/components/shell/` | Figures equal `EP-DASH-01`; each alert of T-DSH-07 shows in the drawer with its link | P6-T04 |
| [m] 2026-12-21 | P6-T12 | Super Admin screens: SCR-ADMIN-OVERVIEW, SCR-AUDIT | `web-builder` | `09` those two screens | `apps/web/src/features/admin/`, `features/audit/` | T-E2E-10 | P6-T05, P6-T08 |
| [m] 2026-12-21 | P6-T13 | Reports screen: SCR-REPORTS with the date range, CSV export and print view | `web-builder` | `09` SCR-REPORTS | `apps/web/src/features/reports/`, `src/lib/csv-export.ts` | T-E2E-13 | P6-T06 |
| [x] 2026-12-20 | P6-T14 | Motion for the dashboards: gauge sweep, chart entrance, count-up on first load and after the user's own action, never on refetch | `motion-builder` | `08` §4.1, §5 | `apps/web/src/components/motion/` | T-UI-12; no animation replays on refetch | P1-T11 |
| [ ] | P6-T15 | Phase 6 suites | `qa-tester` | `13` §5.6, §5.8, §10 | `apps/api/test/money/`, `test/dashboard/`, `e2e/money.spec.ts`, `e2e/admin.spec.ts` | All Phase 6 cases pass; T-E2E-09, 10, 13 at three widths | P6-T02 to P6-T14 |
| [ ] | P6-T16 | The test lists of the dashboard (D-107): `tests: { learners, driving }` in `EP-DASH-01` in place of `tests_soon`: every active student with a test from today to today + 7, by date and then by name, with no longest length | `api-builder` | `04` BR-DSH-02, 08 · `05` §3, §7 | `apps/api/src/modules/dashboard/` | T-DSH-14 · the test lists of T-DSH-02 | P6-T04, P5-T22 |
| [ ] | P6-GATE | Gate | `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer`, `responsive-checker` | `12` §12 | `docs/reports/phase-6-*.md` | No open `must fix` | P6-T01 to P6-T16 |

## 10. Phase 7 · Android app

Goal: staff and instructors do their daily work from a native Android app that uses the same API and shared code.

All tasks are owned by `mobile-builder` unless a row says otherwise. "Device script" means `13` section 9.

| ✓ | ID | Task | Owner | Read first | Produces | Acceptance | Depends on |
|---|---|---|---|---|---|---|---|
| [ ] | P7-T01 | Expo project set-up on the latest stable SDK (settles V-3): router, query client, the shared client and tokens, development build | `mobile-builder` | `10` §2, §3, §14 · `15` §8 · `00` §7 (V-3) | `apps/mobile/` (`app.config.ts`, `eas.json`, `app/`) | A development build on a test phone shows a screen that reads `/api/health` from staging; the SDK version is written in `10` | P6-GATE |
| [ ] | P7-T02 | Sign-in, session in secure storage, the no-internet banner: MOB-LOGIN | `mobile-builder` | `10` §4, §8, §9 · `02` §6.5 | `apps/mobile/app/` (sign-in) | Device script step 1; the token is found only in secure storage | P7-T01 |
| [ ] | P7-T03 | Component kit from the shared tokens: buttons, fields, cards, sheets, ring, toast | `mobile-builder` | `10` §3, §10, §11 · `07` §2 · `08` §8 | `apps/mobile/` (components) | Each component at font size 100% and 130% on both phone sizes; touch targets at least 44 × 44 dp (`10` §11) | P7-T01 |
| [ ] | P7-T04 | Navigation by role, MOB-HOME, MOB-MORE | `mobile-builder` | `10` §5, §6 (MOB-HOME, MOB-MORE) | `apps/mobile/app/` | Device script steps 2 and 17 | P7-T02, P7-T03 |
| [ ] | P7-T05 | MOB-MY-STUDENTS and MOB-CLASS-TAP with vibration and the ring, and the instructor's "Collect" and "Add extra class" (D-073) | `mobile-builder` | `10` §6, §10 · `04` §2, BR-FEE-15 | `apps/mobile/app/` | Device script steps 9 and 10 | P7-T04, P3-T17 |
| [ ] | P7-T06 | MOB-STUDENTS and MOB-STUDENT-PROFILE | `mobile-builder` | `10` §6 | `apps/mobile/app/` | Device script steps 3 and 5 | P7-T04 |
| [ ] | P7-T07 | MOB-STUDENT-FORM | `mobile-builder` | `10` §6 · `04` BR-STU-02 to 06 | `apps/mobile/app/` | Device script step 4 | P7-T06 |
| [ ] | P7-T08 | MOB-PAYMENT-FORM (with the branch UPI QR, BR-FEE-16) and MOB-RECEIPT | `mobile-builder` | `10` §6 · `04` §3 | `apps/mobile/app/` | Device script steps 6 and 7 | P7-T06, P3-T17 |
| [ ] | P7-T09 | MOB-DUES with single and bulk reminders | `mobile-builder` | `10` §6 · `04` BR-FEE-11 to 14 | `apps/mobile/app/` | Device script step 8 | P7-T06 |
| [ ] | P7-T10 | MOB-MONEY and MOB-TXN-FORM with the camera and image compression | `mobile-builder` | `10` §6, §7 · `04` §6 | `apps/mobile/app/` | Device script step 11 | P7-T04 |
| [ ] | P7-T11 | MOB-STAFF | `mobile-builder` | `10` §6 · `04` §7 | `apps/mobile/app/` | Device script step 12 | P7-T04 |
| [ ] | P7-T12 | MOB-GROUPS and MOB-SAFETY | `mobile-builder` | `10` §6 · `04` §4, §5 | `apps/mobile/app/` | Device script steps 13 and 14 | P7-T04 |
| [ ] | P7-T13 | MOB-WA-STATUS and MOB-ADMIN-OVERVIEW | `mobile-builder` | `10` §6 | `apps/mobile/app/` | Device script steps 15 and 16 | P7-T04 |
| [ ] | P7-T14 | Android build and update channel: an installable APK and an over-the-air update | `devops-release` | `15` §8 · `10` §13 | Build profiles and the APK | The APK installs on both test phones; an update published afterwards reaches the installed app | P7-T05 to P7-T13 |
| [ ] | P7-T15 | Device tests on a small and a large phone | `qa-tester`, `responsive-checker` | `13` §9 · `10` §12 | `docs/reports/phase-7-qa-tester.md`, `phase-7-responsive-checker.md` | T-UI-18: steps 1 to 18 on both phones | P7-T14 |
| [m] | P7-T16 | Android screens for D-090 to D-098: the three types, standard fee and discount on MOB-STUDENT-FORM and MOB-STUDENT-PROFILE, MOB-PAST-STUDENTS, MOB-ENROL, progress and gated buttons on MOB-CLASS-TAP, the permission switches on MOB-STAFF, the contacts file, mark added and send link on MOB-GROUPS, "Connect with a code" on MOB-WA-STATUS; `expo-file-system` | `mobile-builder` | `10` those screens · `04` BR-STU-15 to 19, BR-GRP-11 | `apps/mobile/` | Device script steps 19 to 25 | P7-T15, P2-T17 |
| [m] 2026-12-23 | P7-T17 | Android screens for D-102 and D-103 (stage F21): the WhatsApp group in the "Mark learner's test passed" sheet of MOB-STUDENT-PROFILE (chips for staff) and in the Progress sheet of MOB-CLASS-TAP (text for an instructor), the outcome that stays in the sheet, "Add on WhatsApp", "Adding" and the reason on MOB-GROUPS, the batch form without the 120-day check, the adds count on MOB-WA-STATUS | `mobile-builder` | `10` MOB-STUDENT-PROFILE, MOB-CLASS-TAP, MOB-GROUPS, MOB-WA-STATUS · `04` BR-GRP-12, 13 | `apps/mobile/` | Device script steps 26 to 28 | P7-T15, P5-T20 |
| [ ] | P7-T18 | Android screens for D-105 to D-107 (stage F22): the date of birth on MOB-STUDENT-FORM and MOB-ENROL; "Set learner's test date", the learner's test date and the `no_app_no` text on MOB-STUDENT-PROFILE; the `APP_NO_REQUIRED` banner in the Progress sheet of MOB-CLASS-TAP; the two test lists on MOB-HOME and on MOB-MY-STUDENTS | `mobile-builder` | `10` those screens · `04` BR-STU-20, 21, BR-DSH-08 | `apps/mobile/` | Device script steps 29 and 30 | P7-T15, P2-T19, P2-T20 |
| [ ] | P7-GATE | Gate | `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer`, `responsive-checker` | `12` §12 | `docs/reports/phase-7-*.md` | No open `must fix` | P7-T01 to P7-T18 |

## 11. Phase 8 · Windows app, polish, go-live

Goal: the `.exe` is installed, every screen passes the full check, backups work, the owner has tried everything on staging, the school's existing students are in, and the system is live.

| ✓ | ID | Task | Owner | Read first | Produces | Acceptance | Depends on |
|---|---|---|---|---|---|---|---|
| [ ] | P8-T01 | Windows shell in full and its installer: loader page, sign-in hand-off, window settings, the allowed calls, icons, the set-up file | `desktop-packager` | `11` §2 to §13 | `apps/desktop/` | Every line of `11` §12; T-UI-19; installed and signed in on a PC that never had developer tools | P7-GATE, P1-T12 |
| [m] 2026-12-21 (web half, on the mock) | P8-T02 | Responsive and accessibility pass on all 34 web screens | `responsive-checker` | `13` §8 · `07` §3, §11 · `09` §3 | `docs/reports/phase-8-responsive-checker.md` with screenshots | T-UI-01 to 17 run for every screen and role at 360, 768, 1280 and 1920 px; every failure listed | P7-GATE |
| [m] 2026-12-21 (web half, on the mock) | P8-T03 | Fixes from the pass | `web-builder`, `design-system-builder` | The report of `P8-T02` | The files named in the findings | The re-check of each finding passes | P8-T02 |
| [m] 2026-12-21 (web half, on the mock) | P8-T04 | Performance budget: code splitting, the first-load size, the dashboard on a slow phone, queries per request | `web-builder` (web), `api-builder` (queries) | `08` §5 · `02` §10 · `13` §6.4 | Changes in `apps/web`, `apps/api` | T-OPS-10 to 14 | P8-T03 |
| [ ] | P8-T05 | Backups and the restore drill: the weekly export job, retention, restore into a scratch database, Time Travel | `devops-release` | `15` §9 · `02` §11 | `.github/workflows/` (backup job), `15` §9 | T-OPS-02, 03, 04 | P7-GATE |
| [ ] | P8-T06 | Usage and free-limit check (settles V-9): one scripted working day on staging, read against the limits | `devops-release` | `02` §10 · `15` §10 · `00` §7 (V-9) | `docs/reports/phase-8-devops-release.md` | T-OPS-08; the finding for V-9 is reported to `architect` | P8-T04 |
| [ ] | P8-T07 | Production deploy: databases migrated and seeded, address, secrets, sign-in rate rule, first Super Admin | `devops-release` with the owner | `15` §4, §6, §12 · `12` §4, §9 | Production resources | T-OPS-05, 06 on production; T-SEC-03 on the production bundles; go-live items 7 and 8 | P8-T05, P8-T06 |
| [ ] | P8-T08 | Malayalam templates and interface wording: final review with the owner | `content-writer` | `06` §6 · `07` §12 | `packages/shared/src/template-defaults.ts`; `06` §6 with `architect`; a wording report | Go-live item 6: the owner has read every template and the agreed wording is saved | P7-GATE |
| [ ] | P8-T09 | Staging trial: the owner runs the acceptance script; defects are logged and fixed by their owners | `qa-tester` with the owner | `13` §11 | `docs/reports/phase-8-qa-tester.md` | All 30 steps ticked by the owner | P8-T01, P8-T03, P8-T08 |
| [ ] | P8-T10 | Import dry run on staging with the school's own sheets, in opening mode | `data-migration` | `04` §8 (BR-IMP-07) · `15` §1 (item 10) | `ops/migration/` (cleaned files, mapping notes, totals sheet) | For each branch, total fees, total paid and total classes done in staging equal the school's sheet; every skipped row is explained | P8-T09 |
| [ ] | P8-T11 | Real import into production, both branches | `data-migration` | The notes of `P8-T10` | `ops/migration/` (final totals) | Go-live item 11, signed by the owner | P8-T07, P8-T10 |
| [ ] | P8-T12 | Production set-up in the app: branch details and fees, users with roles and instructor links, the WhatsApp number linked with warm-up limits, a test payment sent and cancelled | `devops-release` with the owner | `15` §11, §12 · `06` §7 (BR-WA-39) | Production data | Go-live items 9, 10, 12, 13 | P8-T07, P5-T21 |
| [ ] | P8-T13 | Apps installed and signed in: the `.exe` on each office computer, the Android app on each phone | `devops-release` with the owner | `11` §8, §9 · `10` §13 | — | Go-live items 16 and 17 | P8-T01, P8-T12 |
| [ ] | P8-T14 | Go-live checklist and hand-over | `orchestrator` | `13` §12 · `15` §12 | `docs/reports/phase-8-summary.md` | All 20 go-live items ticked; the final checker reports have no open `must fix` | P8-GATE |
| [ ] | P8-GATE | Gate | `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer`, `responsive-checker` | `12` §12 · `13` §12 | `docs/reports/phase-8-*.md` | No open `must fix`; the owner signs the go-live checklist | P8-T01 to P8-T13 |

`P8-GATE` runs before `P8-T14`; `P8-T14` is the last tick of the project.

## 12. Dependency overview

```
P0 tooling ─▶ P1 foundations ─▶ P2 students ─▶ P3 classes and fees ─▶ P4 WhatsApp core ─▶ P5 groups, Road Safety, reminders
                   │                                                                              │
                   └─ P1-T12 .exe sign-in proof ───────────────────────────┐                      ▼
                                                                           │            P6 money, staff, dashboards, reports
                                                                           │                      │
                                                                           ▼                      ▼
                                                              P8 Windows app, polish, go-live ◀─ P7 Android app
```

Dependencies that cross phases or point to a later number inside a phase:

| Task | Waits for | Why |
|---|---|---|
| P1-T05 | P1-T09, P1-T11 | The login page uses the buttons and the login motion |
| P1-T09 | P1-T11, P1-T20 | Buttons use M-press and M-success-check; stat cards use the count-up and the spotlight; every component uses the tokens |
| P1-T11 | P1-T20 | React Bits components are installed through `components.json` |
| P1-T12 | P1-T15 | The proof signs in against staging |
| P4-T05, and every later message | P4-T04 | `enqueue()` must exist; until then a stub returns `off` |
| P4-T10 | P4-T20 | The runbook records what the real-phone tests found |
| P4-T11 | P4-T12 | The Baileys provider is proved on the VPS |
| P5-T02 | P5-T03, P4-T11 | A group row must exist before its WhatsApp group is created |
| P6-T07 | P5-GATE | The daily step runs inside the scheduler built in Phases 4 and 5 |
| P8-T01 | P1-T12 | The full shell reuses the proved hand-off |
| P8-T11 | P8-T07, P8-T10 | The real import needs production and a clean dry run |

Tasks with different owners and no dependency between them may run in parallel in separate worktrees (`agents/README.md` section 5). Typical pairs: an API task with a design-system task; `P4-T09` (gateway) with `P4-T13` (templates); the Android screens `P7-T05` to `P7-T13` only one at a time, because they share an owner.

## 13. Points settled by tasks

| Point (`00` section 7) | Task | Reported to |
|---|---|---|
| V-1 group with no other member · V-7 where the group ID is returned | P5-T02 | `architect` |
| V-2 statements per batch | P2-T07 | `architect` |
| V-3 Expo SDK version | P7-T01 | written in `10` |
| V-4 `.xlsx` reading in the Vite build | P2-T06 | `architect` |
| V-6 sign-in redirect to `127.0.0.1` on office PCs | P1-T12 | `architect` |
| V-8 WhatsApp's logout rules | P4-T10 | written in `15` §11 |
| V-9 whether static assets count toward the daily requests | P8-T06 | `architect` |
| V-21 whether the gateway can read who is in a group | P5-T17 | `architect` |
| V-22 whether adding students directly is safe for a number | P5-T19 (a refused add is told apart), P5-T21 (the seven days) | `architect` |
| V-23 adding to a group whose link was pasted | P5-T19 | `architect` |

## 14. What the owner must supply

The full list with reasons is in `15` section 1. By phase:

| Before | Needed from the owner |
|---|---|
| Phase 1 | Cloudflare account; Google Cloud project; a private GitHub repository; the web address (own domain or the free `workers.dev` one); the second branch's name; the owner's own Google email |
| Phase 2 ends | Default fee for each licence class and each student type (Learning + Licence, Learning, Licence Only); each branch's address and phone as they should print |
| Phase 4 | The VPS; the WhatsApp SIM or SIMs; a spare number and two test phones for the real-phone tests |
| Phase 5 | A staff phone number per branch to be the first member of new groups; the usual place and time of the Road Safety Class; the reminder days before a test; the spare number and the two test phones again, one phone set so that only its contacts can add it to groups (T-WA-DEV-17) |
| Phase 6 | The staff list with monthly salaries; the expense categories actually used; vehicle numbers |
| Phase 7 | One small and one large Android phone for the tests |
| Phase 8 | A Windows office PC for the installer test; the existing student sheets with fee paid and classes done; the Google email of every staff member and instructor; a go-live date; time to read every Malayalam message |

## 15. Counts

| Phase | Tasks |
|---|---|
| 0 Repository and tooling | 13 |
| 1 Foundations | 20 |
| 2 Students | 21 |
| 3 Classes and fees | 24 |
| 4 WhatsApp core | 23 |
| 5 Groups, Road Safety Class, reminders | 23 |
| 6 Money, staff, dashboards, reports | 16 |
| 7 Android app | 18 |
| 8 Windows app, polish, go-live | 14 |
| **Total** | **172 tasks and 9 gates** (143 before D-073 added P3-T17 to P3-T22 and P4-T21; 150 before D-090 to D-098 added P2-T15 to P2-T18, P3-T23, P3-T24, P4-T22, P4-T23, P5-T17, P5-T18 and P7-T16; 161 before D-103 added P5-T19 to P5-T21 and P7-T17; 165 before D-105 to D-107 added P2-T19 to P2-T21, P5-T22, P5-T23, P6-T16 and P7-T18) |

## 16. Frontend-first track

The owner chose to build the interface first (D-057): the web app at every width and the Android app, on the mock API. While this track is open the `orchestrator` takes the stages below in order (rule 8 of section 1). Each stage is run with its prompt in `frontend-prompt.md`. What the mock API is, how each app runs on it, and what `[m]` means: `17`.

Rules of the track:

1. A task keeps its row, owner, "Read first" and "Produces". Only its place in the order and its mark change.
2. Marks follow `17` section 5: `[x]` for a task whose acceptance line does not need the API, `[m]` for the rest. On a row with two owners where only the interface half is built, the `orchestrator` writes `[m] date (page only)`.
3. In this track each schema task (`P2-T01`, `P3-T01`, `P4-T01`, `P5-T01`, `P6-T01`) also adds the mock routes for its endpoints to `packages/mock-api`, and is finished only when T-MOCK-01 and T-MOCK-02 pass for them.
4. Every stage ends with `code-reviewer` on the new code, and every stage with screens or components also with `responsive-checker` on them. A `must fix` finding is closed inside the stage.
5. Dependencies are read as `17` section 5 says: an API task counts as met when its mock routes exist; a phase gate is ignored for the order.
6. A control whose endpoint belongs to a later stage is left out until that stage, which then adds it. The stage prompts name each such control.
7. Left for the backend track: `P0-T03`, `P0-T09`, the API half of `P1-T05`, `P7-T14`, every task of `api-builder`, `database-builder`, `whatsapp-automation`, `gateway-builder`, `desktop-packager` and `data-migration`, the phase suites and the phase gates. One exception, in stage F23 only (D-112): the fourth role breaks the typecheck and the role matrix of the API that is already built, so one step of that stage changes the role checks, `EP-ADM-05`, `EP-ADM-06`, the test seed and the role matrix under `apps/api`.

| Stage | Result | Tasks, in order | Builders | Checkers | Marks |
|---|---|---|---|---|---|
| F01 | Workspace, shared helpers, tokens, permission table, typed client, template defaults, web skeleton | P0-T01, P0-T02, P0-T04, P0-T05, P0-T06, P0-T07, P0-T08, P0-T11, P0-T10 | `devops-release`, `contracts-builder`, `design-system-builder`, `auth-security-builder`, `content-writer`, `web-builder` | `code-reviewer` | `[x]`. P0-T10 is marked in F02 |
| F02 | Mock API and mock mode | P0-T12, P0-T13 | `contracts-builder`, `web-builder`, `devops-release` | `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer` | `[x]`; P0-T10 `[m]` |
| F03 | Design-system set-up, motion primitives, the motion gallery | P1-T20, P1-T11 | `design-system-builder`, `motion-builder`, `web-builder` (route) | `responsive-checker`, `code-reviewer` | `[x]` |
| F04 | Design system, part 1, and the component gallery | P1-T09 | `design-system-builder`, `web-builder` (route) | `responsive-checker`, `code-reviewer` | `[x]` |
| F05 | Design system, part 2 | P1-T10 | `design-system-builder` | `responsive-checker`, `code-reviewer` | `[x]` |
| F06 | Signature moments and dashboard motion | P3-T08, P6-T14 | `motion-builder` | `responsive-checker`, `code-reviewer` | `[x]` |
| F07 | Login page, shell, guards, developer pages | P1-T05 (page), P1-T16, P1-T19 | `web-builder` | `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer` | `[m]` |
| F08 | Students, import, settings | P2-T01, P2-T06, P2-T09, P2-T10, P2-T11, P2-T12, P2-T13 | `contracts-builder`, `web-builder` | `responsive-checker`, `code-reviewer` | P2-T01, P2-T06 `[x]`; the rest `[m]` |
| F09 | Classes and fees | P3-T01, P3-T09, P3-T10, P3-T11, P3-T12, P3-T13, P3-T14, P3-T15 | `contracts-builder`, `web-builder` | `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer` | P3-T01 `[x]`; the rest `[m]` |
| F10 | WhatsApp screens | P4-T01, P4-T02, P4-T15, P4-T16, P4-T17 | `contracts-builder`, `web-builder` | `responsive-checker`, `code-reviewer` | P4-T01, P4-T02 `[x]`; the rest `[m]` |
| F11 | Groups, Road Safety Class, reminders, announcements | P5-T01, P5-T10, P5-T11, P5-T12, P5-T13, P5-T14 | `contracts-builder`, `web-builder` | `responsive-checker`, `code-reviewer` | P5-T01 `[x]`; the rest `[m]` |
| F12 | Money, staff, dashboard, reports | P6-T01, P6-T09, P6-T10, P6-T11, P6-T13 | `contracts-builder`, `web-builder` | `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer` | P6-T01 `[x]`; the rest `[m]` |
| F13 | Owner area: overview, branches, users, the two activity logs | P1-T17, P6-T12 | `web-builder` | `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer` | `[m]` |
| F14 | Whole web app: wording, all 34 screens at every width, end-to-end flows on the mock, reviews, fixes, first-load size | P8-T02, P1-T18, P8-T03, P8-T04 (web half) | `content-writer`, then `web-builder`, `design-system-builder`, `motion-builder` for fixes | `responsive-checker`, `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer` | P1-T18 `[x]`; the rest `[m]` |
| F14B | Instructor fees, extra classes and the branch UPI QR (D-073): contracts, mock and web screens | P3-T17, P3-T21, P3-T22 | `contracts-builder`, `web-builder` | `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer` | P3-T17 `[x]`; P3-T21, P3-T22 `[m]` |
| F15 | Android: set-up, mock mode, sign-in, component kit, navigation | P7-T01, P7-T03, P7-T02, P7-T04 | `mobile-builder` | `responsive-checker`, `code-reviewer` | `[m]` |
| F16 | Android: instructor screens, students, payments, dues | P7-T05, P7-T06, P7-T07, P7-T08, P7-T09 | `mobile-builder` | `responsive-checker`, `isolation-and-money-reviewer`, `code-reviewer` | `[m]` |
| F17 | Android: money, staff, groups, Road Safety Class, WhatsApp status, owner overview | P7-T10, P7-T11, P7-T12, P7-T13 | `mobile-builder` | `responsive-checker`, `code-reviewer` | `[m]` |
| F18 | Whole Android app on two screen sizes, reviews, fixes | P7-T15 | `mobile-builder` for fixes | `responsive-checker`, `qa-tester`, `isolation-and-money-reviewer`, `code-reviewer` | `[m]` |
| F19 | Summary and hand-over to the backend track | — | `orchestrator`, `architect` | — | `docs/reports/frontend-summary.md` |
| F20 | Student types, past students, instructor permissions, discount, groups by hand, WhatsApp linked by branch staff (D-090 to D-099): documents, shared rules, mock, web and Android screens | P2-T17, P2-T18, P3-T24, P4-T23, P5-T18, P7-T16 | `orchestrator` builds it in Claude Code (D-099) | `responsive-checker` (one agent, on both apps) | `[m]` |
| F21 | The group at the learner's test: the student is added to the WhatsApp group when marked as passed, with the group shown first; "Add on WhatsApp"; the daily limit of direct adds; no longest batch period (D-102 to D-104): documents, shared rules, mock, web and Android screens | P5-T20, P7-T17 | `orchestrator` builds it in Claude Code (D-104) | none: the scripted screen check at five widths, and the orchestrator looks at the pictures (D-104) | `[m]` |
| F22 | Compulsory student fields (date of birth, application number), the learner's test date, the test lists on the dashboards and the test reminders on WhatsApp (D-105 to D-107, D-112): documents, shared rules, mock, web and Android screens | P2-T19, P2-T20, P7-T18 | `orchestrator` builds it in Claude Code (D-112); the `architect` writes the documents | none: the scripted screen check at five widths, and the orchestrator looks at the pictures (as F21) | `[m]` |
| F23 | Paperwork jobs, the fourth role Vehicle In-charge and the vehicle log (D-108 to D-110, D-112): documents, shared rules, the one catch-up step under `apps/api`, mock, web and Android screens | Added by step F23-S01, when the documents of D-108 to D-110 are written | `orchestrator` builds it in Claude Code (D-112) | `isolation-and-money-reviewer`, `responsive-checker` | `[m]` |
| F24 | Excel downloads on every money page of the web app (D-111, D-112): documents, shared rules and mock, the web app | Added by step F24-S01, when the documents of D-111 are written | `orchestrator` builds it in Claude Code (D-112) | none: the checks of the stage's last step | `[m]` |

Notes on single stages:

- **F01** `git init` is run if the folder is not a repository. No remote is added and nothing is pushed. `P0-T01` is done without `apps/api/wrangler.jsonc`, which is written with `P0-T09`; the `orchestrator` notes this beside the tick.
- **F03** `P1-T20` comes first because the React Bits components of `P1-T11` are installed through `components.json`.
- **F07** Until SCR-DASH and SCR-ADMIN-OVERVIEW exist, `/b/:slug` and `/admin` show a one-card placeholder with the user's name, role and branch. F09 and F13 replace them.
- **F13** `P1-T17` is done here, not after the shell, because SCR-ADMIN-BRANCHES lists the WhatsApp numbers (`EP-ADM-10`, stage F10) and SCR-ADMIN-USERS lists staff records (`EP-STF-01`, stage F08). The central admin mock routes exist since `P0-T12`.
- **F14** `qa-tester` writes the end-to-end specs of `13` section 10 and runs them with `pnpm e2e:mock`. They belong to the phase suites (`P2-T14`, `P3-T16`, `P4-T19`, `P5-T15`, `P6-T15`), which stay open until their API cases exist. `P8-T02` and `P8-T03` are repeated on the real API before go-live.
- **F14B** (D-073) runs after F14. While F14 waits only for the architect's answers (F14-Q-01 to F14-Q-03 in `docs/reports/frontend-F14.md`), F14B may run: it adds controls and touches no open F14 finding. Its steps are the F14B cards in Part B of `frontend-prompt.md`. Its Android half is in F16 (`P7-T05`, `P7-T08`). `P3-T18` to `P3-T20` and `P4-T21` are backend tasks (rule 7).
- **F15 to F18** The Android app runs in Expo Go or an emulator in mock mode (`17` section 4). In `P7-T01` the first screen reads `/api/health` from the mock.
- **From F07, in OpenCode (D-069)** The stages F07 to F19 are run as small steps, one step in one session, from Part B of `frontend-prompt.md`. `docs/reports/frontend-steps.md` lists the steps and holds a tick for each finished one. The last step of a stage does the stage's checks, writes `docs/reports/frontend-F##.md` and marks the stage's tasks here. F07 is finished this way first: its code was written before the tool changed and was neither checked nor committed.
- **F07 and F14 (D-070)** The Playwright set-up that F14 names is done in F07, with the scripted screen check (`17` section 3). From F07 on, a screen task also adds its screens to `e2e/screens.ts`. F14 adds the end-to-end flows of `13` section 10 to the same set-up.

When F19 is done the track is closed: the `orchestrator` returns to rule 1 of section 1, the phases run in their order with the tasks still open, and each `[m]` becomes `[x]` as `17` section 6 says.
