# Android app: find and fix the bugs (prompts for Antigravity)

Owner's decision, 2026-12-28. The work is split in a new way:

| Who | Works in |
|---|---|
| **Antigravity (these prompts)** | `apps/mobile` only, and its two report files in `docs/reports/` |
| Claude Code (at the same time, in this same folder) | `apps/api`, `apps/wa-gateway`, `packages/`, `apps/web`, `apps/desktop`, `docs/`, `backend-prompt.md` |

**How to use this file.** There are three stages, A01 to A03. Paste one grey block at a time into Antigravity, in order. Read the report it ends with before pasting the next. Each stage tells Antigravity which of its agents (`.agents/agents/`) to use and in what order.

**Why this exists.** The owner installed the APK on a phone against the test server and reported: no notifications; Back closes the whole app; screens are not the same as the web; many things are missing; "lots of bugs". The app was built on a mock API and **has never been run on a phone or an emulator** (`docs/reports/back-navigation-audit.md` section 2, `docs/10-mobile-app.md` section 14). So the first job is to run it for real, find what is broken, and fix it.

---

### A01 · The ten known bugs

**You will see:** Back no longer closes the app, errors are readable, bill photos open, the Super Admin has a More screen, and a person with a starting password is asked to choose their own.

```text
STAGE A01 · Android: the ten known bugs

Repository: this folder. Follow AGENTS.md and backend-prompt.md section 5 (the standing rules and
the report format). Work ONLY in apps/mobile, plus your report file
docs/reports/android-fix-report.md.

WHERE THINGS STAND
- The Android app (apps/mobile, Expo SDK 58, expo-router) was built stage by stage on the mock API.
  Its unit tests pass. It has never been run on a phone or an emulator.
- The owner installed the "preview" APK. It talks to the test server
  https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev/api .
- The test server was at backend stage B11 when the owner tested. The missing server stages are
  built and deployed separately (B12 password sign-in, B12a starting passwords, B13 licence
  alerts, B14 push notifications, B15 delete student). Until each one is DEPLOYED to the test
  server, these calls answer 404 NOT_FOUND there: EP-AUTH-07 to 11, EP-PUSH-01/02, EP-STU-22.
  Do not build or change anything on the server in these stages.
- A read-only audit already found the bugs below, with files and lines (HEAD 5e3de4c). Line
  numbers may have moved a little: find the code by its text.

GOAL
Fix the ten bugs below. Each fix has a test where pure logic is involved, and every fix is
checked on a real device or an emulator, not only in Vitest.

AGENTS AND TASKS, IN THIS ORDER
1. orchestrator: read this stage, confirm a device or emulator is reachable (`adb devices`),
   hand each bug to mobile-builder, and keep the bug table in the report up to date.
2. mobile-builder: reproduce each bug first (write what you saw), then fix it.
3. qa-tester: add the tests, run the three checks, and re-run each bug's steps on the device.
4. code-reviewer: read the diff against docs/10 and this stage. No extra features.
5. isolation-and-money-reviewer: check that nothing shows one branch's data in the other and
   that no money text reaches an instructor who may not see it (AGENTS.md rules 2 and 3).

READ FIRST
- AGENTS.md; .agents/rules/mobile.md; docs/agents/mobile-builder.md
- docs/10-mobile-app.md: section 1 (what is on Android), section 2 (variables), the paragraph on
  Back (search "hardware Back"), MOB-MORE, section 9 (errors), sections on D-118 and D-119
- docs/13-testing-and-qa.md section 9: the Android device script, steps 1 to 41
- docs/10-mobile-app.md section 5 (the Back table of D-122) and section 9 (the error texts)
- docs/reports/back-navigation-audit.md
- apps/mobile/src/lib/back-navigation.ts (all of it), apps/mobile/src/api.ts,
  apps/mobile/app/_layout.tsx and every nested _layout.tsx

HOW TO RUN THE APP
- Mock mode (sample data, no server): `pnpm --filter @pulikkal/mobile start`, then press `a` for
  an emulator or scan the QR code with Expo Go. apps/mobile/.env.development already sets
  EXPO_PUBLIC_API_MODE=mock.
- Against the test server: a development build or the preview APK. Real Google sign-in does not
  work in Expo Go. The owner signs in on the phone; do not ask for or type anyone's password.
- There is no browser version of this app. A device or an emulator is required.
- Logs: `adb logcat *:S ReactNative:V ReactNativeJS:V` while you reproduce a bug.
- Screenshots: `adb exec-out screencap -p > shot.png`.
- If `adb devices` shows nothing: stop and tell the owner to connect a phone with USB debugging
  or to start an emulator. Do not write "verified on a device" for anything you did not run on one.

BUILD, IN DETAIL

BUG 1 · Back closes the app (owner: "if I click back on any page the whole app closes")
  Facts: the root is a Stack (app/_layout.tsx:160-175); each role group is a Stack holding
  (tabs); the tabs set backBehavior="history". useBackFallback (src/lib/back-navigation.ts:121-141)
  is the only BackHandler and is wired on inner screens only, not on tab roots, the admin
  overview or login. The Super Admin's "Open" on a branch calls
  resetToRoute(router, '/(staff)/(tabs)') (app/(admin)/overview.tsx:100-104), which empties the
  stack, so Back on the branch's Home leaves the app. Today's document even says "On a root tab
  with no prior tab history, hardware Back leaves the app". The owner does not want that.
  First: reproduce on the device with logcat open, on (a) a tab root, (b) Students > a student,
  (c) More > Groups > a group, (d) a half-filled form. Write down for each whether the app went
  back, exited, or CRASHED (a crash looks like an exit: check logcat). If it is a crash in the
  forms that use usePreventRemove (StudentFormScreen:241, students/[id]/pay:123, money/new:158,
  safety/[id]:118, JobScreen:133, EnrolScreen:165), fix the crash first.
  Then build the new rule, decision D-122 (Claude Code writes it into docs/10 and docs/16; build
  from this text, do not wait):
    - On an inner screen: the previous screen, as now.
    - On a main tab other than Home with no tab history: go to the Home tab.
    - On Home: a Super Admin who opened a branch goes back to "Both branches"
      (/(admin)/overview, and the chosen branch is cleared the same way "Switch branch" does);
      anyone else sees the toast "Press Back again to exit" and the app closes only on a second
      press within 2 seconds.
    - On login and on the Super Admin overview: the same "Press Back again to exit".
    - An open sheet or dialog still closes first. A half-filled form still asks before leaving.
  Put the decision in a pure function in src/lib/back-navigation.ts (input: role, branch chosen,
  current route, can go back, time of the last press; output: what to do) with a test for every
  row above. Wire it once, not per screen.

BUG 2 · Push: the error is hidden, the question keeps coming back
  Facts: PushPrompt (src/screens/PushPrompt.tsx:29-66) is a Sheet. When EP-PUSH-01 fails, the
  error goes to a toast, but a toast is drawn under a Sheet (src/ui/Toast.tsx:126; Sheet is a
  Modal, src/ui/Sheet.tsx:61), so the person sees nothing; the choice is not stored
  (src/lib/push-native.ts:85-86), so the question returns on every start. The More row reads the
  state once (MoreScreen.tsx:274-276) and is disabled when on (:393), though docs/10 MOB-MORE
  says a tap while on opens the Android settings of the app.
  Fix: show a failure inside the sheet (the pattern AccountCard.tsx already uses), with the text
  "Could not turn alerts on. Try again from More." and close the sheet; do not ask again on
  every start after a failure (ask again only from More); refresh the More row when the screen
  gains focus and after the sheet closes; a tap on the row while on opens the app's Android
  settings. A 404 from EP-PUSH-01 (server before B14) must read "Alerts are not switched on yet."
  Note: notifications cannot ARRIVE until the server stage B14 is deployed. That is not your bug.
  After B14, check on the device that the Android 13 permission dialog appears and a test push
  arrives (ask the owner to trigger one event).

BUG 3 · Delete student on an old server looks like it worked
  Facts: app/(staff)/students/[id]/index.tsx, the failure handler of deleteStudent (about line
  787): a NOT_FOUND is treated as "someone else deleted it", shows "This record no longer
  exists." and leaves the profile. On a server without EP-STU-22 the route itself is missing, so
  nothing was deleted.
  Fix: on NOT_FOUND, read the student again (EP-STU-03). Only if that is also NOT_FOUND leave
  for the list. If the student is still there, stay and show in the sheet "Could not delete.
  Try again later."

BUG 4 · Bill photos never load on a real server
  Facts: app/(staff)/(tabs)/money.tsx:81 uses the raw EXPO_PUBLIC_API_BASE_URL, which already
  ends in /api, and :108 adds /api/files/... The address becomes .../api/api/files/...
  Fix: use the normalised API_BASE_URL (src/api.ts:91, src/lib/api-url.ts) like every other
  call. Search the whole app for other uses of the raw variable.

BUG 5 · "No internet connection" when the server did answer
  Facts: handleMobileApiError (src/api.ts:182-225) shows "No internet connection" for every
  error that is not an ApiError: a non-JSON answer, a schema failure, a native error (push
  token, image picker, print). The connection is fine in those cases.
  Fix: "No internet connection" only for a real network failure (the request never got an
  answer). Everything else: "Something went wrong. Try again." Keep the offline banner logic.
  Also: a 404 on an ACTION (not a page load) must never be reported as success or as "deleted".

BUG 6 · The Super Admin has no More screen
  Facts: app/(admin) holds only overview.tsx, with a sign-out sheet. So the owner cannot reach
  Password, User ID, Notifications or "Check for update" without opening a branch.
  Fix: give the overview the same account card, Notifications row and version/update card that
  MoreScreen shows (reuse the components: src/screens/AccountCard.tsx and the rows of
  src/screens/MoreScreen.tsx; do not copy them).
  Also fix the race when switching branch: setSelectedBranch(null) runs before resetToRoute
  (src/ui/HeaderMeta.tsx:31-33, src/screens/MoreScreen.tsx:355-357), so the (staff) layout
  redirects at the same moment. Navigate first, then clear the branch (or do both in one step).

BUG 7 · Figures differ from the web because the phone does not refresh
  Facts: app/_layout.tsx:136-150 sets staleTime 30 s; nothing refetches when the app comes back
  to the front. The web dashboard refetches every 60 s.
  Fix: wire TanStack Query's focusManager to React Native's AppState (the documented pattern),
  so active queries refetch when the app returns to the front. No polling beyond what exists.

BUG 8 · No "not found" screen, and no hint for web-only features
  Facts: there is no app/+not-found.tsx, so a bad link shows expo-router's default "Unmatched
  route" screen. docs/10 section 1 promises the text "Open the web app for this" for web-only
  items; that text is nowhere in the code, so features are simply absent.
  Fix: add +not-found with the wording of docs/10 section 9 and a button to the role's home. Do
  NOT add web-only hints yet: stage A03 lists the gaps for the owner first.

BUG 9 · NEW: "Choose your own password" (decision D-121)
  Claude Code is adding to packages/shared: `must_change_password: boolean` on the answer of
  EP-AUTH-04 (/api/me), optional until the server sends it. An admin can now give a user a
  starting password; that sets the flag. While it is true, EP-AUTH-10 (PUT /api/me/password)
  needs only `{ new_password }`, no current password.
  Build: when the signed-in session has must_change_password true, show a sheet that cannot be
  dismissed (no backdrop tap, no Back; only "Sign out" as the way out): title "Choose your own
  password", text "Your password was set by the office. Choose a new one that only you know.",
  fields "New password" and "Repeat new password" (8 to 72 characters, the existing rules and
  texts of AccountCard), button "Save password". On success read /api/me again; the sheet goes.
  If packages/shared does not have the field yet when you reach this bug, do it last, and if it
  is still missing, report it under "Needs" and stop there for this bug. Do NOT edit
  packages/shared yourself.

BUG 10 · Two help lines on the sign-in screens (D-121)
  app/login.tsx (about line 273): "First time? Sign in with Google, then set a password from
  your profile menu." becomes "First time? Use the password the office gave you, or sign in
  with Google." app/forgot-password.tsx (about line 89): "No email? Sign in with the Google
  button, then set a new password from your profile menu." becomes "No email? Ask the office
  to reset your password, or sign in with the Google button."

CHECKS
- `pnpm lint` exit 0; `pnpm typecheck` clean; `npx vitest run apps/mobile --maxWorkers=2` all
  pass. Report the numbers.
- Every bug: the steps you ran on the device before and after the fix, with what you saw.
- Mock mode still opens and signs in as each of the four sample roles.

CANNOT BE VERIFIED LOCALLY (write it under "Not verified")
- A push arriving (needs server stage B14 and the owner's phone).
- Password sign-in, forced change and delete against the test server until B12 and B15 are
  deployed: check them in mock mode, and say so.

DO NOT
- Do not edit anything outside apps/mobile, except docs/reports/android-fix-report.md.
  Need a change in packages/shared, apps/api, apps/web or docs? Write it under "Needs".
- Do not run `git add -A`, `git stash`, `git reset`, `git checkout -- .`, `git rebase` or
  `git clean`: another tool has uncommitted work in this same folder. Stage only your own files:
  `git add apps/mobile docs/reports/android-fix-report.md`.
- No new dependency (AGENTS.md rule 8). If one seems needed, stop and report it.
- Do not add features the documents do not ask for. Do not bring web-only features to the phone.
- Do not weaken a check to make a test pass. Do not write "works" for something you did not run.
- No secrets in the repository. Do not open google-services.json, the Firebase key, *.jks,
  apps/api/.dev.vars or the client_secret files.

DONE WHEN
- All ten bugs are fixed or reported as blocked with the exact reason.
- The three checks pass.
- docs/reports/android-fix-report.md has a table: bug, reproduced (yes/no, on what), cause,
  fix (files), test, checked on device (yes/no).
- One commit, subject starting "P7-T27: Android bug fixes", only your files.

REPORT in the format of backend-prompt.md section 5.
```

