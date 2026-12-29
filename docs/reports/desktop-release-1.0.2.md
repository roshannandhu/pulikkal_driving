Stage:            Windows `.exe` 1.0.2 (P8-T15, P8-T16, D-123, D-124)
Result:           done for everything that can be run on this PC. The installed app was driven by a script on 1.0.1 and on 1.0.2; 1.0.1 updated itself to 1.0.2. NOT checked: Google sign-in, printing, "Open in WhatsApp", Wi-Fi off, and a fresh PC (list at the end).
Tasks:            P8-T16 [x] 2026-12-29 · P8-T15, P8-T01, P1-T12 stay [ ] (they need a clean PC and Google sign-in)
Built:            - Release `desktop-v1.0.2` (GitHub Release, latest): `Pulikkal-Motor_1.0.2_x64-setup.exe` (3,731,826 bytes), its `.sig` and `latest.json`. Built by `.github/workflows/desktop-release.yml` in 6m59s, Rust unit tests 4 passed. Same code as 1.0.1; the changes are the version (three files), a workflow step that keeps `Cargo.lock`, and the documents.
                  - `apps/desktop/src-tauri/Cargo.lock` committed (tauri 2.13.1, tauri-plugin-updater 2.14.1, 482 packages), so the next builds use these Rust packages.
                  - D-123 (released builds use the test server until go-live; production identifier; updater on; go-live steps in `docs/15` section 8.5) and D-124 (the user agent stays `PulikkalDesktop/<version>`; V-32 settled). Stale text of `docs/11`, `docs/15`, `docs/00` and `docs/12` corrected by the `architect`.
                  - `e2e/desktop/` (new): `lib.mjs`, `desktop-check.mjs` and `update-check.mjs`. They start the installed app on an empty profile folder (the owner's own signed-in profile is never touched), drive its window through WebView2's debugging port with Playwright, use a temporary Super Admin on the TEST server and remove it afterwards. They refuse any server whose address has no "staging" in it.
Commands:         - `node e2e/desktop/desktop-check.mjs` on 1.0.1 -> 19 passed, 0 failed (the first run had one slip of the script, which waited too short for the sign-in redirect; fixed and re-run)
                  - `node e2e/desktop/update-check.mjs prepare` (1.0.1, signed in), tag `desktop-v1.0.2`, then `node e2e/desktop/update-check.mjs verify 1.0.2` -> 6 passed, 0 failed
                  - `node e2e/desktop/desktop-check.mjs` on 1.0.2 -> 19 passed, 0 failed
                  - `npx eslint e2e/desktop` -> clean
Verified live:    Seen on this PC (Windows 11, WebView2) against the test server, 2026-12-29:
                  - the window opens the test server and reaches its sign-in page; `window.__TAURI__` is there and the origin the shell was built for equals the page origin (11 §12 line 15, partly)
                  - the password form inside the app signs a temporary Super Admin in, no other browser window opens, `/api/me` answers 200 (line 12)
                  - a temporary student with one payment opens inside the app; its receipt opens with the Print button (line 4 partly: the payment was made through the server, not typed into the app)
                  - "Export CSV" of a report and "Download Excel" (whole year) save a file in Downloads; the Excel file is not empty (line 6)
                  - a link to another website does not load inside the window (line 11)
                  - a second start does not make a second app (line 9)
                  - closing and reopening keeps the person signed in and the window at the same size and place (line 10)
                  - **auto-update (line 16, T-OPS-16, V-30):** with 1.0.1 installed and signed in, release 1.0.2 was published; at the next start the app updated itself, Windows lists 1.0.2, the app started again by itself, reports `PulikkalDesktop/1.0.2`, and the person was still signed in with a working session.
                  - **Past students "Download Excel" (D-126, P3-T13b):** with a temporary past student on the test server, the button saved `pulikkal-past-students-<date>.xlsx` to Downloads and the file holds the student and its licence number (`desktop-check.mjs`, now 26 checks, all passed).
                  - the user agent is exactly `PulikkalDesktop/1.0.1` and `/1.0.2`; nothing on the server reads it (it is stored as a label in `sessions`).
Checker findings: none run for this stage (no application code changed; the changes are a version, a workflow step, documents and scripts).
Decisions:        D-123, D-124 (new, this stage)
Not verified:     - Google sign-in through the system browser and the paste-code fallback (they need the owner's Google account) · 11 §12 lines 2, 3, 13
                  - Printing a receipt and "Save as PDF" in the WebView2 print dialog (a native dialog the script cannot drive) · line 5
                  - "Open in WhatsApp" opening outside the app · line 7
                  - With Wi-Fi off the app shows "No internet connection" and Retry opens it (the check would cut the PC's network) · line 8
                  - The installer on a PC that never had the app or developer tools: pictures, Start-menu folder, desktop shortcut, what SmartScreen shows (the installer is unsigned on purpose, D-117) · lines 1, 14, T-OPS-17, V-31. The updater's passive install was seen to work on this PC only.
                  - The loader's "Checking for updates…" text and timing were not looked at (the script does not read them) · line 15
                  - That a staging copy ("(Staging)", `tauri.staging.conf.json`) never updates · line 17 (not built here; Rust is not installed)
                  - `build:staging` in `apps/desktop/package.json` uses the form `VAR=x command`, which pnpm on Windows cannot run (found by the `architect`, not fixed; the PowerShell workaround is in `docs/11` section 11).
Needs from owner: - Decide whether to keep the repository public (it is; `docs/reports/owner-checklist.md` line 118 still asks to confirm "Private"). The updater needs it public or a separate public releases repository.
                  - About 10 minutes on a PC: the lines under "Not verified" above that need your Google account or a second PC. The list is in `docs/reports/owner-checklist.md`.
                  - V-30 and V-31 in `docs/00-index.md` can be closed by the `architect` when you have done the clean-PC check; V-30 (updates itself) is now seen.
Look at:          e2e/desktop/desktop-check.mjs · e2e/desktop/update-check.mjs · .github/workflows/desktop-release.yml · docs/16-decisions-log.md D-123, D-124

## Notes

- **1.0.0 was probably built for the live address**, which is not deployed (it was published before the repository variable `PULIKKAL_APP_ORIGIN` was set). Copies of 1.0.0 update to 1.0.1 and then 1.0.2 by themselves.
- **GitHub's CI** (lint, typecheck, tests) was red on every push when this stage began and is being repaired separately; the build of the `.exe` does not wait for it.
- **Pictures** of the app during the checks are in the temporary folder `pulikkal-desktop-check-shots` (not kept in the repository).
