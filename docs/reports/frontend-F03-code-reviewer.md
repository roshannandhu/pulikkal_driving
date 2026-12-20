# Stage F03 — Code Review (`code-reviewer`)

**Summary:** 1 `must fix` (CLOSED 1) · 10 `should fix` (CLOSED 8; 2 minor doc notes open).

## Findings
1. **`must fix` (CLOSED) — `CountUp.tsx`** fluctuating paise while counting money. Added `roundTo?: number` (`roundTo={100}` in `gallery.page.tsx`) + `formatterRef` so intermediate frames show whole rupees and final/reduced shows exact `to`.
2. **`should fix` (CLOSED) — `LoginIntro.tsx`** `ShinyText` started at 0 ms instead of 650 ms. Gated behind a 650 ms timer (skipped on reduced motion).
3. **`should fix` (CLOSED) — `LoginIntro.tsx`** logo clear space was 16 px instead of 28 px. Added `mb-3` (16 + 12 = 28 px).
4. **`should fix` (CLOSED) — `globals.css`** removed `transition-duration: 0.01ms !important` so opacity/colour transitions remain allowed under reduced motion.
5. **`should fix` (CLOSED) — `components.json`** set `"cssVariables": true`.
6. **`should fix` (CLOSED) — `vitest.config.ts`** switched from deprecated `environmentMatchGlobs` to Vitest `projects` (`node` + `apps/web/vitest.config.ts`); removed `globals: true` from `apps/web/vitest.config.ts`.
7. **`should fix` (CLOSED) — `CountUp.tsx` & `RowHighlight.tsx`** stored `formatter` / `onComplete` in refs so parent re-renders never restart animations.
8. **`should fix` (CLOSED) — `motion.test.tsx`** expanded `T-UI-12` coverage to `SpotlightCard`, `Stagger` reduced motion, `RowHighlight` normal 1,500 ms timing, `CountUp` `roundTo={100}`, and `ShinyText` class toggle.
9. **`should fix` (open — doc note) — `tokens.css`** includes `--color-transparent` and `--color-current` alongside the 48 colour tokens (note for `docs/07` §2.4).
10. **`should fix` (open — F07 reminder) — `providers.tsx`** sets `refetchOnWindowFocus: false` globally; `CMP-AlertsDrawer` must opt in with `refetchOnWindowFocus: true` in F12.

## Checked and sound
- Zero banned libraries (`gsap`, `three`, `ogl`, `matter-js`, `framer-motion`, Hugeicons).
- All 48 colours, 3 fonts, 4 radii, 4 shadows, 5 durations, 2 easings, 11 layers, 3 shell sizes match `docs/07` §2 and `docs/08` §2.
- `LaneBackground` matches `docs/08` §4.6 byte-for-value.
- Malayalam font excluded from `main.tsx`, `globals.css`, and main production `index-*.css`.
- `motion` JS first load is 130.72 kB gzipped (well under 250 kB budget).
