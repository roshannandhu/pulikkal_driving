# Android device walk of APK 0.2.0 (Expo WebView shell, D-127)

- **Date:** 2026-12-29. **Agent:** `qa-tester`.
- **Build walked:** `in.pulikkalmotor.erp` versionName 0.2.0, versionCode 6 (installed over 0.1.1 by the coordinator with `adb install -r`; no other APK was installed). The shell loads `https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev` at `/app/login`.
- **Phone:** Android emulator `emulator-5554`, Android 16 (API 36), 1080 x 2400, 420 dpi, gestural navigation. A small phone was simulated with `wm size 720x1280` and `wm density 320` (360 x 640 dp). No real phone, no second phone.
- **Server:** the test server only. Every user, student and payment made here is named `zz-and-...` or `ZZ And ...`.
- **Method:** `uiautomator dump --windows` (it reads the web page inside the WebView), `input` taps, `screencap`, `dumpsys` and `logcat`. Screenshots are in the `PULIKKAL_ANDROID_SHOTS` folder: `C:\Users\ROSHAN~1\AppData\Local\Temp\claude\9d4929d2f8bd7d14\4496d04c-7df8-4e3d-b684-d99fbe849550\scratchpad\emu` (a scratch folder: copy what you want to keep).
- **Walker:** `e2e/android/webview-walk.mjs` (new; reuses `adb.mjs`, `server.mjs`, `world.mjs`; `android-walk.mjs` is untouched). Sections `signin, back, receipt, keyboard, offline, exports, nav` ran one to four times each while it was being made, and the last run of each is quoted in the tables as "walker"; the section `push` (a check that the server holds a token after the person turned alerts on by hand) was written but never run. Everything else was walked by hand with small scripts and is not marked "walker". `npx eslint e2e/android` is clean.
- **adb change:** `e2e/android/adb.mjs` now asks again (3 tries, 1 s apart) when any adb command fails once. On this emulator under load, `input`, `am force-stop` and `logcat -d` each failed now and then with status 1 or 255 and made whole walker sections report an error that was not a defect.

Words used in the tables: **PASS** (done and as the document says), **FAIL** (done, not as the document says), **NOT POSSIBLE** (cannot be done here, reason given), **NOT WALKED** (not done, reason given). "Web app" means the page the WebView shows; both are the same code, so a screen is only compared with the web app where it matters.

## Summary

- The shell works: it signs in with the password form for all four roles, keeps the session across a force-stop, shows a branded offline screen and recovers, handles D-122 Back on every kind of screen, shares receipts, reports and templates through the Android share sheet, and shows the right bar insets in both navigation modes.
- **Three things must be fixed before this build goes to the owner:** receipt **Print crashes the app** (W1); **"Attach bill" does nothing** so a petrol bill photo cannot be attached (W2); **no push arrives** (W3, known owner action: the FCM V1 key is not in EAS).
- The keyboard covers the bottom sheets and the form fields in them (W4): Add student, Delete student, Archive, the forced-password sheet and the sign-in page on a small phone. This is the old D2, D4 and D11 coming back in a new form.
- Not possible here: Google sign-in, real push arrival, notification tap, WhatsApp groups (none on the test server, no WhatsApp on the emulator), an OTA update.
- Crash or ANR in logcat for this package: one crash, the receipt Print one. No ANR.

## 1. Results

### 1a. docs/13 section 9, step by step

