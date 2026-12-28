# Backend prompts for Antigravity

Pulikkal Motor Driving School ERP. These prompts build the **real backend**: the API on Cloudflare Workers (`apps/api`), the two databases, sign-in with Google, the WhatsApp gateway (`apps/wa-gateway`), and the Windows `.exe` shell, finishing with go-live. The web app and the Android app already exist, built on a mock API (`frontend-prompt.md`); this track makes them work against the real thing.

There are 17 stages. Stage B11 (D-113) changes what B07 built. Stage B12 (D-115) adds sign-in with a password to what B01 and B02 built. Stage B12a (D-121) lets the Super Admin give a starting password and reset one, on top of B12. Stage B13 (D-116) adds three alerts and the stage's name in the activity log to what B03 and B08 built. Stage B14 (D-119) adds push notifications for the Android app to what B01, B05 and B08 built, and closes three branch separation faults found by an audit. Stage B15 (D-120) lets staff and the owner delete a student with all their records, the one exception to the rule that money and class rows are permanent, on top of what B03, B04 and B14 built.

The prompts say who does what and how it is checked. Exact tables, endpoints, rules and texts stay in `docs/`. If this file and a document in `docs/` ever differ, the document is right.

**Which tool, from 2026-12-28 (owner).** Claude Code builds `apps/api`, `apps/wa-gateway`, `packages/`, `apps/web`, `apps/desktop` and `docs/`, so stage B12a and the stages after it are run in Claude Code. Antigravity builds `apps/mobile` only, from `android-fix-prompt.md`. The prompts are used in the same way in either tool. Both tools work in this folder at the same time: stage only your own files, and never run `git add -A`, `git stash`, `git reset`, `git checkout` on files, `git rebase` or `git clean` (`docs/14-build-plan.md` section 1).

## 1. How to use this file in Antigravity

1. Open the folder `E:\IMP PROJECT 2\driving` in Antigravity.
2. Start a **new conversation** for each stage, so the agent begins with a clean memory. If your version offers a planning mode, choose it.
3. Give the agent the stage in one of two ways:
   - copy the whole prompt block of the stage and paste it, or
   - type this one line, with the stage number changed: `Read backend-prompt.md and run stage B03 exactly as written there, following its section 5.`
4. The agent will ask to run commands such as `pnpm`, `git`, `npx` and `wrangler`. Allow them.
5. Several stages need something only you can give: an account, a secret, a phone, a sheet. Section 3 below says what and before which stage. Have it ready before you start that stage, or the agent will stop and ask for it.
6. The agent must never invent an account, a password, a secret value or a real phone number. If it offers to guess one, answer no and tell it to read section 5, rule 6.
7. When the stage ends the agent prints a stage report. Open the address under "Look at" (where there is one) and go through the stage's "Look at it yourself" list.
8. Start the next stage only when the report says `done`. One task never holds a stage back: the seven-day test of direct adding to groups (`P5-T21`). It starts in B07 and is closed in whichever stage is open when the seven days end (section 8).

| If this happens | Do this |
|---|---|
| The agent stops with `blocked` and a question about wording, money, an account or something only you can choose | Answer the question |
| It stops with `blocked` because two documents disagree or say nothing | Reply: `Act as architect, settle it with the doc-change skill, then continue the stage.` |
| The conversation gets too long, or the agent loses track | New conversation, then: `Read backend-prompt.md and continue stage B04. Read docs/reports/backend-B04.md and docs/14-build-plan.md first to see what is already done.` |
| The report says `partial` | Read "Not verified" and "Needs from the owner". Give what is asked, then tell it to continue the same stage |
| The agent wants to build a web or Android screen, or skip a check | Reply: `Not in this stage. Read backend-prompt.md section 5.` |
| You want something changed in a finished stage | Say what, in a new conversation. The agent must change the document first (`doc-change` skill), then the code |

## 2. What must be on the computer

Node 22 or later, pnpm, and git (all already in use for the frontend track). Stage B00 adds `wrangler` and the Workers test pool to the workspace; nothing else needs installing by hand before then.

## 3. The track at a glance

| Stage | Phase in `docs/14` | When it is done you can see | Needed from you before this stage |
|---|---|---|---|
| B00 | 0 (rest) | `GET /api/health` answers for real, from a Workers-pool test; CI runs on a push | nothing |
| B01 | 1 (local half) | The two databases, sign-in sessions, the role and branch guards, idempotency and the admin endpoints all pass their tests locally | nothing |
| B02 | 1 (cloud half) | A real Google sign-in works on staging; the `.exe` sign-in hand-off is proved | Cloudflare account; Google Cloud project; private GitHub repo; web address; branch 2's name; your Gmail |
| B03 | 2 | The web and Android apps list, add, edit and bulk-import students against the real API; branch settings save | default fee per licence class and student type; each branch's address and phone as printed |
| B04 | 3 | Classes, payments, refunds, receipts, instructor fee collection and the dashboard work against the real API | nothing |
| B05 | 4 (API half) | The outbox, templates, limits and the gateway protocol exist, proved against a fake WhatsApp provider | nothing |
| B06 | 4 (real half) | A real WhatsApp number is linked on staging and a real message reaches a phone | a VPS; a WhatsApp SIM; a spare number; two test phones |
| B07 | 5 | Batch periods create real WhatsApp groups; marking the learner's test passed places a student and adds them to the group (the link when WhatsApp does not allow it); Road Safety reminders go out | a staff phone per branch for new groups; the usual place and time of the class; the reminder days before a test; the time of day for the test reminders (18:00 unless you say another); a Malayalam speaker to read the two test-reminder templates (P5-T23); the spare number and the two test phones again, one phone set so that only its contacts may add it to groups |
| B08 | 6 | Expenses, salary, the full dashboard, reports and the branch audit log work against the real API | staff salaries; expense categories actually used; the vehicles of each branch (number, name, petrol or diesel); the kinds of paperwork with the fee of each; the Gmail address of each Vehicle In-charge |
| B09 | 7 | The Android app, built on the mock, now runs against staging and passes the device script on two phones | one small and one large Android phone |
| B10 | 8 | The `.exe` is installed, backups work, the owner's own students are imported, and the system goes live | a Windows PC; the existing student sheets; everyone's Gmail; a go-live date |
| B11 | 5 (D-113) | Students are added to their group when enrolled; a group is made from its pasted link; "Check who joined" shows who is in the group | the spare number, two test phones and two test group links, for the real-phone checks only |
| B12 | 1 (D-115) | A person signs in with a Gmail address or a user ID and a password, sets both from the profile menu, and gets a reset link by email | nothing for the build; for one real email, a Resend account made with your Gmail and its API key, typed by you into `.dev.vars` and `wrangler secret put` |
| B12a | 1 (D-121) | You add a person with a starting password; they sign in with it and are asked to choose their own. "Reset password" on the Users page gives a new starting password, unlocks the account and signs the person out everywhere | nothing; stage B12 done first |
| B13 | 6 (D-116) | The alerts bell tells staff and the owner who failed the driving test, who passed and whose licence was issued in the last 7 days; "Recent activity" names each stage in words. The one-tap licence steps and Undo of the student screens work against the real API | nothing |
| B14 | 6 (D-119) | A phone that chose "Turn on" is told within 5 minutes that something needs its owner, with a count and never a name or an amount; nothing at night; nothing about the other branch. Three branch separation faults are closed | nothing for the build; for a real push, your Expo project, the Firebase files given to EAS by you, and a Play or preview build of the Android app |
| B15 | 6 (D-120) | Staff and the owner delete a student with all their records after typing the student's code and a reason; the totals move, the activity log keeps who and why, the owner's phone is told, and no other student's payment can be deleted | nothing; stage B14 done first |

The same tasks, with owners, dependencies and marks, are in `docs/14-build-plan.md`. That copy is the authority.

## 4. The agents

Backend work uses agents the frontend track left idle, plus the usual checkers.

| Agent | What it does in this track | Stages |
|---|---|---|
| `orchestrator` | Runs each stage: hands out the tasks, checks the evidence, marks the plan, writes the stage report | All |
| `architect` | Settles any disagreement between documents; records decisions the owner makes | When needed |
| `database-builder` | Migrations, triggers, seeds, the nightly reconcile job | B00 (none), B01, B03, B04, B08, B12, B12a, B14, B15 |
| `auth-security-builder` | Sessions, headers, idempotency, the role and branch guards, Google sign-in, gateway auth, the permission rows of the vehicle log, sign-in with a password (D-115), the forced change of a starting password (D-121), the two push-token endpoints (D-119) | B01, B02, B04, B05, B08, B12, B12a, B14 |
| `api-builder` | Every module's routes and services | B00, B01, B03 to B05, B07, B08, B10, B12a, B13, B14, B15 |
| `whatsapp-automation` | Outbox, templates, limits, scheduler, gateway pull and ack | B05, B07, B14, B15 |
| `gateway-builder` | The Node/Baileys service on the VPS | B05, B06, B07, B14 |
| `devops-release` | Cloudflare, CI, the VPS, backups, deploys | B00, B02, B06, B09, B10, B12 |
| `desktop-packager` | The Windows `.exe` | B02 (proof only), B10 |
| `content-writer` | Malayalam wording review | B05, B07, B10 |
| `data-migration` | Importing the school's existing students | B10 |
| `web-builder`, `mobile-builder` | Fix a screen only where a stage's recheck finds a real difference from the mock | Recheck steps only |
| `qa-tester` | Matrix suites, phase suites, real-phone tests with the owner | Every stage |
| `isolation-and-money-reviewer` | Branch separation, roles, money, WhatsApp safety | Every phase gate |
| `code-reviewer` | Code against the documents; nothing extra | Every stage |
| `responsive-checker` | The full pass at each phase gate; rechecks a screen when a recheck step changes it | Every phase gate, B09, B10 |

## 5. Standing rules for every stage

These add to `AGENTS.md`; they do not replace it.

1. **Read first, every time:** `AGENTS.md`, `docs/02-architecture.md`, `docs/17-frontend-first.md` section 6, and the rows of the stage's tasks in `docs/14-build-plan.md`. Each row lists more to read under "Read first".
2. **You are the `orchestrator` for the stage.** Hand each task to the agent named. If this tool lists sub-agents with these names (`.agents/agents/`), use them. If it does not, do the step yourself: read `docs/agents/<name>.md` in full, say "Acting as `<name>`", and keep to that agent's folders (`docs/agents/README.md` section 2).
3. **One task at a time**, with `.agents/skills/build-task/SKILL.md`: read, check what the task depends on, plan in five lines, write the named tests first, build, run, self-check, report. A new endpoint follows `.agents/skills/add-endpoint/SKILL.md` in order: `05` first, then shared schema and client, then the `permissions.ts` row, then tests, then queries, service and routes. A new table or trigger follows `.agents/skills/add-migration/SKILL.md`: the document first, one new numbered SQL file, never an edit to an earlier one. The one exception (`docs/03` section 7, D-112): while no database existed outside developers' machines, the first files were edited in place for stage F23 only (the role CHECKs of `P1-T21`, which SQLite cannot change with `ALTER TABLE`), and `P6-T18` was allowed to fold its tables into them in the same way. That time is over at the first staging deploy (`P1-T15`, B02). From then on rule 3 of `03` section 7 holds without exception: every change, including `P2-T21` and `P6-T18`, is a new numbered migration, applied to every branch database.
4. **The documents decide.** Never take a table name, column, endpoint, status code, role or error text from memory when `03`, `04`, `05` or `12` states it. There are four roles: Super Admin, Branch Staff, Instructor and Vehicle In-charge (D-109). A role check names the roles it allows; it is never written as "not an instructor" or "any other role". A new endpoint has its row in `permissions.ts` and is in the generated role and isolation matrices (T-ROLE-01, T-ISO-01) with all four roles.
5. **When two documents disagree or say nothing:** act as `architect`, settle it with the `doc-change` skill, and continue. Stop and ask the owner only when the choice is the owner's, costs money, or needs an account, a real phone or a real secret.
6. **Never create an account, a payment, a real secret value or a real phone link by yourself.** When a stage needs one, stop, show exactly what is needed (the list in section 3), and wait. Once the owner gives it, use it; never invent a placeholder and carry on as if it were real.
7. **No new dependency** beyond `hono`, `drizzle-orm`, `wrangler`, `@cloudflare/vitest-pool-workers`, `@cloudflare/workers-types` (added in B00), `baileys` and a SQLite auth store (added in B05/B06), and anything already in `docs/02` section 2. Check a version against its own documentation or `npm view` before pinning it; never from memory. Anything else needs the `architect`'s approval first.
8. **Stay in your folders** (`docs/agents/README.md` section 2). A builder that needs a change in another agent's folder writes it under "Needs"; the orchestrator gives that change to the owner inside the same stage.
9. **Branch isolation is absolute.** Only `middleware/branch.ts` and `env.ts` may read a `DB_BRANCH_*` or `FILES_*` binding (T-ISO-06, already enforced by the lint rule). Feature code uses `c.var.db` and `c.var.files` only.
10. **Money and class rows are permanent.** Never write an `UPDATE` or `DELETE` against `payments`, `class_log`, `vehicle_logs`, `cash_handovers`, `cash_handover_items` or `audit_log`, except the one documented void update. A `transactions` row linked to a vehicle log entry or to a paperwork job is never edited or voided on its own (`LINKED_ENTRY`): it changes only with its entry (`EP-VEH-04`) or through `EP-JOB-06`. Never write `students.paid_paise` or `students.completed_classes` from application code; the triggers of `03` own them.
11. **One batch per change.** Every write that touches more than one row is a single `db.batch()`, including its audit row and any outbox row (`AGENTS.md` rules 4 to 6).
12. **WhatsApp never blocks work.** Only `enqueue()` inserts into `wa_outbox`, inside the caller's batch, with a unique `dedupe_key`. A payment is saved even when the gateway is down.
13. **Real databases in tests, always.** API tests run the Workers pool against local D1 built from the real migration files, never a mocked database (`13` section 1, rule 1). The default test clock is `2026-12-20T04:30:00Z` unless a case sets another.
14. **`[m]` becomes `[x]` through evidence, not assumption.** For a screen task the frontend track marked `[m]`, follow `docs/17` section 6: run the app against the real API, repeat the task's acceptance line, fix any real difference in the screen or the mock (schema changes only through `doc-change`), then re-run the same end-to-end spec with `pnpm e2e`. Only then does the mark change to `[x]`.
15. **Check for real.** Run the commands and give the numbers. Call the endpoint (`curl`, or the built app against `wrangler dev` or staging) and show the answer. Write what you could not verify under "Not verified"; never write that something works when you did not run it. The cases a task must pass are in the "Acceptance" column of its row in `docs/14-build-plan.md`. A stage's CHECKS list repeats them; where the two differ, `docs/14` is right. A case that needs an endpoint of a later stage is run in that later stage: never build an endpoint early to make a case pass.
16. **Keep the stage report up to date.** After each task append its result to `docs/reports/backend-B##.md`, so a new conversation can continue the stage.
17. **Ending a stage.** `pnpm lint`, `pnpm typecheck` and `pnpm test` pass for the whole workspace (the `13` section 13 definition of done, items 1 to 8). Every checker named has reported in `docs/reports/backend-B##-<agent>.md`. Every `must fix` finding is closed and re-checked. The orchestrator marks the tasks in `docs/14-build-plan.md` with today's date. Commit locally with the task IDs in the subjects (`P1-T07: branch resolver`).
18. **Stop after the stage.** Do not start the next one.

The stage report, printed at the end and saved as `docs/reports/backend-B##.md`:

```text
Stage:            B03
Result:           done | partial | blocked
Tasks:            P2-T02 [x] 2027-01-10
Built:            what now exists, in plain words
Commands:         pnpm test → 412 passed, 0 failed · pnpm lint → clean · pnpm typecheck → clean
Verified live:    endpoints actually called, against what (wrangler dev / staging), and the result
Checker findings: must fix 2 (closed 2) · should fix 4 (open 1, listed)
Decisions:        none | the new D- numbers, one line each
Not verified:     what could not be run or seen, and why
Needs from owner: nothing | exactly what
Look at:          http://127.0.0.1:8787/api/health (after `wrangler dev`), or the staging address
```

## 6. The stage prompts

### B00 · API skeleton, CI, Phase 0 gate

**You will see:** `pnpm dev` starts a real API beside the web app; the placeholder page shows `/api/health`'s real answer instead of the mock's; a push to GitHub runs install, lint, typecheck and test.

```text
STAGE B00 · API skeleton, CI, Phase 0 gate
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/02-architecture.md.

GOAL
A Hono app on Cloudflare Workers that answers one real endpoint, tested with the Workers pool against
local D1, plus continuous integration. This closes Phase 0.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 3)
1. orchestrator      Read docs/14 sections 1 to 3. State the plan in five lines.
2. api-builder        P0-T09 API skeleton
3. devops-release     P0-T03 CI and the secret pre-commit check
4. web-builder         Re-check P0-T10 against the real API (docs/17 section 6)
5. code-reviewer       P0-GATE
6. orchestrator        Marks, stage report, local commit

READ FIRST
docs/02 §3, §5 · docs/05 EP-AUTH-06 · docs/13 §1 · docs/12 §9 · docs/15 §5

BUILD, IN DETAIL
P0-T09 (api-builder)
- apps/api/package.json (@pulikkal/api), apps/api/wrangler.jsonc with the three database bindings
  (DB_CENTRAL, DB_BRANCH_PULIKKAL, DB_BRANCH_BRANCH2), two bucket bindings (FILES_PULIKKAL,
  FILES_BRANCH2) and the static-assets settings of docs/02 §4.1 and docs/15 §5 — this was deferred
  from P0-T01 (docs/14 note on F01).
- vitest.config.ts using @cloudflare/vitest-pool-workers; confirm its version against the installed
  Vitest (workspace is on 3.2.x) before pinning it, and record the chosen version in docs/13 §1.
- src/index.ts (the Hono app, route mounting, a stub scheduled()), src/env.ts (binding types),
  src/lib/time.ts (a clock the tests can set, default 2026-12-20T04:30:00Z), src/lib/ids.ts (the uid
  helper), and EP-AUTH-06 (GET /api/health, public, { ok: true, time }).
- Add the api package to the root vitest.config.ts projects list; make pnpm dev also run wrangler dev
  beside the web dev server (AGENTS.md "Commands").
P0-T03 (devops-release)
- .github/workflows/ci.yml: install, lint, typecheck, test on every push.
- A pre-commit hook that refuses a commit containing a string in the GATEWAY_SECRET format (docs/12 §9).
- The static secret scan of T-SEC-04 runs as a lint step.
- If this repository has no GitHub remote yet, build and test the hook locally and report the "push"
  half as not verified; do not create a remote yourself (rule 6).

RECHECK (docs/17 §6)
- P0-T10: with wrangler dev and the web dev server both running, open the placeholder page and confirm
  it shows the real /api/health answer, not the mock's. Mark P0-T10 [x].

CHECKS
- pnpm --filter api test (Workers pool, local D1) passes with no migrations yet (the skeleton has none).
- curl http://127.0.0.1:8787/api/health answers { "ok": true, "time": "..." }.
- pnpm lint, pnpm typecheck for the whole workspace.
- code-reviewer: wrangler.jsonc bindings match docs/02 §4.1 exactly; no file outside middleware/branch.ts
  and env.ts references a binding name yet (none exist to misuse). Report: docs/reports/backend-B00-code-reviewer.md.

DO NOT
- Add a database, a migration, or sign-in in this stage. Those are B01 and B02.
- Create a Cloudflare or GitHub account. If none exists, report what is needed and stop at that point.

DONE WHEN
Every check passes and no must fix is open. P0-T09, P0-T03 are marked [x]; P0-T10 is marked [x] with
today's date; P0-GATE is marked [x]. docs/reports/backend-B00.md is written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Run `pnpm dev` (now starting both `wrangler dev` and the web server). Open the placeholder page: it shows the real health answer.
- `curl http://127.0.0.1:8787/api/health` from a terminal.

**Needed before this stage:** nothing.

### B01 · Databases, sessions, guards, idempotency, admin endpoints (local)

**You will see:** nothing new in a browser yet — this stage is tested entirely with commands and `curl`. It proves sign-in, roles, branch isolation and idempotency all work against real local databases, without needing Google or Cloudflare accounts.

