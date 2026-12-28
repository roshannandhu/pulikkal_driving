# Agents

Twenty roles build and check this project. Each has one brief in this folder. The files in `.agents/agents/` (Antigravity) and `.claude/agents/` (Claude Code) are short wrappers that tell the tool to read the brief, so the brief is the only place an agent's instructions are written.

Every agent also follows `AGENTS.md` at the repository root.

## 1. Roster

| Group | Agent | One line |
|---|---|---|
| Lead | [`orchestrator`](orchestrator.md) | Picks the next task, hands it out, runs gates, ticks the plan |
| Lead | [`architect`](architect.md) | Keeps the specification consistent; decides design questions |
| Build | [`contracts-builder`](contracts-builder.md) | Shared schemas, types, API client, helpers |
| Build | [`database-builder`](database-builder.md) | Migrations, triggers, seeds, nightly check |
| Build | [`auth-security-builder`](auth-security-builder.md) | Sign-in, sessions, branch resolver, permissions |
| Build | [`api-builder`](api-builder.md) | Module routes and services |
| Build | [`whatsapp-automation`](whatsapp-automation.md) | Outbox, templates, limits, scheduler (API side) |
| Build | [`gateway-builder`](gateway-builder.md) | The Baileys service on the VPS |
| Build | [`design-system-builder`](design-system-builder.md) | Tokens and UI primitives |
| Build | [`motion-builder`](motion-builder.md) | Animation primitives and signature moments |
| Build | [`web-builder`](web-builder.md) | Web screens |
| Build | [`mobile-builder`](mobile-builder.md) | Android app |
| Build | [`desktop-packager`](desktop-packager.md) | Windows `.exe` |
| Build | [`devops-release`](devops-release.md) | Cloudflare, CI, VPS, backups, releases |
| Build | [`content-writer`](content-writer.md) | Malayalam messages and interface wording |
| Build | [`data-migration`](data-migration.md) | Import of the school's existing students |
| Check | [`qa-tester`](qa-tester.md) | Automated tests and the test catalogue |
| Check | [`responsive-checker`](responsive-checker.md) | Layout at every width, accessibility, UI speed |
| Check | [`isolation-and-money-reviewer`](isolation-and-money-reviewer.md) | Branch separation, roles, money, WhatsApp safety |
| Check | [`code-reviewer`](code-reviewer.md) | Code against the documents; simplicity |

## 2. Folder ownership

An agent edits only what it owns. Two agents never own the same path.

| Path | Owner |
|---|---|
| `docs/00` to `docs/06`, `docs/12`, `docs/16`, `docs/17`, `frontend-prompt.md` | `architect` |
| `docs/07` | `design-system-builder` (changes approved by `architect`) |
| `docs/08` | `motion-builder` (approved by `architect`) |
| `docs/09` | `web-builder` (approved by `architect`) |
| `docs/10` | `mobile-builder` (approved by `architect`) |
| `docs/11` | `desktop-packager` (approved by `architect`) |
| `docs/13` | `qa-tester` (approved by `architect`) |
| `docs/14` | `orchestrator` (tick boxes and notes only; new tasks approved by `architect`) |
| `docs/15`, `ops/**`, `.github/**`, `apps/api/wrangler.jsonc`, root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, lint config | `devops-release` |
| `docs/reports/**` | The checker that wrote the report; `orchestrator` writes `phase-N-summary.md`, `frontend-F##.md` and `frontend-summary.md` |
| `packages/shared/**` except the three files below | `contracts-builder` |
| `packages/shared/src/permissions.ts` | `auth-security-builder` |
| `packages/shared/src/tokens.ts` | `design-system-builder` |
| `packages/shared/src/template-defaults.ts` | `content-writer` |
| `packages/mock-api/**` | `contracts-builder` |
| `apps/api/migrations/**`, `apps/api/src/db/**`, `apps/api/scripts/**` | `database-builder` |
| `apps/api/src/middleware/**`, `apps/api/src/modules/auth/**`, `apps/api/src/lib/session.ts`, `apps/api/src/lib/google.ts` | `auth-security-builder` |
| `apps/api/src/wa/**` | `whatsapp-automation` |
| `apps/api/src/**` (everything else), `apps/api/src/index.ts` | `api-builder` |
| `apps/api/test/**`, `e2e/**` | `qa-tester`. One exception: the builder of a screen adds that screen's entries to `e2e/screens.ts` (D-070) |
| `.opencode/**`, `opencode.json` | `architect` |
| `apps/wa-gateway/**` | `gateway-builder` |
| `apps/web/src/components/ui/**`, `apps/web/src/styles/**`, `apps/web/components.json` | `design-system-builder` |
| `apps/web/src/components/motion/**` | `motion-builder` |
| `apps/web/**` (everything else) | `web-builder` |
| `apps/mobile/**` | `mobile-builder` |
| `apps/desktop/**` | `desktop-packager` |
| `ops/migration/**` | `data-migration` |
| `driving-school-demo/**` | Nobody. Reference only |

