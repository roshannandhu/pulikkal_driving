---
name: check-responsive
description: Check screens at 360, 768, 1280 and 1920 px for layout defects, accessibility and speed, with screenshots, and write a report. Use after any UI work, at phase gates with screens, and before releases.
---

# Check responsiveness

Run as `responsive-checker` (brief: `docs/agents/responsive-checker.md`). Input: a list of screen IDs, or "all".

1. Start the app locally with the test seed, so there are students, payments, a group and a Road Safety Class in known states: `pnpm dev`, or `pnpm dev:mock` while the frontend-first track is open (`docs/17-frontend-first.md`).
2. Open the browser tool (in Antigravity: `/browser`). Sign in with the local sign-in panel of the login page (it uses the local test route) as **Super Admin**, then repeat everything as **Branch Staff** and **Instructor**.
3. For each screen the role can open, set the viewport to **360**, **768**, **1280** and **1920** px wide in turn, and once at 1024 × 700 (the smallest window of the Windows app), and check:
   1. Page does not scroll sideways (document scroll width equals window width).
   2. No cut-off or overlapping text; nothing below 11 px.
   3. Every button and link visible, not under the bottom navigation, at least 44 × 44 px below 768 px.
   4. Tables are cards below 768 px, or scroll inside their own box.
   5. Dialogs are bottom sheets below 768 px; their buttons are reachable; long forms scroll inside the sheet.
   6. Sidebar is a drawer below 1024 px; bottom navigation only below 768 px.
   7. Ring, gauge and charts keep their shape.
4. On each screen open **every** dialog, drawer, dropdown, tab and form and repeat step 3 for it.
5. At 360 px repeat with long content: a 40-character student name, `₹10,00,000`, Malayalam text in a message preview.
6. See each **state**: loading (slow the network), empty (a data set with no rows), error (block the request). In mock mode use the controls at `/dev/mock`: Speed slow, Data empty, Fail next on load, Offline.
7. **Keyboard** at 1280 px: Tab through the screen; focus always visible and in order; Escape closes dialogs; focus returns to the opener. Run an axe scan (no serious or critical issue) and check that nothing is lost at 200% zoom.
8. **Reduced motion**: switch "Reduce animations" on; nothing slides or scales. The button spinner still turns.
9. **Speed**: throttled 4G, dashboard usable within 2 seconds; a tap shows feedback within 100 ms.
10. Take a screenshot of every defect into `docs/reports/screens/`.
11. Write `docs/reports/phase-<N>-responsive-checker.md` (in the frontend-first track `docs/reports/frontend-F##-responsive-checker.md`): findings table (screen, role, width, problem, severity, screenshot), then the coverage table (screen × role × width, checked or not), then what was not checked and why.

Severity: `must fix` when a control cannot be reached, content cannot be read, or the page scrolls sideways. Everything else `should fix`.

Do not mark a screen as passing from one width. Do not leave an unreachable screen out of the report.