| Step | Result | Evidence |
|---|---|---|
| 1 Sign in (Google, then each role) | Google: **NOT POSSIBLE**. Password form as staff, instructor, Vehicle In-charge, owner: **PASS** | Google button is on the sign-in page; pressing it opens Google's own "add account" flow and Back returns silently to sign-in (`w-google-button.png`, `w-google-cancel.png`); no Google account on the emulator, so a refused or accepted account cannot be shown. Landings: staff Dashboard (`w-staff-home.png`), instructor "HELLO, ZZ AND INSTRUCTOR" with tabs Home, My students, More (`w-instructor-home.png`), Vehicle In-charge "VEHICLE LOG" with tabs Vehicle log, More (`w-vehicle-home.png`), owner overview (`w-admin-home.png`). A wrong password shows "The Gmail address, user ID or password is wrong." (`wv-failure-receipt.png`, caused by a dropped character typed by `input text`, retried in the walker). Walker `signin-google-button`, `signin-password` PASS. |
| 2 Home figures, refresh, aeroplane mode | Offline: **PASS**. Figures against the web dashboard and pull to refresh: **NOT WALKED** | The web app is the same page, so there is nothing to compare; pull to refresh not tried. Aeroplane mode with a page open shows the web banner "No internet. Changes cannot be saved." after 2 to 10 s and removes it about 14 s after the network returns (`w-offline-inapp.png`, `w-offline-recovered.png`; walker `offline-inapp-banner` PASS after 10 s). Whether the Save button is disabled offline was not checked. |
| 3 Search by name, code, phone | **NOT WALKED** (search dialog only) | The search dialog opens and closes correctly (step 18). Result lists were not compared with the Students page. |
| 4 Add a Learning student | Save: **PASS**. "Keyboard never hides the field being typed": **FAIL** | `ZZ And Form` (PLK-00028) saved once and its profile opened, birth date chosen in the Android date dialog (`w-dob-picker.png`). With the number keypad open the "WhatsApp number" field is fully under it (`w-d11-phone-focus.png`) and "Save student" is under it too (W4). The form has no initial payment field, so "with an initial payment" was done as step 6. The duplicate-phone warning was not provoked. |
| 5 Student profile | **PASS** | Fee card, "0 of 25" ring and stage show (`w-student-link2.png` and the profile of PLK-00028). Not compared with another client. |
| 6 Record a payment, double-tap Save | **PASS** | Two quick taps on "Save payment" made one payment of 500 (receipt PLK-R-000025, balance 9,000, `w-pay-saved3.png`). Before that, a toast that does not go away sat over the Save button and swallowed taps (W7, `w-pay-after2.png`). |
| 7 Share the receipt | Download PDF, Share: **PASS**. Print: **FAIL, the app crashes** | Android chooser shows `Receipt-PLK-R-000022.pdf` for both (`w-receipt-Download-PDF.png`, `w-receipt-Share.png`; walker `receipt-download-pdf`, `receipt-share` PASS). "Making the PDF..." takes 8 to 20 s on this emulator. Print: the app dies (W1; walker `receipt-print` FAIL, `FATAL EXCEPTION: Thread-12`; `w-receipt-Print.png`). |
| 8 Dues: remind one, then all | **NOT WALKED** | Would queue real WhatsApp rows. The Dues report exports were walked (step 21 and section 1c). |
| 9 Instructor: own students only, only the balance | **NOT WALKED** (view opened only) | The instructor home and a student view were opened for D5. The list and the amounts shown were not inspected against D-073. |
| 10 Class tap, cash, extra class | **NOT WALKED** | +1 class, -1 class and "Add extra classes" are on the student page; none was pressed in this walk. |
| 11 Petrol expense with a camera photo | **FAIL** | "Attach bill" does nothing: no chooser, no camera, no logcat line (W2; `w-attach-chooser.png`, `w-attach-after.png`). The date field is the native Android date dialog (`w-date-picker.png`) and the category list opens (`w-select-category.png`): both PASS. Viewing the photo on the web app and the 1600 px limit: **NOT POSSIBLE** because no photo can be attached. |
| 12 Staff advance | **NOT WALKED** | |
| 13 Groups: open a group, send a link | **NOT POSSIBLE** | No group and no batch period on the test server; the app says so ("no batch period covers 2026-12-29"). |
| 14 Safety attendance | **NOT WALKED** | |
| 15 WhatsApp status | **NOT WALKED** | The branch's sender is not paired. |
| 16 Owner overview, switch branch | Overview opens: **PASS**. Totals compared with the web overview: **NOT WALKED** | Owner lands on "Both branches side by side" and an opened branch goes back to it with Back (step 18). |
| 17 Reduce animations; sign out | **PASS** | The toggle in the profile menu switches on (`w-reduce-anim.png`). "Sign out" returns to the sign-in page (`w-signed-out.png`) and the server marks that session revoked (`sessions.revoked_at` set for the newest `android` session of the staff user; the older sessions that are not revoked were made by clearing the app's data without signing out). The old token was not replayed. |
| 18 D-122 Back | **PASS** | By hand and walker (`back-drawer`, `back-tab`, `back-dialog`, `back-form`, `back-home-exit`, `back-log` PASS). Drawer: Back closes it, app stays. Profile menu: closes. Students tab: Back goes to Home. Search dialog: Back 1 closes the keyboard, Back 2 closes the dialog. Alerts drawer closes. Half-filled Add student: "Discard changes? Your unsaved changes will be lost." with Discard and Go back (`wv-back-discard.png`, `w-back-form.png`). Home, one Back: app stays and the native toast "Press Back again to exit" shows (`tb2.png`; the burst `wvexit1..5.png` is the walker's). Two Backs 2.8 s apart: stays. Two Backs 0.6 s apart: the app closes. The same for the instructor Home, the Vehicle In-charge Home and the sign-in page. Owner: Home of an opened branch goes to "Both branches side by side"; there, once stays, twice closes. Rotation is locked to portrait (`requestedOrientation=SCREEN_ORIENTATION_PORTRAIT`, `app.config.ts:20`; `w-rotate-landscape.png` shows the screen did not turn). No crash line in logcat during these presses. The 1.5 to 2 s edge of the double-press window was not measured. |
| 19 Student of each type, discount | **NOT WALKED** | Only the default Learning + Licence was added. |
| 20 Give discount, Licence issued | **NOT WALKED** | |
| 21 Past students | Excel: **PASS**. Folders, search by licence number, filters: **NOT WALKED** | "Download Excel" gives `pulikkal-past-students-2026-12-29.xlsx` in the share sheet (`w-ex-past-Download-Excel.png`). |
| 22 Instructor with the switches on, then off | Switch-off: **PASS** (D5). The rest: **NOT WALKED** | With "Take fees" and "Extra classes" on, the student view shows "Take payment" and "Add extra classes". After the owner switched them off, a 35 to 40 s trip to the background and back removed them with the dialog still open, no restart (`w-d5-after.png`). The owner's switches were set through the API, not on the phone. |
| 23 Owner and staff view an instructor's five switches | **NOT WALKED** | |
| 24 Group contacts file (vCard), mark as added | **NOT POSSIBLE** | No groups. |
| 25 Connect WhatsApp with a code | **NOT POSSIBLE** | No WhatsApp on the emulator. |
| 26 to 29 Learner's passed with group, step by hand, application number | **NOT WALKED** | Groups are not set up on the test server; none of the step buttons was pressed. |
| 30 Home test lists and Remind | **NOT WALKED** | |
| 31 Vehicle In-charge | Landing, tabs, keypad: **PASS**. Saving entries: **NOT WALKED** | Lands on VEHICLE LOG ("Today's entry") with only the tabs Vehicle log and More. The numeric keypad does not hide the focused start-km field: the page scrolls it above the keyboard, the bottom bar hides while typing and comes back after the keyboard closes (`w-kb-vehicle-typed.png`, `w-kb-vehicle-closed.png`). No entry was saved. |
| 32 Money: vehicle log expenses, cancel an entry | **NOT WALKED** | |
| 33 Paperwork jobs | **NOT WALKED** | |
| 34 Sign-in, forgot password, User ID, Password (D-115) | Forgot password: **PASS** (the emailed link: **NOT POSSIBLE**). Wrong password message: **PASS**. User ID and Password changes, empty fields: **NOT WALKED** | After "Send reset link" the field and the button go and the page shows "If this account exists, a link was sent to its Gmail. It works for 30 minutes." with the note about the Google button and one "Back to sign in" (`w-d10-after-send.png`). No mailbox on the emulator. |
| 35 Student profile cards and step buttons at 360 dp and 130% | **NOT WALKED** | And 130% cannot be walked as written: see W9. |
| 36 Instructor step buttons, Undo, Licence issued | **NOT WALKED** | |
| 37 Google sign-in on a Play build and on a build without a key | **NOT POSSIBLE** | No Google account; not a Play build. |
| 38 Check for update, Restart | Version row and "latest" text: **PASS**. "Update ready", Restart, offline text: **NOT POSSIBLE / NOT WALKED** | The profile menu shows "Check for update  v0.2.0  You have the latest version." (`w-profile-menu2.png`). No update is published on the channel (publishing is not allowed here), so "Update ready" and "Restart" cannot be shown. The offline answer "Could not check. Try again." was not tried. |
| 39 Push (D-119) | Question, permission, token, Notifications row: **PASS**. Arrival: **FAIL (known, W3)**. Tap routing: **NOT POSSIBLE** | After the first sign-in the web sheet "Get alerts about tests, payments and problems?" with "Not now" and "Turn on" shows (`w-push-prompt.png`); "Turn on" gives Android's own permission dialog (`w-push-perm.png`); after Allow the profile menu reads "Notifications  On" (`w-push-after.png`, `w-notif-row-after-allow.png`) and the server holds a `push_tokens` row for the user (device label `sdk_gphone64_x86_64`). With the permission off the row reads "Off" and a tap opens the Android permission dialog; with it on a tap opens Android's notification settings (`w-notif-row-settings.png`). No notification arrives (W3), so the three app states and the tap cannot be walked. "Not now" was not tested for "not asked again". |
| 40 Archive, Restore, Delete (D-120) | Delete: **PASS** with a keyboard **FAIL**. Archive banner and buttons: **FAIL (D6)**. Restore: **NOT WALKED** | Delete sheet "Delete ZZ And Form?" names the paid amount and classes; the button stays disabled until reason and code are right; "Delete student" removed the student, the app went to the Students list without it, and Back did not return to the profile (`w-delete-sheet.png`). With the keyboard open the reason box is half hidden and the code field fully hidden (`w-delete-reason-kb.png`, `w-delete-code-kb.png`, W4). An archived student still shows "Take payment", "Send reminder" and "Add application number" as disabled buttons (D6). Past-student delete and the instructor's More menu: **NOT WALKED**. |
| 41 Forced "Choose your own password" sheet | Sheet, Back, save, toast: **PASS** (toast: **FAIL**, D7). Typing: **FAIL** (W4). Validation messages, owner reset while signed in, owner More area: **NOT WALKED** | The sheet covers the home at once (`w-forced-sheet.png`). Back (3 times) and a double Back 0.6 s apart neither close the sheet nor the app (`w-forced-back.png`). "Save password" saves and the sheet goes; "Password saved." shows for about 1 to 2 s and is then covered by the push question (`w-d7b-4.png`, `w-d7b-6.png`). The two fields sit under the keyboard while typed. |

### 1b. The old native defects (D1 to D13 of `android-device-walk.md`), re-tested

| Old defect | Now | Evidence |
|---|---|---|
| D1 No push reaches a phone | **STILL THERE** (not an app defect) | Token registers; the server scan pushes through Expo and Expo answers `InvalidCredentials` for project `498bb973-a8a3-4555-b781-f172459ba304`. Owner action: upload the FCM V1 key to EAS. Not re-run beyond that. |
| D2 Sign-in covered by the keyboard (small phone) | **STILL THERE** (better than native, not fixed) | At 360 x 640 dp the page now shrinks and scrolls, but the field being typed stays partly or fully under the keyboard: Gmail field 56 of 94 px hidden, the Password field not on screen (`wv-small-field-1.png`, `wv-small-field-2.png`, `w-d2-small-password-typed2.png`; walker `keyboard-small-signin` FAIL). |
| D3 Cold start link lands on sign-in | **FIXED** for the link; notification tap **NOT POSSIBLE** | Force-stop, then `pulikkal://students` while signed in: the app opens the Dashboard, not sign-in (the link's path is not followed; it is ignored). |
| D4 First tap on a sheet button lost while the keyboard is open | **NOT REPRODUCED in that form; replaced by W4** | With the keyboard open the Archive sheet is entirely covered (`w-d4-keyboard-open.png`) and the Delete sheet's code field and button are under it, so the button cannot be tapped at all. One tap 0.9 s after closing the keyboard did nothing; one after 2.5 s worked (single attempt each, not proven). |
| D5 Instructor permissions not refreshed | **FIXED** | See step 22 (`w-d5-after.png`). |
| D6 Archived student shows disabled buttons | **STILL THERE** | `w-d6-archived.png`, `w-d6-archived-top2.png`. |
| D7 "Password saved." hidden behind the push prompt | **STILL THERE, milder** | The toast is visible for about 1 to 2 s, then the prompt covers it (`w-d7b-1.png` sheet, `w-d7b-4.png` toast, `w-d7b-6.png` and `w-d7b-8.png` prompt, no toast). |
| D8 Receipt PDF file names | **FIXED** | `Receipt-PLK-R-000022.pdf` in the share sheet (Download and Share). The print path crashes (W1). |
| D9 Bottom bar vs system navigation bar | **FIXED** in both modes | Gestural: bar 2167 to 2339, white inset under it. Three-button: bar ends at 2276, system buttons start at 2279, no overlap (`wv-nav-gestural.png`, `wv-nav-three-button.png`, `w-d9-3button.png`; walker `nav-three-button`, `nav-gestural` PASS). Gestural mode restored. |
| D10 Forgot-password buttons after send | **FIXED** | `w-d10-after-send.png`: no field, no send button, one "Back to sign in". |
| D11 Keypad hides "Save student" | **STILL THERE, and worse** | In the Add student sheet the keypad covers both the focused WhatsApp number field and the Save button (`w-d11-phone-focus.png`). In the Vehicle log (a page, not a sheet) the field stays above the keypad. |
| D12 Offline banner speed | **FIXED** | Banner after 2 to 10 s with no failed request needed (`w-d12-banner.png`). |
| D13 Small things (row labels, chip row) | **NOT WALKED** | |

### 1c. New-app checks (what the shell adds)

| Check | Result | Evidence |
|---|---|---|
| Cold start: time and what the user sees | **PASS** with a note | A black "PULIKKAL MOTOR / Loading..." screen for 2 to 3 s, then the web sign-in page at about 4 s on an idle emulator; signed in, the Dashboard at about 6 s. Under emulator load (load average 4 to 5) the walker saw 17.9 s (`signin-persist`). No blank white screen was seen. |
| Session after force-stop | **PASS** | Dashboard again without sign-in (`w-session-after-forcestop.png`; walker `signin-persist`). |
| Sign out | **PASS** | Step 17. |
| Google button present | **PASS** | Step 1. Cannot be completed. |
| Notification prompt, Notifications row, App version row, Check for update | **PASS** | Step 38 and 39. "Restart": **NOT POSSIBLE**. |
| Back on every kind of screen, double-Back, forced sheet blocks Back | **PASS** | Step 18 and 41. |
| Bottom bar hides when the keyboard opens | **PASS** | Vehicle log (`w-kb-vehicle-typed.png`) and sign-in. It comes back after the keyboard closes (`w-kb-vehicle-closed.png`). |
| Receipt PDF: Download, Share, Print | Download, Share **PASS**; Print **FAIL** | Step 7, W1. |
| Reports: CSV, Excel, Print | **PASS** | Dues report "Export CSV" gives `pulikkal-dues-2026-12-29-to-2026-12-29.csv`, "Download Excel" the `.xlsx`, "Print" opens Android's print service with no crash (`w-report-Export-CSV.png`, `w-report-Download-Excel.png`, `w-report-Print.png`; walker `export-*` PASS). |
| Past students Excel | **PASS** | Step 21. |
| Group vCard | **NOT POSSIBLE** | No groups. |
| Bulk-import template, file chooser | **PASS** | "Download template" gives `students-import-template.csv` in the share sheet (`w-ex-import-Download-template.png`); "Choose file" opens the Android document picker (`w-import-choose-file.png`). This is also the proof that a file input without `capture` works. |
| Bill photo upload | **FAIL** | Step 11, W2. |
| Date pickers, select boxes | **PASS** | Android date dialog with CLEAR / CANCEL / SET; the app's own list for category (`w-date-picker.png`, `w-dob-picker.png`, `w-select-category.png`). Dates show in US order (12/29/2026) because of the emulator's locale. |
| External links leave the app | **PASS** for WhatsApp | The student page's number link opens `wa.me/919000000030` in Chrome, outside the app (`w-chrome-wa.png`). There is no `tel:` link on the student page (the only contact link is the wa.me one): **NOT WALKED**. No page of the app has a link to another web address, so "another origin must not load inside the app" was not tested by tapping (**NOT WALKED**; the Google button opens Google's flow outside the WebView). |
| Airplane mode, branded offline screen, "Try again" | **PASS** | Cold start offline: "No internet connection. Check your connection and try again." with "Try again" and "v0.2.0" (`w-offline-cold.png`). "Try again" while still offline stays on that screen; after the network is back it loads the Dashboard, signed in (`w-offline-recovered.png`; walker `offline-branded-screen`, `offline-try-again` PASS). |
| Text size 130% | **NOT APPLICABLE as built** | The page does not change at `font_scale 1.3` (`w-fontscale-13b.png`): `textZoom={100}` in `App.tsx`. See W9. |
| Rotate to landscape | **PASS** | Locked to portrait (step 18). |
| App-switcher return after 5 minutes | **PASS** | Home, 5 min 5 s, then the app returned in 6 s in the same process (pid unchanged), Dashboard, no sign-in (`w-bg5-return.png`). |
| Crash, ANR, E-level lines for the package | One crash | The receipt Print crash only (W1). No ANR (`ANR in in.pulikkalmotor` count 0). WebView prints `Renderer process ... crash detected (code -1)` each time the density or the font scale is changed; the page reloads in about 8 s and the session stays (W11). |

## 2. Defects

Severity: **Must fix** (a user loses a function or the app dies), **Should fix**, **Note**. File and line are from reading the code; "likely cause" means I read it and did not prove it by changing it.

### Must fix

**W1. Receipt "Print" crashes the app.** Reproduced three times (twice by hand, once by the walker row `receipt-print`). Repro: sign in as staff, Payments, open a receipt, press "Print". The print dialog does not appear; the launcher shows. logcat: `FileNotFoundException ... ENOENT` on `file:///data/user/0/in.pulikkalmotor.erp/cache/pulikkal-share/Receipt-PLK-R-000022.pdf`, then `FATAL EXCEPTION: Thread-9/10/12` `java.lang.IllegalStateException: Already resumed, but proposed with update ... An error occurred while trying to load the following data URI`. After restart the session is still signed in. Likely cause: `printBase64Pdf` in `apps/mobile/src/lib/file-share-native.ts` writes the PDF to the cache, calls `Print.printAsync({ uri })`, and deletes the file in `finally` as soon as `printAsync` resolves (when the dialog opens), so the print adapter then reads a file that is gone. The HTML print path used by Reports works (step 1c), so the receipt could print the same way, or the delete could wait until the next boot (`purgeShareCache` already runs then). Evidence: `w-receipt-Print.png`, `w-receipt-Print-2.png`.

**W2. "Attach bill" does nothing, so a petrol bill photo cannot be attached.** Repro: staff, Money, Add expense, category Petrol, scroll to "Attach bill", tap it. No chooser, no camera, no logcat line (`w-attach-chooser.png`, `w-attach-after.png`). Likely cause: `apps/web/src/features/money/components/txn-form.dialog.tsx:454-456` is `<input type="file" accept="image/*,application/pdf" capture="environment">`, which asks the WebView for the camera, and the manifest declares no CAMERA permission (the requested-permissions list of the installed package has no `CAMERA` and no media-read permission). A file input without `capture` works in the same app ("Choose file" on Import opens the document picker), so the chooser path itself is fine. Options for the owner and the builders: add the CAMERA permission and its runtime request in the shell, or drop `capture` on Android so the picker offers Camera and Files. Viewing the photo afterwards could not be walked.

**W3. No push notification ever arrives (known owner action).** The app asks for permission and registers its token (the server holds the row); the server scan sends through Expo and Expo answers `InvalidCredentials`: the Firebase (FCM V1) service-account key is not uploaded to EAS for project `498bb973-a8a3-4555-b781-f172459ba304`. Not in `apps/mobile`. After the key is uploaded, step 39 (arrival in the three app states, tap routing, Super Admin branch switch) must be walked again; D3 for a notification tap matters then.

### Should fix

**W4. The keyboard covers bottom sheets and the field being typed in them.** The window does not shrink for the keyboard: the sheets keep their height and the keyboard sits over them. Seen in: **Add student** (the WhatsApp number field is entirely under the keypad, `w-d11-phone-focus.png`; "Save student" is under it, `w-d11-phone-keypad.png`); **Delete student** (the reason box shows only its first line, the code field is entirely hidden, `w-delete-reason-kb.png`, `w-delete-code-kb.png`); **Archive** (the whole sheet is under the keyboard, `w-d4-keyboard-open.png`); **forced "Choose your own password"** (both fields under the keyboard, `w-forced-sheet.png`); **sign-in at 360 x 640 dp** (`wv-small-field-1.png`, `wv-small-field-2.png`). Pages that scroll as a whole (Vehicle log, Money forms) are fine. Typing still works, the person just cannot see what is typed until Back closes the keyboard, and a tap on a footer button must wait for the layout to settle (about 2.5 s) after the keyboard closes. Likely cause: the app targets SDK 36, where the window is edge-to-edge and `softwareKeyboardLayoutMode: "resize"` no longer resizes it, while the dialogs have their own scroll area and a fixed footer. The shell already sends `keyboard_visibility` to the web app; the sheets could use it, or the visual viewport, to lift the footer and scroll the focused field into view.

**W5. After a web deploy the app shows the router's raw error page.** The app held the old `index` while staging was redeployed. Opening a student then showed "Unexpected Application Error! Failed to fetch dynamically imported module: .../assets/student-profile.page-B89rkVs2.js" (`w-student-link.png`). The old hashed file is gone and the worker answers the missing path with `index.html` (HTTP 200, `Content-Type: text/html`), so the import fails. There is no address bar or reload in the app: Back returned to the Dashboard, but every attempt to open that page failed until the app was force-stopped and started. Fix in `apps/web`: an `errorElement` on the root route (or a `vite:preloadError` listener) that reloads once. This will happen to every open app session after every web deploy.

**W6. An archived student still shows buttons (D6).** "Take payment", "Send reminder" and "Add application number" stay as disabled buttons; step 40 and `docs/10` say the cards lose their buttons (`w-d6-archived.png`).

**W7. A warning toast stays on screen and covers the dialog's main button.** "ZZ And Form is in no group: no batch period covers 2026-12-29. Create one in Groups." stayed for more than a minute (until its X was pressed) over the lower part of the Record payment dialog, so taps on "Save payment" were swallowed (`w-pay-after2.png`). I could not tell whether the Save press or the earlier student save raised it. After closing it the button worked. The message itself is the D-113 warning; a student on a test server with no batch period meets it on every save.

**W8. "Password saved." is covered by the push question (D7).** The toast is visible for 1 to 2 s and the question opens over it (step 41).

### Note

**W9. The page ignores the phone's text size.** `textZoom={100}` in `apps/mobile/App.tsx`; at `font_scale 1.3` the web text does not grow (`w-fontscale-13b.png`). `docs/13` section 9 asks for every step at 130%. Decide whether the app should follow the system size; if not, take "130%" out of the device script.

**W10. PDF files are slow on the emulator.** "Download PDF" and "Share" show "Making the PDF..." for 8 to 20 s here. A real phone was not available to compare.

**W11. A density or text-size change restarts the WebView's renderer.** logcat prints `Renderer process (...) crash detected (code -1)`; the page reloads in about 8 s and the person stays signed in. Not an app crash. Only seen when the display settings change.

**W12. Dates on the phone show in US order** (12/29/2026) on this emulator's locale. A phone set to India (en-IN) was not tried.

**W13. Chrome on a fresh emulator opens its first-run screens** when the WhatsApp link leaves the app (`w-tel.png`, `w-chrome-wa.png`). Emulator setup, not the app.

## 3. Not verified

- Google sign-in (all roles), the refusal of an unlisted account, and a Play-store build (steps 1 and 37).
- Any real push: arrival in the three app states, tap routing, Super Admin branch change from a tap, "Not now" not asked again, nothing after sign-out (step 39). Blocked by W3.
- An OTA update: "Update ready", "Restart", the offline answer of "Check for update" (step 38). No update may be published from here.
- WhatsApp: groups, vCard, direct adding, pairing, "Open in WhatsApp" with the WhatsApp app installed (steps 13, 24 to 28, 15). There is no group or batch period on the test server and no WhatsApp on the emulator.
- Bill photo: its camera, its 1600 px limit and its display on the web app (W2).
- A `tel:` link and a link to another web address inside the app (none is on the screens walked).
- Steps not walked at all: 3 (search results against the web), 8, 9 (the instructor's amounts), 10, 12, 14, 15, 19, 20, 23, 26 to 30, 32, 33, 35, 36, and the unwalked parts of 21, 31, 34, 40 and 41. Reason: time, and several would send real WhatsApp rows or need groups.
- The emailed password reset link.
- A real phone, a second phone size, a real 130% font, the India locale, Android versions other than 16, a slow network, a long session, the 1.5 to 2 s edge of the double-Back window.
- The Super Admin's own Notifications, Password and User ID rows (only the staff profile menu was read).

## 4. Left on the test server

Removed by `node e2e/android/world.mjs down` and checked afterwards: all `zz-and-*` users (admin, staff, instructor, vehicle, force, force2, force3), their sessions, reset links and push tokens; all `ZZ And ...` students (ZZ And Walk, ZZ And Link through the server's own delete `EP-STU-22`, ZZ And Form deleted in the app through the same rule). A count after the cleanup: users 0, students 0, push tokens of temporary users 0. The credentials file was deleted.

Left because the rules never delete them or a row points at them:

- Two branch staff rows, switched off (`active = 0`): `ZZ And Instructor` (id 2) and `ZZ And Driver` (id 3). Cleanup could not delete them.
- `audit_log` rows for everything above (students, payments, permission switches, deletes, archive), and the receipt and student-code counters that moved on (codes up to PLK-00028, receipts up to PLK-R-000025). Neither is reused.
- Two push tokens remain on the server that do not belong to a `zz-and-*` user; I did not make or touch them.
- A student `ZZ Desk Check` (PLK-00026) exists from the desktop check by another agent; it is not mine and I did not touch it.
- No cash hand-over was made, so no instructor cash is outstanding.

The phone is back to: app data cleared (signed out), gestural navigation, text size 1.0, density and size reset, aeroplane mode off, portrait with auto-rotate off, no files left on the sdcard. `e2e/android/_perm.mjs` and `_probe.mjs` were removed. Not touched: `apps/`, `packages/`, `docs/` other than this file, `e2e/desktop`, EAS, GitHub releases. Nothing was committed or added to git.

## 5. How to run the walker again

```
node e2e/android/world.mjs up
PULIKKAL_ANDROID_CREDS=<file> PULIKKAL_ANDROID_SHOTS=<folder> node e2e/android/webview-walk.mjs --section=signin,back,receipt,keyboard,offline,exports,nav
node e2e/android/world.mjs down
```

The walker prints a `STEP <id> PASS|FAIL <evidence>` row per check and writes `results.json` to the shots folder. It covers the sections of tables 1a to 1c marked "walker"; the rest of this report was done by hand. The two checks that fail today and should pass after the fixes are `receipt-print` (W1) and `keyboard-small-signin` (W4).