```text
STAGE B01 · Databases, sessions, guards, idempotency, admin endpoints (local)
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/02-architecture.md.

GOAL
Every request is tied to one branch and one role, read from a real local database built by the real
migration files. The Super Admin can add users through the central admin endpoints. Nothing here needs
an account.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 4)
1. orchestrator            Read docs/14 section 4 (P1-T02 to P1-T04, T06 to T08, T13, T14).
2. database-builder        P1-T02 central database
3. database-builder        P1-T03 branch database
4. auth-security-builder   P1-T04 sessions and guards
5. auth-security-builder   P1-T06 role guard
6. auth-security-builder   P1-T07 branch resolver
7. auth-security-builder   P1-T08 idempotency
8. api-builder             P1-T13 central admin endpoints
9. qa-tester                P1-T14 matrix suites and the test seed
10. code-reviewer
11. orchestrator            Marks, stage report, local commit

READ FIRST
docs/03 §2 to §7 · docs/02 §4 to §6.6 · docs/05 §1, §2, §5, EP-AUTH-03 to 05 · docs/06 §6 (template
bodies for the branch seed) · docs/12 §1, §2, §4, §5, §6, S1, S9 · docs/13 §1, §2, §3

BUILD, IN DETAIL
P1-T02 (database-builder)
- apps/api/migrations/central/0001_init.sql and 0002_seed.sql from docs/03 §2 and §7, src/db/central.schema.ts
  (Drizzle, hand-reviewed SQL, no migration generator), scripts/ with seed:super-admin.
P1-T03 (database-builder)
- apps/api/migrations/branch/0001_init.sql, 0002_triggers.sql, 0003_seed.sql (template bodies generated
  from packages/shared/src/template-defaults.ts, not retyped), src/db/branch.schema.ts, from docs/03 §3
  to §7. docs/03 already carries the columns and tables of D-073 and of D-090 to D-103; write them in now rather
  than leaving them for a later migration, and tell architect this folds P2-T15 and P3-T18 into 0001_init
  so those later tasks can be marked as already done when their stage is reached.
P1-T04 (auth-security-builder)
- lib/session.ts (token and hash, sliding expiry), middleware/error.ts (thrown AppError → the shared
  error shape), headers.ts (security headers, cross-site check for cookie-authenticated non-GET),
  session.ts (cookie sid or Authorization: Bearer → c.var.user), modules/auth/ with EP-AUTH-03 to 05 and
  the test-only sign-in route (registered only when ENV is local).
P1-T06 (auth-security-builder)
- middleware/role.ts: looks up the route's endpoint ID in packages/shared/src/permissions.ts; a route
  that registers with no ID fails at startup, not silently.
P1-T07 (auth-security-builder)
- middleware/branch.ts, the only file that reads a DB_BRANCH_* or FILES_* binding: the X-Branch rules of
  docs/02 §4.2, setting c.var.db and c.var.files; a central admin_audit_log row on a forbidden attempt.
P1-T08 (auth-security-builder)
- middleware/idempotency.ts: the Idempotency-Key header, an idempotency_keys row written inside the
  caller's batch, replay (Idempotent-Replay: true), and the conflict answer for two different bodies
  under one key.
P1-T13 (api-builder)
- modules/admin/ with EP-ADM-01 to 06 and 08; lib/audit.ts (the shared helper every module's batch calls).
P1-T14 (qa-tester)
- apps/api/test/seed.ts matching docs/13 §2 exactly (both branches, all named users); test/matrix/isolation.test.ts
  and roles.test.ts, generated from permissions.ts so a route added later without a row fails the suite.

CHECKS
- pnpm --filter api test: T-OPS-01 (both halves), the API part of T-OPS-07, T-AUTH-05 to 07, 10 to 14,
  T-SEC-02, T-VAL-01, 05, T-CLS-11, T-FEE-11, T-ROLE-01, 02, 09, T-ISO-01 to 03, 06, 10, and T-ISO/T-ROLE
  generated over every route that exists.
- scripts/seed:super-admin run against a local D1 actually adds a row; show it.
- curl against wrangler dev: a request with no session → 401 UNAUTHENTICATED; the test sign-in route
  signs in owner@test, staff.a@test and instructor.a@test (docs/13 §2); an admin route as staff.a@test →
  403 FORBIDDEN; a branch route with the wrong X-Branch as staff.a@test → 403 BRANCH_FORBIDDEN, and the
  central audit log gets a row.
- isolation-and-money-reviewer is not run as a separate pass here; its checks are inside P1-T14's suites
  and are repeated in full at P1-GATE (B02).
- code-reviewer: no file outside middleware/branch.ts and env.ts references a branch binding (T-ISO-06);
  every write in P1-T13 is one db.batch() with its audit row. Report: docs/reports/backend-B01-code-reviewer.md.

DO NOT
- Call Google, or write anything that assumes a Cloudflare account exists. Everything here runs against
  local D1 with wrangler dev or the Workers-pool test runner.
- Build EP-AUTH-01/02 (real Google sign-in) — that is B02.

DONE WHEN
Every check passes and no must fix is open. P1-T02, T03, T04, T06, T07, T08, T13, T14 are marked [x]
with today's date. docs/reports/backend-B01.md is written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Run `pnpm --filter api test` and read the counts.
- With `wrangler dev` running, `curl` the admin branches endpoint as different test users and see the 401/403 answers change correctly.

**Needed before this stage:** nothing.

### B02 · Accounts, Google sign-in, staging, the `.exe` proof, Phase 1 gate

**You will see:** a real Google sign-in on the staging web address; the web and Android apps (already built) now sign in for real; a minimal `.exe` opens the system browser and ends up signed in.

```text
STAGE B02 · Accounts, Google sign-in, staging, the .exe proof, Phase 1 gate
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/15-setup-deploy-operations.md.

GOAL
People sign in with their own Google account. Staging exists and the owner can reach it. The Windows
sign-in hand-off is proved once in a minimal shell (V-6). This closes Phase 1.

NEEDED FROM THE OWNER BEFORE THIS STAGE
Cloudflare account; a Google Cloud project; a private GitHub repository; a web address (own domain or
the free workers.dev one); the second branch's name; your own Gmail address (docs/14 §14, docs/15 §1).
If any of these is missing, stop at the matching task and report blocked with exactly what is needed.

CLOUDFLARE ACCESS (decided by the owner)
The owner's Cloudflare account is "Pulikkalmotors@gmail.com's Account", account id
458542126119633149caeb517bcf3f71. Use ONLY this account. Do not use any OAuth login of `wrangler login`
(an old session may be signed in to another account: run `npx wrangler logout` first). Wrangler reads
CLOUDFLARE_API_TOKEN from `apps/api/.env`, which the owner creates by hand and git ignores; set
CLOUDFLARE_ACCOUNT_ID=458542126119633149caeb517bcf3f71 there too, or export it for the session. Check with
`npx wrangler whoami` that it names that account before creating anything. Never print, log, copy or
commit the token, never put it in `wrangler.jsonc`, a test, a report or a client bundle (section 5 rule 6).
If `apps/api/.env` or the token is missing, stop and report blocked. R2 must be enabled once in the
Cloudflare dashboard by the owner (it may ask for a payment method); if `wrangler r2 bucket list` says R2 is
not enabled, stop at that task and report blocked. For the CI secret (P1-T15) the owner adds the token to
the GitHub repository secrets by hand; the agent only says where.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 4)
1. orchestrator             Confirm every item above is in hand before starting.
2. devops-release with the owner   P1-T01 accounts and cloud resources
3. auth-security-builder    P1-T05 (API half) Google sign-in
4. desktop-packager         P1-T12 minimal .exe sign-in proof
5. devops-release           P1-T15 staging deploy
6. web-builder               Re-check P1-T16, P1-T17, P1-T19 against the real API
7. qa-tester, isolation-and-money-reviewer, code-reviewer, responsive-checker   P1-GATE
8. orchestrator              Marks, stage report, local commit

READ FIRST
docs/15 §1, §3, §4, §6 · docs/02 §6, §9 · docs/12 §4, §9 · docs/05 EP-AUTH-01, EP-AUTH-02 · docs/11 §5, §13

BUILD, IN DETAIL
P1-T01 (devops-release, with the owner doing the interactive steps)
- The owner creates the Google OAuth client of type "Web application" (docs/15 §3) and the GitHub repo;
  the agent runs npx wrangler login (interactive, the owner signs in), then creates the staging and
  production D1 databases and R2 buckets of docs/15 §4.2 and adds their bindings, variables and the
  GATEWAY_SECRET to apps/api/wrangler.jsonc and via wrangler secret put.
- Verify with wrangler d1 list and wrangler r2 bucket list that every resource named in docs/15 §4 exists.
P1-T05, API half (auth-security-builder)
- lib/google.ts (token verification against Google's key set), modules/auth/ EP-AUTH-01 for web, Android
  and desktop, EP-AUTH-02. Check the Google lines of the Content-Security-Policy against Google's current
  sign-in guidance before fixing them (do not copy a CSP line from memory).
P1-T12 (desktop-packager)
- A minimal apps/desktop/ shell: the loader page, the system-browser hand-off of docs/11 §5, nothing else.
  On a Windows test PC, open it, complete a real Google sign-in against staging, and confirm the window
  ends signed in. Report the result for V-6 to architect.
P1-T15 (devops-release)
- ops/ deploy script; migrations run on the three staging databases; the first Super Admin seeded with
  the owner's Gmail. This is the first deploy: from now on every database change is a new numbered
  migration (section 5, rule 3).
P1-T21 (already done)
- The fourth role in the API (D-109, D-112) was built in stage F23, in commits bc5a54a and 5ec4f01:
  vehicle_incharge in the role CHECKs, EP-ADM-05 and EP-ADM-06 with the staff_id rules, the test seed
  (vehicle.a@test), the role matrix. Do not build it again. Confirm it by running T-ROLE-20 and T-ROLE-01.
  The test sign-in route and every matrix now know four roles; the Vehicle In-charge's own Google sign-in
  (EP-AUTH-01) must work like any other role.

RECHECK (docs/17 §6)
- P1-T16 (app shell, route guards, branch switcher), P1-T17 (Super Admin screens), P1-T19 (developer
  pages): open each against staging signed in as each test role; fix any real difference; re-run the
  matching e2e spec with pnpm e2e (not e2e:mock). Mark each [x].

CHECKS
- wrangler d1 list and wrangler r2 bucket list show every resource of docs/15 §4.
- T-AUTH-01 to 04, 08, 09; T-E2E-01; a real Google sign-in completes on a local run against staging.
- T-ROLE-20 and T-ROLE-01 with four roles. Every endpoint added from B03 on is also in the generated
  role and isolation matrices (section 5, rule 4).
- T-OPS-01 in apps/api/test/db/migrations.test.ts still lists the old seed (8 settings keys, 11 expense
  categories, 10 templates). docs/13 now sets 11 settings keys, 12 expense categories and 12 templates.
  The test is updated in the same task as the migration that changes the seed: P2-T21 (B03) gives
  9 settings keys and 12 templates, P6-T18 (B08) gives 11 settings keys and 12 categories. Never earlier,
  and never by loosening the test.
- T-OPS-06 on staging; the owner signs in with Google at the staging /admin/login.
- isolation-and-money-reviewer and responsive-checker run their full phase-gate pass now (not just the
  matrix suites of B01): branch switching, role visibility, and every screen at 360/768/1280/1920 px
  against the real staging API. Reports: docs/reports/backend-B02-isolation-and-money-reviewer.md,
  backend-B02-responsive-checker.md.

DO NOT
- Guess a Google Cloud project ID, client ID, Cloudflare account ID or any secret value. Ask the owner
  for the exact value, or ask them to run the interactive command themselves and report back what it
  produced.
- Build the full Windows shell (apps/desktop in full) — that is B10. This is a proof only.

DONE WHEN
Every check passes and no must fix is open. P1-T01, T05 (API), T12, T15 are marked [x]; P1-T21 is
marked [x] (done in F23, confirmed here); T16, T17, T19 are marked [x] with today's date; P1-GATE
(P1-T01 to P1-T21) is marked [x]. docs/reports/backend-B02.md is written and the
work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Open the staging web address and sign in with your own Google account.
- Run the minimal `.exe` shell on a Windows PC and watch it open your browser, then return signed in.

**Needed before this stage:** Cloudflare account, Google Cloud project, private GitHub repo, web address, branch 2's name, your Gmail.

### B03 · Students, import, files, settings, Phase 2 gate

**You will see:** the student list, form, profile, bulk import and branch settings — all already built on the mock — now read and write a real branch database.

```text
STAGE B03 · Students, import, files, settings, Phase 2 gate
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/04-business-rules.md.

GOAL
Staff can add, find, edit, archive and bulk-import students, and change branch settings, for real. This
closes Phase 2.

NEEDED FROM THE OWNER BEFORE THIS STAGE
Default fee for each licence class and each student type; each branch's address and phone as they
should print (docs/14 §14).

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 5)
1. orchestrator        Read docs/14 section 5 (P2-T02 to T05, T07, T08, T14 to T16, T19 to T21).
2. database-builder     P2-T21 — run first: a new numbered migration (D-105 to D-107)
3. api-builder          P2-T02 settings endpoints
4. api-builder          P2-T03 staff records
5. api-builder          P2-T04 students: create, read, update
6. api-builder          P2-T05 students: list, search, archive, history, stages, test date
7. api-builder          P2-T07 import validate and commit
8. api-builder          P2-T08 files
9. database-builder     P2-T15 — report as already satisfied by 0001_init (B01), with the exact rows
10. api-builder         P2-T16 student types, standard fee, discount, past students
11. qa-tester           P2-T14 Phase 2 suites
12. web-builder          Re-check P2-T09 to T13, T17, T18 against the real API; P2-T19 is confirmed
                         (below); P2-T20 is rechecked for the date-of-birth fields only
13. qa-tester, isolation-and-money-reviewer, code-reviewer, responsive-checker   P2-GATE
14. orchestrator         Marks, stage report, local commit

READ FIRST
docs/03 §3.1 to §3.4, §3.9, §4, §5, §7 · docs/04 §0, §1, §8, BR-STU-15, 16, BR-STU-20, 21, BR-FEE-18 ·
docs/05 §3, §7, §8, §14, §17 · docs/12 §3, §8 · docs/13 §2, §4 · docs/16 D-105 to D-107, D-112

BUILD, IN DETAIL
P2-T21 (database-builder) — FIRST, before any endpoint. A new numbered migration in migrations/branch/
  (section 5, rule 3; never an edit to 0001_init): students.learners_test_date with its index; the
  setting test_reminder with its default (enabled, send_time 18:00); the two new template kinds in the
  check of wa_templates, with their seeded bodies generated from template-defaults.ts; the seed of
  docs/13 §2 for D-105 to D-107 (dates of birth, application numbers, A08 with no date of birth, A11
  with no application number, the learner's test dates of A07 and A12). Update T-OPS-01 in the same
  task: 9 settings keys and 12 templates. Run the migrations on an empty and on a seeded database.
  Student answers (Student, StudentRow, StudentLite) carry learners_test_date from this stage, null
  until EP-STU-21 exists (B07, P5-T22); the shared schema is strict and the apps already read it.
  Every test request that adds a student now sends dob (BR-STU-02, D-105), because the shared schema
  of P2-T19 already requires it. docs/14 places the API rules of D-105 and D-106 in P5-T22, which is B07
  (Phase 5), although EP-STU-02, 04 and 08 are built here: build those endpoints here as the tasks say,
  and leave no_app_no, APP_NO_REQUIRED, the dob rules of EP-STU-04 and EP-STU-21 to B07; do not build
  them early.
P2-T19 is the contracts and the mock, built in stage F22; nothing to build, only confirm that the API's
  answers match the shared schemas.
P2-T02 (api-builder) — EP-SET-01, EP-SET-02 with the per-key roles of docs/03 §3.1.
P2-T03 (api-builder) — EP-STF-01 to 04 (salary comes in B08).
P2-T04 (api-builder) — EP-STU-02 to 04, the student-code counter pattern, the initial payment in one batch.
P2-T05 (api-builder) — EP-STU-01, 05, 06, 08, 14, EP-DASH-04, and the instructor's cut-down shape of
  docs/12 §3 (BR-STU-13, 15 — no fee total, discount, payment, note or message, D-101 removed documents too).
P2-T07 (api-builder) — EP-STU-09, EP-STU-10, opening mode, the repeat-safe chunk (settles V-2: report the
  chunk size D1 actually accepts to architect).
P2-T08 (api-builder) — EP-FILE-01, EP-FILE-02, lib/r2.ts. Student documents were removed (D-101): purpose
  is bill or payment_qr only. Do not add a document purpose or a student_documents table.
P2-T15 (database-builder) — check: docs/03 already has the three student types, licence_no,
  licence_issued_on, discount_paise/reason, the five instructor switches, wa_added_at, the class trigger
  and the licence index, all written into 0001_init at B01. Confirm by grep and by running the migration
  on an empty database; if anything is missing, add it now in a new numbered migration, never by editing
  0001_init. Seed rows A13 to A16 and the permission seed (docs/13 §2) go in here if not already seeded.
P2-T16 (api-builder) — EP-STU-01/02/04 changed for the three types and discount; EP-STU-16, EP-STU-17 new
  (BR-STU-15, 16, BR-FEE-18).
P2-T14 (qa-tester) — apps/api/test/students/, e2e/students.spec.ts covering every case named in this phase.

RECHECK (docs/17 §6)
- P2-T20 (stage F22, the web screens for D-105 to D-107) is built on the mock and stays [m]. Here
  recheck only its date-of-birth fields (the student form and the instructor's "Add student") against
  the real API. Its other parts need EP-STU-21 and the test lists (B07, B08), so P2-T20 is closed
  together with T-E2E-21 in B08. Name it in the stage report as the one open recheck.
- P2-T09 to T13 (students list, form, profile, bulk import, settings screens) and P2-T17/T18 (the D-090
  to D-097 contracts, mock and screens from stage F20): against the real API now. The profile's Documents
  tab no longer exists (D-101) — confirm the real API agrees (P2-T08 has no document endpoints) rather
  than re-adding anything.
- "Mark learner's test passed" on the list and on the profile needs EP-STU-07 and EP-STU-20, which are
  B07. It cannot work yet: leave it for the recheck of P5-T11 and P5-T20 there.

CHECKS
- pnpm --filter api test: T-STU-01 to 10, 13 to 15, 17, 20 to 28, the history part of T-STU-19, T-VAL-02
  to 04, T-IMP-02 to 06, 08, 09, T-FILE-01, 02, T-ISO-04, 05, T-ROLE-03, 04, 07, 10, 11, T-SAL-08,
  T-DSH-10, 13, T-OPS-01 with 9 settings keys and 12 templates (P2-T21), the migrations on an empty
  and on a seeded database.
- Not in this stage, because their endpoints come later: T-STU-11, 12 and T-STU-31 to 35 (B07);
  T-STU-16, the messages part of T-STU-19 and T-IMP-07 (B05); T-STU-29, 30 (B04); T-DSH-14 (B08).
- Bulk-import a real .csv and .xlsx through the built app against the real API end to end.
- pnpm e2e (not e2e:mock): T-E2E-06 and T-E2E-16; T-E2E-02 without its Messages-tab check and the staff
  part of T-E2E-14 (the rest of both is B05).

DO NOT
- Reintroduce EP-STU-11/12/13 or a student_documents table (D-101).
- Guess a default fee or branch address — stop and ask if the owner has not given it yet.

DONE WHEN
Every check passes and no must fix is open. P2-T02 to T05, T07, T08, T14 to T16, T21 are marked [x];
T09 to T13, T17, T18 are marked [x] with today's date; P2-T19 is confirmed as built in F22; P2-T20 stays
[m] until B08 and the report says so. P2-GATE covers P2-T01 to P2-T21: every check of the gate is run
here and the gate is marked [x] here, so B04 can start; P2-T20 is the one task carried to B08 as [m], and
the B03 report names it as the open item. docs/reports/backend-B03.md is written and the
work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Add a student in the built app against staging; refresh the page; it is still there.
- Bulk-import a real spreadsheet and watch the rows appear.

**Needed before this stage:** default fees, branch address and phone.

### B04 · Classes, fees, instructor collection, dashboard, Phase 3 gate

**You will see:** the +1 class tick, a real payment and receipt, cancel and refund, instructors collecting their own students' fees and adding extra classes, and the first dashboard — all against the real API.

```text
STAGE B04 · Classes, fees, instructor collection, dashboard, Phase 3 gate
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/04-business-rules.md.

GOAL
Instructors count classes; staff take payments, cancel, refund and print receipts; instructors collect
their own students' fees and extra-class fees in cash; the dashboard shows fee income. This closes Phase 3.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 6)
1. orchestrator        Read docs/14 section 6 (P3-T02 to T07, T16, T18 to T20, T23).
2. api-builder          P3-T02 class log
3. api-builder          P3-T03 instructor dashboard
4. api-builder          P3-T04 payment list, receipt data, dues
5. api-builder          P3-T05 record a payment
6. api-builder          P3-T06 cancel and refund
7. api-builder          P3-T07 dashboard, first version
8. database-builder     P3-T18 — report as already satisfied by 0001_init (B01), with the exact rows
9. api-builder          P3-T19 fees taken by instructors, cash hand-overs
10. api-builder, auth-security-builder   P3-T20 extra classes, branch QR
11. api-builder, auth-security-builder   P3-T23 instructor permissions, stage, enrolment
12. qa-tester           P3-T16 Phase 3 suites
13. web-builder          Re-check P3-T09 to T15, T21, T22, T24 against the real API
14. qa-tester, isolation-and-money-reviewer, code-reviewer, responsive-checker   P3-GATE
15. orchestrator         Marks, stage report, local commit

READ FIRST
docs/04 §2, §3, BR-CLS-11, BR-FEE-15 to 18, BR-STU-13, 17 to 19 · docs/05 §9, §10, §17 · docs/03 §3.1,
§3.4, §3.5, §3.9, §4 · docs/12 §2, §6, S17 · docs/13 §5.2, §5.3

BUILD, IN DETAIL
P3-T02 (api-builder) — EP-CLS-01, EP-CLS-02; the total-classes change goes through EP-STU-04.
P3-T03 (api-builder) — EP-DASH-02 (BR-DSH-04).
P3-T04 (api-builder) — EP-PAY-01, EP-PAY-04, EP-PAY-06 (BR-FEE-08, 14).
P3-T05 (api-builder) — EP-PAY-02 (BR-FEE-01 to 05); the one-batch rule is load-bearing here.
P3-T06 (api-builder) — EP-PAY-05, EP-PAY-03 (BR-FEE-06, 07, 09); never update or delete a payment row,
  only append a cancel/refund row that the balance trigger accounts for.
P3-T07 (api-builder) — EP-DASH-01 first version: fee income, student counts, outstanding and recent
  activity (BR-DSH-01 to 03, BR-FEE-09). There is no "tests soon": the two test lists that replaced it
  (D-107) are P6-T16, B08.
P3-T18 (database-builder) — check: docs/03 already has payments.collected_by_staff_id with its guard,
  cash_handovers and cash_handover_items with their triggers, the extra_classes template kind and the
  new setting defaults, all written into 0001_init at B01. Confirm by grep and by running the migration;
  add only what is genuinely missing, in a new numbered migration.
P3-T19 (api-builder) — EP-PAY-09 to EP-PAY-12 (BR-FEE-15, 17); the collected_by_staff_id filter of EP-PAY-01.
P3-T20 (api-builder + auth-security-builder for the permission rows) — EP-CLS-03, EP-SET-03, StudentLite
  with balance_paise and extra_class_fee_paise, payment_qr in EP-SET-01 and EP-FILE-01 (BR-CLS-11,
  BR-FEE-16, BR-STU-13).
P3-T23 (api-builder + auth-security-builder for the permission checks) — the five instructor switches in
  EP-STF-04 (Super Admin only), instructor in EP-AUTH-04, the switch checks in EP-PAY-09 and EP-CLS-03,
  EP-STU-18, EP-STU-19, enrol_options in EP-SET-01, the instructor's list without past students
  (BR-STU-17 to 19). StudentLite carries learners_passed_on (docs/05 §3). The answer of EP-STU-18 has
  `placement` and `unplaced` (D-103); groups do not exist until B07, so in this stage both are always
  null. Do not leave the two fields out: the shared schema is strict and the apps already read them.
  APP_NO_REQUIRED on EP-STU-18 (BR-STU-20, D-105) comes with P5-T22 in B07, not here.
P3-T16 (qa-tester) — apps/api/test/classes/, test/payments/, e2e specs; T-E2E-03 to 05, 15 and 17 at
  three widths.

RECHECK (docs/17 §6)
- P3-T09 to T15 (instructor screens, classes tab, payment form, payments list, receipt, dues, dashboard)
  and P3-T21, T22, T24 (D-073 and D-092 to D-094 screens: Collect, Add extra class, Cash with
  instructors, the permissions card) against the real API now.
- SCR-DASH now shows the two test lists (D-107) in place of "tests soon", which the screen of P3-T15 once
  showed. They come from P6-T16 (B08): here recheck the fee and student cards and the recent activity
  only, and do not build the lists early.
- The instructor's Progress dialog reads EP-STU-20 when "Learner's passed" is chosen. That endpoint is
  B07 (P5-T04). Until then the dialog says that the WhatsApp groups could not be loaded and still saves,
  and the answer of EP-STU-18 carries no placement. This is expected here: do not build EP-STU-20 or
  EP-STU-07 in this stage, and do not change the dialog.

CHECKS
- pnpm --filter api test: T-CLS-01 to 15, T-DSH-02 without its test lists, T-DSH-03, 04 and the fee
  figures of T-DSH-01, T-FEE-01 to 08,
  10 to 14, 18 to 28, T-VAL-06, T-ROLE-04 to 06, 10, 13 to 17, T-STU-29, 30, and T-OPS-01 again.
- Not in this stage: T-FEE-09 (it needs the outbox, B05) and T-FEE-15 to 17 (reminders, B07).
- Record a real payment, open the receipt, print-preview it (T-E2E-03); cancel it with a reason and see
  the balance return (T-E2E-04); as an instructor collect a student's own fee and add an extra class,
  and confirm no other money field reaches that session (isolation-and-money-reviewer, network tab).
- Double-submit "Save payment" against the real API: one payment, confirmed by idempotency (P1-T08).

DO NOT
- Let any code outside the triggers of 03 change paid_paise or completed_classes.
- Let an instructor's answer carry any money field beyond balance_paise and extra_class_fee_paise, or
  any note, discount, past-student flag or licence number.

DONE WHEN
Every check passes and no must fix is open. P3-T02 to T07, T16, T18 to T20, T23 are marked [x]; T09 to
T15, T21, T22, T24 are marked [x] with today's date; P3-GATE is marked [x]. docs/reports/backend-B04.md
is written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- As the instructor, tap +1 on a real student and watch the ring and the server's count agree after a refresh.
- Record a payment, print the receipt, then cancel it and see the balance return.

**Needed before this stage:** nothing.

### B05 · WhatsApp core, API half

**You will see:** nothing on a real phone yet. This stage proves the whole outbox, template and gateway-protocol machinery against a fake provider, so B06 only has to swap in the real one.

```text
STAGE B05 · WhatsApp core, API half
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/06-whatsapp-automation.md.

GOAL
Every message a student or payment action should queue does queue, with the right template, dedupe key
and priority, and can be pulled and acknowledged through the gateway protocol by a fake provider. No real
WhatsApp account is needed for this stage.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 7)
1. orchestrator           Read docs/14 section 7 (P4-T03 to T09, T13, T14, T18, T19, T21, T22).
2. whatsapp-automation     P4-T03 senders and limits
3. whatsapp-automation     P4-T13 templates
4. whatsapp-automation     P4-T04 enqueue()
5. whatsapp-automation     P4-T06 limits and the estimate endpoint
6. auth-security-builder   P4-T07 gateway authentication
7. whatsapp-automation     P4-T08 pull and acknowledge
8. gateway-builder         P4-T09 gateway service (fake provider only)
9. whatsapp-automation     P4-T14 outbox endpoints and scheduler steps 1 and 2
10. api-builder            P4-T05 messages wired into students and payments
11. whatsapp-automation, content-writer   P4-T21 the extra_classes message
12. whatsapp-automation, auth-security-builder   P4-T22 branch staff link their own number
13. content-writer          P4-T18 Malayalam templates review, pass 1
14. qa-tester               P4-T19 Phase 4 suites, the part that needs no real provider (closed in B06)
15. web-builder              Re-check P4-T15 to T17, T23 against the real API and the fake gateway
16. code-reviewer
17. orchestrator             Marks, stage report, local commit

READ FIRST
docs/06 (all of it) · docs/05 §1, §5, §6, §16 · docs/03 §2, §3.9, §5 · docs/02 §8 · docs/04 BR-STU-14,
BR-FEE-06, BR-IMP-08 · docs/12 §5 S9

BUILD, IN DETAIL
P4-T03 (whatsapp-automation) — EP-ADM-10 to EP-ADM-17; a link or log-out request sets `desired`, never
  the real connection state directly. A sender also has adds_per_day (0 to 200, 20 at first) and answers
  added_today (BR-WA-30, BR-WA-52, D-103); nothing uses them before B07.
P4-T13 (whatsapp-automation) — EP-WA-02 to EP-WA-04 (docs/06 §5).
P4-T04 (whatsapp-automation) — enqueue(): results, dedupe keys, priorities, lifetimes, the in-batch
  token replacement (docs/06 §3, §5.1). Only this function inserts into wa_outbox.
P4-T06 (whatsapp-automation) — what a sender may send now, estimate(), EP-WA-12 (docs/06 §7).
P4-T07 (auth-security-builder) — middleware/gateway-auth.ts for /api/gateway/*.
P4-T08 (whatsapp-automation) — EP-GW-01, EP-GW-02 with leases, results, retries, skips, expiry, counts
  and automatic pause (docs/06 §3, §4.1, §4.2, §7).
P4-T09 (gateway-builder) — apps/wa-gateway/: puller, session manager, the provider interface, the fake
  provider, the journal, logs, configuration, and the test-only CRASH_AFTER_SEND switch. Build and test
  only against the fake provider in this stage; Baileys itself is B06. The interface is the one of
  docs/06 §4.4, addToGroup included, and the fake provider answers it; the puller does not handle an
  `add_member` job before B07 (P5-T19).
P4-T14 (whatsapp-automation) — EP-WA-01, EP-WA-06 to EP-WA-09, and the scheduler's first two steps
  (the scheduled() hook in index.ts is api-builder's; the step logic is whatsapp-automation's).
P4-T05 (api-builder) — welcome, payment received, payment cancelled, refund, the "Do not message"
  switch, the import's welcome tick, EP-STU-15 (BR-WA-40 to 43, BR-STU-14, BR-FEE-06, BR-IMP-08).
P4-T21 (whatsapp-automation + content-writer) — the extra_classes message (BR-WA-62), seeded body already
  in template-defaults.ts from the frontend track; queue it from EP-CLS-03; have the owner read the
  Malayalam text once it reaches a real template preview.
P4-T22 (whatsapp-automation + auth-security-builder) — EP-WA-13, EP-WA-14 (BR-WA-07): creates a sender
  for a branch with none, refuses while already connected.
P4-T18 (content-writer) — a wording review pass of every template against docs/06 §5, §6; any change
  goes through doc-change into 06 §6 and template-defaults.ts together.
P4-T19 (qa-tester) — apps/api/test/wa/, e2e/whatsapp.spec.ts. docs/14 makes this task wait for P4-T11
  and P4-T12, which are B06: write and run everything that needs no real provider now, and leave the
  mark open. B06 adds T-GW-06 and closes it.

RECHECK (docs/17 §6)
- P4-T15 (admin WhatsApp screen), P4-T16 (templates screen), P4-T17 (message log), P4-T23 (branch staff
  "Connect WhatsApp"): against the real API and the fake-provider gateway running locally.

CHECKS
- pnpm --filter api test: T-WA-01 to 16, 19 to 23, 29 to 32, steps 1 and 2 of T-WA-28, T-WA-LIM-01 to 09,
  11, T-GW-01, 02, 11, T-ISO-07, T-ROLE-08, 12, T-FEE-09, T-STU-16, the messages part of T-STU-19,
  T-IMP-07.
- pnpm --filter wa-gateway test (Vitest, Node, fake-provider.ts, fake timers): T-GW-03 to 05, 07, 08, 10,
  12, T-WA-LIM-10, T-WA-27.
- T-WA-16 now counts twelve kinds (the two test-reminder kinds were added by P2-T21 in B03); the two
  test-reminder messages themselves are queued in B07 (P5-T23), not here. T-WA-07 (docs/13 lists
  fourteen messages) is run here for the messages built so far and passes in full in B07.
- Not in this stage: T-WA-24 to 26 and T-GW-09 (groups, B07), and T-WA-28 in full (B07). T-WA-17, 18 are
  unit tests of the shared renderer and pass already; T-WA-LIM-12 is checked on the screen (P4-T15).
- pnpm e2e with the fake-provider gateway running: T-E2E-11 at three widths; T-E2E-02 and T-E2E-14 now
  in full.
- Run the gateway against a local wrangler dev with the fake provider; trigger a welcome message and
  watch it move through queued → pulled → sent in the outbox.

DO NOT
- Install Baileys or attempt a real WhatsApp connection in this stage — that needs the owner's VPS and
  SIM, and is B06.
- Let any code path other than enqueue() write to wa_outbox.

DONE WHEN
Every check passes and no must fix is open. P4-T03 to T09, T13, T14, T18, T21, T22 are marked [x]; T15 to
T17, T23 are marked [x] with today's date; P4-T19 stays [ ] until B06. docs/reports/backend-B05.md is
written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Open the WhatsApp admin screen against staging; link a "number" with the fake provider and watch the outbox move messages through.

**Needed before this stage:** nothing.

### B06 · WhatsApp core, real half; Phase 4 gate

**You will see:** a real WhatsApp number linked on staging, and a real welcome or payment message reaching a real phone.

```text
STAGE B06 · WhatsApp core, real half; Phase 4 gate
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/06-whatsapp-automation.md.

GOAL
The gateway runs on a real VPS and talks to a real WhatsApp number through Baileys. This closes Phase 4.

NEEDED FROM THE OWNER BEFORE THIS STAGE
A VPS (1 GB, Ubuntu 24.04); a WhatsApp SIM or SIMs; a spare number and two test phones for the
real-phone tests (docs/14 §14, docs/15 §1).

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 7)
1. orchestrator          Confirm the VPS and SIM are in hand before starting.
2. devops-release        P4-T12 VPS set-up
3. gateway-builder        P4-T11 Baileys provider
4. qa-tester              P4-T19 closed: T-GW-06, and the Phase 4 suites of B05 run again in full
5. qa-tester with the owner   P4-T20 real-phone tests on staging
6. devops-release         P4-T10 WhatsApp linking runbook (written from what T20 found)
7. qa-tester, isolation-and-money-reviewer, code-reviewer, responsive-checker   P4-GATE
8. orchestrator           Marks, stage report, local commit

