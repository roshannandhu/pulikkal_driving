# 11 · Windows app (`.exe`)

Owner agent: `desktop-packager`. Folder: `apps/desktop`. Sign-in design: `02`, section 6.4. Endpoints: `EP-AUTH-01`, `EP-AUTH-02`, `EP-AUTH-06` in `05`.

## 1. What it is

A small Tauri 2 window that opens the live web app at `https://<APP_DOMAIN>`.

- It has **no screens of its own**. Every screen is the web app (`09`). A change to a screen is a `web-builder` task, never a desktop task.
- It is **always the latest version**: a deploy of the web app is visible the next time the window loads. Nothing is reinstalled.
- It needs internet, like the rest of the system (NFR-6).
- It adds four things a browser tab does not give: a desktop icon and its own window, a bundled "no internet" page, Google sign-in through the system browser, and one installer for office PCs.

## 2. Files

```
apps/desktop/
├── package.json                    scripts: tauri dev, tauri build
├── loader/
│   └── index.html                  bundled page: logo, connection check, "No internet connection"
└── src-tauri/
    ├── Cargo.toml                  tauri 2, tauri-plugin-oauth, tauri-plugin-opener,
    │                               tauri-plugin-single-instance, tauri-plugin-window-state
    ├── tauri.conf.json             window, bundle and installer settings
    ├── tauri.staging.conf.json     overrides for a staging build (name, address)
    ├── capabilities/
    │   ├── local.json              what the bundled loader page may call (nothing)
    │   └── remote-app.json         what https://<APP_DOMAIN> may call (section 6)
    ├── icons/                      generated from the logo
    └── src/main.rs                 window creation, three commands, navigation guard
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
| User agent | The normal WebView2 string plus ` PulikkalDesktop/<version>` |
| Session | The `sid` cookie lives in the app's own WebView2 profile, so a signed-in user stays signed in between runs (7 days after last use) |
| Menu bar, dev tools | None in release builds |

## 4. Loader page

`loader/index.html` is the only page shipped inside the installer. It is plain HTML, CSS and a few lines of script; it uses the brand tokens (black background, the roundel, white text) and no framework.

1. Shows the roundel and "Opening Pulikkal Motor…".
2. Calls `EP-AUTH-06` (`GET https://<APP_DOMAIN>/api/health`) with `fetch(url, { mode: "no-cors" })` and a 6-second timeout. Any answer means the network works.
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

## 6. What the web page may call

`capabilities/remote-app.json` allows the origin `https://<APP_DOMAIN>` and nothing else, and grants only three commands:

| Command | Arguments | Does |
|---|---|---|
| `start_handoff` | `slug` | Section 5.2, steps 2 and 3. Returns `state` |
| `cancel_handoff` | — | Stops the listener |
| `open_external` | `url` | Opens an `https:`, `tel:` or `mailto:` address in the system's default app. Anything else is refused |

Not granted: file system, shell, dialogs, clipboard, window control, HTTP from Rust, or any other plugin command. `capabilities/local.json` grants the loader page nothing.

A capability file names its windows, the remote addresses it applies to, and its permissions. The exact keys and the permission identifiers for app-defined commands are checked against the Tauri 2 documentation at build time.

## 7. Links, printing, downloads, photos

| Topic | Behaviour |
|---|---|
| Other websites | The app window may only show the bundled loader and `https://<APP_DOMAIN>`. A navigation guard in `main.rs` refuses any other address and opens it in the system browser instead |
| Links that must leave the app | "Open in WhatsApp" (`https://wa.me/…`), the MVD LEADS link, phone numbers: the web app calls `open_external` when `window.__TAURI__` is present |
| Printing a receipt | The web page's `window.print()` opens the WebView2 print dialog, including "Save as PDF" |
| CSV export and Excel export (D-111) | The web app's normal file download; the file lands in the user's Downloads folder |
| Bill photos | The web app's file field opens the Windows file picker |

## 8. Installer

