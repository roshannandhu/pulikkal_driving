# Pulikkal Motor Driving School ERP — rules for every agent

Web software, Windows `.exe`, native Android app and one backend for a driving school with two branches. Each branch has its own database. WhatsApp messages go out through a gateway on a VPS.

**Nothing is built by guessing.** The specification is in `docs/`. Start at `docs/00-index.md`.

**Build order.** The frontend-first track is open: the web app and the Android app are built first, on a mock API with sample data. Stages: `docs/14-build-plan.md` section 16. Mock API and the `[m]` mark: `docs/17-frontend-first.md`. Prompt for each stage: `frontend-prompt.md`. From stage F07 the work is run in small steps (Part B of that file): type `/step next` in OpenCode, or follow `.opencode/commands/step.md`. Finished steps are ticked in `docs/reports/frontend-steps.md`.

## The twelve rules

1. **The documents decide.** If code and `docs/` disagree, the document is right. To change behaviour, change the document first with the `doc-change` skill.
2. **One branch per request.** Only `apps/api/src/middleware/branch.ts` may read a branch database or bucket binding. Feature code uses `c.var.db` and `c.var.files`. Never accept a branch from a request body or query.
3. **The server checks every role.** Roles per endpoint are in `docs/05-api-reference.md`. Instructors never receive notes, messages, discounts or past students, and no money except the balance and extra-class fee of their branch's current students, the standard fees of the types they may add, and the fees they record themselves (D-073, D-094, D-136), which are only requests until staff or the Super Admin approve them (D-133). What an instructor may do with money and enrolment is switched on or off, for each instructor, by the Super Admin only (D-093; on by default since D-136). There are four roles: Super Admin, Branch Staff, Instructor and Vehicle In-charge. A Vehicle In-charge reaches the vehicle log and nothing else (D-109). Never write "not an instructor" to mean staff: a check names the roles it allows.
4. **Money and class rows are permanent.** Never update or delete `payments`, `class_log`, `cash_handovers`, `cash_handover_items`, `pending_collections`, `vehicle_logs` or `audit_log` (except the one void update, the one decision of a `pending_collections` row from `pending` to `approved` or `rejected`, D-133, and the `payments`, `class_log`, `cash_handover_items` and decided `pending_collections` rows of a student who is deleted whole through `EP-STU-22`, D-120). A `transactions` row linked to a vehicle log entry or a paperwork job is never edited; it is cancelled only with its entry or through its job (D-108, D-110). Never write `students.paid_paise` or `students.completed_classes`; triggers own them.
5. **One batch per change.** Data rows, the audit row and any message row are written in a single `db.batch()`.
6. **WhatsApp never blocks work.** Only `enqueue()` inserts into `wa_outbox`, inside the caller's batch, with a unique `dedupe_key`. A payment is saved even when WhatsApp is down.
7. **Stay in your folders.** Each agent owns folders listed in `docs/agents/README.md`. Need a change elsewhere? Report it; do not make it.
8. **No new dependency** unless it is listed in `docs/02-architecture.md` section 2 or the `architect` agent approves it in the decisions log.
9. **Every task leaves a test** and an honest report: what was built, what was run, what could not be verified. Never write "works" for something you did not run.
10. **No secrets in the repository** or in any client bundle.
11. **Smallest change that meets the specification.** No features, options or abstractions the documents do not ask for.
12. **When the documents are silent or contradict each other, stop** and report `blocked` with the exact question. Do not guess.

## Fixed facts

- School name: **Pulikkal Motor Driving School** (never "Pural Kerala").
- Colours: red `#D91E2A`, black `#111318`, white. Light theme only.
- Screens are in English. WhatsApp messages are in Malayalam.
- Money is integer paise. Dates chosen by staff are IST business dates `YYYY-MM-DD`.
- One animation library: `motion`. No GSAP, three.js or WebGL.
- React Bits Pro is a visual reference only; its source is not used.
- Since 2027-01-01 the school works on the server named `staging` (D-144). It holds real data: run no test, seed, reset or clean-up against it, and deploy to it only on the owner's word.

