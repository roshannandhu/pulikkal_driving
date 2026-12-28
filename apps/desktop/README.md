# Pulikkal Motor for Windows

Specification: `docs/11-desktop-app.md`. Owner setup steps: `docs/15-setup-deploy-operations.md`.

## Releasing

Releases are built by GitHub Actions, not on an office PC. The steps, the secrets and the
variables are written at the top of `.github/workflows/desktop-release.yml`. In short:

1. Put the same new version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`.
2. Commit, tag the commit `desktop-v<version>` and push the tag.
3. The workflow runs the Rust unit tests, builds the installer and publishes a GitHub Release with
   the `-setup.exe`, its `.sig` and `latest.json`. Installed apps update themselves at the next start.

The installer is not code-signed until the certificate secrets are added (Windows SmartScreen
then shows "Windows protected your PC" once per PC).

## Regenerating images

- Icons: `pnpm --filter @pulikkal/desktop tauri icon src-tauri/icons/icon.png -o src-tauri/icons`
  (then delete the `android`, `ios`, `Square*` and `StoreLogo` outputs; only Windows is built).
- Installer header and sidebar: `powershell -ExecutionPolicy Bypass -File scripts/make-installer-images.ps1`
- Loader logo: `loader/logo.png` is a copy of `src-tauri/icons/128x128@2x.png`.
