# Stage F14 · responsive-checker report (every screen, every role, every width)

Written by the step F14-S04 card. The scripted screen check (`pnpm e2e:mock --project=screens`) was run; no screen was looked at by a person.

## Run

| Item | Result |
|---|---|
| Entries in `e2e/screens.ts` | 90 (37 screen IDs) |
| Widths | 360, 768, 1024, 1280, 1920 px |
| Cases | 450 |
| Passed | **450** |
| Failed | 0 |
| Screen and role pairs of `docs/09` section 5 with an entry | 60 of 60 (34 screens; `SCR-LOGIN` is public, `SCR-ERROR` and `SCR-NOT-FOUND` apply to every role) |

What the script checks: T-UI-01 (no sideways scroll), T-UI-02 (layout mode of the frame), T-UI-03 (touch targets on phones, 360 px), T-UI-16 (axe, serious and critical issues, on the screen as it first appears).

## Findings

| Screen | Role | Width | Problem | Severity | Found by |
|---|---|---|---|---|---|
| SCR-WA-TEMPLATES, the profile menu after a scroll | owner | 1280 px | After "Save" the page is scrolled and the profile menu opens above the screen, so "Sign out" cannot be clicked (`F14-FIX-04`). Not caught by the script: found by T-E2E-14 | must fix | flow T-E2E-14 |
| SCR-SAFETY-DETAIL and SCR-SAFETY | staff | all | Creating a class does not open its page, and no invitee rows appear on the new class (`F14-FIX-02`, `F14-FIX-03`). Not caught by the script: found by T-E2E-08 | must fix | flow T-E2E-08 |
| Bulk import, the Check step | staff | all | Warnings instead of valid rows (`F14-Q-01`, a question for the architect) | open question | flow T-E2E-06 |
| Wording of six texts | staff, owner | all | See `frontend-F14-content-writer.md` | must fix | content-writer pass |

The scripted check found no problem on any screen at any width. It cannot find the four kinds of defect in the table above, which were found by the flows and the wording pass.

## Coverage (screen × role, each run at 360, 768, 1024, 1280 and 1920 px)

| Screen | Roles with an entry | Entries (state in brackets) |
|---|---|---|
| SCR-LOGIN | public | admin, branch, desktop, desktop-bad-address |
| SCR-SHELL | owner, staff, instructor | owner, staff, instructor |
| SCR-ADMIN-OVERVIEW | owner | owner |
| SCR-ADMIN-BRANCHES | owner | owner |
| SCR-ADMIN-USERS | owner | owner |
| SCR-ADMIN-WA | owner | owner, empty |
| SCR-ADMIN-AUDIT | owner | owner |
| SCR-DASH | owner, staff | owner, staff, empty |
| SCR-DASH-INSTRUCTOR | instructor | instructor, empty |
| SCR-MY-STUDENTS | instructor | instructor, empty |
| SCR-STUDENTS | owner, staff | owner, staff, empty |
| SCR-STUDENT-FORM | owner, staff | new (staff), owner |
| SCR-BULK-IMPORT | owner, staff | staff, owner |
| SCR-STUDENT-PROFILE | owner, staff | owner, staff, classes, messages, documents, history |
| SCR-PAYMENTS | owner, staff | owner, staff, empty |
| SCR-PAYMENT-FORM | owner, staff | staff, owner |
| SCR-RECEIPT | owner, staff | staff, owner |
| SCR-DUES | owner, staff | owner, staff, empty |
| SCR-GROUPS | owner, staff | owner, staff, empty |
| SCR-GROUP-DETAIL | owner, staff | staff, owner |
| SCR-SAFETY | owner, staff | owner, staff, empty |
| SCR-SAFETY-DETAIL | owner, staff | class 1, class 2 (staff), owner |
| SCR-MONEY | owner, staff | owner, staff, empty, petrol, income |
| SCR-TXN-FORM | owner, staff | new (staff), owner |
| SCR-STAFF | owner, staff | owner, staff, empty |
| SCR-STAFF-DETAIL | owner, staff | owner, staff |
| SCR-WA-TEMPLATES | owner, staff | owner, staff |
| SCR-WA-LOG | owner, staff | owner, staff, empty |
| SCR-WA-SETTINGS | owner | owner |
| SCR-REPORTS | owner, staff | grid (owner, staff), collections, income-statement |
| SCR-SETTINGS | owner, staff | owner, staff |
| SCR-AUDIT | owner | owner |
| SCR-NOT-FOUND | owner, staff, instructor, signed out | owner, staff, instructor, signed-in, signed-out |
| SCR-ERROR | owner, staff, instructor | limit (each role), offline (staff) |
| DEV-MOCK, DEV-COMPONENTS, DEV-MOTION | developer pages | controls, gallery, gallery |

## Not checked by the script

The script does not check T-UI-04 to T-UI-15 (long content, dialogs and sheets at 360 × 420, bottom navigation at the end of a page, charts, keyboard order, focus, reduced motion, zoom at 200 %, wide screens, the states of each list). The "Look for" line of every screen in `docs/13` section 8 is one of these checks. Nobody has looked at any screen yet.

Dialogs and drawers that open after the page loads are not scanned by axe. Only the screen as it first appears is.

## Pictures for the owner

The pictures of all 450 cases are in `docs/reports/screens/` (not committed). Look at the screens of the owner's own tasks first: the Road Safety Class screens, the templates page, and the import check.