## Document map

| Need | File |
|---|---|
| Conventions, glossary, IDs | `docs/00-index.md` |
| What the product does | `docs/01-product-requirements.md` |
| Structure, isolation, sign-in | `docs/02-architecture.md` |
| Tables, triggers | `docs/03-data-model.md` |
| Behaviour rules | `docs/04-business-rules.md` |
| Endpoints and roles | `docs/05-api-reference.md` |
| WhatsApp | `docs/06-whatsapp-automation.md` |
| Components, buttons | `docs/07-design-system.md` |
| Animation | `docs/08-motion-and-react-bits.md` |
| Web screens | `docs/09-web-app-screens.md` |
| Android screens | `docs/10-mobile-app.md` |
| Windows `.exe` | `docs/11-desktop-app.md` |
| Security | `docs/12-security-and-permissions.md` |
| Tests | `docs/13-testing-and-qa.md` |
| Tasks | `docs/14-build-plan.md` |
| Setup and operations | `docs/15-setup-deploy-operations.md` |
| Why things are so | `docs/16-decisions-log.md` |
| Frontend-first track, mock API | `docs/17-frontend-first.md` |

## Which agent

| Work in | Agent |
|---|---|
| Choosing the next task, running gates | `orchestrator` |
| A design question, a document change | `architect` |
| `packages/shared`, `packages/mock-api` | `contracts-builder` |
| `apps/api/migrations`, `apps/api/src/db` | `database-builder` |
| `apps/api/src/middleware`, `modules/auth`, `permissions.ts` | `auth-security-builder` |
| `apps/api/src/modules` (everything else) | `api-builder` |
| `apps/api/src/wa` | `whatsapp-automation` |
| `apps/wa-gateway` | `gateway-builder` |
| `apps/web/src/components/ui`, `styles`, `tokens.ts` | `design-system-builder` |
| `apps/web/src/components/motion` | `motion-builder` |
| `apps/web` (everything else) | `web-builder` |
| `apps/mobile` | `mobile-builder` |
| `apps/desktop` | `desktop-packager` |
| `wrangler.jsonc`, `.github`, `ops`, root config | `devops-release` |
| Malayalam templates, wording review | `content-writer` |
| Importing the school's existing students | `data-migration` |
| Tests and the test catalogue | `qa-tester` |
| Layout at every width, accessibility | `responsive-checker` |
| Branch separation, roles, money, WhatsApp safety | `isolation-and-money-reviewer` |
| Code against the documents | `code-reviewer` |

Briefs: `docs/agents/<name>.md`. Antigravity sub-agents: `.agents/agents/`. Claude Code sub-agents: `.claude/agents/`.

## Skills (type `/name` in Antigravity)

`next-task` · `build-task` · `phase-gate` · `add-endpoint` · `add-migration` · `add-screen` · `check-responsive` · `review-isolation` · `edit-wa-template` · `release` · `doc-change`

## Commands

The scripts below are created in Phase 0 (`P0` tasks in `docs/14-build-plan.md`). Until then they do not exist.

```
pnpm install            install everything
pnpm dev                API (wrangler dev) and web dev server
pnpm dev:mock           web app on the mock API, no server (frontend-first track)
pnpm test               all tests
pnpm --filter api test  API tests only
pnpm e2e                Playwright end-to-end tests at 360, 768 and 1280 px
pnpm e2e:mock           the same tests against mock mode
pnpm lint               lint, including the branch-binding rule
pnpm typecheck          TypeScript across the workspace
pnpm --filter web build production web build
```

## Commit and report format

- Commit subject starts with the task ID: `P3-T05: record payment endpoint`.
- Every task ends with the report in `docs/agents/README.md`, section 4.