**Look at it yourself:** install the new build, press Back on Students, on a student, and on Home. The app should only close after "Press Back again to exit".

**Needed before this stage:** a phone with USB debugging, or an Android emulator, reachable from this PC.

---

### A02 · Walk the whole app on a device and fix what is broken

**You will see:** a list of every defect found on a real device, each one fixed or explained.

```text
STAGE A02 · Android: device walk of every screen, find and fix

Repository: this folder. Follow AGENTS.md and backend-prompt.md section 5. Work ONLY in
apps/mobile, plus docs/reports/android-fix-report.md. Stage A01 is done.

WHERE THINGS STAND
- The ten known bugs are fixed (A01). Nobody has yet walked the whole app on a device.
- Ask Claude Code's latest status from the owner, or check the server yourself:
  `curl -s -X POST <test server>/api/auth/forgot -H "content-type: application/json" -d "{}"`
  answers 404 while B12 is missing and something else once it is deployed. Note in the report
  which server stages were live when you tested.

GOAL
Find every defect in the Android app by using it, and fix each one. A defect is: a crash, a
screen that does not load, a button that does nothing, a wrong or missing text against
docs/10, a figure that differs from the same figure on the web for the same data, a layout that
is cut off or overlaps, an action that reports success when it failed, a role seeing something
it must not (AGENTS.md rule 3), data of the other branch (rule 2).

AGENTS AND TASKS, IN THIS ORDER
1. orchestrator: split the walk by role and hand it out; keep one defect table.
2. qa-tester: walk docs/13 section 9, steps 1 to 41, in order, on the device. First in mock
   mode (all four sample roles), then against the test server with the owner signed in. For
   every step: pass, fail (what you saw, screenshot name, logcat lines), or could not run (why).
3. responsive-checker: every screen at a small phone (360 x 640), a large phone, and font
   scale 130 percent: nothing cut off, touch targets at least 44 px, no sideways scrolling.
4. mobile-builder: fix every failure, most serious first (crash, wrong money or data, blocked
   action, wrong text, layout). One cause, one fix: search for the same mistake in the other
   screens before you close a defect.
5. qa-tester: re-run the failed steps; add a test for each fix that has pure logic.
6. code-reviewer and isolation-and-money-reviewer: as in A01.

READ FIRST
- docs/10-mobile-app.md, whole file: it is the specification of every MOB- screen.
- docs/09-web-app-screens.md for the same feature on the web, when a figure or a text differs.
- docs/13-testing-and-qa.md section 9 and the T-APP rows.
- docs/04-business-rules.md for any rule a screen seems to break.

BUILD, IN DETAIL
1. Compare, for the same signed-in person and branch, phone against web
   (https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev): Home figures, a student's
   balance and classes, today's payments, dues, the money list, the vehicle log totals, a group's
   members. A difference is a defect unless docs/10 says the phone shows less.
2. For each role, open every tab and every row of More, and every action on every screen.
   Cancel and confirm each sheet. Try each form empty, with wrong values, and with right values.
3. Switch branch as the Super Admin, in both directions, and repeat the money and students
   checks: the other branch's data must never show, not even for a moment.
4. Turn the network off and on (aeroplane mode): the offline banner shows and goes; a save
   tried offline does not happen twice when the network returns.
5. Leave the app for five minutes and return; lock and unlock the phone; rotate if allowed.
6. Sign out and in as another role on the same phone: nothing of the first person remains
   (lists, search results, the selected branch).
7. Android Back, the header Back and a swipe: check them again on every screen you visit.
8. Each defect goes in the table: screen, role, steps, what happened, what docs/10 says,
   cause, fix, test, re-checked on device.
9. When a defect needs a change outside apps/mobile (a wrong answer from the server, a missing
   field in packages/shared, a wrong sentence in docs/10), do not work around it in the app:
   write it under "Needs" with the exact request, the answer you got, and what you expected.

CHECKS
- `pnpm lint`, `pnpm typecheck`, `npx vitest run apps/mobile --maxWorkers=2`. Report the numbers.
- The 41 steps: how many passed, failed then fixed, could not run.

CANNOT BE VERIFIED LOCALLY
- Whatever needed a server stage that was not live. Name the stage for each such step.

DO NOT
- The same list as stage A01. In particular: only apps/mobile; never `git add -A`; no new
  features; no web-only features on the phone.

DONE WHEN
- Every step of the device script has a result.
- Every defect is fixed, or listed under "Needs" (outside your folder) or "Not verified".
- One commit, subject starting "P7-T28: Android device walk fixes", only your files.

REPORT in the format of backend-prompt.md section 5, with the defect table.
```

