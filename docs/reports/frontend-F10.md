# Frontend Stage F10 — WhatsApp screens

```text
Stage:            F10
Result:           done
Tasks:            P4-T01 [x] 2026-12-21 · P4-T02 [x] 2026-12-21 · P4-T15 [m] 2026-12-21 · P4-T16 [m] 2026-12-21 · P4-T17 [m] 2026-12-21
Built:            Schemas, client functions and mock routes for senders and limits (EP-ADM-10 to 17), templates (EP-WA-02 to 04), status and log (EP-WA-01, 06 to 09), estimate (EP-WA-12) and a student's messages (EP-STU-15); gateway protocol schema (no mock route); template renderer (renderTemplate, variablesFor, BR-WA-22/23). Screens: SCR-ADMIN-WA (number cards, link dialog with Scan QR / Use a code, limits dialog, pause all, branch-to-number card), SCR-WA-TEMPLATES (nine kinds, variable chips at cursor, reset without saving, copy from other branch, 500 ms preview, staff read-only), SCR-WA-LOG (status card, gauge, filters in URL, row actions by status, owner/staff empty states), profile Messages tab, bulk-import time-estimate line.
Commands:         pnpm typecheck → clean · pnpm lint → clean · pnpm test → 58 files, 210 passed, 0 failed · pnpm e2e:mock → 225 passed, 0 failed · pnpm --filter @pulikkal/web build → index 232.23 kB gzip + login.page 3.49 kB gzip = 235.72 kB first load (budget 250 kB); qrcode is a separate lazy chunk · T-MOCK-03 → 0 matches
Seen in browser:  Playwright scripted check at 360, 768, 1024, 1280, 1920 px for SCR-ADMIN-WA (owner, empty), SCR-WA-TEMPLATES (owner, staff), SCR-WA-LOG (owner, staff, empty), SCR-STUDENT-PROFILE messages. PNGs opened: SCR-WA-TEMPLATES-owner-1280, SCR-WA-LOG-owner-360, SCR-ADMIN-WA-owner-1280.
Checker findings: must fix 0 open (closed 2 groups from the e2e run: WhatsApp status chips clipped their tap padding at 360 px; Malayalam message-text buttons were 42 px tall) · should fix 1 open (React Router HydrateFallback warning in jsdom tests, non-blocking)
Decisions:        none. estimateSchema moved to schemas/common.ts to avoid a circular import.
Not verified:     Real WhatsApp linking or sending (not in this track; the mock only shows states); keyboard Tab walkthrough by hand; PNGs of SCR-ADMIN-WA at 360 px and the Messages tab were not opened one by one (they passed the scripted checks).
Needs from owner: Read the nine Malayalam messages on /b/pulikkal/whatsapp/templates. They were not reworded.
Look at:          http://localhost:5173/admin/whatsapp · /b/pulikkal/whatsapp/templates · /b/pulikkal/whatsapp (after `pnpm dev:mock`)
```

## Test fix recorded
The API client reads the branch from `window.location`. `renderAt` in `test-utils.tsx` now sets the browser path to match the memory router. Before that, owner (super admin) tests got `BRANCH_REQUIRED`.

## responsive-checker
`pnpm e2e:mock`: 225 passed (T-UI-01 no sideways scroll, T-UI-02 layout, T-UI-03 44 px touch targets on phones, T-UI-16 axe). Fixes: `wa-log.page.tsx` chip row padding; `MessagesTable.tsx` message button `min-h-[44px]` on phones. Seen: templates editor with Malayalam font and phone-style preview; log cards at 360 px with Retry, Open in WhatsApp and Cancel reachable.

## code-reviewer
- `git grep -niE "baileys|whatsapp-web|wa-gateway" -- apps/web packages` → 0.
- Words outbox, lease, void in JSX text → 0.
- `malayalam-font` imported only by the templates page, the log page, the motion gallery, and lazily by Textarea (`ml`) and WaPreview. Not `main.tsx`.
- Malayalam literals in `apps/web/src` and `packages/mock-api`: 3 hits, all in the F04/F05 component tests (`ui-part1.test.tsx`, `ui-part2.test.tsx`), none in F10 code. Message text comes from `template-defaults.ts`.
- Tests: row actions per status (`wa-log.page.test.tsx`); staff read-only view and variable insert at cursor (`wa-templates.page.test.tsx`); limits field rules (`sender-limits.dialog.test.tsx`).