READ FIRST
docs/15 §7 · docs/06 §2, §4.3, §4.4, §7, §11, §12 · docs/12 §5 S10 · docs/00 §7 (V-8)

BUILD, IN DETAIL
P4-T12 (devops-release) — Node 22, a service user, the systemd unit, firewall rules (no inbound port
  open except SSH), nightly copy of the session files, an update command (docs/15 §7).
P4-T11 (gateway-builder) — apps/wa-gateway/src/baileys-provider.ts: link by QR and by code, state, number
  check, send, disconnect codes, a SQLite session store, proved against real disconnect/reconnect cases.
P4-T20 (qa-tester, with the owner) — T-WA-DEV-01 to 05 and 09 to 14, 16: link a real number on staging,
  send a real welcome and payment message to the spare number and the two test phones, record each result
  with the time.
P4-T10 (devops-release) — docs/15 §11 (linking, pausing, relinking, what each alert means), written from
  what P4-T20 actually found, not from the Baileys documentation alone. Settles V-8; report to architect.

CHECKS
- T-GW-06 with simulated disconnects; T-WA-DEV-01, 02 on staging.
- pnpm --filter api test and pnpm --filter wa-gateway test: every Phase 4 case of B05 still passes.
- The firewall check of T-OPS-09 shows no inbound port open except SSH.
- Every case of P4-T20 passes with the time recorded in docs/reports/phase-4-qa-tester.md.

DO NOT
- Send a real WhatsApp message to anyone other than the owner's spare number and the two test phones
  named for this purpose.
- Send more than 30 real messages a day from a newly linked number. The table's default is 150 a day:
  set the daily limit to 30 when the number is linked (docs/15 §12, item 6) and raise it only on the
  owner's instruction.

DONE WHEN
Every check passes and no must fix is open. P4-T10 to T12, T19, T20 are marked [x] with today's date;
P4-GATE is marked [x]. docs/reports/backend-B06.md is written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Watch a real WhatsApp message arrive on the spare number after a test payment.

**Needed before this stage:** VPS, WhatsApp SIM, spare number, two test phones.

### B07 · Groups, Road Safety Class, reminders; Phase 5 gate

