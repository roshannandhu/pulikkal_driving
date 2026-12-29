# 11 · Windows app (`.exe`)

Owner agent: `desktop-packager`. Folder: `apps/desktop`. Sign-in design: `02`, sections 6.4 and 6.7. Endpoints: `EP-AUTH-01`, `EP-AUTH-02`, `EP-AUTH-06`, `EP-AUTH-07` in `05`.

## 1. What it is

A small Tauri 2 window that opens the live web app at `https://<APP_DOMAIN>`.

- It has **no screens of its own**. Every screen is the web app (`09`). A change to a screen is a `web-builder` task, never a desktop task.
- It is **always the latest version**: a deploy of the web app is visible the next time the window loads. Nothing is reinstalled. The shell itself updates on start (section 10, D-118).
- It needs internet, like the rest of the system (NFR-6).
- **Until the live server is deployed**, a released `.exe` opens the test server instead of `https://<APP_DOMAIN>`, and updates itself like any other release (D-123, section 10).
- It adds four things a browser tab does not give: a desktop icon and its own window, a bundled "no internet" page, Google sign-in through the system browser, and one installer for office PCs.

## 2. Files

```
apps/desktop/
├── package.json                    scripts: tauri dev, tauri build
├── loader/
│   └── index.html                  bundled page: logo, update check, connection check, "No internet connection"
├── scripts/
│   └── make-installer-images.ps1   draws the two installer pictures again (section 8)
└── src-tauri/
    ├── Cargo.toml                  tauri 2, tauri-plugin-oauth, tauri-plugin-opener,
    │                               tauri-plugin-single-instance, tauri-plugin-window-state,
    │                               tauri-plugin-updater (D-118), serde_json
    ├── build.rs                    declares the three commands the hosted page may call (section 6)
    ├── tauri.conf.json             window, bundle, installer and updater settings
    ├── tauri.staging.conf.json     overrides for a separate local "(Staging)" copy (name, identifier, updater off); not used by the release workflow (D-123)
    ├── capabilities/
    │   ├── local.json              what the bundled loader page may call (nothing)
    │   └── remote-app.json         what https://<APP_DOMAIN> may call (section 6)
    ├── icons/                      the full icon set, generated from the logo (section 8)
    ├── installer/                  header and sidebar pictures of the installer (section 8)
    └── src/main.rs                 window creation, update check, three commands, navigation guard
```

## 3. Window

| Setting | Value |
|---|---|
| Title | `Pulikkal Motor` |
| Default size | 1280 × 800 |
| Minimum size | 1024 × 700 (the web app is in its desktop layout at 1024 and wider) |
| Size and position | Remembered between runs with `tauri-plugin-window-state` |
| Single instance | `tauri-plugin-single-instance`: starting the app again brings the open window to the front |
| First page | The bundled `loader/index.html` |
| User agent | Exactly `PulikkalDesktop/<version>`: the whole string, not the WebView2 string with a name added (D-124). Nothing reads it: the web page finds the shell by `window.__TAURI__` (section 5.1) |
| Session | The `sid` cookie lives in the app's own WebView2 profile, so a signed-in user stays signed in between runs (7 days after last use) |
| Menu bar, dev tools | None in release builds |

## 4. Loader page

`loader/index.html` is the only page shipped inside the installer. It is plain HTML, CSS and a few lines of script; it uses the brand tokens (black background, the roundel, white text) and no framework.

1. Shows the school's real logo (D-117; not a drawn "PM" circle), 112 px, in the middle of the window, while the shell looks for an update of itself (section 10). Its words ("Checking for updates…", then "Opening Pulikkal Motor…") are written under the logo but shown only when the start passes 3 seconds; "Installing update…" and "No internet connection" are shown at once (D-135). During an install the text is "Installing update…". When the shell reports that there is nothing to install, or 15 seconds pass with no word from the shell (never during an install), the page goes on with "Opening Pulikkal Motor…".
2. Calls `EP-AUTH-06` (`GET https://<APP_DOMAIN>/api/health`) with `fetch(url, { mode: "no-cors" })` and a 6-second timeout. Any answer means the network works. The first call is started when the page opens, beside the update check of step 1, so that its answer is usually there when the check ends (D-130); the page still goes on only when step 1 has ended. A retry makes a new call.
3. On an answer: `window.location.replace("https://<APP_DOMAIN>/")`. The web app then shows the login page or the user's home.
4. On failure: shows "No internet connection" with a **Retry** button, and retries by itself every 10 seconds.