| Item | Value |
|---|---|
| Format | NSIS, one file ending `-setup.exe` |
| Install type | Per user (`currentUser`): no administrator rights needed |
| WebView2 | `downloadBootstrapper`. Windows 10 (April 2018 or later) and Windows 11 already include WebView2, so normally nothing is downloaded |
| Shortcuts | Start menu and desktop |
| Icon | Generated from a square 1024 px PNG of the logo, rendered from the owner's artwork `pulikkalmotor.pdf` (`07` section 1) when `P8-T01` builds the icons |
| Size | A few MB; no web app code is inside |
| Uninstall | Windows Settings → Apps |

Key parts of `tauri.conf.json` (keys verified against the Tauri 2 schema at build time):

```json
{
  "productName": "Pulikkal Motor",
  "version": "1.0.0",
  "identifier": "in.pulikkalmotor.erp.desktop",
  "build": { "frontendDist": "../loader" },
  "app": { "withGlobalTauri": true },
  "bundle": {
    "active": true,
    "targets": ["nsis"],
    "windows": {
      "webviewInstallMode": { "type": "downloadBootstrapper" },
      "nsis": { "installMode": "currentUser" }
    }
  }
}
```

The window is created in `main.rs` (not in the config file) so the navigation guard and the user agent can be attached to it.

## 9. Code signing

The first installer is **not signed**. On first run Windows SmartScreen shows "Windows protected your PC". The user presses **More info → Run anyway**. This happens once per PC.

To remove the warning the owner buys a code-signing certificate and the installer is signed at build time. This is optional and can be done later; it does not change how the app works.

## 10. Updates

- Screen and feature changes need **no** desktop update: the window loads the live site.
- A new installer is needed only when the shell changes: a new address for the system, a new icon or name, a Tauri security update, or a change to the three commands. Staff install it over the old one; the session is kept.
- The Tauri updater plugin is not used in the first build.

## 11. Building

| Item | Value |
|---|---|
| Machine | Windows 10 or 11, 64-bit, with the Rust toolchain (stable, MSVC), Microsoft C++ Build Tools, Node 22 and pnpm |
| Development run | `pnpm --filter desktop tauri dev` |
| Release build | `pnpm --filter desktop tauri build` |
| Staging build | `pnpm --filter desktop tauri build --config src-tauri/tauri.staging.conf.json` (name "Pulikkal Motor (Staging)", staging address, different `identifier`) |
| Output | `apps/desktop/src-tauri/target/release/bundle/nsis/` |
| Icons | `pnpm --filter desktop tauri icon <logo.png>` |

The sign-in hand-off is proven first, in a minimal build, before any other desktop work (`P1-T12`).

## 12. Done checklist

Each line is checked on a Windows PC that never had the development tools, and reported as verified or not verified.

1. The installer runs without administrator rights and the app opens from the desktop icon.
2. Google sign-in completes through the system browser and the app shows the user's home.
3. The paste-code fallback signs in when the browser is prevented from reaching `127.0.0.1`.
4. One payment is recorded for a test student.
5. Its receipt prints, and "Save as PDF" produces a file.
6. A CSV export and an Excel export (Money, Download Excel, Whole year) are saved to Downloads, and the Excel file opens in Excel.
7. "Open in WhatsApp" opens outside the app.
8. With the network cable pulled or Wi-Fi off, starting the app shows "No internet connection"; reconnecting and pressing Retry opens the app.
9. Starting the app a second time focuses the first window.
10. Closing and reopening the app keeps the user signed in, and the window returns at the same size and place.
11. A link to any other website does not load inside the app window.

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
| 8 | File downloads from a page-made file in WebView2 | Add the dialog and file-system plugins for a "Save as" command (a fourth command, needing a decision) |
| 9 | The `no-cors` connection check from the loader page | Do the check in Rust |
| 10 | SmartScreen warning on unsigned installers | Section 9 |
| 11 | If `<APP_DOMAIN>` changes, every installed app points to the old address | Keep the old address redirecting; issue a new installer |