> **D-113 changes part of this stage** (placement at the learner's test, `EP-STU-20`, `EP-GRP-07`, creating groups, the first member). Stage B11 below replaces those parts. If B07 has not been run, build the rest of B07 as written and build those parts as B11 says; if it has been run, run B11 after it.

**You will see:** a batch period creates two real WhatsApp groups; marking the learner's test passed shows the group first, places the student and adds them to that WhatsApp group from the school's number (the link goes when WhatsApp does not allow the add, and office staff are told when the day's limit is used up); Road Safety reminders and balance reminders go out by rule and by hand.

```text
STAGE B07 · Groups, Road Safety Class, reminders; Phase 5 gate
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/04-business-rules.md.

GOAL
Batch periods create WhatsApp groups that fill themselves by gender (D-100). A student who is marked as
having passed the learner's test is added to the group by the sender's number, with the group shown to
the person who marks it; the link is what happens when WhatsApp does not allow the add or direct adding
is switched off (D-103). A batch period has no longest length (D-102). The Road Safety Class reminds and
records attendance; balance reminders go out automatically and by hand. This closes Phase 5.

NEEDED FROM THE OWNER BEFORE THIS STAGE
A staff phone number per branch to be the first member of new groups; the usual place and time of the
Road Safety Class; the reminder days before a test; the time of day for the test reminders (18:00 unless
the owner says another); a Malayalam speaker to read the two test-reminder templates (docs/14 §14). For the test of direct adding (V-22,
V-23): the spare number of B06 and the two test phones, one of them with WhatsApp's "Who can add me to
groups" set to "My contacts" and without the spare number saved on it.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 8)
1. orchestrator                      Read docs/14 section 8 (P5-T02 to T09, T15 to T17, T19, T21 to T23).
2. api-builder                        P5-T03 batch periods and members
3. whatsapp-automation, gateway-builder   P5-T02 WhatsApp group creation job
4. api-builder                        P5-T04 learner's test passed and placement
5. api-builder                        P5-T05 Road Safety Class
6. whatsapp-automation                P5-T06 Road Safety reminders and notices
7. whatsapp-automation                P5-T07 automatic balance reminders
8. api-builder                        P5-T08 manual and bulk balance reminders
9. whatsapp-automation                P5-T09 announcements
10. api-builder, gateway-builder      P5-T17 groups that fill themselves (D-100, D-103)
11. whatsapp-automation, api-builder, gateway-builder   P5-T19 adding students directly (D-103)
12. api-builder                       P5-T22 compulsory fields and the learner's test date (D-105, D-106)
13. whatsapp-automation, api-builder, content-writer   P5-T23 test reminders (D-107)
14. qa-tester                         P5-T15 Phase 5 suites
15. qa-tester with the owner          P5-T16 real-phone tests on staging, T-WA-DEV-17 on the spare number
16. web-builder                        Re-check P5-T10 to T14, T18, T20 against the real API
17. qa-tester, isolation-and-money-reviewer, code-reviewer, responsive-checker   P5-GATE
18. qa-tester with the owner          P5-T21 is started (T-WA-DEV-18, seven days); it is not closed here
19. orchestrator                       Marks, stage report, local commit

READ FIRST
docs/16 D-100, D-102, D-103, D-105 to D-107 · docs/04 §4, §5, BR-STU-02, 07, 09, 11, 12, 17, 19, 20, 21,
BR-GRP-01 to 13, BR-SAF-06 to 09 · docs/06 §3.1, §4.2 to §4.4, §5, §6, §7 (BR-WA-30), §9, §10, BR-WA-20,
44 to 54, 60, 63 · docs/05 §2, §3, §7, §8 (EP-STU-02, 04, 07, 08, 18, 19, 20, 21), §10 to §12, §16 ·
docs/03 §2, §3.1, §3.6, §3.7, §3.9 · docs/12 §5 (S13, S19) · docs/00 §7 (V-1, V-7, V-21,
V-22, V-23) · docs/13 §7

BUILD, IN DETAIL
P5-T03 (api-builder) — EP-GRP-01 to 06 (BR-GRP-01, 05, 07 to 10). A period needs only an end date on or
  after its start date and no overlap: there is no longest length (D-102).
P5-T02 (whatsapp-automation for the API job, gateway-builder for createGroup) — the job on batch creation
  and on EP-GRP-07, the first member, the answer that makes a group ready or failed, the pasted-link
  path, the invite code and group metadata cache in the gateway. Settles V-1 and V-7.
P5-T04 (api-builder) — EP-STU-07 with the group chosen for each gender (male_group_id, female_group_id;
  a group of the other gender, an archived one or a missing one is VALIDATION) and the `step` of each
  placed student; EP-STU-20, which shows the group before a pass is saved and gives an instructor the
  suggested group only (BR-GRP-12); the `placement` and `unplaced` of EP-STU-18, null until now;
  EP-GRP-08 for chosen members; EP-WA-11. A placed member is brought into the group by the one rule
  BR-GRP-04: write it once and call it from every place that puts a member into a usable group.
P5-T05 (api-builder) — EP-SAF-01 to 10.
P5-T06 (whatsapp-automation) — scheduler step 4, the change stamp, changed/cancelled messages (BR-WA-47, 48).
P5-T07 (whatsapp-automation) — scheduler step 3, automatic balance reminders (BR-WA-44, BR-FEE-10, 13).
P5-T08 (api-builder) — EP-PAY-07, EP-PAY-08 with the dry run and estimate (BR-FEE-11 to 13).
P5-T09 (whatsapp-automation) — EP-WA-10, including the post to a group chat (BR-WA-49).
P5-T17 (api-builder for the endpoints, gateway-builder for V-21) — the source chosen per group; BR-GRP-04
  for a member who is placed, added or moved and for a group that becomes usable, here the steps that
  wait, that leave the member to staff, and that queue the link while adds_per_day is 0; wa_added_at,
  waiting_count (not added, no add queued, no link sent), added_count, direct_add, brought_in of
  EP-GRP-04, EP-GRP-08 for chosen members, EP-GRP-09, the GROUP_TO_ADD alert (BR-GRP-01 to 06, 08, 11).
P5-T19 (whatsapp-automation for the job and its acks, api-builder for EP-GRP-10, gateway-builder for the
  gateway) — adding students directly (D-103, BR-WA-52, BR-WA-54, BR-GRP-13):
  - the step of BR-GRP-04 that queues an `add_member` job and sets add_queued_at, and no link then;
  - adds_per_day with the count wa_send_counts.adds, raised when a job is queued. At the limit nothing
    is queued, the step is `limit_reached`, and the member is counted by GROUP_TO_ADD. The count is in
    the central database, outside the branch's batch: read it, queue in the branch batch, then raise it;
  - the acks of EP-GW-02 for the job: added or already_member → wa_added_at; ADD_REFUSED or
    NOT_GROUP_ADMIN → add_error and the invite queued (BR-WA-46); NOT_ON_WHATSAPP → BR-WA-19; the
    retryable codes by BR-WA-15; add_queued_at cleared whenever the row ends;
  - EP-GRP-10 ("Add on WhatsApp"), with its skip reasons and its three refusals;
  - a job still waiting for a member who is moved or removed is cancelled (BR-GRP-05);
  - in the gateway, addToGroup in baileys-provider.ts as docs/06 §4.3 says: one student for each job, the
    number checked first, the group found from its JID or from the pasted link, the sender checked to
    be an admin in the cached group data, and only then the add. Never retry an add WhatsApp refused.
  The columns of D-103 (wa_senders.adds_per_day, wa_send_counts.adds, group_members.add_queued_at and
  add_error, the job `add_member`) are in docs/03 and so in 0001_init since B01. Confirm by grep and by
  running the migration; add only what is genuinely missing, in a new numbered migration.
  Settles V-23, and for V-22 whether a refused add is told apart, with T-WA-DEV-17 on the spare number
  only. Report the result to `architect`, who writes it into docs/00 §7.
P5-T21 (qa-tester with the owner) — T-WA-DEV-18: when T-WA-DEV-17 has passed, the spare number keeps
  adds_per_day = 20 with real adds for seven days. Write the day it started into the stage report and
  into docs/reports/phase-5-qa-tester.md. This task does not hold back P5-GATE, this stage or B08: it is
  closed in whichever stage is open when the seven days end (backend-prompt.md section 8).
IF DIRECT ADDING DOES NOT WORK on the spare number (WhatsApp does not allow the add at all, a refused
  add cannot be told apart, or the number is logged out, restricted or banned): take the fallback of
  V-22 as docs/13 §7 says. Set adds_per_day to 0 on every sender, have `architect` write the result
  into docs/00 §7, tell the owner, record the cases as "not passed, fallback taken", and go on. The
  link is then the path, and P5-T16, P5-T19 and P5-T21 are closed with that result. Do not try again
  on another number without the owner.
P5-T22 (api-builder) — the API rules of D-105 and D-106, in apps/api/src/modules/students/. EP-STU-02,
  04 and 08 were built in B03; they are changed here:
  - dob is required in EP-STU-02 and EP-STU-19 and is never removed by EP-STU-04 (BR-STU-02, 07);
  - the application number rule BR-STU-20: skip reason no_app_no in EP-STU-07 and EP-STU-08, error
    APP_NO_REQUIRED in EP-STU-04 and EP-STU-18;
  - EP-STU-21 (the learner's test date) with its stage moves and its audit row (BR-STU-21, D-106);
  - learners_test_date in Student, StudentRow and StudentLite now carries the real value (null before);
  - T-STU-31 to 35 · T-DSH-15 · T-ISO-01 and T-ROLE-01 for EP-STU-21 (the row in permissions.ts is
    there from F22; the generated matrices must pass with it).
P5-T23 (whatsapp-automation for the scheduler, api-builder for the setting, content-writer for wording) —
  test reminders (D-107, BR-WA-63): scheduler step 5, after the Road Safety Class reminders, with the
  dedupe keys ltest: and dtest: and the expiry at 09:00 IST on the test date; the setting test_reminder
  in EP-SET-01 and EP-SET-02, saved by the Super Admin only; the two new kinds in EP-WA-02 to EP-WA-04.
  The owner, or a Malayalam speaker the owner names, reads the two Malayalam texts in a real template
  preview; any change goes through doc-change into 06 §6 and template-defaults.ts together. T-WA-07,
  T-WA-16 and T-WA-28 pass with their new counts (fourteen messages, twelve kinds, five steps).
P5-T15 (qa-tester) — apps/api/test/groups/, test/safety/, test/reminders/, the matching e2e specs.

RECHECK (docs/17 §6)
- The parts of P2-T20 that need EP-STU-21 and the test reminders ("Set learner's test date", the skipped
  line and APP_NO_REQUIRED texts, the two new kinds on SCR-WA-TEMPLATES, the "Test reminders" card on
  SCR-WA-SETTINGS) against the real API now; P2-T20 is closed in B08 with its dashboard part.
- P5-T10 to T14 (groups screens, learner's-test action, Road Safety screens, reminders on dues, the
  announcement composer), P5-T18 (the by-hand group screen from stage F20) and P5-T20 (stage F21, the
  web app: the group shown in the two "passed" dialogs, the step in the result, "Add on WhatsApp",
  "Adding" and the reason on the group page, "Direct adds a day") against the real API. The mock settles
  an add 5 seconds after it is queued; the real gateway takes its gap times, so check that the screens
  read again until the member is in the group. The Android screens of stage F21 are P7-T17 and are
  checked on the phones in B09.

CHECKS
- pnpm --filter api test: T-GRP-01 to 31, T-SAF-01 to 13, T-FEE-15 to 17, T-STU-11, 12, T-STU-31 to 35,
  T-WA-24 to 26, T-WA-33 to 35, T-WA-07, 16 and 28 with the new counts, T-DSH-12, T-DSH-15, T-ISO-09,
  and T-ISO-01 and T-ROLE-01 for EP-STU-21. T-GRP-01 to 22 run with adds_per_day = 0 and T-GRP-23 onwards with 20 (docs/13 §5.4).
- pnpm --filter wa-gateway test: T-GW-09 (the create_group job) and T-WA-27 (the only call that adds
  participants is inside addToGroup, takes one phone, and is reached only from an add_member job).
- T-WA-28 passes in full (all scheduler steps together).
- pnpm e2e: T-E2E-07, 08, 18, 19, 20 at three widths (T-E2E-21, the dashboard and the templates, is B08).
- qa-tester with the owner: T-WA-DEV-06, 07, 08, 15 on staging, with the time recorded; T-WA-DEV-17 on
  the spare number; T-WA-DEV-18 started, with its first day written down.

DO NOT
- Create a WhatsApp group with any member other than the branch's own staff/first-member phone and the
  students actually being placed.
- Add anyone to a WhatsApp group who is not a member of that group in the software, add from a list in
  one request, or queue an add above adds_per_day.
- Try direct adding on a number of the school before T-WA-DEV-18 (the seven days, P5-T21) has passed on
  the spare number. Until then every sender of the school keeps adds_per_day = 0 on staging and in
  production, so the link is the path. If the spare number is logged out, restricted or banned, take the
  fallback above; do not raise a limit or try again.
- Mark V-22 or V-23 as settled from the fake provider. Only the real number settles them.

DONE WHEN
Every check passes and no must fix is open. P5-T02 to T09, T15 to T17, T19, T22, T23 are marked [x]; T10
to T14, T18, T20 are marked [x] with today's date; P5-GATE (P5-T01 to T20, T22, T23) is marked [x]. docs/reports/backend-B07.md is written
and the work is committed locally. P5-T21 stays [ ], with the day T-WA-DEV-18 started written in the
stage report under "Not verified": it needs seven days and does not keep this stage from `done`. If the
fallback of V-22 was taken, P5-T21 is marked [x] with that result instead.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Create a batch period on staging and watch the two WhatsApp groups appear for real.
- Mark a student's learner's test passed: the dialog shows the group, and a minute later the test phone is in that WhatsApp group without tapping anything.
- Mark the student whose phone lets only its contacts add it: the phone is not added, receives the link, and the group page shows "WhatsApp did not allow adding."
- Set "Direct adds a day" to 1, mark two students passed, and see the second one under "To add" with the alert in the bell.
- Set a learner's test date for tomorrow on a test student, open "Test reminders" in WhatsApp settings, and see the reminder queue at the set time (18:00 unless you changed it); read the two Malayalam templates yourself.

**Needed before this stage:** a first-member phone per branch, the safety class's place and time, reminder days, the test-reminder time (default 18:00), a Malayalam speaker for the two test-reminder templates, and for the test of direct adding the spare number and two test phones (one set to "My contacts" for group adds).

### B08 · Money, staff, dashboards, reports; Phase 6 gate

**You will see:** expenses, petrol and salary recorded once and counted once; the owner's overview across both branches; exportable, printable reports.

```text
STAGE B08 · Money, staff, dashboards, reports; Phase 6 gate
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/04-business-rules.md.

GOAL
Every remaining money and reporting endpoint exists and is counted once. This closes Phase 6.

NEEDED FROM THE OWNER BEFORE THIS STAGE
The staff list with monthly salaries; the expense categories actually used; the vehicles of each branch
(number, name, petrol or diesel); the kinds of paperwork with the fee of each; the Gmail address of each
Vehicle In-charge (docs/14 §14). Until the owner gives them, the vehicles and kinds are the sample values of
docs/13 §2: say so in the report.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 9)
1. orchestrator      Read docs/14 section 9 (P6-T02 to T08, T15, T16, T18 to T21, T24). P6-T17 is done
                     (stage F23: contracts, mock, permission rows); P6-T22, T23, T25, T26 are [m].
2. api-builder        P6-T02 transactions and categories
3. api-builder        P6-T03 salary
4. api-builder        P6-T04 dashboard in full and alerts
5. api-builder        P6-T16 the test lists of the dashboard (D-107)
6. api-builder        P6-T05 Super Admin overview
7. api-builder        P6-T06 reports (the eleven first kinds)
8. database-builder   P6-T07 nightly check and clean-up
9. api-builder        P6-T08 branch audit endpoint
10. database-builder  P6-T18 vehicle log and paperwork tables, categories, settings, seed (D-108, D-110)
11. api-builder       P6-T19 the settings vehicles and paperwork_kinds
12. api-builder, auth-security-builder   P6-T20 vehicle log API, LINKED_ENTRY
13. api-builder       P6-T21 paperwork jobs API
14. api-builder       P6-T24 the four new report kinds (D-111)
15. qa-tester         P6-T15 Phase 6 suites
16. web-builder       Re-check P6-T09 to T13, P6-T22, P6-T23, P6-T25, P6-T26 and close P2-T20 against the real API
17. qa-tester, isolation-and-money-reviewer, code-reviewer, responsive-checker   P6-GATE
18. orchestrator      Marks, stage report, local commit

READ FIRST
docs/04 §6, §7, §9, §11, §12, BR-DSH-01 to 06, 08, BR-FEE-09, BR-TXN-06 · docs/05 §1, §3, §5, §7, §13 to §15,
§17 · docs/03 §3.1, §3.8, §3.11, §3.12, §4, §6, §7 · docs/06 BR-WA-61 · docs/02 §4.3, §8 · docs/12 §2, §3,
§6 · docs/13 §2, §15 · docs/16 D-107 to D-112

BUILD, IN DETAIL
P6-T02 (api-builder) — EP-TXN-01 to 08 (docs/04 §6, docs/03 §3.8).
P6-T03 (api-builder) — EP-STF-05 to 08 (docs/04 §7).
P6-T04 (api-builder) — every figure of EP-DASH-01 in full, the trend, the expense breakdown, EP-DASH-03
  (docs/04 §9).
P6-T05 (api-builder) — EP-ADM-07, the one place allowed to read more than one branch (docs/02 §4.3):
  read-only, Super Admin only, no cross-branch write.
P6-T06 (api-builder) — EP-REP-01 with its eleven kinds (docs/05 §15). The four kinds of D-111 are P6-T24.
P6-T07 (database-builder) — the two cache queries, the mismatch row, deletion of old keys, counts,
  sessions and hand-offs, called from the scheduler's daily step (docs/03 §6, BR-WA-61).
P6-T08 (api-builder) — EP-AUD-01 (docs/05 §17, docs/12 §6).
P6-T16 (api-builder) — EP-DASH-01 gains tests: { learners, driving } in place of tests_soon: every active
  student with a test from today to today + 7, by date and then by name, with no longest length (BR-DSH-02,
  08). T-DSH-14 and the test lists of T-DSH-02.
P6-T18 (database-builder) — vehicle_logs and paperwork_jobs with their indexes and triggers;
  transactions.vehicle_log_id and job_id with their CHECKs, indexes and the two guards; the system_key
  values vehicle (on Vehicle maintenance) and paperwork (the new income category Paperwork); the settings
  vehicles and paperwork_kinds; the typed schema; the vehicles, entries L01 to L08 and jobs J01 to J06 of
  the test seed. B02 has run, so a database exists on staging: this is a new numbered migration, never an
  edit of the first files (section 5, rule 3). Update T-OPS-01 in this task: 11 settings keys and 12
  categories. The SQL parts of T-VEH-04, T-VEH-06, T-TXN-09 and T-JOB-04; the migrations apply to an empty
  and to a seeded database.
P6-T19 (api-builder) — vehicles and paperwork_kinds in EP-SET-01 (Super Admin and Branch Staff only) and
  EP-SET-02, with the rules for a number or a code that is in use (BR-VEH-01, BR-JOB-01). T-VEH-01, T-JOB-01.
P6-T20 (api-builder, auth-security-builder for the role rows and the own-entries reach) — EP-VEH-01 to
  EP-VEH-04: the entry, its money rows and its audit row in one batch; the cancellation of an entry with its
  rows; link in Transaction; LINKED_ENTRY in EP-TXN-03 and EP-TXN-04; CATEGORY_NOT_ALLOWED for the Paperwork
  category. A Vehicle In-charge sees only their own entries and nothing else (docs/05 §1, D-109). T-VEH-02
  to 08, T-TXN-09, 10, T-ROLE-18, 19, 21, T-ISO-11, T-ISO-01 and T-ROLE-01 for the four endpoints.
P6-T21 (api-builder) — EP-JOB-01 to EP-JOB-06: the status moves, the payments as linked income rows, paid
  and balance added up when read, the audit rows. T-JOB-02 to 08, T-ISO-01 and T-ROLE-01 for the six endpoints.
P6-T24 (api-builder) — EP-REP-01 gains other-income, vehicle-log, driver-expense and paperwork, each built
  from the same rows as the Money list, EP-VEH-02 and EP-JOB-01, so that its totals are the same figures;
  no new endpoint and no new parameter; the whole year in one answer. T-REP-01 to 07 (T-REP-06: the 15
  kinds; T-REP-07: one branch only).
P6-T15 (qa-tester) — apps/api/test/money/, test/dashboard/, test/vehicle-log/, test/jobs/, test/reports/,
  the matching e2e specs.

RECHECK (docs/17 §6)
- P6-T09 to T13 (money screens, staff screens, full dashboard, Super Admin screens, reports screen)
  against the real API.
- P2-T20 (stage F22, the web screens for D-105 to D-107; rechecked in part in B03 and B07): now that the
  test lists exist, run T-E2E-21 as staff, instructor and owner, repeat its acceptance and close P2-T20 [x].
- P6-T22 and P6-T23 (stage F23, [m]: the fourth role in the shell, SCR-VEHICLE-LOG, the Vehicle log tab
  and linked-row badges on SCR-MONEY, the Vehicles and Paperwork kinds cards on SCR-SETTINGS, SCR-JOBS,
  SCR-JOB-FORM): sign in as vehicle.a@test, staff.a@test, instructor.a@test and owner@test against the
  real API; T-E2E-22, 23, 24; each role sees only its own navigation items.
- P6-T25 and P6-T26 (stage F24, [m]): P6-T25 is the shared kinds and mock builders. Compare the mock's four
  report answers with the real EP-REP-01 for the same figures and fix any real difference (schema changes
  only through doc-change). P6-T26 is the Excel download: T-XLS-01 to 09 and T-E2E-25 against the real API,
  and T-OPS-10 (the write-excel-file chunk is lazy). These are rechecks, not rebuilds.

CHECKS
- pnpm --filter api test: T-TXN-01 to 10, T-SAL-01 to 08, T-DSH-01 to 09, 11, 14, T-ISO-08, T-ISO-11,
  T-VEH-01 to 08, T-JOB-01 to 08, T-REP-01 to 07, T-ROLE-18, 19, 21, T-ISO-01 and T-ROLE-01 over every
  route that now exists (four roles), and T-OPS-01 with 11 settings keys, 12 categories and 12 templates.
- pnpm e2e: T-E2E-09, 10, 13 at three widths; T-E2E-21, 22, 23, 24 and 25; T-FILE-03 in the bill field of
  the expense form.
- The Excel checks: T-XLS-01 to 09 in apps/web and T-E2E-25; T-OPS-10.
- Export a report as CSV and as .xlsx and open both; print-preview a report.
- The nightly reconcile job, run once by hand against local data, produces no mismatch row on correct data.

DO NOT
- Let EP-ADM-07 write anything. It reads and adds numbers in memory only.
- Edit or cancel a transactions row that carries a vehicle log entry or a paperwork job through
  EP-TXN-03 or EP-TXN-04 (LINKED_ENTRY), or update or delete a vehicle_logs row except its one void update.
- Write a role check as "not an instructor". Name the roles (section 5, rule 4).

DONE WHEN
Every check passes and no must fix is open. P6-T02 to T08, T15, T16, T18 to T21, T24 are marked [x]; T09 to
T13, T22, T23, T25, T26 and P2-T20 are marked [x] with today's date; P6-GATE (P6-T01 to T26) is marked [x].
docs/reports/backend-B08.md is written and the work is
committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Record a real expense with a bill photo; see it in the dashboard's breakdown.
- Export a report and open the CSV; press "Download Excel" on a Money tab and open the .xlsx.
- As the Vehicle In-charge, save one vehicle log entry; as staff see its petrol and expense rows in Money, marked as linked, and cancel the entry.
- As staff, add a paperwork job with a payment and see the payment in Money.
- As staff, open the dashboard and see the two test lists.

**Needed before this stage:** staff salaries, expense categories, the vehicles of each branch (number, name, petrol or diesel), the kinds of paperwork with their fees, the Gmail of each Vehicle In-charge.

### B09 · Android app against the real API; Phase 7 gate

**You will see:** the Android app, already built on the mock, now runs against staging and passes every step of the device script on two real phones.

```text
STAGE B09 · Android app against the real API; Phase 7 gate
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/10-mobile-app.md.

GOAL
Staff and instructors do their daily work from the Android app against the real API. This closes Phase 7.

NEEDED FROM THE OWNER BEFORE THIS STAGE
One small and one large Android phone for the tests (docs/14 §14).

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 10)
1. orchestrator                         Read docs/14 section 10.
2. mobile-builder                        Point the development build at staging; re-run each screen's
                                          device-script step (P7-T01 to T13 are marked [ ] in docs/14
                                          because their acceptance line is the device script itself —
                                          running it now is what turns each one [x], not a rebuild)
3. devops-release                        P7-T14 Android build and update channel
4. qa-tester, responsive-checker         P7-T15 device tests on both phones, steps 1 to 18
5. mobile-builder, qa-tester             P7-T16 device script steps 19 to 25; P7-T17 steps 26 to 28;
                                          P7-T18 steps 29 and 30; P7-T19 steps 31 to 33
6. qa-tester, isolation-and-money-reviewer, code-reviewer, responsive-checker   P7-GATE
7. orchestrator                          Marks, stage report, local commit

READ FIRST
docs/10 (all of it) · docs/13 §9 · docs/15 §8

BUILD, IN DETAIL
- P7-T01 to T13: no new screens are built here (they exist from the frontend track). Point the Expo
  development build's API base at staging, sign in for real, and run the device script step named in
  each task's "Acceptance" column in docs/14 on both phones. Fix any real difference found (a genuine
  bug, not a style choice) under the owning screen's own rules. Mark a task [x] only once its own device
  script step passes against staging on both phones — not on the strength of the mock build.
P7-T14 (devops-release) — build profiles and the APK; confirm it installs on both test phones; publish
  one update afterwards and confirm the installed app receives it (docs/15 §8).
P7-T15 (qa-tester, responsive-checker) — steps 1 to 18 of the device script (docs/13 §9) on both phones.
P7-T16, P7-T17 (mobile-builder, with qa-tester) — the Android screens of stages F20 and F21 exist and
  are marked [m]. Run steps 19 to 25 (P7-T16) and 26 to 28 (P7-T17) on both phones against staging.
  Steps 27 and 28 show direct adding only where the number's adds_per_day is above 0, which on staging
  is the spare number; with 0 they show the link path. Write down which of the two was seen.
P7-T18, P7-T19 (mobile-builder, with qa-tester) — the Android screens of stages F22 and F23 exist and are
  marked [m]. Run step 29 (dates of birth, the learner's test date, the no_app_no text, the APP_NO_REQUIRED
  banner) and step 30 (the two test lists on MOB-HOME and MOB-MY-STUDENTS) for P7-T18, and steps 31 (the
  Vehicle In-charge signs in and sees the vehicle log and More), 32 (MOB-MONEY with the "Vehicle log" view
  and the linked-row badges) and 33 (MOB-JOBS and MOB-JOB) for P7-T19, on both phones against staging.
  Sign in as the Vehicle In-charge with a real Gmail given by the owner; the screens read the real
  EP-VEH-01 to 04 and EP-JOB-01 to 06 of B08.

CHECKS
- The APK installs and signs in on both phones.
- T-UI-18: all 33 steps of the device script pass on both phones, screenshotted into
  docs/reports/screens/.

DO NOT
- Treat a mock-mode pass as sufficient evidence for any P7 task. The acceptance line for every one of
  them is the device script against the real API.

DONE WHEN
Every check passes and no must fix is open. P7-T01 to T19 are marked [x] with today's date; P7-GATE
(P7-T01 to P7-T19) is marked [x]. docs/reports/backend-B09.md is written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Hand both test phones to someone and watch them do a real day's work: sign in, tap classes, take a payment, record an expense.

**Needed before this stage:** one small and one large Android phone.

### B10 · Windows app, polish, go-live

**You will see:** the `.exe` installed on an office PC, backups proved, the school's real students imported, and the system live.

```text
STAGE B10 · Windows app, polish, go-live
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/15-setup-deploy-operations.md.

GOAL
The full Windows shell exists and is installed; every screen passes the full check on the real API;
backups and restore are proved; the owner's existing students are imported; the system goes live. This
closes Phase 8 and the project.

NEEDED FROM THE OWNER BEFORE THIS STAGE
A Windows office PC for the installer test; the existing student sheets with fee paid and classes done;
the Google email of every staff member and instructor; a go-live date; time to read every Malayalam
message (docs/14 §14).

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 11)
1. orchestrator                           Read docs/14 section 11 (all of it) and docs/15 §12.
2. desktop-packager                        P8-T01 full Windows shell and installer
3. responsive-checker, web-builder, design-system-builder, api-builder   Re-check/fix P8-T02 to T04
4. devops-release                          P8-T05 backups and restore drill
5. devops-release                          P8-T06 usage and free-limit check (V-9)
6. devops-release with the owner           P8-T07 production deploy
7. content-writer with the owner           P8-T08 final Malayalam and wording review
8. qa-tester with the owner                P8-T09 staging trial, 30 steps
9. data-migration                          P8-T10 import dry run on staging
10. data-migration                         P8-T11 real import into production
11. devops-release with the owner          P8-T12 production set-up in the app
12. devops-release with the owner          P8-T13 apps installed and signed in
13. qa-tester, isolation-and-money-reviewer, code-reviewer, responsive-checker   P8-GATE
14. orchestrator                           P8-T14 go-live checklist and hand-over

READ FIRST
docs/11 (all of it) · docs/15 §4, §6, §9 to §12 · docs/13 §8, §11, §12 · docs/02 §10, §11 · docs/12 §4, §9