Builders write the unit tests that sit beside their own code (`*.test.ts` in their folders). `qa-tester` owns the cross-cutting suites.

## 3. How a task moves

```
orchestrator  reads docs/14-build-plan.md → first unticked task whose dependencies are ticked
     │ hand-off (section 4)
     ▼
owner agent   reads its brief and the task's "read first" sections → builds → runs tests → reports
     │
     ▼
orchestrator  checks the acceptance line → ticks the box, or returns the task with the gap
     │ at the end of a phase
     ▼
checkers      qa-tester · isolation-and-money-reviewer · code-reviewer · responsive-checker (if screens)
     │ reports in docs/reports/
     ▼
orchestrator  phase summary → next phase only when every finding marked "must fix" is closed
```

A builder that needs something from another agent's folder does not edit it. It reports `blocked` with the exact change needed, and the orchestrator creates or reorders a task.

## 4. Hand-off and report formats

Hand-off (orchestrator to agent):

```
Task:        P3-T05
Goal:        one sentence
Read first:  docs/04 BR-FEE-02..05 · docs/05 EP-PAY-02 · docs/03 §3.4
Produces:    apps/api/src/modules/payments/{routes,service,queries}.ts + tests
Acceptance:  T-FEE-01..06 pass
Constraints: anything special for this task
```

Report (agent to orchestrator):

```
Task:        P3-T05
Status:      done | partial | blocked
Changed:     files, one per line
Tests:       command run → result (numbers)
Verified:    what was actually exercised, and how
Not verified: what could not be run or checked, and why
Deviations:  none | what differs from the documents and the doc-change raised
Needs:       changes required in folders this agent does not own
```

Checker report (saved as `docs/reports/phase-<N>-<agent>.md`): findings most serious first, each with file and line, what goes wrong, how to reproduce, and `must fix` or `should fix`; then what was checked and found sound; then what could not be checked.

## 5. Using the agents

**Antigravity.** Open the repository folder. The agents appear as sub-agents (`.agents/agents/`). Ask the main agent, for example: "Use the orchestrator to run the next task", or type `/next-task`. For a specific task: "Give P2-T03 to api-builder". Folder rules in `.agents/rules/` load by themselves when files in those folders are touched. Skills are in `.agents/skills/`; type `/` to list them.

**Claude Code.** The same agents are in `.claude/agents/`. `CLAUDE.md` imports `AGENTS.md`.

**Frontend-first track.** While it is open (`docs/14-build-plan.md` section 16) the work is run one stage at a time with the prompts in `frontend-prompt.md`. The apps run on the mock API (`docs/17-frontend-first.md`), and a screen task is marked `[m]` until it has passed on the real API.

**OpenCode (D-069).** OpenCode reads `AGENTS.md` by itself. With a small model no sub-agents are used: the remaining frontend stages are cut into steps in Part B of `frontend-prompt.md`, and the user types `/step next` (the command is `.opencode/commands/step.md`), one step in one new session. A step names one role; the model reads that role's brief here and keeps to its folders. A step never changes `docs/` except to tick boxes and write reports: when two documents disagree it stops and reports, and the user takes the question to a stronger tool acting as `architect`. The checker roles have no browser in OpenCode: `responsive-checker` uses the scripted screen check (`docs/17-frontend-first.md` section 3), and the stage's last step writes each checker's findings as a section of `docs/reports/frontend-F##.md`.

**Running several at once.** Tasks without a dependency between them can run in parallel only when they belong to different owners, because owners do not share folders. Use separate worktrees for parallel builders.

**Which tool builds what, from 2026-12-28 (owner).** Claude Code runs the agents that work in `apps/api`, `apps/wa-gateway`, `packages/`, `apps/web`, `apps/desktop` and `docs/`. Antigravity runs `mobile-builder` and the checkers of its work, in `apps/mobile` only, from `android-fix-prompt.md` (stages A01 to A03; tasks `P7-T27` to `P7-T29`). Folder ownership (section 2) does not change: the split says which tool runs an agent. The two tools share one working folder and no worktree, so the git rules of `docs/14-build-plan.md` section 1 apply to both: stage only your own files, and never `git add -A`, `git stash`, `git reset`, `git checkout` on files, `git rebase` or `git clean`.

## 6. Changing an agent

Edit its brief here. The wrappers do not need to change unless the agent's name or one-line description changes.