**Look at it yourself:** open `docs/reports/android-fix-report.md` and read the defect table.

**Needed before this stage:** stage A01 done; the same device; for the test-server part, the owner signed in on the phone.

---

### A03 · The list of what is missing on the phone, and a new APK

**You will see:** a new APK to install, and a list of everything the web has that the phone does not, with a size for each, so you can choose.

```text
STAGE A03 · Android: gap list for the owner, and the release build

Repository: this folder. Follow AGENTS.md and backend-prompt.md section 5. Work ONLY in
apps/mobile, plus docs/reports/android-gaps.md and docs/reports/android-fix-report.md.
Stages A01 and A02 are done.

GOAL
(1) A report that lets the owner choose which web features to bring to the phone.
(2) A new preview APK on GitHub for the owner to install.
Build NOTHING from the gap list in this stage.

AGENTS AND TASKS, IN THIS ORDER
1. architect (read-only here): write docs/reports/android-gaps.md.
2. devops-release: build and publish the APK.
3. orchestrator: the final report.

READ FIRST
- docs/10-mobile-app.md section 1 (the table of what is web only) and docs/09-web-app-screens.md
  (every SCR- screen).
- docs/15-setup-deploy-operations.md section 8 (Android builds and updates).

BUILD, IN DETAIL
1. docs/reports/android-gaps.md, one row per feature the web has and the phone lacks:
   | Area | Feature | Who uses it | Web screen | Size (S: a row or a button; M: one screen;
   L: several screens) | Needs new server work? | Recommendation (bring / keep web only / later) |
   Cover at least: Super Admin (users, branches, WhatsApp numbers, audit); reports and export;
   settings (vehicles, paperwork kinds, expense categories, fees); WhatsApp (templates,
   settings and linking, announcements); students (bulk import, fee and type change, "Do not
   message", clearing a test date, the Messages and History tabs); refunds; editing a money
   entry; class correction and changing total classes; adding and editing staff and a month's
   payable; groups (create, rename, dates, archive, move or remove members); Road Safety Class
   (create, edit, cancel, copy, invitees); the dashboard (month, charts, other income, the extra
   cards); global search and the alerts drawer.
   End with your top ten to bring first, by how often an owner or a staff member would need
   them on a phone, and one paragraph on the "Open the web app for this" hint: where it should
   appear for whatever stays web only.
2. The APK (the release procedure, exactly):
   - `cd apps/mobile`, then `eas build -p android --profile preview --non-interactive --no-wait`
     and wait for it (`eas build:view <id> --json`). The preview profile talks to the test
     server. Do not use production_apk: the live server is not deployed.
   - The fingerprint must stay the same on this PC and on EAS: google-services.json in the
     repository root (gitignored) provides it locally. Do not move or open that file.
   - Download the .apk into a temporary folder OUTSIDE the repository and publish it:
     `gh release create android-v<version>-staging-<build> <file> --repo roshannandhu/pulikkal_driving
      --prerelease --latest=false --target <full commit SHA> --title "..." --notes "..."`
     It MUST be a pre-release: the Windows app reads its updates from the newest full release.
   - If only JavaScript changed since the installed build (no new package, no app.config.ts
     change), you may ALSO publish it over the air to the installed APK:
     `eas update --channel preview --message "..."` with EXPO_PUBLIC_API_BASE_URL and
     EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID set in the shell to the values of the preview profile in
     eas.json. If you are not sure the fingerprint matches, do not publish the update; the APK is
     enough.

CHECKS
- The release page shows the new APK as "Pre-release", and
  https://github.com/roshannandhu/pulikkal_driving/releases/latest still opens the desktop
  release.
- Install the APK on the device and run steps 1 to 5 of the device script once more.

DO NOT
- Do not build any feature from the gap list. Do not edit docs/09, docs/10 or any other
  specification file: the gap list is a report, not a decision.
- The same git and secrets rules as stage A01.

DONE WHEN
- docs/reports/android-gaps.md exists and is complete.
- The APK link is in the report.
- One commit, subject starting "P7-T29: Android gap list", only your files.

REPORT in the format of backend-prompt.md section 5. Put the APK link and the top ten first.
```

**Look at it yourself:** install the APK from the link in the report, and read `docs/reports/android-gaps.md` to choose what should come to the phone.

**Needed before this stage:** stages A01 and A02 done.