BUILD, IN DETAIL
P8-T01 (desktop-packager) — the full shell: loader page, sign-in hand-off (built on the B02 proof),
  window settings, the allowed calls, icons, the set-up file (docs/11 §2 to §13). Install and sign in on
  a PC that never had developer tools on it.
P8-T02 to T04 (responsive-checker, web-builder, design-system-builder, api-builder) — these ran on the
  mock in the frontend track (docs/14 marks them [m], web half). Repeat the full responsive and
  accessibility pass, the fixes, and the performance budget against the real, deployed API and real data
  volumes, not the mock.
P8-T05 (devops-release) — the weekly export job, retention, a restore into a scratch database, Time
  Travel (docs/15 §9).
P8-T06 (devops-release) — one scripted working day on staging read against the Workers free-plan
  limits; settles V-9, reported to architect (docs/00 §7).
P8-T07 (devops-release, with the owner for the account-level steps) — production databases migrated and
  seeded, the production address, secrets, the sign-in rate rule, the first Super Admin (docs/15 §4, §6, §12).
P8-T08 (content-writer, with the owner reading every message) — the final pass of docs/06 §6 and the
  interface wording of docs/07 §12; save only what the owner actually agreed to.
P8-T09 (qa-tester, with the owner running it) — the 30-step acceptance script of docs/13 §11 on staging.
P8-T10 (data-migration) — import the school's own sheets on staging in opening mode; compare branch
  totals for fees, paid and classes done against the sheet; explain every skipped row.
P8-T11 (data-migration) — the real import into production, both branches, following the notes of T10.
P8-T12 (devops-release, with the owner) — each branch's profile, licence classes and fees, class
  defaults, staff records and logins; the WhatsApp number linked with warm-up limits; one test payment
  sent and cancelled. "Direct adds a day" follows the result of V-22 in docs/00 §7: 20 when T-WA-DEV-18
  (P5-T21) passed on the spare number, otherwise 0, so that students get the group link (D-103). If
  P5-T21 is still open, close it first.
P8-T13 (devops-release, with the owner) — the .exe on each office PC, the APK on each phone, everyone
  signed in.
P8-T14 (orchestrator) — the go-live checklist of docs/15 §12 and docs/13 §12, all 20 items ticked.

CHECKS
- T-UI-19 for the Windows shell; every line of docs/11 §12.
- T-OPS-02, 03, 04 (backups); T-OPS-05, 06 on production; T-SEC-03 on the production bundles.
- T-UI-01 to 17 for every screen and role at 360, 768, 1280 and 1920 px on the deployed app (P8-T02);
  T-OPS-10 to 14 (P8-T04); T-OPS-08 on staging (P8-T06).
- Branch totals after import match the owner's sheets exactly, with every skipped row explained.
- P8-GATE's four checkers find no open must fix before P8-T14 runs (docs/14 note: "P8-GATE runs before
  P8-T14").

DO NOT
- Import real student data anywhere but production and the staging dry run, and never without comparing
  totals against the owner's sheet first.
- Raise WhatsApp sending limits past the first week's step without the owner's say-so (docs/15 §12,
  item 11). The same holds for "Direct adds a day": never above 20, and never above 0 while V-22 is
  not settled.

DONE WHEN
Every check passes and no must fix is open. P8-T01 to T13 are marked [x] with today's date; P8-GATE is
marked [x]; P8-T14 is marked [x] — the last tick of the project. docs/reports/backend-B10.md and
docs/reports/phase-8-summary.md are written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Open the `.exe` on the office PC and sign in.
- On the go-live day, compare the dashboard's cash figure with the till at closing.

**Needed before this stage:** a Windows PC, the student sheets, everyone's Gmail, a go-live date, time to read the Malayalam messages.

### B11 · Groups at enrolment, groups by link only, "Check who joined" (D-113)

**You will see:** a student added by staff or by an instructor is put in the Boys or Girls group at once, with nothing asked: the school's number adds them to the WhatsApp group, or sends the link when WhatsApp does not allow it. A batch period needs the two invite links; the software never creates a group. A "Check who joined" button on a group reads who is really in it. The dashboard "Recent activity" tells staff that an instructor added a student, and into which group.

```text
STAGE B11 · Groups at enrolment, groups by link only, "Check who joined" (D-113)
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/04-business-rules.md.

GOAL
Change what B07 built, as D-113 in docs/16 says, and nothing else:
1. A student is placed in a group when they are enrolled (EP-STU-02 by staff, EP-STU-19 by an instructor),
   inside the same db.batch() as the student, by gender and enrol_date (BR-GRP-03), every student type.
   How they are brought into the WhatsApp group is unchanged (BR-GRP-04, BR-WA-54): direct add first, the
   link when WhatsApp refuses, the sender is not an admin, or adds_per_day is 0 or used up.
2. The pass of the learner's test no longer touches groups (BR-STU-11, BR-STU-17). BR-GRP-12 and EP-STU-20
   are removed.
3. A group is registered by its pasted invite link only (BR-GRP-01, BR-WA-53). Both links are required in
   EP-GRP-02. The create_group job, EP-GRP-07, GROUP_NAME_LOCKED and settings.groups.first_member_phone are
   removed.
4. EP-GRP-11 "Check who joined": a check_members job; the gateway reads the group's members; the API sets
   wa_added_at for members found and clears it for members who were marked added and are not in the
   group (BR-GRP-14, BR-WA-55). This is the task that settles V-21.
5. The alert PASSED_NO_GROUP becomes STUDENT_NO_GROUP; GROUP_FAILED is removed. The audit summary of an
   instructor's student.create names the instructor and the group (docs/12 §6.3, BR-DSH-03).

NEEDED FROM THE OWNER BEFORE THIS STAGE
For the real-phone checks only: the spare number and the two test phones of B06/B07, with a test Boys and
a test Girls group made on a phone, the spare number made an admin of both, and their two invite links.
Everything else can be built and proved against the fake provider.

AGENTS AND TASKS, IN THIS ORDER (rows in docs/14-build-plan.md section 8)
1. orchestrator                      Read docs/14 P5-T24, P5-T25, P5-T26 and P7-T20, and docs/16 D-113.
2. database-builder, api-builder     P5-T24 groups at enrolment, in the API
3. whatsapp-automation, gateway-builder   P5-T25 "Check who joined" and no group creation
4. qa-tester                         The cases of docs/13 T-GRP-32 to 38 and the changed rows
5. web-builder, mobile-builder       Re-check P5-T26 and P7-T20 (both marked [m]) against the real API
6. isolation-and-money-reviewer, code-reviewer   Review the stage
7. qa-tester with the owner          T-WA-DEV-06 as rewritten (V-21, V-22, V-23) on the spare number
8. orchestrator                       Marks, stage report, local commit

READ FIRST
docs/16 D-113, D-103, D-100 · docs/04 BR-GRP-01 to 04, 08, 09, 14, BR-STU-11, 17, BR-DSH-03 and the
alert list · docs/05 EP-STU-02, 07, 18, 19, EP-GRP-01 to 06, 08 to 11, §6 (gateway ack) · docs/06 §4.2 to
§4.4, BR-WA-52 to 55 · docs/03 §3.6 and the wa_outbox table · docs/12 §5, §6 · docs/00 §7 (V-21, V-22,
V-23) · docs/13 T-GRP-01 to 38, T-GW-09

BUILD, IN DETAIL
P5-T24 (database-builder, api-builder)
  - Migration (edit 0001_init of the branch databases, as B01 did for the roles, because no database
    exists outside developers' machines; say so in the report): group_members.source also allows
    'enrolment'; groups.members_checked_at TEXT; wa_outbox.job allows ('message','add_member',
    'check_members'). Drizzle schema files follow.
  - modules/students/service.ts: in createBranchStudent and enrolInstructorStudent, place the student in
    the same db.batch() with prepareBringMemberIntoGroup (modules/groups/placement.ts, reuse it as it is),
    source 'enrolment', date = enrol_date (EP-STU-19: today, IST). The answers carry placement and
    unplaced (shared schemas are already changed). An instructor's audit summary names the instructor and
    the group (or "in no group").
  - Remove placeSingleStudentOnPass, the placement half of markBranchLearnersPassed (and its group ID
    fields), getPassedCandidateGroups and the EP-STU-20 route; EP-STU-18 answers { student, past } only.
    updateBranchStudent must no longer delete a membership when the category changes.
  - modules/groups/service.ts: EP-GRP-02 requires both links and makes both groups 'manual'; placement of
    current students (active, not past, no membership) by enrol_date and gender (BR-GRP-08); remove EP-GRP-07
    and GROUP_NAME_LOCKED; the unplaced count of EP-GRP-01 is current students in no group.
  - The alert STUDENT_NO_GROUP (modules/dashboard).
  - settings: remove first_member_phone from the groups setting; accept old stored values (strip them).
P5-T25 (whatsapp-automation, gateway-builder)
  - EP-GRP-11 (SA, ST only): queue a check_members job (prepareEnqueue in wa/enqueue.ts; target 'none',
    body = jid or invite link, key grpcheck:{group_id}:{YYYY-MM-DD-HH}, priority 2, lifetime 1 hour);
    GROUP_NOT_READY without a link, WA_NO_SENDER without a sender; { group, queued }.
  - wa/gateway.routes.ts: on the ack of a check_members job apply BR-GRP-14 in one batch (found, cleared,
    members_checked_at, audit row group.members_checked); NOT_GROUP_ADMIN sets groups.wa_error and changes
    no member; the ack is not a send and does not add to consecutive_failures.
  - apps/wa-gateway: WaProvider.groupMembers(senderId, group) in baileys-provider.ts (reuse
    resolveGroupMetadata; participants are read once; map to 10-digit phone numbers, skip ids that are not
    phone numbers) and the check_members branch in puller.ts; remove createGroup and the create_group
    branch; the fake provider gets the same method for tests. Keep the only call that adds participants
    inside addToGroup (T-WA-27).
  - wa/announce.ts: a group chat post is allowed for a group with a link (ready or manual); the gateway
    resolves the chat from the link as for add_member (BR-WA-49, D-113).
  - Remove create_group from enqueue.ts, the job enum in the gateway pull answer and the ack's group
    object.
RECHECK (docs/17 §6)
  - P5-T26 (web) and P7-T20 (Android) against the real API: add a student as staff and as an instructor and
    read the group sentence; mark a pass and see no group; make a batch period with two links; press
    "Check who joined"; the Recent activity line of an instructor's student.

CHECKS
- pnpm --filter api test: T-GRP-01, 05, 09, 11, 14, 22, 24, 25, 28, 32 to 38, T-STU-11, 12, T-DSH-12,
  T-ISO and T-ROLE (EP-GRP-11 for all four roles; EP-STU-20 and EP-GRP-07 gone: 126 endpoints).
- pnpm --filter wa-gateway test: T-GW-09 (check_members) and T-WA-27.
- pnpm lint, pnpm typecheck, pnpm e2e.
- qa-tester with the owner: T-WA-DEV-06 as rewritten, on the spare number: enrol a boy and see him added
  directly (V-23); enrol the student whose phone allows only contacts and see the link arrive; press
  "Check who joined" and see who is In the group (V-21). Write each result into docs/00 §7 through
  architect.

DO NOT
- Place a student in a group inside a different batch from the student, or add a group field to any
  enrolment request. Nothing is asked.
- Create a WhatsApp group from the software, anywhere, for any reason.
- Read a group's members except through the check_members job, and never more than once an hour per group.
- Raise adds_per_day or add anyone not enrolled in the software to a group.

DONE WHEN
Every check passes and no must fix is open. P5-T24, P5-T25 are marked [x]; P5-T26 and P7-T20 are marked
[x] with today's date after the recheck. docs/reports/backend-B11.md is written and the work is committed
locally. If the real-number checks have not been run, they are listed under "Not verified" and V-21 and
V-23 stay open with their fallbacks ("Mark as added" and the link).

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- Add a boy as staff and a girl as an instructor: each lands in the right group; a minute later the test phones are in the WhatsApp groups without tapping anything.
- Open Recent activity on the dashboard: "{instructor} added student ... to Pulikkal Girls ..." is there.
- Make a batch period: both link fields are required.
- Press "Check who joined" on the group: the rows move to In the group and "Last checked" shows the time.

**Needed before this stage:** for the real-phone checks only, the spare number, two test phones and the two test group links.

### B12 · Sign-in with a password, user ID, "Forgot password" (D-115)

**You will see:** the login page takes a Gmail address or a user ID and a password, beside the Google button, against the real API. Each person sets and changes their own password and user ID from the profile menu (web) or More (Android). "Forgot password?" emails a link through Resend that works once, for 30 minutes. Five wrong passwords lock password sign-in for that account for 15 minutes; the Google button still works.

```text
STAGE B12 · Sign-in with a password, user ID, "Forgot password" (D-115)
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/02-architecture.md §6.7.

WHERE THINGS STAND
The contracts are already written: packages/shared (schemas/auth.ts, errors.ts, permissions.ts, client.ts)
and the mock API (packages/mock-api/src/routes/auth.ts) have EP-AUTH-07 to EP-AUTH-11, the five new error
codes, and username and has_password on GET /api/me. The web and Android screens are built on the mock
(P1-T23, P7-T21). apps/api has none of it, so `pnpm --filter api typecheck` FAILS today on the new shared
shapes (the answer of /api/me, the five new rows of permissions.ts with no route). That failure is not a
defect to report: making it pass is this stage. Do not change packages/shared to make it pass.

GOAL
Build D-115 in apps/api, as docs/16 D-115, docs/02 §6.7, docs/03 §2, docs/05 §4 and docs/12 §4 say, and
nothing else:
1. Central migration 0003 and the central Drizzle schema.
2. src/lib/password.ts and src/lib/mail.ts.
3. EP-AUTH-07 to EP-AUTH-11 in src/modules/auth/routes.ts, and username and has_password on EP-AUTH-04.
4. RESEND_API_KEY and MAIL_FROM in src/env.ts, apps/api/.dev.vars.example and wrangler.jsonc (MAIL_FROM
   only: a variable, not a secret).
5. The local test seed gives the sample users the sample password and user IDs.
6. The T-AUTH cases, the role matrix with 131 endpoints (133 in `permissions.ts` since D-119: EP-PUSH-01 and 02 get their routes in stage B14 and are left out of the matrix until then; 134 since D-120: EP-STU-22 gets its route in stage B15), both reviewers.
The Google flows (EP-AUTH-01, EP-AUTH-02) must behave exactly as before.

NEEDED FROM THE OWNER BEFORE THIS STAGE
Nothing for the build and the tests: they use a fake Resend. For one real email only: a Resend account
made with the owner's Gmail, and its API key. The OWNER types the key into apps/api/.dev.vars (local) and
into `npx wrangler secret put RESEND_API_KEY` (staging, production). Never ask for the key in the
conversation, never print it, never write it into any file that git tracks, a test, a report or a log
(section 5 rule 6; AGENTS.md rule 10). Without the key the stage is still built and tested in full.

AGENTS AND TASKS, IN THIS ORDER (row P1-T22 in docs/14-build-plan.md section 4)
1. orchestrator            Read docs/14 P1-T22, P1-T23, P7-T21 and docs/16 D-115.
2. database-builder        Migration 0003, the central Drizzle schema, the local test seed
3. auth-security-builder   lib/password.ts, lib/mail.ts, the five endpoints, /api/me, env.ts
4. devops-release          MAIL_FROM in apps/api/wrangler.jsonc (both environments); .dev.vars.example
5. qa-tester               T-AUTH-12, T-AUTH-15 to T-AUTH-26, T-ROLE-18, the role matrix
6. web-builder, mobile-builder   Re-check P1-T23 and P7-T21 (marked [m]) against the real API
7. isolation-and-money-reviewer, code-reviewer   Review the stage
8. orchestrator            Marks, stage report, local commit

READ FIRST
docs/16 D-115, D-005, D-109 · docs/02 §2, §6 (all of it; §6.7 is new) · docs/03 §2, §7 · docs/05 §1, §2,
§4 (EP-AUTH-01, 04, 07 to 11) · docs/12 §1, §2, §4, §5 (S20, S23 to S25), §6.2, §7, §9, §12 item 14 ·
docs/13 §2, §3 (T-ROLE-18), §4 (T-AUTH-12, 15 to 26) · docs/15 §4.3, §4.4, §5 · docs/00 §7 (V-25, V-26) ·
packages/shared/src/schemas/auth.ts, errors.ts, permissions.ts · packages/mock-api/src/routes/auth.ts
(the order of the checks, to copy) · apps/api/src/modules/auth/routes.ts and src/lib/session.ts as they
are now.

BUILD, IN DETAIL
P1-T22, database (database-builder)
  - apps/api/migrations/central/0003_password_signin.sql, a NEW numbered file (section 5 rule 3; never
    edit 0001): ALTER TABLE users ADD COLUMN username TEXT, password_hash TEXT, password_set_at TEXT,
    failed_logins INTEGER NOT NULL DEFAULT 0, locked_until TEXT (one ALTER for each column). SQLite cannot
    add a UNIQUE column, so: CREATE UNIQUE INDEX users_username ON users(username). CREATE TABLE
    password_resets (id, user_id REFERENCES users(id), token_hash TEXT NOT NULL UNIQUE, created_at,
    expires_at, used_at) and CREATE INDEX password_resets_user ON password_resets(user_id, created_at).
    Exactly docs/03 §2.
  - src/db/central.schema.ts: the five columns and the table.
  - apps/api/scripts/seed-e2e-local.mjs (and test/seed.ts): every sample user of docs/13 §2 gets the
    sample password `pulikkal123`, stored as a real PBKDF2 hash in the documented format, and as user ID
    the part of the email before `@` (owner, staff.a, instructor.a, vehicle.a, staff.b, instructor.b,
    inactive). So real-API Playwright can sign in with a password. This is local and test data only:
    scripts/seed-super-admin.mjs (the real first Super Admin) sets no password and no user ID.
P1-T22, sign-in (auth-security-builder)
  - src/lib/password.ts: hashPassword(password) and verifyPassword(password, stored), Web Crypto only
    (crypto.subtle PBKDF2, SHA-256, 100,000 iterations, 16 random bytes of salt, 32 bytes out). Stored as
    `pbkdf2$100000$<salt_b64>$<hash_b64>`. verifyPassword reads the iteration count from the stored
    string and compares in constant time (no early exit on the first different byte). A stored value it
    cannot parse verifies as false, never throws. No new dependency (section 5 rule 7).
  - src/lib/mail.ts: sendMail(env, { to, subject, text }) → POST https://api.resend.com/emails with
    plain fetch, Authorization: Bearer RESEND_API_KEY, from = MAIL_FROM. No SDK. It NEVER throws to its
    caller: no key, a non-2xx answer and a thrown fetch are each logged (request ID, status; never the
    key, the token or the link) and it returns false.
  - src/modules/auth/routes.ts, reusing what EP-AUTH-01 already has. First move the part of EP-AUTH-01
    that follows the user look-up (active check, the login_slug checks, the desktop hand-off, session
    creation, last_login_at, the audit row, the three answer shapes) into one function that both routes
    call; EP-AUTH-01 must answer exactly as before (T-AUTH-01 to 04, 08 stay green). Reuse
    findUserWithBranchByEmail, enforceAuthRateLimit, the auth.login_refused audit rows, and
    revokeAllUserSessionsQuery of src/lib/session.ts. Do not write a second copy of any of them.
      EP-AUTH-07 POST /api/auth/password (public; enforceAuthRateLimit). Find the user by email when
        login holds an `@`, else by username. No user, or no password_hash → BAD_CREDENTIALS (run one
        dummy verifyPassword first, so the answer takes as long as a wrong password). locked_until in the
        future → ACCOUNT_LOCKED, the password is not checked. Wrong password → failed_logins + 1, the
        fifth sets locked_until = now + 15 minutes and the count to 0, in one statement that cannot lose
        a count when two requests arrive together; → BAD_CREDENTIALS with an auth.login_refused row.
        Right password → failed_logins 0, locked_until NULL, then the shared function above (so
        USER_INACTIVE, WRONG_LOGIN_PAGE, WRONG_BRANCH come only after a right password), audit
        auth.password_login.
      EP-AUTH-08 POST /api/auth/forgot (public; enforceAuthRateLimit). Always 200 { ok: true }. Only for
        an active user with fewer than 3 password_resets rows created in the last hour: generate 32
        random bytes (generateRandomToken), store sha256Hex of it with expires_at = now + 30 minutes and
        the audit row auth.password_reset_requested in ONE db.batch(); then sendMail to users.email with
        the subject "Reset your password - Pulikkal Motor Driving School" and the link
        `${APP_ORIGIN}/reset-password?token=<token>`, English text. A false from sendMail changes nothing.
      EP-AUTH-09 POST /api/auth/reset (public; enforceAuthRateLimit). The token's hash must match a row
        with used_at NULL, expires_at in the future and an active user, else RESET_LINK_INVALID. ONE
        db.batch(): password_hash and password_set_at, failed_logins 0, locked_until NULL, used_at on
        the row (with `WHERE used_at IS NULL`, and check the row count so two requests cannot both use
        it), revokeAllUserSessionsQuery, audit auth.password_set. No session is created.
      EP-AUTH-10 PUT /api/me/password (sessionMiddleware, requireRole('EP-AUTH-10'): all four roles).
        When password_hash is set, current_password must verify, else WRONG_PASSWORD (also when it is
        missing). ONE db.batch(): the new hash and password_set_at, revoke the user's sessions EXCEPT
        the calling one, audit auth.password_set.
      EP-AUTH-11 PUT /api/me/username (the same guards). null removes it. A unique-index failure, or a
        look-up that finds another user, → USERNAME_TAKEN. ONE db.batch() with the audit row
        auth.username_set.
      EP-AUTH-04 GET /api/me: add username and has_password (password_hash IS NOT NULL). The hash itself
        never leaves the server.
    These two /api/me routes are not branch routes: they use the central database only and need no
    X-Branch. The cross-site checks of docs/05 §1 apply to all five as to every non-GET cookie request;
    the three public ones are called without a session, as EP-AUTH-01 is.
  - Register each route with registerRouteMetadata, as the others are, so the generated matrices see it.
  - src/env.ts: RESEND_API_KEY?: string (secret) and MAIL_FROM?: string.
  - apps/api/.dev.vars.example, a new committed file: the four names of docs/15 §5 (GATEWAY_SECRET,
    APP_ORIGIN, RESEND_API_KEY, MAIL_FROM) with placeholder text, no real value. Check that .gitignore
    still ignores .dev.vars and does not ignore the example.
