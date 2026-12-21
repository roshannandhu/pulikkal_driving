# Frontend Stage F11 — Groups, Road Safety Class, reminders and announcements

```text
Stage:            F11
Result:           done
Tasks:            P5-T01 [x] 2026-12-21 · P5-T10 [m] 2026-12-21 · P5-T11 [m] 2026-12-21 · P5-T12 [m] 2026-12-21 · P5-T13 [m] 2026-12-21 · P5-T14 [m] 2026-12-21
Built:            Schemas, client methods and mock routes for groups (EP-GRP-01 to 08), Road Safety Class (EP-SAF-01 to 10), balance reminders (EP-PAY-07, EP-PAY-08), announcements (EP-WA-10), template resending (EP-WA-11) and learner's test passed (EP-STU-07). Screens: SCR-GROUPS (period cards with Boys/Girls tiles, unplaced banner, status buttons, create batch period with creating poll), SCR-GROUP-DETAIL (invite link, Send invites dry-run dialog, Add students, Post in group, Edit, members table), bulk and profile Mark learner's test passed / Set test date / Add to group / Remind / Resend welcome, SCR-SAFETY (Upcoming cards, Past table, create dialog with up to 4 reminders), SCR-SAFETY-DETAIL (header actions, attendance with only changed rows saved, Reminders counts, Reminder did not reach card, Create next class), reminders on SCR-DUES (Group filter, selection, Remind / Remind…) and SCR-DASH tests-soon rows, SCR-WA-SETTINGS (four independent cards, SA only), Announcement composer on SCR-WA-LOG (Check dry run before Send to, group-chat option only for ready groups).
Commands:         pnpm typecheck → clean · pnpm lint → clean · pnpm test (by package; web with --maxWorkers=4) → shared 23 files 81 passed, mock-api 11 files 37 passed, web 37 files 146 passed, ops 1 file 4 passed (72 files, 268 passed, 0 failed) · pnpm e2e:mock → 275 passed, 0 failed · pnpm --filter @pulikkal/web build → index 233.97 kB gzip + login.page 3.49 kB gzip = 237.46 kB first load (budget 250 kB) · T-MOCK-03 → 0 matches
Seen in browser:  Playwright scripted check at 360, 768, 1024, 1280, 1920 px for SCR-GROUPS (owner, staff, empty), SCR-GROUP-DETAIL (staff), SCR-SAFETY (owner, staff, empty), SCR-SAFETY-DETAIL (class1, class2), SCR-WA-SETTINGS (owner), plus all prior screens (275 checks). PNGs opened: SCR-GROUPS-staff-360, SCR-GROUPS-staff-1280, SCR-GROUP-DETAIL-staff-1280, SCR-SAFETY-staff-1280, SCR-SAFETY-DETAIL-class2-360, SCR-WA-SETTINGS-owner-1280.
Checker findings: must fix 0 open (closed in earlier F11 steps: AttendanceList selected button axe contrast; wa-settings chip row spacing for T-UI-03 at 360 px) · should fix 1 open (React Router HydrateFallback warning in jsdom tests, non-blocking)
Decisions:        none.
Not verified:     Real WhatsApp group creation, invites, reminders or announcements (not in this track; mock only simulates states and estimates); keyboard Tab walkthrough by hand. Note: running root `pnpm test` across all 72 files at default concurrency hit 15 s timeouts on two lazy-dialog jsdom tests (`payment-form.dialog.test.tsx`, `student-form.dialog.test.tsx`); both pass cleanly with `--maxWorkers=4` and when run directly.
Needs from owner: nothing for F11.
Look at:          http://localhost:5173/b/pulikkal/groups · /b/pulikkal/safety-classes · /b/pulikkal/dues · /b/pulikkal/whatsapp/settings · /b/pulikkal/whatsapp (after `pnpm dev:mock`)
```

## responsive-checker
`pnpm e2e:mock`: **275 passed, 0 failed** (T-UI-01 no sideways scroll, T-UI-02 layout, T-UI-03 44 px touch targets on phones, T-UI-16 axe). Visual inspection of PNGs confirmed clean desktop and 360 px phone card layouts across `SCR-GROUPS`, `SCR-GROUP-DETAIL`, `SCR-SAFETY`, `SCR-SAFETY-DETAIL`, and `SCR-WA-SETTINGS`. No clipped text, contrast failures, or horizontal overflow.

## code-reviewer
- `git grep -niE "\bexam\b" -- apps/web/src` → 0 matches.
- `git grep -nE "skipped\s*=|estimate\s*=|minutes\s*[*/+-]" -- apps/web/src/features` → 1 line only: `apps/web/src/features/whatsapp/labels.ts:64` (`const hours = Math.floor(minutes / 60);`, display formatting only). Who is skipped and how long sending takes always come from the API response.
- `NOT_YET_IMPLEMENTED` in `packages/mock-api/src/mock-api.test.ts` holds only the 16 Stage F12 endpoints (`EP-TXN-01` to `08`, `EP-STF-05` to `08`, `EP-REP-01`, `EP-DASH-03`, `EP-ADM-07`, `EP-AUD-01`).
- Required tests present and passing:
  1. Buttons offered for each group status: `apps/web/src/features/groups/pages/groups.page.test.tsx` → `renders exactly the buttons specified in docs/09 for each status`
  2. Overlap error: `apps/web/src/features/groups/pages/groups.page.test.tsx` → `pairs Boys and Girls tiles in one period card and displays GROUP_PERIOD_OVERLAP verbatim`
  3. Invite dialog with its estimate: `apps/web/src/features/groups/pages/group-detail.page.test.tsx` → `Send invites runs dry run first showing count and time, then sends dry_run: false`
  4. Bulk-remind dialog showing count, skipped and time before sending: `apps/web/src/features/payments/components/remind-many.dialog.test.tsx` → `shows count, skipped list and API time line before sending`
  5. Attendance sends only changed rows: `apps/web/src/features/safety/pages/safety-detail.page.test.tsx` → `disables attendance before the class day and sends only changed rows when saving`
  6. Each settings card saves only its own key: `apps/web/src/features/whatsapp/pages/wa-settings.page.test.tsx` → `updates live group name example and saves only the groups key` and `saves only its own key for fee_reminder, safety_class and welcome cards`
  7. Composer offers the group chat only for a ready group: `apps/web/src/features/whatsapp/components/announcement.dialog.test.tsx` → `requires Check before Send to, offers group-chat only for ready groups, and shows API dry-run numbers` and `hides group-chat option when selected group is creating`
