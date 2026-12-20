---
trigger: glob
description: Rules for the Tauri Windows shell
globs: apps/desktop/**
---

# Windows app rules

Owner: `desktop-packager`. Brief: `docs/agents/desktop-packager.md`. Specification: `docs/11-desktop-app.md`.

1. The window loads `https://<APP_DOMAIN>`. The shell has no screens of its own; only the loader page is bundled.
2. Google sign-in runs in the system browser, never inside the app window. The shell listens on `http://127.0.0.1:<port>`, checks the returned state, and navigates the window to `EP-AUTH-02`.
3. The capability file allows only `https://<APP_DOMAIN>` and only the three commands needed: start hand-off, cancel hand-off, open external link. No file system, shell or process access.
4. One running instance. External links open in the system browser.
5. The loader checks `EP-AUTH-06` and shows the offline page with Retry when it fails.
6. Installer: NSIS, per-user, no administrator rights, WebView2 bootstrapper.
7. State plainly in every report whether the installer is code-signed.