The loader page may call no Tauri command.

If the connection drops later, the web app's own offline message is shown (`09`); pressing its Retry reloads the page, and a failed reload returns to the loader.

## 5. Signing in

Google refuses sign-in inside an embedded window (error `disallowed_useragent`), so the app borrows the system browser once and receives the session back. This is the flow of `02`, section 6.4, with the names used in code.

### 5.1 How the web page knows it is inside the app

The shell is built with `app.withGlobalTauri` on, so the web page sees `window.__TAURI__`. When it is present the login pages (`/b/:slug/login`, `/admin/login`):

- send `X-Client: desktop` on API requests;
- do not render Google's own button;
- render a button "Sign in with Google" that calls the command below.

### 5.2 Steps

| # | Where | What happens |
|---|---|---|
| 1 | Web page in the app | `window.__TAURI__.core.invoke("start_handoff", { slug })`, where `slug` is `admin` or the branch slug of the login page |
| 2 | Shell | Makes `state`: 32 random bytes as base64url (43 characters). Starts `tauri-plugin-oauth`, which listens on `http://127.0.0.1:<port>` on a free port. Returns `state` to the page |
| 3 | Shell | Opens `https://<APP_DOMAIN>/desktop-login?port=<port>&state=<state>&slug=<slug>` in the system browser with the opener plugin |
| 4 | System browser | `/desktop-login` shows the normal Google button. After Google answers, the page calls `EP-AUTH-01` with `{ credential, login_slug: slug, client: "desktop", state }` and receives `{ handoff_code }` |
| 5 | System browser | The page checks that `port` is a number from 1024 to 65535, then goes to `http://127.0.0.1:<port>/?code=<handoff_code>&state=<state>`. The plugin answers with a small page: "You can close this tab" |
| 6 | Shell | Receives the address, reads `code` and `state`, and continues only if `state` equals its own |
| 7 | Shell | Navigates the app window to `https://<APP_DOMAIN>/api/auth/desktop/finish?code=…&state=…` (`EP-AUTH-02`) |
| 8 | API | Checks the code (single use, 120 seconds, bound to `state`), creates a session with `client` = `desktop`, sets the `sid` cookie in the app window and redirects to the user's home |
| 9 | Shell | Stops the listener and brings the window to the front |

The page shows "Continue in your browser…" with a **Cancel** button from step 1 until step 8. Cancel, leaving the page, or 5 minutes without an answer calls `cancel_handoff`, which stops the listener.

### 5.3 Fallback: paste the code (V-6)

Some office PCs block a browser from reaching `127.0.0.1`. So:

- `/desktop-login` also displays the hand-off code with a **Copy** button and the line "If the app did not continue, paste this code in the app within 2 minutes".
- The login page in the app shows a "Paste code" field after step 1. Submitting it sends the app window to the same `EP-AUTH-02` address, using the pasted code and the `state` returned in step 2.

An expired or wrong code ends at `/admin/login?error=HANDOFF_INVALID`, where the page shows "Sign-in expired. Try again."

### 5.4 Sketch of the command

Illustrative only; the plugin's exact function names are checked at build time.

```rust
#[tauri::command]
async fn start_handoff(app: tauri::AppHandle, slug: String) -> Result<String, String> {
    if !is_valid_slug(&slug) { return Err("bad slug".into()); }        // [a-z0-9-], 1 to 30 characters
    let state = random_base64url(32);
    let expected = state.clone();
    let handle = app.clone();
    let port = tauri_plugin_oauth::start(move |callback| {             // http://127.0.0.1:PORT/?code=…&state=…
        if let Some((code, got)) = read_code_and_state(&callback) {
            if got == expected {
                navigate_main(&handle, &format!("{APP_URL}/api/auth/desktop/finish?code={code}&state={got}"));
            }
        }
    }).map_err(|e| e.to_string())?;
    remember_port(&app, port);                                         // for cancel_handoff
    open_in_system_browser(&app, &format!("{APP_URL}/desktop-login?port={port}&state={state}&slug={slug}"));
    Ok(state)
}
```

`APP_URL` is a build-time constant. No Google client of type "Desktop app" is needed: the sign-in itself happens on our web page with the web client ID.

Four small functions of `main.rs` decide what is let through, and each has Rust unit tests (`T-APP-07`): `read_code_and_state`, `is_valid_slug`, `is_allowed_in_window` and `is_allowed_external_url`.

### 5.5 Password (D-115, D-117)

