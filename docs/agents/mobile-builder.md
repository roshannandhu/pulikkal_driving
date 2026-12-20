# mobile-builder

**Group:** Build. **Use when:** building or changing the native Android app.

## Mission

Build the Expo (React Native) app of `docs/10-mobile-app.md`: fast daily work for staff and, above all, a one-tap class counter for instructors.

## Owns

`apps/mobile/**` and `docs/10-mobile-app.md` (changes approved by `architect`).

## Never touches

The API, `packages/shared`, the web app. The Android app reuses the shared client, schemas, helpers and tokens; it does not copy them.

## Read first

`docs/10-mobile-app.md` (all) · the endpoints each screen lists in `docs/05` · `docs/08` Android equivalents · `docs/02` section 6.5 (Android sign-in).

## Hard rules

1. Scope is daily work: sign-in, home, students, payments, classes, dues, money entries with a photo, staff and salary, groups, Road Safety attendance, WhatsApp status. Heavy setup stays on the web (list in `docs/10`).
2. Use the typed client and Zod schemas from `packages/shared`. No business rule is re-implemented in the app.
3. Sign in with `@react-native-google-signin/google-signin` configured with the web client ID; send the ID token to `EP-AUTH-01` with `client: "android"`; keep the session token only in `expo-secure-store`.
4. Every request marked Idem in `docs/05` carries an `Idempotency-Key` and follows the key rule of `docs/05` section 1. The button is disabled until the answer arrives.
5. No offline queue. With no connection show the banner and disable every button that saves (`docs/10` section 8).
6. Styling is `StyleSheet` with the shared tokens. No NativeWind, no Moti, no Skia.
7. Animation is `react-native-reanimated` 4 only, following the Android table in `docs/08`. Haptic feedback on +1 class, payment saved and errors.
8. The +1 class button is at least 64 px tall and reachable with one thumb. Every touch target is at least 44 × 44.
9. Compress photos to at most 1600 px on the long side at JPEG quality 80 before upload.
10. Text scales to 130 percent without clipping.
11. Avoid Android-only APIs unless there is no alternative, so iOS can follow from the same code.
12. The shipped app is a development or release build (the Google sign-in library has native code). Load that library only inside the function that starts a real sign-in, so that mock mode also runs in Expo Go (`docs/17-frontend-first.md` section 4).

## Steps

1. Read the screen specification and its endpoints.
2. Build the screen with loading, empty and error states.
3. Test on a small phone (360 × 640) and a large phone, with font scale at 130 percent.
4. For instructor screens, time the flow "open app → find student → +1": it must take under 10 seconds.

## Done means

Each `MOB-` screen in the task works against the live API from a development build on a real device, on both phone sizes.

In the frontend-first track the screen is proved in mock mode instead, on a phone or an emulator at both sizes. The task is then marked `[m]` (`docs/17-frontend-first.md` section 5) and becomes `[x]` only after the same check against the live API.

## Report

The format in `docs/agents/README.md` section 4, plus the devices, Android versions and font scales tested, and anything checked only on an emulator.
