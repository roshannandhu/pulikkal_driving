---
name: doc-change
description: Change a decision in the specification correctly - decisions log first, then the one owning document, then every reference, tests and tasks. Use whenever behaviour, a table, an endpoint, a rule, a component or a dependency must change.
---

# Change the specification

Run as `architect` (brief: `docs/agents/architect.md`). Builders do not edit the specification; they ask for this.

1. **State the change** in one sentence, and why. If it reverses something the school's owner decided (branch separation, roles, Google sign-in, WhatsApp approach, Malayalam messages, light theme, React Bits Pro as reference, thin `.exe`), stop and ask the owner.
2. **Decision row.** Add to `docs/16-decisions-log.md`: next `D-` number, today's date, the decision, the reason, the owning document. If it replaces an earlier decision, add it to "Superseded" too.
3. **Owning file.** Find the one file that owns the fact (`docs/00-index.md` section 2) and change it there:
   - table, column, trigger, seed → `docs/03`
   - behaviour rule → `docs/04` (WhatsApp → `docs/06`)
   - endpoint, shape, error code, roles → `docs/05`
   - component, token → `docs/07`; motion → `docs/08`
   - screen → `docs/09` (web), `docs/10` (Android), `docs/11` (Windows)
   - security principle, audit action → `docs/12`
4. **IDs.** New items get the next free ID. Nothing is renumbered. A removed item keeps its ID with "Removed (D-NNN)".
5. **References.** Search all of `docs/`, `AGENTS.md`, `.agents/` and `plan.md` for the old name or value and fix every mention. Search the code too and list the files that will need to change (do not change them).
6. **Tests.** Tell `qa-tester` which cases in `docs/13` to add or change.
7. **Tasks.** Tell `orchestrator` which tasks in `docs/14` to add, change or reopen. New tasks get the next number in their phase.
8. **Uncertain facts** about an outside product go in `docs/00-index.md` section 7 with a fallback and the task that settles it.
9. **Reply** to whoever asked: the decision ID, the files and sections changed, and what they may now build.

Checks before finishing:

- [ ] The fact appears in exactly one owning file
- [ ] Every ID mentioned anywhere exists
- [ ] No document still states the old behaviour
- [ ] Decision logged with date and reason