The login page inside the app also shows the password form of `09` (`SCR-LOGIN`), under the "Sign in with Google" button and the "Enter a code instead" link, after a divider "or". It sends `EP-AUTH-07` with `client: "web"`, not `"desktop"`. The answer sets the `sid` cookie in the app's own window and the person is in. No system browser opens, no listener starts and no hand-off code is made. The shell does nothing for this: it is the web page's own request. "Forgot password?" opens `/forgot-password` in the app window.

## 6. What the web page may call

`capabilities/remote-app.json` allows the origin `https://<APP_DOMAIN>` and nothing else, and grants only three commands:

| Command | Arguments | Does |
|---|---|---|
| `start_handoff` | `slug` | Section 5.2, steps 2 and 3. Returns `state` |
| `cancel_handoff` | — | Stops the listener |
| `open_external` | `url` | Opens an `https:`, `tel:` or `mailto:` address in the system's default app. Anything else is refused |

Not granted: file system, shell, dialogs, clipboard, window control, HTTP from Rust, the updater, or any other plugin command. `capabilities/local.json` grants the loader page nothing.

The three commands are declared in `build.rs`, and `remote-app.json` grants exactly their three permissions: `allow-start-handoff`, `allow-cancel-handoff` and `allow-open-external`. `core:default` is not granted. The update check of section 10 runs in Rust and needs no permission of the page. In `main.rs` the single-instance plugin is registered first, before every other plugin.

A capability file names its windows, the remote addresses it applies to, and its permissions. The exact keys and the permission identifiers for app-defined commands are checked against the Tauri 2 documentation at build time.

## 7. Links, printing, downloads, photos

| Topic | Behaviour |
|---|---|
| Other websites | The app window may only show the bundled loader and `https://<APP_DOMAIN>`. A navigation guard in `main.rs` refuses any other address and opens it in the system browser instead |
| Links that must leave the app | "Open in WhatsApp" (`https://wa.me/…`), the MVD LEADS link, phone numbers: the web app calls `open_external` when `window.__TAURI__` is present |
| Printing a receipt | The web page's `window.print()` opens the WebView2 print dialog, including "Save as PDF" |
| Receipt PDF and Share (D-125) | "Download PDF" makes `Receipt-<receipt_no>.pdf` in the web page and saves it as a normal download, like the CSV and Excel files below: the file lands in the user's Downloads folder. "Share" cannot send the file from the `.exe`, because WebView2 cannot share files (V-33): it falls back to the text share: the WhatsApp text link `https://wa.me/…` opened outside the app (the row "Links that must leave the app"), or the Windows share sheet with the text only if WebView2 offers `navigator.share` |
| CSV export and Excel export (D-111) | The web app's normal file download; the file lands in the user's Downloads folder |
| Bill photos | The web app's file field opens the Windows file picker |

## 8. Installer