P1-T22, configuration (devops-release)
  - apps/api/wrangler.jsonc: MAIL_FROM under "vars" in both environments, as docs/15 §4.3 shows.
    RESEND_API_KEY is never written there.
RECHECK (docs/17 §6)
  - P1-T23 (web) and P7-T21 (Android) against the real API: T-E2E-26 with `pnpm e2e` (the seed's
    `staff.a` and `pulikkal123`); set a user ID and a password from the profile menu and from More; a
    wrong password; the lockout text after five; the Vehicle In-charge signs in with a password and still
    reaches only the vehicle log. For the reset link in the real-API run, read the token the fake Resend
    received; do not add a route that returns it.

CHECKS
- pnpm --filter api typecheck: clean (it was red at the start of the stage; say so in the report).
- pnpm --filter api test: T-AUTH-01 to T-AUTH-14 unchanged; T-AUTH-12 with username and has_password;
  T-AUTH-15 to T-AUTH-26; T-ROLE-01 and T-ISO-01 generated with 131 endpoints; T-ROLE-18 (the Vehicle
  In-charge reaches exactly seven endpoints: EP-AUTH-03, 04, 10, 11 and EP-VEH-01 to 03).
  Since D-119 permissions.ts also lists EP-PUSH-01 and EP-PUSH-02 for every role: their routes are
  built in stage B14, where the numbers become 133 and nine. Until then leave those two IDs out of the
  matrix and say so in the report. Since D-120 it lists EP-STU-22 as well (134 IDs): its route is
  built in stage B15, and it is left out until then in the same way.
- A unit test beside lib/password.ts (hash then verify; a wrong password; two hashes of one password
  differ; a broken stored string is false) and beside lib/mail.ts (500, a thrown fetch and no key each
  return false and do not throw).
- pnpm --filter shared test (errors.ts against docs/05 §2: 58 codes, 59 since D-120; permissions
  against docs/05: 133 since D-119 and 134 since D-120, neither of which is this stage's work; 131
  before).
- pnpm lint, pnpm typecheck, pnpm test, pnpm e2e.
- isolation-and-money-reviewer answers docs/12 §12 items 9, 12 and 14 with evidence; code-reviewer checks
  the code against docs/02 §6.7 and docs/05 §4.
- V-25 (docs/00 §7): with `wrangler dev`, and on staging if it is deployed, sign in with a password ten
  times and read the CPU time; report the numbers to architect. Do not lower the iteration count.

CANNOT BE VERIFIED LOCALLY (write it under "Not verified")
- Real delivery of the reset email to any address other than the Resend account's own Gmail: no domain
  is verified in Resend (docs/15 §4.4, V-26), so Resend's test sender delivers only there. With the
  owner's key in .dev.vars, one real email to the owner's own Gmail may be tried, with the owner
  watching the inbox; without the key, nothing real is sent and the fake Resend is the proof.
