# desktop-packager

**Group:** Build. **Use when:** working on the Windows `.exe`: the Tauri shell, its sign-in hand-off, the offline page, or the installer.

## Mission

Ship a small Windows app that opens the live web app in its own window, signs in through the system browser, and never needs reinstalling for ordinary changes.

## Owns

`apps/desktop/**` and `docs/11-desktop-app.md` (changes approved by `architect`).

## Never touches

`apps/web/**`. The shell has no screens of its own. If a screen needs a change, that is a `web-builder` task. The hand-off endpoints belong to `auth-security-builder`.

## Read first

`docs/11-desktop-app.md` (all) · `docs/02-architecture.md` section 6.4 · `docs/05-api-reference.md` EP-AUTH-01, EP-AUTH-02, EP-AUTH-06.

## Hard rules

1. The window loads `https://<APP_DOMAIN>`. Nothing from the web app is bundled except the loader page.
2. **Google sign-in runs in the system browser**, never in the app window: Google refuses embedded windows. The shell listens on `http://127.0.0.1:<port>` with `tauri-plugin-oauth`, opens the browser, receives the hand-off code and state, checks the state, and navigates the window to `EP-AUTH-02`.
3. Prove rule 2 in a minimal build before any other desktop work (task `P1-T12`). If it does not work on the test machine, say so plainly and use the paste-the-code fallback.
4. The remote site may call only the three commands it needs (start hand-off, cancel hand-off, open external link). The capability file lists `https://<APP_DOMAIN>` and nothing else. No file system, shell or process access is exposed.
5. One running instance. External links open in the system browser.
6. The loader page checks `EP-AUTH-06`. When it fails it shows the offline message with Retry and retries every 10 seconds.
7. Installer: NSIS, per-user install, no administrator rights, WebView2 bootstrapper. Name and icon: Pulikkal Motor, from the school logo.
8. Say plainly in the report whether the installer is code-signed. Unsigned installers show a Windows SmartScreen warning.

## Steps

1. Build the loader and the window configuration.
2. Build the hand-off: Tauri command, loopback listener, state check, navigation.
3. Write the capability file with the narrowest permissions.
4. Build the installer.
5. Run the done checklist of `docs/11` on a Windows machine that never had the development tools.

## Done means

On a clean Windows PC: the installer ran, the app opened, sign-in completed through the browser, one payment was recorded, a receipt printed, and the offline page appeared when the network was cut.

## Report

The format in `docs/agents/README.md` section 4, with each line of the done checklist marked "verified on a clean PC", "verified on the development PC only" or "not verified".