| Item | Value |
|---|---|
| Format | NSIS, one file named `Pulikkal-Motor_<version>_x64-setup.exe` |
| Install type | Per user (`currentUser`): no administrator rights needed |
| WebView2 | `downloadBootstrapper`. Windows 10 (April 2018 or later) and Windows 11 already include WebView2, so normally nothing is downloaded |
| Look (D-117) | A branded wizard: a header picture (150 × 57) and a sidebar picture (164 × 314), both 24-bit BMP, black `#111318` with the logo and red `#D91E2A`, kept in `src-tauri/installer/` and drawn again by `apps/desktop/scripts/make-installer-images.ps1`; the installer's own icon is the app icon |
| Named | Publisher "Pulikkal Motor Driving School"; a copyright line; a short and a long description |
| Language | English only; the installer asks for no language |
| Shortcuts | Start-menu folder "Pulikkal Motor", and a desktop shortcut |
| Last page | "Launch Pulikkal Motor", ticked (Tauri's NSIS default) |
| Icons | The full set the configuration names: `icons/32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.icns`, `icon.ico`, made with `tauri icon` from the square logo. A build fails when one is missing. The logo file used is 512 px; a 1024 px PNG rendered from the owner's artwork `pulikkalmotor.pdf` (`07` section 1) would be sharper, and the owner supplies it when wanted |
| Size | A few MB; no web app code is inside |
| Uninstall | Windows Settings → Apps |

Key parts of `tauri.conf.json`. Every key is checked against the Tauri 2 configuration schema (`https://schema.tauri.app/config/2`) before it is used; a key the schema does not have is left out, never invented (V-31):

```json
{
  "productName": "Pulikkal Motor",
  "version": "<version>",
  "identifier": "in.pulikkalmotor.erp.desktop",
  "build": { "frontendDist": "../loader" },
  "app": { "withGlobalTauri": true },
  "bundle": {
    "active": true,
    "targets": ["nsis"],
    "createUpdaterArtifacts": true,
    "publisher": "Pulikkal Motor Driving School",
    "icon": ["icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "icons/icon.icns", "icons/icon.ico"],
    "windows": {
      "webviewInstallMode": { "type": "downloadBootstrapper" },
      "nsis": {
        "installMode": "currentUser",
        "headerImage": "installer/header.bmp",
        "sidebarImage": "installer/sidebar.bmp",
        "installerIcon": "icons/icon.ico",
        "startMenuFolder": "Pulikkal Motor"
      }
    }
  },
  "plugins": {
    "updater": {
      "pubkey": "<updater public key>",
      "endpoints": ["https://github.com/<RELEASES_REPO>/releases/latest/download/latest.json"],
      "windows": { "installMode": "passive" }
    }
  }
}
```

Both placeholders are already filled in the repository's `tauri.conf.json`. The updater public key is written there (it is not a secret). `<RELEASES_REPO>` is `roshannandhu/pulikkal_driving`, the code repository, which is public, so its own releases download without a sign-in.

The file names of the two pictures are those in `src-tauri/installer/`; the configuration file in the repository is the exact text.

The window is created in `main.rs` (not in the config file) so the navigation guard and the user agent can be attached to it.

## 9. Code signing

Signing is **prepared and switched off** (D-117). No certificate has been bought, so the installer is **not signed**. On first run Windows SmartScreen shows "Windows protected your PC". The user presses **More info → Run anyway**. This happens once per PC. An update installed by the app itself (section 10) does not show it again.

The release workflow (section 11) signs the installer only when the two GitHub secrets `WINDOWS_CERTIFICATE` and `WINDOWS_CERTIFICATE_PASSWORD` exist. Without them the step is skipped and the build still succeeds. Nothing is faked: no self-made certificate is used.

To remove the warning the owner buys a code-signing certificate and puts it into those two secrets (`15`, section 8.5). This is optional and can be done later; it does not change how the app works. This certificate is not the updater's key of section 10: the updater's key is free and is always needed.

## 10. Updates

- Screen and feature changes need **no** desktop update: the window loads the live site.
- The shell itself changes rarely: a new address for the system, a new icon or name, a Tauri security update, or a change to the three commands. Since D-118 such a change reaches every PC by itself, through `tauri-plugin-updater` (v2). Nobody runs an installer a second time.

| Topic | Rule |
|---|---|
| When | Once, when the app starts, before the site loads. Never while people work: there is no check on a timer and none after the start |
| What the person sees | The logo; the words "Checking for updates…" only when the start passes 3 seconds (D-135). With an update: "Installing update…", the installer runs in passive mode (a progress bar, no questions), and the app starts again by itself in the new version (`AppHandle::restart`) |
| No update, or trouble | No update, a check that fails, or 8 seconds without an answer: the app opens as usual. A download may take up to 300 seconds; when it fails the app opens in the old version and tries again at the next start |
| If the shell says nothing | The loader opens the app after 15 seconds by itself, but never during an install |
| Where the files are | A GitHub Release: the installer, its signature (`.sig`) and `latest.json`, at `https://github.com/<RELEASES_REPO>/releases/latest/download/latest.json`. They must download without a sign-in, so when the code repository is private a public repository that holds only the releases is used, and its newest release must always be a desktop release. Today `<RELEASES_REPO>` is `roshannandhu/pulikkal_driving`, which is public, so its own releases are used; for this reason the Android APK is published there only as a **pre-release** (D-123) |
| Signature | Every update file is signed with the updater's own key (`tauri signer generate`, free). The public key is already written in `tauri.conf.json` (`plugins.updater.pubkey`). The private key and its password are only in the GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. A file with a wrong signature is not installed. **If the private key is lost, installed apps can never update themselves again** and a new installer must be run by hand on every PC |
| Configuration | `bundle.createUpdaterArtifacts: true`; `plugins.updater` with `pubkey`, `endpoints` and `windows.installMode: "passive"` |
| Test-server builds (D-123) | A **released** build for the test server is a normal build: the production identifier `in.pulikkalmotor.erp.desktop` and the updater on, so installed copies update themselves, and at go-live they move to the live address the same way (`15` section 8.5). Only the separate local "(Staging)" copy, made from `tauri.staging.conf.json`, has the updater off: no update files are made and the endpoint list is empty, so it can never update itself. The release workflow does not use that file |
| The session | Kept: the `sid` cookie lives in the WebView2 profile, which an update does not touch |
| By hand | The owner can still download the newest installer from the release page and run it over the old one |

Compiled and proven (V-30, settled 2026-12-29): the release workflow builds it on GitHub (the PC this was written on has no Rust), and the installed 1.0.1 updated itself to 1.0.2 in passive mode, restarted by itself and kept the session (`docs/reports/desktop-release-1.0.2.md`).

## 11. Building

| Item | Value |
|---|---|
| Machine | Windows 10 or 11, 64-bit, with the Rust toolchain (stable, MSVC), Microsoft C++ Build Tools, Node 22 and pnpm |
| Development run | `pnpm --filter @pulikkal/desktop tauri dev` |
| Release build | `pnpm --filter @pulikkal/desktop tauri build` (the real release is made by GitHub, below) |
| Local "(Staging)" copy (D-123) | `pnpm --filter @pulikkal/desktop build:staging`: name "Pulikkal Motor (Staging)", identifier `in.pulikkalmotor.erp.staging`, updater off (`tauri.staging.conf.json`), and the test server address, which the script gives through the variable `PULIKKAL_APP_ORIGIN`. It installs beside the real app and never updates itself. The release workflow does not build it |
| Output | `apps/desktop/src-tauri/target/release/bundle/nsis/` |
| Icons | `pnpm --filter @pulikkal/desktop tauri icon <logo.png>`. The Tauri CLI is a dev dependency and this command needs no Rust |
| Installer pictures | `apps/desktop/scripts/make-installer-images.ps1` (PowerShell; needs no Rust) |

`build:staging` in `apps/desktop/package.json` is written as `PULIKKAL_APP_ORIGIN=<address> tauri build --config …`. That is POSIX shell syntax. On Windows pnpm runs scripts with `cmd.exe`, even when started from Git Bash, and `cmd.exe` stops with "'PULIKKAL_APP_ORIGIN' is not recognized" (checked on 2026-12-29 with a test script on pnpm 12.21.0). So on Windows set the variable first, then run the build by hand, in PowerShell:

```powershell
$env:PULIKKAL_APP_ORIGIN = "https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev"
pnpm --filter @pulikkal/desktop tauri build --config src-tauri/tauri.staging.conf.json
```

**Releases are built by GitHub, not on a PC (D-118).** The workflow `.github/workflows/desktop-release.yml` (owner agent: `devops-release`) runs when a tag `desktop-v<version>` is pushed, or when it is started by hand. On a Windows runner it installs Rust and pnpm, runs `tauri build`, and uploads `Pulikkal-Motor_<version>_x64-setup.exe`, its `.sig` and `latest.json` to a GitHub Release. So **Rust is not needed on the owner's or a developer's PC** to make a release; the table above is only for someone who wants to run the shell locally.

- The workflow stops early when the version in `tauri.conf.json`, in `Cargo.toml`, in `package.json` and in the tag are not the same.
- It reads only these settings (`15`, section 8.5): the secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; the public key from `tauri.conf.json` or from the repository variable `TAURI_UPDATER_PUBKEY`; the variable `DESKTOP_RELEASES_REPO` with the secret `DESKTOP_RELEASES_TOKEN` when the code repository is private; the variable `PULIKKAL_APP_ORIGIN`, the address the app opens (until go-live it holds the test server address; with no variable the build uses the live address written in the code; an address given there must also be listed in `capabilities/remote-app.json`; **delete it only at go-live**, `15` section 8.5, D-123); the optional secrets `WINDOWS_CERTIFICATE` and `WINDOWS_CERTIFICATE_PASSWORD` (section 9).
- Action versions are pinned.
- The first run writes `Cargo.lock`; it is committed afterwards so that later builds use the same versions.
- The Rust unit tests (`T-APP-07`) run in this workflow, because no PC of the project has Rust.

The sign-in hand-off is proven first, in a minimal build, before any other desktop work (`P1-T12`).

## 12. Done checklist

Each line is checked on a Windows PC that never had the development tools, and reported as verified or not verified.

1. The installer runs without administrator rights and the app opens from the desktop icon.
2. Google sign-in completes through the system browser and the app shows the user's home.
3. The paste-code fallback signs in when the browser is prevented from reaching `127.0.0.1`.
4. One payment is recorded for a test student.
5. Its receipt prints, and "Save as PDF" produces a file. "Download PDF" saves `Receipt-<receipt_no>.pdf` in the Downloads folder and the file opens in a PDF viewer; "Share" sends no file: it opens the WhatsApp text link outside the app, or the Windows share sheet with the text only (D-125, V-33).
6. A CSV export and an Excel export (Money, Download Excel, Whole year) are saved to Downloads, and the Excel file opens in Excel.
7. "Open in WhatsApp" opens outside the app.
8. With the network cable pulled or Wi-Fi off, starting the app shows "No internet connection"; reconnecting and pressing Retry opens the app.
9. Starting the app a second time focuses the first window.
10. Closing and reopening the app keeps the user signed in, and the window returns at the same size and place.
11. A link to any other website does not load inside the app window.
12. The password form inside the app signs in with a Gmail address or user ID and a password, and no browser opens (D-117).
13. Google sign-in completes on a fresh PC that was never signed in to the system (D-117, V-27).
14. The installer shows the school's header and sidebar pictures and icon, asks for no language and no administrator password, makes the Start-menu folder "Pulikkal Motor" and a desktop shortcut, and ends with "Launch Pulikkal Motor" ticked. What SmartScreen showed is written down (D-117, V-31).
15. The loader shows the real logo (and "Checking for updates…" only after 3 seconds, D-135), and the app opens within a few seconds when there is no update, and also with the network off for GitHub only (D-118).
16. With version 1.0.0 installed, a release `desktop-v1.0.1` is published; at the next start the app shows "Installing update…", restarts by itself as 1.0.1, and the person is still signed in (D-118, V-30).
17. The local "(Staging)" copy never offers or installs an update. A released test-server build does update itself (D-123).
18. The release workflow has run green once, its Rust unit tests included, and `Cargo.lock` is committed.

Lines 12 to 18 are not verified at the time of D-117 and D-118: nothing of the desktop work was compiled or run, because the PC has no Rust. The first run of the release workflow and a clean Windows PC are the proof (`docs/reports/owner-checklist.md`).

## 13. Risks and points to verify at build time

| # | Point | Fallback |
|---|---|---|
| 1 | V-6: a locked-down PC blocks the browser's redirect to `127.0.0.1` | Paste-code fallback (5.3) |
| 2 | The hand-off code lives 120 seconds; a slow user may still run out of time when pasting by hand | The user presses "Sign in with Google" again |
| 3 | Tauri 2 capability keys for a remote origin, and permission identifiers for app-defined commands and for the oauth and opener plugins | Follow the current Tauri documentation; the intent in section 6 does not change |
| 4 | `window.__TAURI__` is available to the remote page with `withGlobalTauri` | Detect the shell by the `PulikkalDesktop/` user agent and load `@tauri-apps/api` in the web app |
| 5 | `tauri-plugin-oauth` function names, and that the handler receives the full redirect address | Write the 20-line loopback listener in `main.rs` |
| 6 | Navigating the app window from Rust, and the navigation guard hook | Use the window's script evaluation to set `location` |
| 7 | `window.print()` and "Save as PDF" in WebView2 | Open the receipt in the system browser with `open_external` |
| 8 | File downloads from a page-made file in WebView2 (the CSV and Excel files, and the receipt PDF of D-125) | Add the dialog and file-system plugins for a "Save as" command (a fourth command, needing a decision) |
| 9 | The `no-cors` connection check from the loader page | Do the check in Rust |
| 10 | SmartScreen warning on unsigned installers | Section 9 |
| 11 | If `<APP_DOMAIN>` changes, every installed app points to the old address | Keep the old address redirecting; publish a new release, which the apps install by themselves (section 10) |
| 12 | V-30: settled on 2026-12-29. The updater code compiles on GitHub, `latest.json` downloads without a sign-in, and passive install and restart worked on a test PC (1.0.1 to 1.0.2) | If a later release fails to update, run the new installer by hand over the old one |
| 13 | V-31: the NSIS keys of section 8 against the Tauri 2 schema of the installed version; the look on a clean PC | Leave out a key that does not exist; that part keeps Tauri's default look |
| 14 | V-32: settled by D-124. The code sets the whole user agent to `PulikkalDesktop/<version>`, and section 3 now says the same. The installed 1.0.1 was driven on a test PC on 2026-12-29: that exact user agent, and password sign-in worked | Nothing depends on it: the web page finds the shell by `window.__TAURI__` (section 5.1) |
