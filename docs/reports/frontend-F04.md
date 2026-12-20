# Frontend Stage F04 — Design system, part 1

```text
Stage:            F04
Result:           done
Tasks:            P1-T09 [x] 2026-12-20
Built:            First half of the web component library in apps/web/src/components/ui/ (Button with ButtonGroup width-locked loading and 800 ms success check, IconButton, FieldWrapper, Input, Select native + search with portaled phone sheet, DateField date/month/time, MoneyField using integer toPaise and Indian grouping, PhoneField using BR-STU-03, Textarea default + lazy Malayalam ml, Checkbox, Switch, SegmentedControl with sliding black pill, Badge + shared badge-tones map, LPlate, Card with compact context and interactive M-press, StatCard, Avatar, Skeleton with 150 ms delay, EmptyState) and the lazy /dev/components gallery page; token-backed CSS helpers in globals.css.
Commands:         pnpm lint → clean · pnpm typecheck → clean · pnpm test → 14 files, 65 passed, 0 failed · pnpm --filter @pulikkal/web test → 2 files, 28 passed, 0 failed · pnpm --filter @pulikkal/web build → 130.72 kB JS gzipped (budget 250 kB), 8.71 kB CSS gzipped · T-MOCK-03 → 0 matches (__PULIKKAL_MOCK_API__, /api/test/session, Component gallery, dev/components, noto-sans-malayalam) · V-14 contrast → all allowed text pairs ≥ 4.5:1 (no token change needed) · V-10 lucide icons → all 39 icons confirmed present
Seen in browser:  /dev/components × 360×740, 768×1024, 1280×800 (0 overflow, 0 console errors, 0 failed requests, 48 px phone controls, loading width lock 166.84 px, MoneyField/PhoneField/Search Select/Reduce animations interactive checks, keyboard focus rings, single chevron and centered text on native selects confirmed in final_step_22.png)
Checker findings: code-reviewer: must fix 4 (closed 4) · should fix 17 (closed 14, minor follow-ups noted in frontend-F04-code-reviewer.md) · responsive-checker: 3 initial defects (closed 3, re-verified) · axe-core T-UI-16: 0 serious/critical violations
Decisions:        D-067 (2026-12-20): Approve Radix UI primitives (@radix-ui/react-slot, -checkbox, -switch, -toggle-group, -popover, -avatar), cmdk, and axe-core devDependency in apps/web (docs/16, docs/02 §2)
Not verified:     1920 px viewport and 360×420 keyboard-open height (scheduled for F05/F14 Playwright pass); live browser color-contrast rule inside axe (jsdom lacks layout; V-14 verified mathematically instead); open portaled search-sheet width quirk on viewport change in browser subagent (re-check in F14 Playwright)
Needs from owner: nothing
Look at:          http://localhost:5173/dev/components (after `pnpm dev:mock`)
```

Reports:
- [frontend-F04-code-reviewer.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F04-code-reviewer.md)
- [frontend-F04-responsive-checker.md](file:///e:/IMP%20PROJECT%202/driving/docs/reports/frontend-F04-responsive-checker.md)