- The Cloudflare rate-limiting rule on /api/auth/* outside a deployed Worker (V-12).

DO NOT
- Add a dependency (no bcrypt, argon2, Resend SDK or mail library).
- Log, return or audit a password, a hash, a reset token or the reset link. Never put RESEND_API_KEY in
  wrangler.jsonc, a test, a report, a commit or the conversation.
- Let any answer of EP-AUTH-07 or EP-AUTH-08 tell whether an account exists.
- Let a failed email fail a request.
- Let anyone set a password or a user ID for another person: no admin endpoint for it, no field on
  EP-ADM-05 or EP-ADM-06. (changed by D-121: see B12a)
- Give the Vehicle In-charge any endpoint beyond the seven of this stage (the two push-token
  endpoints of D-119 belong to stage B14), or lock Google sign-in.
- Change packages/shared, packages/mock-api or a screen to make a check pass. A real difference found in
  the recheck goes through doc-change first.

DONE WHEN
Every check passes and no must fix is open. P1-T22 is marked [x]; P1-T23 and P7-T21 are marked [x] with
today's date after the recheck. docs/reports/backend-B12.md is written and the work is committed locally.
The real email and V-25 on staging are listed under "Not verified" if they were not run.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- On the login page type `staff.a` and `pulikkal123` (local test data): you land on the dashboard.
- Profile menu → "User ID": choose your own. Profile menu → "Password": change it. Sign out and sign in with the new ones.
- Type a wrong password five times: the page says to wait 15 minutes or use Google. The Google button still signs you in.
- Press "Forgot password?" with the owner's own Gmail: the email arrives, the link opens "Set a new password", and it works once.

**Needed before this stage:** nothing for the build. For one real email: a Resend account made with your Gmail and its API key, which you type yourself into `apps/api/.dev.vars` and into `wrangler secret put RESEND_API_KEY`. Do not paste the key into the conversation.

### B12a · D-121 admin-set passwords

**You will see:** on the Users page you add a person with a starting password; they sign in with it and are asked at once to choose their own. "Reset password" gives a person a new starting password, unlocks the account and signs them out everywhere. The Users list says for each person whether a password is set and whether the account is locked. Nobody, you included, can read a password. This stage is built by Claude Code, after stage B12.

```text
STAGE B12a · D-121 admin-set passwords
Repository: this folder. Follow backend-prompt.md section 5, AGENTS.md and docs/02-architecture.md §6.7.
Built by Claude Code, after stage B12. Work in apps/api only.

WHERE THINGS STAND
Stage B12 built password sign-in (D-115): central migration 0003, EP-AUTH-07 to EP-AUTH-11, username
and has_password on GET /api/me. D-121 (owner, 2026-12-28) lets the Super Admin give a starting
password and reset one. The contracts are already written (P1-T26): packages/shared has `password` on
the request of EP-ADM-05, `new_password` on that of EP-ADM-06, `password_state` and `locked` on User,
and `must_change_password` on the answer of /api/me; the mock plays all of it
(packages/mock-api/src/routes/admin.ts, auth.ts and d121.test.ts). The web screens are built on the
mock (P1-T27). apps/api knows none of it. Because the API checks its requests with the shared schemas,
it ALREADY ACCEPTS the two new fields and silently drops them: "Add user" with a starting password
answers 200 and stores no password. So stage B12 must not be deployed to a server without this stage.

GOAL
Build D-121 in apps/api, as docs/16 D-121, docs/02 §6.7, docs/03 §2, docs/05 §3 to §5 and docs/12 §4
say, and nothing else:
1. The column users.must_change_password, and the central Drizzle schema.
2. EP-ADM-05 with `password`; EP-ADM-06 with `new_password`.
3. password_state and locked on the answers of EP-ADM-04, 05 and 06 (the list fields).
4. must_change_password on EP-AUTH-04 (/api/me); EP-AUTH-10 and EP-AUTH-09 as D-121 changes them.
5. The tests T-AUTH-27 to T-AUTH-31, both reviewers.
No new endpoint (134), no new error code (59), no new permission row, no new dependency.

NEEDED FROM THE OWNER BEFORE THIS STAGE
Nothing.

AGENTS AND TASKS, IN THIS ORDER (row P1-T28 in docs/14-build-plan.md section 4)
1. orchestrator            Read docs/14 P1-T26 to P1-T28 and docs/16 D-121, D-115.
2. database-builder        The column and the central Drizzle schema
3. api-builder             EP-ADM-04, 05 and 06 (src/modules/admin)
4. auth-security-builder   EP-AUTH-04, 09 and 10 (src/modules/auth)
5. qa-tester               T-AUTH-27 to T-AUTH-31; T-AUTH-12, 22, 23 and 26 still green
6. web-builder             Re-check P1-T27 (marked [m]) against the real API
7. isolation-and-money-reviewer, code-reviewer   Review the stage
8. orchestrator            Marks, stage report, local commit

READ FIRST
docs/16 D-121, D-115 · docs/02 §6.1, §6.6, §6.7 · docs/03 §2, §7 · docs/05 §3 (User), §4 (EP-AUTH-04,
09, 10), §5 (EP-ADM-04 to 06) · docs/12 §2, §4, §5 S30, §6.2, §6.4, §12 item 16 · docs/13 §4
(T-AUTH-27 to 31) · docs/15 §6 · packages/shared/src/schemas/admin.ts, auth.ts and common.ts ·
packages/mock-api/src/routes/admin.ts and auth.ts (the order of the checks, to copy) ·
apps/api/src/modules/admin/service.ts, src/modules/auth/routes.ts and src/lib/password.ts as they are.

BUILD, IN DETAIL
P1-T28, database (database-builder)
  - The column, exactly docs/03 §2:
      must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0,1))
  - WHERE IT GOES. The rule (docs/03 §2, and §7 rule 3):
      * First find out whether 0003_password_signin.sql has been applied to ANY remote database:
        `npx wrangler d1 migrations list pulikkal-central-staging --remote --env staging` lists the
        files still to be applied there (check the flags with --help; the production database too,
        if it exists). If you cannot run it, ask the owner. Do not assume.
      * NOT applied anywhere: add one more `ALTER TABLE users ADD COLUMN` line to
        apps/api/migrations/central/0003_password_signin.sql and make the local databases again.
        A file that no server has applied may be edited: rule 3 speaks of applied files.
      * Applied somewhere: do NOT edit 0003. Write a new file,
        apps/api/migrations/central/0005_d121_must_change_password.sql, with that one ALTER TABLE.
        The number is 0005 even when no 0004 exists yet: 0004 belongs to the push table of stage B14
        (0004_push_tokens.sql) in every document. wrangler applies every file whose name is not in
        its list of applied files, and the two files do not touch each other, so either may reach a
        server first. Never number this file 0004, and never renumber a file.
  - src/db/central.schema.ts: the column. Every sample user of test/seed.ts and
    scripts/seed-e2e-local.mjs keeps 0, the default. scripts/seed-super-admin.mjs is not touched.
P1-T28, admin endpoints (api-builder) — src/modules/admin/
  - EP-ADM-05: when `password` is given, hash it with hashPassword of src/lib/password.ts and, in the
    SAME db.batch() as the user row, store password_hash, password_set_at and
    must_change_password = 1. The audit row user.create gains "starting_password": true or false
    in after_json. Without `password` nothing changes from today.
  - EP-ADM-06: when `new_password` is given:
      * the target is the caller → VALIDATION with fields.new_password =
        `Use "Password" in your profile menu for your own account.` Nothing is changed.
      * otherwise, in ONE db.batch(): password_hash and password_set_at, must_change_password = 1,
        failed_logins = 0, locked_until = NULL (so it also unlocks), revokeAllUserSessionsQuery for
        that person, and the audit row user.password_set (actor: the caller; summary "Set a starting
        password for {name} ({email})"; no before_json and no after_json).
      * a body with only `new_password` writes that row and NO user.update row. With other fields
        as well, their usual row (user.update or user.deactivate) is written beside it, same batch.
  - EP-ADM-04, 05 and 06: every User in the answer carries password_state ('none' when
    password_hash is NULL, 'starting' when must_change_password = 1, else 'set') and locked
    (locked_until is in the future). One mapper for the three. The hash never leaves the server.
P1-T28, the person's own password (auth-security-builder) — src/modules/auth/
  - EP-AUTH-04 GET /api/me: add must_change_password (true when the column is 1). Always sent.
  - EP-AUTH-10: while the caller's must_change_password is 1, current_password is not required and
    not checked. The batch also sets must_change_password = 0. The rest is as today: the other
    sessions are revoked, audit auth.password_set.
  - EP-AUTH-09: the batch also sets must_change_password = 0.
  - No middleware and no other endpoint looks at the flag: the server refuses nothing while it is 1
    (docs/12 §4 says why).
RECHECK (docs/17 §6)
  - P1-T27 (web) against the real API: T-E2E-31 with `pnpm e2e`.

CHECKS
- pnpm --filter api test: T-AUTH-27 to T-AUTH-31; T-AUTH-12, 22, 23 and 26 unchanged and green; the
  migration and schema test of docs/03 §7 rule 4; T-ROLE-01 unchanged (there is no new endpoint).
- npx vitest run packages/shared/src/permissions.test.ts packages/shared/src/errors.test.ts: 134 IDs
  and 59 codes, as before.
- pnpm lint, pnpm typecheck, pnpm test, pnpm e2e.
- isolation-and-money-reviewer answers docs/12 §12 items 14 and 16 with evidence; code-reviewer checks
  the code against docs/02 §6.7 and docs/05 §4, §5.

CANNOT BE VERIFIED LOCALLY (write it under "Not verified")
- Whether 0003 was applied on a remote database, when wrangler cannot be run against it.
- The "Choose your own password" sheet of the Android app against the real API: it is built in
  Antigravity (P7-T27) and needs a device.

DO NOT
- Add an endpoint, an error code, a permission row or a dependency.
- Return, log or audit a password or a hash, or show a starting password again once it was typed.
- Let anyone but a Super Admin set a password, let EP-ADM-06 set the caller's own, or let anyone set
  another person's user ID.
- Refuse any other call because must_change_password is 1.
- Number a migration 0004, or edit a migration that a server has applied.
- Change packages/shared, packages/mock-api, apps/web or apps/mobile to make a check pass.

DONE WHEN
Every check passes and no must fix is open. P1-T28 is marked [x]; P1-T27 is marked [x] with today's
date after the recheck. docs/reports/backend-B12a.md is written and the work is committed locally,
with your own files only (another tool works in this folder: the note at the top of this file).

REPORT in the format of backend-prompt.md section 5. Say which of the two migration cases applied.
```

**Look at it yourself**

- Users → "Add user", with a starting password. In a private window sign in as that person with it: "Choose your own password" covers the page and cannot be closed. Choose one; it goes.
- Back on Users the person's row read "Starting password" and now reads "Set".
- As that person type a wrong password five times: the row shows "Locked". "Reset password" → the badge goes, the person is signed out, and the new starting password signs in.
- Your own row has no "Reset password".

**Needed before this stage:** nothing. Stage B12 must be done first.

### B13 · Three staff alerts and the stage's name in the activity log (D-116)

**You will see:** the alerts bell of staff and of the owner says how many students failed the driving test, how many passed and wait for their licence, and how many licences were issued in the last 7 days, each row opening the right list. "Recent activity" reads "Arun set the stage of Rahul Kumar (PLK-00042) to Learner's passed" and no longer shows `learners_passed`. The new student screens of D-116 (three cards, the next-step button, Undo) already work against the real API, because they use endpoints that exist.

```text
STAGE B13 · Three staff alerts and the stage's name in the activity log (D-116)
Repository: this folder. Follow backend-prompt.md section 5 and AGENTS.md. Work in apps/api only.

WHERE THINGS STAND
D-116 changed the student screens: three cards (Classes, Payment, Licence), one button for the next step
of the licence, "Undo" on the toast, "Go back one step". The screens are built on the mock (P2-T22,
P7-T22). The step logic and the one copy of the stage names are in packages/shared/src/licence-steps.ts
(nextLicenceSteps, STAGE_LABELS, LICENCE_BAR, licenceBarIndex, previousStage), and the mock already
answers the three alerts (packages/mock-api/src/routes/dashboard.ts). D-116 changed NO contract: no
endpoint (131 when it was decided; D-119 later made it 133, in stage B14, and D-120 made it 134, in
stage B15), no table, column or migration, no error code (58 then; 59 since D-120), no schema, no
permission row. So apps/api needs only the two small things below.

UNDO NEEDS NOTHING FROM THE SERVER
"Undo" and "Go back one step" are ordinary requests to endpoints that exist: EP-STU-21 and EP-STU-08
with null, EP-STU-04 with the earlier stage and the cleared date, EP-STU-18 with the earlier stage
(docs/04 §1, "The next step on the screens", item 4). Do not add an undo endpoint, an "undo" flag, a
stored history of stages, or any new behaviour to EP-STU-04, 07, 08, 18 or 21. This stage only PROVES
that those calls put a student back (T-STU-38, T-STU-39). If a case fails because an endpoint does not
do what docs/05 says (for example EP-STU-04 ignores `licence_issued_on: null`), that is a defect of the
endpoint against its own document: fix it to match docs/05, say so in the report, and change nothing
else. If docs/05 itself does not allow the call, stop and report to architect.

GOAL
1. Three alert counts in apps/api/src/modules/dashboard/alerts.service.ts.
2. The `student.stage` audit summary names the stage by its label, in EP-STU-04 and EP-STU-18.
3. The tests, both reviewers.

AGENTS AND TASKS, IN THIS ORDER (row P6-T27 in docs/14-build-plan.md section 9)
1. orchestrator            Read docs/14 P6-T27, P2-T22, P7-T22 and docs/16 D-116.
2. api-builder             The three alerts; the audit summary
3. qa-tester               T-DSH-07 (16 codes), T-DSH-17, T-DSH-18, T-STU-38, T-STU-39
4. web-builder, mobile-builder   Re-check P2-T22 and P7-T22 (marked [m]) against the real API
5. isolation-and-money-reviewer, code-reviewer   Review the stage
6. orchestrator            Marks, stage report, local commit

READ FIRST
docs/16 D-116 · docs/04 §1 (BR-STU-11, 12, 13, 15, 17, 20, 21 and "The next step on the screens"), §9
(BR-DSH-03, BR-DSH-07 and the alert table) · docs/05 §3 (`Alert`), EP-DASH-03, EP-ADM-07, EP-STU-04,
EP-STU-18 · docs/12 §6 (the sentence on `student.stage`), §6.3 · docs/13 §2 (the seed), T-DSH-07, 17, 18,
T-STU-38, 39 · packages/shared/src/licence-steps.ts · packages/mock-api/src/routes/dashboard.ts (the
three alerts: copy the level, the message and the link) · apps/api/src/modules/dashboard/
alerts.service.ts and src/modules/students/service.ts as they are now.

BUILD, IN DETAIL
P6-T27, alerts (api-builder) — src/modules/dashboard/alerts.service.ts, in computeBranchAlerts
  - Add three sums to the students query that is already there (one query, no new round trip):
      TEST_FAILED   status = 'active' AND stage = 'test_failed' AND the student is current
      TEST_PASSED   status = 'active' AND stage = 'test_passed' AND the student is current
      LICENCE_ISSUED_RECENT   status = 'active' AND stage = 'licence_issued' AND licence_issued_on is
                    one of the last 7 IST business dates, today included: licence_issued_on >= today − 6
                    AND licence_issued_on <= today, with `today` from todayBusinessDate() and addDays,
                    as the query already does for the test dates. Never use the UTC date or SQLite's
                    date('now').
    "Current" = not archived and not a past student (BR-STU-15), written as the query already writes
    it for STUDENT_NO_GROUP and NO_INSTRUCTOR. A student at `test_failed` or `test_passed` is never a
    past student, so `status = 'active'` is enough for the first two; a student whose licence is
    issued IS a past student, so the third counts past students on purpose and only leaves out the
    archived ones. Only the types with a licence have these stages (category IN ('learning_licence',
    'licence_only')); a Learning student stays at `enrolled`.
  - Push an alert only when its count is above 0, after NO_INSTRUCTOR and before RECONCILE_MISMATCH:
      TEST_FAILED            level 'warning'  link `/b/${slug}/students?stage=test_failed`
      TEST_PASSED            level 'info'     link `/b/${slug}/students?stage=test_passed`
      LICENCE_ISSUED_RECENT  level 'info'     link `/b/${slug}/past-students`
    with `count` and the message of the mock, word for word, singular and plural:
      "1 student failed the driving test. Set a new test date." / "N students failed …"
      "1 student passed the driving test. Record the licence when it is issued." / "N students passed …"
      "1 licence was issued in the last 7 days. Check the balance and close the file." / "N licences were …"
  - Roles: staff and super_admin, which is what EP-DASH-03 allows today. Add no role check and change
    no permission row. EP-ADM-07 calls the same function, so the owner's overview gets the three
    alerts with no further change; do not write a second copy there.
P6-T27, audit summary (api-builder) — src/modules/students/service.ts
  - A `student.stage` row, written by EP-STU-04 when the stage changes and by EP-STU-18 always, has a
    summary that names the stage by STAGE_LABELS[stage] of `@pulikkal/shared`, never by the stored
    value: "<actor name> set the stage of <student name> (<code>) to Learner's passed" (docs/12 §6).
    Today EP-STU-18 writes "… updated stage of … to learners_passed" and EP-STU-04 writes "Updated
    student …" for a stage change: both become the sentence above. Nothing else of the row changes:
    the action, before_json and after_json, the actor, the batch.
  - Import STAGE_LABELS from `@pulikkal/shared` (the package root exports it). Do NOT copy the labels
    into apps/api. src/modules/reports/stage-label.ts holds such a copy today, with `test_failed`
    missing: make getStageLabel read STAGE_LABELS too, or delete the file and use STAGE_LABELS at its
    one caller, so one copy is left. apps/api has imported only subpaths of the shared package so far
    (`@pulikkal/shared/dates`). If the root import breaks the Worker build or the typecheck, do not
    work around it in apps/api: write under "Needs" that contracts-builder adds the subpath
    `"./licence-steps": "./src/licence-steps.ts"` to the `exports` of packages/shared/package.json,
    and the orchestrator gives that one line to contracts-builder inside this stage (section 5
    rule 8). No other change outside apps/api.
RECHECK (docs/17 §6)
  - P2-T22 (web) and P7-T22 (Android) against the real API: T-E2E-27, 28 and 29 with `pnpm e2e`; on
    the phone, device script steps 35 and 36. Look at: each next step, the toast with "Undo", "Go back
    one step", the blocked card of A11, the instructor's "Licence issued" with its question and no
    "Undo", the three alerts appearing and clearing, and "Recent activity" with the stage by its name.

CHECKS
- pnpm --filter api test: T-DSH-07 with 16 codes (13 before); T-DSH-17 (each of the three alerts
  appears under its condition, with its level, count and link, for staff and for the owner; 403 for
  the instructor and the Vehicle In-charge; each clears: a new test date, a licence date on the eighth
  day back, an archived student); T-DSH-18 (both summaries hold the label and not the stored value,
  and both rows are in `activity`); T-STU-38 (staff: each step forward and back, dates cleared, every
  call audited); T-STU-39 (instructor: the stage goes back, the date stays, and after `licence_issued`
  the next call is 403). T-STU-14, T-STU-27, T-STU-29, T-ROLE-17 and T-DSH-03 unchanged, except where
  one of them asserts the old summary text: change that assertion to the new sentence and say so.
- T-ROLE-01 and T-ISO-01 generated with the same endpoints before and after this stage; pnpm --filter
  shared test (58 error codes and 133 endpoint IDs since D-119, 131 before; 59 and 134 since D-120):
  the numbers must NOT move in this stage.
- T-DSH-17 with the test clock at 2026-12-20T19:00:00Z as well (00:30 IST on the 21st): a licence
  issued on 2026-12-15 counts and one issued on 2026-12-14 does not, which proves the IST date.
- pnpm lint, pnpm typecheck, pnpm test, pnpm e2e. (If stage B12 is not done, `pnpm --filter api
  typecheck` is already red from D-115: say so, and show that this stage adds no new error.)
- isolation-and-money-reviewer: the three counts read only c.var.db of the request's branch (give two
  branches different counts and read each); an instructor and a Vehicle In-charge get 403 from
  EP-DASH-03 as before; no money row, cache column or outbox row is written by this stage.
  code-reviewer: the code against docs/04 §9 and docs/12 §6; no second copy of the stage names is
  left in apps/api; nothing was added that the documents do not ask for.

CANNOT BE VERIFIED LOCALLY (write it under "Not verified")
- The alerts on staging with the school's real students, until staging has the build.
- Steps 35 and 36 of the device script, if no phone is at hand: say that nobody has looked yet.

DO NOT
- Add or change an endpoint, a request or response shape, a table, a column, a migration, an error
  code or a permission row. The same endpoints and the same error codes before and after.
- Store an alert, or add a setting for the 7 days.
- Change who may set a stage, the application-number rule (BR-STU-20), or what EP-STU-18 does with a
  date: it sets dates and never clears one. An instructor's undo therefore leaves the pass date or the
  test date in place (docs/04 §1 item 4). That is known and reported to the owner; do not "fix" it here.
- Send a WhatsApp message, or write an outbox row, for a stage change or an undo.
- Change packages/shared, packages/mock-api or a screen to make a check pass. A real difference found
  in the recheck goes through doc-change first.

DONE WHEN
Every check passes and no must fix is open. P6-T27 is marked [x]; P2-T22 and P7-T22 are marked [x] with
today's date after the recheck. docs/reports/backend-B13.md is written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- As staff, open a student whose driving test is scheduled and press "Test failed". Open the bell: "1 student failed the driving test. Set a new test date." Click it: the Students list shows that student alone.
- Press "Set new test date" on that student: the alert is gone.
- Press "Test passed", then "Licence issued": the bell says one licence was issued in the last 7 days and opens Past students.
- On the dashboard, "Recent activity" names each stage in words.

**Needed before this stage:** nothing.

### B14 · Push notifications in the API, and three branch separation fixes (D-119)

**You will see:** a phone that pressed "Turn on" gets a notification within 5 minutes when something needs its owner: "Test failed · 1 student. Open the app." It never shows a name or an amount, nothing comes between 21:00 and 07:00, and staff of one branch hear nothing about the other. Three faults the audit found are closed as well: a user moved to another branch must be given a staff record there; an error in one branch no longer stops the other branch's reminders; and the second WhatsApp number is no longer shown as unlinked after the gateway restarts.

```text
STAGE B14 · Push notifications in the API, and three branch separation fixes (D-119)
Repository: this folder. Follow backend-prompt.md section 5 and AGENTS.md. Work in apps/api, and in
apps/wa-gateway for fix 3 only.

WHERE THINGS STAND
D-119 added push on Android. The contracts are written: packages/shared has the two request schemas,
the client methods epPush01 and epPush02, and EP-PUSH-01 and EP-PUSH-02 in permissions.ts for all four
roles (133 endpoint IDs, was 131; 134 since D-120 added EP-STU-22, whose route is stage B15's work);
the mock answers both with { ok: true } and sends nothing (P1-T25).
The Android app asks the person once, gets an Expo push token and calls EP-PUSH-01; it calls EP-PUSH-02
before EP-AUTH-03 at sign-out (P7-T25). apps/api has neither endpoint, no table and sends nothing.
D-117 and D-118 (Google sign-in set-up, the installer, the apps updating themselves) changed nothing
in the API: there is nothing to build for them here.

GOAL
1. Central migration 0004: the table push_tokens.
2. EP-PUSH-01 and EP-PUSH-02.
3. The push scan in the scheduled handler, and the sender that calls Expo's push service.
4. The three branch separation fixes.
5. The tests, both reviewers.

AGENTS AND TASKS, IN THIS ORDER (rows P6-T28 and P6-T29 in docs/14-build-plan.md section 9)
1. orchestrator            Read docs/14 P6-T28, P6-T29, P1-T25, P7-T25 and docs/16 D-119.
2. database-builder        Migration central/0004_push_tokens.sql and the Drizzle schema
3. auth-security-builder   EP-PUSH-01, EP-PUSH-02; `{ "locked": true }` on the audit row of the lock
4. api-builder             The push module: events, state changes, daily items, text, receivers, sender
5. whatsapp-automation     The scan called from the scheduler; fix 2
6. api-builder             Fix 1
7. gateway-builder         Fix 3
8. qa-tester               T-PSH-01 to T-PSH-14, T-ROLE-18 (nine), T-ROLE-22, T-WA-36, T-GW-13
9. mobile-builder          Re-check P7-T25 (marked [m]) against the real API, if a phone is at hand
10. isolation-and-money-reviewer, code-reviewer   Review the stage
11. orchestrator           Marks, stage report, local commit

READ FIRST
docs/16 D-119 · docs/04 §13 (BR-PSH-01 to BR-PSH-12 and both tables: who is told what; text and path)
· docs/03 §2 (push_tokens, the push keys of system_kv), §7 · docs/05 §1, §4 (EP-PUSH-01, EP-PUSH-02,
EP-AUTH-03, EP-AUTH-07 notes), §18 · docs/02 §2 (Push), §4.3, §8 · docs/12 §4 (Push token), §5 S26,
§6.1, §6.2, §9, §11 · docs/13 §5.11 (T-PSH-01 to 14), T-ROLE-18, T-ROLE-22, T-WA-36, T-GW-13 ·
docs/10 §15 (what the phone does with a push) · packages/shared/src/schemas/auth.ts and
permissions.ts · apps/api/src/wa/scheduler.ts, src/modules/admin/service.ts and
apps/wa-gateway/src/index.ts as they are now.

BUILD, IN DETAIL
P6-T28, migration (database-builder) — apps/api/migrations/central/0004_push_tokens.sql
  - The table of docs/03 §2, word for word:
      push_tokens(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                  token TEXT NOT NULL UNIQUE, device_label TEXT, created_at TEXT NOT NULL,
                  last_seen_at TEXT NOT NULL, disabled_at TEXT)
      CREATE INDEX push_tokens_user ON push_tokens(user_id)
  - Central only. No branch migration: no branch table or column changes in this stage.
  - It is file 0004 because password sign-in is 0003 (stage B12). If B12 is not done, do it first:
    do not number this file 0003. Stage B12a (D-121) does not move it: its column sits inside 0003,
    or, when a server had already applied 0003, in 0005_d121_must_change_password.sql. So this file
    is 0004 also when a 0005 is already in the folder (docs/03 §2).
  - src/db/central.schema.ts mirrors it by hand; the schema test (docs/03 §7 rule 4) covers it.
P6-T28, endpoints (auth-security-builder) — src/modules/auth/
  - EP-PUSH-01  PUT /api/me/push-token   roles: every signed-in role (as EP-AUTH-10 and EP-AUTH-11)
      body { token, device_label? } from the shared schema (strict; token 10 to 200, label up to 60)
      An upsert by `token`, in one statement or one batch:
        token unknown        → insert a row for the caller (created_at = last_seen_at = now)
        token of the caller  → last_seen_at = now, device_label as sent, disabled_at = NULL
        token of another user→ the same row MOVES to the caller: user_id = caller, last_seen_at = now,
                               device_label as sent, disabled_at = NULL. Never two rows for one token.
      Answer { ok: true }. No audit row. No branch database is opened: these are /api/me routes
      outside the branch router, like EP-AUTH-10.
  - EP-PUSH-02  DELETE /api/me/push-token   roles: every signed-in role
      body { token }. Delete the row WHERE token = ? AND user_id = caller. Answer { ok: true } also
      when nothing was deleted. A token of another user is left alone.
  - EP-AUTH-03 (sign-out) does NOT change. It has no body, so it cannot know the phone's token; the
    Android app removes its token with EP-PUSH-02 just before it calls EP-AUTH-03. Do not add a body
    to EP-AUTH-03 and do not delete a user's tokens there: the person may be signed in on a second
    phone, which must keep its pushes (T-PSH-02).
  - Do NOT rely on EP-PUSH-02 for clean-up. A session that ends by expiry (401) never calls it. Such a
    token is covered by three things you build here: the move at the next sign-in on that phone
    (EP-PUSH-01), DeviceNotRegistered (below), and receivers being read fresh from `users` at send
    time, so a switched-off user gets nothing.
  - EP-AUTH-07: the audit row `auth.login_refused` written by the wrong password that sets
    users.locked_until carries `{ "locked": true }` in after_json. Nothing else of EP-AUTH-07 changes.
  - Permission rows: EP-PUSH-01 and EP-PUSH-02 are already in packages/shared/src/permissions.ts as
    ANY_SIGNED_IN. Register both routes with those IDs so the role matrix finds them. Change no other
    row.
P6-T28, the push module (api-builder) — src/modules/push/ (text.ts, receivers.ts, events.ts,
state.ts, daily.ts, send.ts, scan.ts; fewer files if they stay small)
  - scan.ts exports one function for one branch, called by the scheduler with that branch's database,
    the central database, the branch row and the clock. It never opens a branch database itself
    (rule 2 of AGENTS.md: only middleware/branch.ts and the scheduler's existing loop do).
  - Time: IST business dates and IST hours from the injected clock, as the scheduler already does.
    Never the UTC date or SQLite's date('now').
  - QUIET HOURS, 21:00 to 07:00 IST (BR-PSH-07). In that time the scan sends nothing and does not
    move a cursor. The first run at or after 07:00 finds every audit row above the cursor: the rows
    whose `at` falls in the quiet hours are counted for each receiver and sent as ONE push
    ("While you were away", "{n} updates. Open the app.", channel `summary`, path = the role's home);
    rows from 07:00 on go out as usual. Then the cursor moves.
  - EVENTS (BR-PSH-02, BR-PSH-08). Read audit_log WHERE id > cursor ORDER BY id, cursor =
    system_kv `push.cursor.{slug}`. When the key does not exist yet, set it to MAX(id) and send
    nothing (no flood on the first run). After the rows are handled, set the cursor to the highest id
    read, whether or not the send succeeded: a lost push is not sent again. Rows to turn into pushes:
      student.stage with the new stage test_failed / test_passed / licence_issued → branch staff
      payment.collect                                    → branch staff (cash and UPI have two titles)
      student.create, student.update that set instructor_staff_id to an instructor's staff row
                                                         → that instructor
      student.extra_classes                              → the student's instructor
      payment.create                                     → the student's instructor
      refund.create, payment.void                        → every Super Admin, with `branch`
    Every other action is skipped. The student's instructor is students.instructor_staff_id as it is
    now, looked up in this branch's database; the instructor's user is the active central user with
    role `instructor`, this branch and that staff_id.
    Central events: once per run, not per branch, read admin_audit_log WHERE id > cursor
    (`push.cursor.central`) for `auth.password_reset_requested` and for `auth.login_refused` rows with
    after_json `{ "locked": true }` → every Super Admin, no `branch`.
  - OWN ACTION (BR-PSH-06). Leave the row's actor_id out of its receivers. For a central row also
    leave out the user the row is about.
  - GROUPING. In one run, the rows of one item for one receiver are one push with their count.
  - STATE CHANGES (BR-PSH-08), for branch staff:
      the branch's sender: `disconnected` when wa_senders.status is not 'connected', `paused` when
      paused = 1, else `ok`. Compare with system_kv `push.wa.{slug}`; when it differs, write the new
      value, and send a push only when the new value is `disconnected` or `paused`. A branch with no
      sender sends nothing.
      failed messages: the count the alert WA_FAILED uses (status 'failed' in the last 24 hours).
      When it is above 0 and system_kv `push.wa_failed.{slug}` is not today's date: send one push
      with the count and write today's date.
  - DAILY ITEMS (BR-PSH-08). Each has a time and a key holding a business date. An item is due when
    the IST time is at or after its time and before 21:00, and its key is not today. Handle it, then
    write today's date, also when the count was 0 and nothing was sent:
      09:00  fees overdue          `push.daily.fees_overdue.{slug}`     branch staff; the students of
                                   the dues list flagged `overdue` (BR-FEE-14); reuse that query
      18:00  driving tests tomorrow `push.daily.tests_tomorrow.{slug}`  branch staff: active students
                                   with test_date = tomorrow; and each instructor: own students of
                                   that list, their own count
      18:00  no vehicle log today  `push.daily.vehicle_log.{slug}`      each Vehicle In-charge of the
                                   branch with no entry of their own staff row dated today that is
                                   not cancelled
      20:00  daily summary         `push.daily.summary` (one key, not per branch)  every Super Admin;
                                   reads nothing from any branch and holds no figure
  - RECEIVERS (BR-PSH-05), read from the central database at send time:
      branch staff      users WHERE role = 'staff' AND branch_id = this branch AND active = 1
      instructor        users WHERE role = 'instructor' AND branch_id = this branch AND staff_id = ?
                        AND active = 1
      Vehicle In-charge users WHERE role = 'vehicle_incharge' AND branch_id = this branch AND active = 1
      Super Admin       users WHERE role = 'super_admin' AND active = 1
    then their push_tokens rows WHERE disabled_at IS NULL. A Super Admin gets ONLY the Super Admin
    rows of the table, not the staff rows. Name each role you allow; never "not an instructor".
  - TEXT (BR-PSH-03): the table "Text and path" of docs/04 §13, word for word, in text.ts as one map
    from item to { title, body(n), path, channel }. Singular for a count of 1 ("1 student."). Here it
    is, so nothing is guessed; {n} is the count and every body ends with "Open the app.":
      Test failed                 "Test failed"              "{n} students. Open the app."              /(staff)/(tabs)/students     students
      Test passed                 "Test passed"              "{n} students. Open the app."              /(staff)/(tabs)/students     students
      Licence issued              "Licence issued"           "{n} students. Open the app."              /(staff)/past-students       students
      WhatsApp disconnected       "WhatsApp is disconnected" "Messages are waiting. Open the app."      /(staff)/whatsapp            system
      WhatsApp paused             "WhatsApp is paused"       "Messages are waiting. Open the app."      /(staff)/whatsapp            system
      WhatsApp messages failed    "WhatsApp messages failed" "{n} messages. Open the app."              /(staff)/whatsapp            system
      Cash taken by an instructor "Cash to receive"          "{n} payments taken by an instructor. Open the app."  /(staff)/(tabs)/payments  money
      UPI taken by an instructor  "Payment taken by an instructor"  "{n} payments. Open the app."       /(staff)/(tabs)/payments     money
      Driving tests tomorrow      "Driving tests tomorrow"   "{n} students. Open the app."              /(staff)/(tabs)              students
      Fees overdue                "Fees overdue"             "{n} students. Open the app."              /(staff)/(tabs)/payments     money
      Student given (instructor)  "New student"              "{n} students given to you. Open the app." /(instructor)/(tabs)         students
      Extra classes (instructor)  "Extra classes added"      "{n} of your students. Open the app."      /(instructor)/(tabs)         students
      Payment (instructor)        "Payment recorded"         "{n} of your students. Open the app."      /(instructor)/(tabs)         money
      Test tomorrow (instructor)  "Test tomorrow"            "{n} of your students. Open the app."      /(instructor)/(tabs)         students
      Daily summary               "Daily summary"            "Today's figures of both branches are ready. Open the app."  /(admin)/overview  summary
      Refund                      "Refund recorded"          "{n} refunds. Open the app."               /(staff)/(tabs)/payments     money
      Cancelled payment           "Payment cancelled"        "{n} payments. Open the app."              /(staff)/(tabs)/payments     money
      Password reset asked for    "Password reset asked"     "{n} accounts. Open the app."              /(admin)/overview            system
      Account locked              "Account locked"           "{n} accounts. Open the app."              /(admin)/overview            system
      No vehicle log today        "Vehicle log"              "No entry for today yet. Open the app."    /(vehicle)/(tabs)            system
      After the quiet hours       "While you were away"      "{n} updates. Open the app."               the role's home              summary
    COUNTS ONLY. No name, phone number, student code, receipt number or amount in any title or body,
    for any role. If this table and docs/04 §13 ever differ, docs/04 is right.
  - DATA (BR-PSH-04): data = { path, branch?, channel }. `branch` is the branch's slug on every push
    built from a branch; absent on the central items and the daily summary. `path` is written in the
    Android app's own route form exactly as above; the app drops any other form. Send the message's
    `channelId` equal to data.channel. Put no ID of a student, a payment or a user in the data.
  - SENDING (send.ts): plain fetch, POST https://exp.host/--/api/v2/push/send, JSON body = an array of
    messages { to, title, body, data, channelId, sound: 'default' }, in batches of at most 100
    messages. No SDK, no new dependency, no key and no new secret or variable. The fetch is injected
    so tests give a stub. Read the answer's `data` array in the order sent: a ticket with
    status 'error' and details.error = 'DeviceNotRegistered' sets push_tokens.disabled_at = now for
    that token (BR-PSH-10). Any other error, a non-2xx answer, a time-out or a thrown fetch is logged
    with the branch slug and the request ID, without the tokens, and swallowed. Never retry.
  - NO REQUEST SENDS A PUSH (BR-PSH-09). Do not call send.ts, and do not write to system_kv or
    push_tokens for a push, from any endpoint or service. Pushes are built only from what the scan
    reads. No outbox table, no queue.
P6-T28, the scheduler (whatsapp-automation) — src/wa/scheduler.ts
  - Call the push scan as the LAST step of each branch's pass, inside its own try/catch, so that a
    failed push never holds back a WhatsApp step. Call the central events and the daily summary once
    per run, after the branches, inside a try/catch too.

BRANCH SEPARATION FIXES (P6-T29) — three faults found by the audit; each is small, each gets its test
  1. api-builder — apps/api/src/modules/admin/service.ts, EP-ADM-06, around lines 423 to 426 (the
     `carriesOver` rule). Today the old staff_id is carried over when the role is not
     vehicle_incharge, also when branch_id changes. A staff id belongs to one branch's database, so in
     the new branch it points at somebody else. Make it: for ANY staff-linked role, when branch_id
     changes, a new staff_id is required (`VALIDATION`, fields.staff_id) and the old one is never
     carried over, as is already done for the Vehicle In-charge. When the branch stays the same the
     existing rule stays. Test: T-ROLE-22.
  2. whatsapp-automation — apps/api/src/wa/scheduler.ts. Put a try/catch around each branch's pass,
     so that an error in one branch (a missing binding, a failed query) is logged with the branch's
     slug and stops neither the other branch nor the 03:00 reconcile. Do not swallow silently: log
     it. Test: T-WA-36.
  3. gateway-builder — apps/wa-gateway/src/index.ts, lines 33 to 55. At start, restore the saved
     session of every `sender-N.sqlite` file found in the data folder, not only of the IDs in
     SENDER_IDS (default '1'). Today the second branch's number is shown as unlinked after a restart
     although its session file is there. A file with another name is ignored. Test: T-GW-13.
     Deploying the gateway is not part of this stage: write under "Needs from the owner" that the
     VPS takes this fix with the usual update (docs/15 §7.7).

RECHECK (docs/17 §6)
  - P1-T25 against the real API: T-MOCK-06's calls give the same answers from apps/api.
  - P7-T25 on a real phone, if one is at hand: device script step 39 (docs/13 §9).

CHECKS
- pnpm --filter api test: T-PSH-01 to T-PSH-14 as docs/13 §5.11 writes them. In short: the upsert and
  the move of a token to the current user; EP-PUSH-02 and sign-out, with the second phone kept;
  branch separation of pushes (staff.b gets nothing of pulikkal; the owner gets only the Super Admin
  rows); own action not pushed; two phones, one user; quiet hours with the 07:00 summary;
  DeviceNotRegistered switches a token off and EP-PUSH-01 switches it on again; each item sent once
  over three runs; the text and data of every item with no name and no amount; a failed push never
  fails a request or the run; the instructor's reach; the daily items at 09:00, 18:00 and 20:00 IST
  and nothing after 21:00; the central items; the shared schema and the count.
- T-ROLE-22, T-WA-36 (apps/api), T-GW-13 (pnpm --filter wa-gateway test).
- T-ROLE-01 and T-ISO-01 generated with 133 endpoints; T-ROLE-18: the Vehicle In-charge reaches
  exactly nine (EP-AUTH-03, 04, 10, 11, EP-PUSH-01, 02, EP-VEH-01 to 03). pnpm --filter shared test:
  the error codes unchanged by this stage (59 since D-120, 58 before), and 134 endpoint IDs since
  D-120 (133 before): EP-STU-22 has no route until stage B15 and is left out of the two matrices.
- T-PSH-06 and T-PSH-12 with clocks on both sides of midnight UTC, which proves the IST hours.
- No test reaches the network: Expo's service is always the stub.
- pnpm lint (the branch-binding rule still passes: the push module names no binding), pnpm typecheck,
  pnpm test, pnpm e2e.
- isolation-and-money-reviewer: give the two branches different events and read what each phone would
  get; no count of one branch in a push of the other; `push_tokens` and the push keys hold no student
  or money data; no payments, class_log, cash_handovers, vehicle_logs or audit_log row is written or
  changed by the scan (it only reads them); no request path sends a push; fix 1 with a real move
  between branches. code-reviewer: the code against docs/04 §13; one copy of the text table; nothing
  added that the documents do not ask for.

CANNOT BE VERIFIED LOCALLY (write it under "Not verified")
- A real push on a real phone through Expo and Firebase (V-29): it needs the owner's Expo project,
  the Firebase files given to EAS, a Play or preview build, and this stage deployed to staging.
- What Expo's service answers for a dead token in practice: the stub follows Expo's documentation.
  Read that documentation before writing send.ts; do not rely on memory for the field names.
- Fix 3 on the VPS with two real numbers.

DO NOT
- Put a student's name, a phone number, a code, a receipt number or an amount into a push, a log line
  or system_kv. Do not log a push token.
- Send a push from a request, add a queue or an outbox for pushes, or retry a failed send.
- Add a setting, a screen, an endpoint or a table beyond those named here (133 routes after this
  stage; EP-STU-22 and its error code CASH_NOT_HANDED_OVER belong to stage B15), a dependency, a
  secret or a Worker variable.
- Send a push to a role the table does not name, to the web or the `.exe`, or to a student.
- Add push to WhatsApp: no wa_outbox row is written by this stage, and enqueue() is not touched.
- Change EP-AUTH-03, or delete a user's tokens when a session ends.
- Write any key, token, google-services.json or service-account file into the repository, a test or
  the report. The API needs none of them.
- Change packages/shared, packages/mock-api, apps/mobile or a screen to make a check pass. A real
  difference goes through doc-change first.

DONE WHEN
Every check passes and no must fix is open. P6-T28 and P6-T29 are marked [x]; P1-T25 is marked [x]
after the recheck, and P7-T25 when step 39 was done on a phone, else it stays [m] with the reason.
docs/reports/backend-B14.md is written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- On an Android phone with the Play or preview build, sign in as staff and press "Turn on". From the web, as another staff member of the same branch, mark a student as failed in the driving test. Within 5 minutes the phone shows "Test failed · 1 student. Open the app." Tap it: the Students tab opens.
- Do the same from the other branch: this phone shows nothing.
- Sign out on the phone and repeat: nothing arrives.
- After 21:00 repeat: nothing arrives until 07:00, then one line "While you were away".

**Needed before this stage:** nothing for the build and its tests. For a real push on a phone: your Expo project (`eas init`), the Firebase project with its two files given to EAS by you and never pasted into the conversation, and a Play or preview build of the Android app (`docs/15-setup-deploy-operations.md` sections 8.2 to 8.4).

### B15 · Delete a student with all their records (D-120)

**You will see:** on a student's page, staff or the owner open More, press "Delete student", type a reason and the student's code, and the student is gone with their payments, classes, messages and group place. The month's totals go down by what that student had paid. The activity log keeps one line saying who deleted whom and why, and the owner's phone shows "Student deleted · 1 student. Open the app." A student whose cash an instructor still holds cannot be deleted. No other student's payment can be deleted, by anyone, in any way.

```text
STAGE B15 · Delete a student with all their records (D-120)
Repository: this folder. Follow backend-prompt.md section 5 and AGENTS.md. Work in apps/api only.

WHERE THINGS STAND
D-120 is the owner's decision of 2026-12-28: a student entered by mistake, entered twice, or who has
left can be deleted for good. It is the ONE exception to rule 4 of AGENTS.md and to BR-GEN-03, and it
covers the rows of the deleted student only. The contracts are written (P2-T23): packages/shared has
deleteStudentRequestSchema, the client method epStu22, EP-STU-22 in permissions.ts for super_admin
and staff (134 endpoint IDs, was 133), the error CASH_NOT_HANDED_OVER (409; 59 error codes, was 58),
the helper canConfirmStudentDelete, and deleted_paise in CashHandover. The mock deletes from its
store. The web profile (P2-T24) and the Android profile (P7-T26) have "Delete student" under More,
and Android has Archive and Restore too. apps/api has no such route; its triggers refuse every
delete of a payment, a class entry and a hand-over line; its CashHandover has no deleted_paise.
Stage B14 must be done first: the push item of this stage is one more row of the tables B14 built.
If P6-T28 is not marked [x], stop and say so.

GOAL
1. Branch migration 0007: the column students.deleting and three triggers made again.
2. EP-STU-22, with its one batch and its audit row.
3. The answers that change because a student can now be missing: CashHandover, AuditEntry, the ack.
4. The push item "Student deleted" for the Super Admin.
5. The tests, both reviewers.

AGENTS AND TASKS, IN THIS ORDER (row P6-T30 in docs/14-build-plan.md section 9)
1. orchestrator          Read docs/14 P6-T30, P2-T23, P2-T24, P7-T26 and docs/16 D-120.
2. database-builder      Migration branch/0007_d120_delete_student.sql and the Drizzle schema
3. api-builder           EP-STU-22; CashHandover; AuditEntry; "Recent activity"; the push item
4. whatsapp-automation   The ack and the receipt for an outbox row that is gone
5. qa-tester             T-STU-40 to T-STU-45, T-PSH-15, the two matrices with 134 endpoints
6. web-builder, mobile-builder   Re-check P2-T24 and P7-T26 (marked [m]) against the real API
7. isolation-and-money-reviewer, code-reviewer   Review the stage
8. orchestrator          Marks, stage report, local commit

READ FIRST
docs/16 D-120 · docs/04 BR-GEN-03, BR-GEN-06, BR-STU-22 with the table "What a delete removes",
BR-FEE-17, §13 (both tables: the row "A student was deleted" and the row "Student deleted") ·
docs/03 §3.3 ("Deleting a student": the batch, in order), §3.4 and §3.5 (the three triggers), §3.10,
§6, §7 · docs/05 §2 (CASH_NOT_HANDED_OVER), §3 (CashHandover, AuditEntry), §6 (EP-GW-02), §8
(EP-STU-22), §18 · docs/06 §4.2 · docs/12 §1 principle 4, §2, §5 S29, §6.1, §6.3, §6.4, §11, §12
items 4 and 15 · docs/13 T-STU-40 to T-STU-46, T-PSH-15, T-FEE-11, T-FEE-12, T-FEE-26, T-CLS-11 ·
packages/shared/src/schemas/students.ts (deleteStudentRequestSchema), schemas/payments.ts
(cashHandoverSchema), errors.ts and permissions.ts · apps/api/migrations/branch/0002_triggers.sql,
src/modules/students/service.ts (archive, as the nearest neighbour), src/modules/payments/ (the
hand-over queries), src/modules/dashboard/queries.ts and src/modules/push/ as they are now.

BUILD, IN DETAIL
P6-T30, migration (database-builder) — apps/api/migrations/branch/0007_d120_delete_student.sql
  - It is file 0007 because 0006 is D-113 (stage B11). Branch folder: it is applied to both branch
    databases. Never edit 0001 or 0002: they are applied (docs/03 §7 rule 3).
  - Exactly this, and nothing else (docs/03 §3.3 to §3.5 are the authority if a letter differs):
      ALTER TABLE students ADD COLUMN deleting INTEGER NOT NULL DEFAULT 0 CHECK (deleting IN (0,1));

      DROP TRIGGER payments_no_delete;
      CREATE TRIGGER payments_no_delete BEFORE DELETE ON payments
      BEGIN
        SELECT RAISE(ABORT, 'PAYMENT_IMMUTABLE')
         WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
      END;

      DROP TRIGGER cash_handover_items_no_delete;
      CREATE TRIGGER cash_handover_items_no_delete BEFORE DELETE ON cash_handover_items
      BEGIN
        SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE')
         WHERE COALESCE((SELECT s.deleting FROM payments p JOIN students s ON s.id = p.student_id
                          WHERE p.id = OLD.payment_id), 0) <> 1;
      END;

      DROP TRIGGER class_log_no_delete;
      CREATE TRIGGER class_log_no_delete BEFORE DELETE ON class_log
      BEGIN
        SELECT RAISE(ABORT, 'CLASS_LOG_IMMUTABLE')
         WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
      END;
  - NO OTHER TRIGGER CHANGES. audit_no_update, audit_no_delete, cash_handovers_no_update,
    cash_handovers_no_delete, cash_handover_items_no_update, payments_guard_update,
    class_log_no_update, transactions_no_delete, vehicle_logs_no_delete and paperwork_jobs_no_delete
    stay exactly as they are. No table is rebuilt and no row is changed by this file.
  - src/db/branch.schema.ts gains `deleting`; the schema test (docs/03 §7 rule 4) covers it.
  - The migration applies to an empty database and to a seeded one, and the Worker that is live
    today keeps working with it: with deleting = 0 everywhere the three triggers refuse every delete,
    as before.
P6-T30, the endpoint (api-builder) — src/modules/students/
  - EP-STU-22  DELETE /api/students/:id   roles: super_admin and staff (the row is already in
    packages/shared/src/permissions.ts as SA_ST; register the route with that ID so the role matrix
    and the isolation matrix find it). An instructor and a Vehicle In-charge get FORBIDDEN from the
    role middleware. The branch is c.var.db, as everywhere: never a branch from the body or the query.
  - Body: deleteStudentRequestSchema from packages/shared, strict: { reason, code }. NOT an Idem
    endpoint: no Idempotency-Key is read and no idempotency row is written. A second call answers
    NOT_FOUND, which is the right answer.
  - In this order:
      1. Read the student by id in this branch. None → NOT_FOUND (entity students). Active, archived
         and past students are all allowed: there is no STUDENT_ARCHIVED here.
      2. The typed code: trim it, compare with students.code ignoring letter case. Different →
         VALIDATION with fields.code = "The code does not match."
      3. The one block: a payment of this student with kind 'payment', method 'cash',
         collected_by_staff_id set, voided_at empty and no cash_handover_items row ("with the
         instructor", docs/03 §3.4) → CASH_NOT_HANDED_OVER (409). Nothing else blocks: not a
         balance, a refund, a test date or a waiting message.
      4. Read what the audit row needs: code, name, category, total_fee_paise, paid_paise, and three
         counts: payments (kind 'payment', cancelled ones too), refunds (kind 'refund', cancelled
         ones too), class_entries (class_log rows).
      5. ONE db.batch(), the nine statements of docs/03 §3.3 in that order:
           UPDATE students SET deleting = 1 WHERE id = ? AND NOT EXISTS (… the cash condition …)
           DELETE FROM cash_handover_items WHERE payment_id IN (SELECT id FROM payments WHERE student_id = ?)
           DELETE FROM payments WHERE student_id = ?
           DELETE FROM class_log WHERE student_id = ?
           DELETE FROM group_members WHERE student_id = ?
           DELETE FROM safety_class_attendance WHERE student_id = ?
           DELETE FROM wa_outbox WHERE student_id = ?
           DELETE FROM students WHERE id = ? AND deleting = 1
           INSERT INTO audit_log … (below)
         Children first, because D1 enforces foreign keys. Do NOT switch foreign keys off or defer
         them. A waiting add_member job carries student_id, so it goes with the outbox rows: that is
         how the "add to group" job is cancelled (BR-GRP-05, as EP-GRP-06 does).
      6. Answer 204 with no body.
  - The first statement repeats the cash condition on purpose. If an instructor records a cash
    collection between step 3 and the batch, deleting stays 0, the delete of the hand-over lines or
    of the payments is refused by its trigger and the whole batch rolls back. Catch that
    (PAYMENT_IMMUTABLE or HANDOVER_IMMUTABLE from THIS batch) and answer CASH_NOT_HANDED_OVER, not
    INTERNAL. Any other failure rolls everything back too: deleting is 0 again and the student is
    whole.
  - The audit row (docs/12 §6.4), in the same batch (rule 5 of AGENTS.md):
      action 'student.delete', entity 'students', entity_id = student_id = the student's id
      summary  "Deleted {name} ({code}): {reason}"
      before_json { code, name, category, total_fee_paise, paid_paise, payments, refunds, class_entries }
      after_json  { reason }
    NO phone number, address or date of birth in the row. audit_log.student_id has no foreign key,
    so the id of a student that no longer exists is fine there.
  - Nothing is sent to the student: no enqueue(), no wa_outbox row. Nothing is deleted from the file
    bucket. The counters are not touched: the student code and the receipt numbers are never used
    again.
  - students.deleting is set by this batch and by nothing else in apps/api. It is not returned in
    any shape: Student, StudentRow and StudentLite do not change.
P6-T30, answers that change (api-builder)
  - CashHandover (EP-PAY-11, EP-PAY-12): `count` = the cash_handover_items rows still there, which
    may be 0; `deleted_paise` = amount_paise − the sum of the payments still in it (0 for a new
    hand-over). cash_handovers.amount_paise is NEVER updated: the office did receive that cash.
    Worked out when read; nothing is stored for it.
  - AuditEntry (EP-AUD-01, EP-DASH-01 activity, EP-STU-14): `student` is null when the row's student
    no longer exists. If a query joins students with an inner join, the old rows of a deleted
    student would vanish from the audit log: make it a left join. EP-STU-14 for a deleted student is
    NOT_FOUND like every other call for that id.
  - "Recent activity" (BR-DSH-03): add 'student.delete' to the visible list of docs/12 §6.3
    (src/modules/dashboard/queries.ts).
  - Dashboards, dues, reports and the Super Admin overview need no change: they add up rows, so the
    month's fee income, the outstanding sum and the counts move by themselves. Check it; do not
    write a correction.
P6-T30, the gateway ack (whatsapp-automation) — src/wa/
  - EP-GW-02 for a uid that is not in the outbox (the student was deleted while the row was leased)
    answers 200 { ok: true } and changes nothing: no send count, no failure count. A delivery
    receipt in EP-GW-01 for such a uid is skipped. If the code already does this, add only the test.
P6-T30, the push item (api-builder) — src/modules/push/
  - One more event row: audit action 'student.delete' → every Super Admin, with `branch`; the
    actor is left out as for every event (BR-PSH-06). Branch staff get nothing for it.
  - One more row of the text table, word for word from docs/04 §13:
      Student deleted   "Student deleted"   "{n} students. Open the app."   /(staff)/(tabs)/students   system
    Singular for 1: "1 student. Open the app." No name, no code, no reason in the push.
  - No request sends a push (BR-PSH-09): EP-STU-22 writes the audit row and the 5-minute scan does
    the rest. Quiet hours and the 07:00 summary apply as to every event.

RECHECK (docs/17 §6)
  - P2-T23 against the real API: the calls of T-MOCK-07 give the same answers from apps/api.
  - P2-T24: T-E2E-30 with pnpm e2e against the local API, and the "Cash handed in" card of a staff
    member shows "Deleted students: ₹X" after a delete.
  - P7-T26 on a phone or an emulator, if one is at hand: device script step 40 (docs/13 §9).

CHECKS
- pnpm --filter api test: T-STU-40 to T-STU-45 and T-PSH-15 as docs/13 writes them. In short: the
  student's rows are gone and every other row of both branches is counted the same as before; the
  hand-over keeps its amount, with count and deleted_paise right; the audit row is there, with its
  snapshot and no phone number, and a second call is NOT_FOUND with no second audit row; an
  instructor and a Vehicle In-charge get FORBIDDEN, staff of the other branch NOT_FOUND for an id
  their branch does not have, BRANCH_FORBIDDEN for the other branch's header; a wrong code, a short
  or long reason and an unknown field are VALIDATION; cash with an instructor is
  CASH_NOT_HANDED_OVER until the hand-over is recorded, and a cancelled collection does not block;
  by direct SQL ANOTHER STUDENT'S PAYMENT, CLASS ENTRY AND HAND-OVER LINE STILL CANNOT BE DELETED,
  not even inside a batch that has deleting = 1 for someone else; cash_handovers and audit_log rows
  cannot be deleted at all; no student has deleting = 1 afterwards; the two nightly queries of
  docs/03 §6 return no row; the push goes to the Super Admins except the actor, and to no staff.
- T-FEE-11, T-CLS-11, T-FEE-26 and T-FEE-12 pass unchanged: the old guards still hold.
- T-ROLE-01 and T-ISO-01 generated with 134 endpoints; pnpm --filter shared test: 59 error codes,
  134 endpoint IDs.
- A static test, beside the one that guards paid_paise and completed_classes: `deleting` is named
  only in the delete service of EP-STU-22, in the Drizzle schema and in tests.
- pnpm lint (the branch-binding rule still passes), pnpm typecheck, pnpm test, pnpm e2e.
- isolation-and-money-reviewer: delete a student in pulikkal and count every table of branch2 before
  and after; try to delete with the other branch's header, as an instructor, with the wrong code,
  with cash still with an instructor; try by direct SQL to delete another student's payment, a
  cash_handovers row and an audit_log row; read the audit row for a phone number; add up the month
  before and after and compare with the student's payments; run the nightly check. code-reviewer:
  the code against docs/03 §3.3 and docs/04 BR-STU-22; one batch; nothing added that the documents
  do not ask for.

CANNOT BE VERIFIED LOCALLY (write it under "Not verified")
- The migration on the staging and production databases: it is applied with the next deploy
  (docs/15 §6), to both branch databases, before the Worker with EP-STU-22.
- A real "Student deleted" push on a real phone (V-29, as for every push).
- The student's place in the real WhatsApp group: the software does not remove anyone from a group;
  staff do it in WhatsApp by hand.

DO NOT
- Delete or update a row of audit_log, cash_handovers, transactions, vehicle_logs or paperwork_jobs,
  or drop, weaken or skip any trigger other than the three named. Do not touch another student's
  rows. Do not write students.paid_paise or students.completed_classes.
- Use PRAGMA foreign_keys = OFF, defer_foreign_keys, or a delete outside the one batch.
- Edit an applied migration file, or fold this change into 0001 or 0002.
- Add a soft delete, an "undo", a recycle bin, a bulk delete, a setting to switch deleting off, or a
  delete of anything but a student. Archive and Restore (EP-STU-05, EP-STU-06) stay as they are.
- Put an Idempotency-Key on EP-STU-22, or let an instructor or a Vehicle In-charge call it.
- Write a phone number, an address or a date of birth into the audit row, a log line or a push.
- Send a WhatsApp message or a push from the request, or tell the student.
- Delete a file from R2, or reuse a student code or a receipt number.
- Add an endpoint, a table, an error code, a dependency, a secret or a Worker variable beyond those
  named here (134 endpoints and 59 error codes after this stage).
- Change packages/shared, packages/mock-api or a screen to make a check pass. A real difference
  found in the recheck goes through doc-change first.

DONE WHEN
Every check passes and no must fix is open. P6-T30 is marked [x]; P2-T23, P2-T24 and P7-T26 are
marked [x] with today's date after the recheck (P7-T26 stays [m] with the reason when no phone or
emulator was at hand). docs/reports/backend-B15.md is written and the work is committed locally.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself**

- As staff, open a student who has payments and classes. More → "Delete student". The button stays grey until you type a reason and the student's code. Press it: "Deleted {name}." and the Students list opens without them.
- Open Payments and the dashboard: that student's payments are gone and this month's fee income is lower by what they paid this month.
- As the owner, open the activity log: "Deleted {name} ({code}): {reason}", with who and when. On the owner's phone, within 5 minutes: "Student deleted · 1 student. Open the app."
- As an instructor, take ₹500 in cash from a student. As staff, try to delete that student: "An instructor still holds cash from this student. Record the hand-over first." Press "Mark received" on the Payments page, then delete: it works, and the staff member's "Cash handed in" card shows "Deleted students: ₹500".
- As an instructor, open a student: there is no "Delete student".

**Needed before this stage:** nothing. Stage B14 must be done first.

## 7. After the backend

The project is finished when `docs/14-build-plan.md` section 11 shows `P8-T14` ticked. `docs/15-setup-deploy-operations.md` section 11 (runbooks) and section 10 (monitoring) are what the owner uses afterwards. Any further change goes through the `doc-change` skill first, exactly as during the build.

## 8. If something goes wrong

| If this happens | Do this |
|---|---|
| A stage needs an account, secret or phone the owner has not given yet | Stop at that exact task, report `blocked` naming the one thing missing, and wait |
| A migration task (B01, B03, B04) finds the columns or tables already in `0001_init` | Report it as already satisfied, do not write an empty or duplicate migration, and tell `architect` so the task's note in `docs/14` can say so |
| The gateway or a real WhatsApp send fails during B06 or B07 | Read `docs/15` section 11 (runbooks) before guessing; report the exact symptom to the owner rather than raising limits or retrying blindly |
| `pnpm typecheck` or `pnpm test` is red at the start of a stage for a reason unrelated to this stage | Report it under "Not verified", fix only what this stage's own tasks touch, and tell the owner the pre-existing failure needs its own task |
| The staging and production environments start to differ in a way no document explains | Stop, report `blocked`, and ask the owner before touching production |
| The seven days of T-WA-DEV-18 end while B08, B09 or B10 is open | The orchestrator of that stage asks the owner whether the spare number was logged out, restricted or banned, has `architect` write the result into `docs/00` section 7 (V-22), marks `P5-T21`, and goes on with its own stage. A number of the school gets "Direct adds a day" above 0 only after that, and only on the owner's word |
| WhatsApp does not allow direct adding on the spare number, or logs it out, restricts or bans it | Take the fallback of V-22 (`docs/13` section 7): "Direct adds a day" is 0 on every number, students get the group link, and the stage goes on. Tell the owner; do not try another number |
