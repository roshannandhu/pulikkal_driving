---
trigger: glob
description: Rules for the Expo React Native Android app
globs: apps/mobile/**
---

# Android app rules

Owner: `mobile-builder`. Brief: `docs/agents/mobile-builder.md`. Specification: `docs/10-mobile-app.md`.

1. Use the typed client, Zod schemas, helpers and tokens from `packages/shared`. Do not copy business rules into the app.
2. Sign in with `@react-native-google-signin/google-signin` using the web client ID. Keep the session token only in `expo-secure-store`. Send `Authorization: Bearer`, `X-Client: android`, and `X-Branch` for a Super Admin.
3. Every request marked Idem in `docs/05-api-reference.md` carries an `Idempotency-Key` and follows the key rule of its section 1. Its button is disabled until the answer arrives.
4. No offline queue. With no connection, show the banner and disable every button that saves.
5. Styling is `StyleSheet` with shared tokens. No NativeWind, Moti or Skia.
6. Animation is `react-native-reanimated` 4, following the Android table in `docs/08`. Haptics on +1 class, payment saved and errors.
7. The +1 class button is at least 64 px tall. Every touch target is at least 44 × 44. Text scales to 130 percent without clipping.
8. Compress photos to at most 1600 px and JPEG quality 80 before upload.
9. Heavy setup stays on the web: templates, WhatsApp linking, limits, bulk import, report export, users, settings.
10. The shipped app is a development or release build. Load the Google sign-in library only when a real sign-in starts, so that mock mode runs in Expo Go (`docs/17-frontend-first.md` section 4).
11. In mock mode the app runs on `packages/mock-api`, installed once in `src/api.ts`. No screen knows about it.
