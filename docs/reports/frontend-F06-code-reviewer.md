# Code Review Report — Stage F06 (`P3-T08` Signature Moments & `P6-T14` Dashboard Motion)

**Agent:** `code-reviewer`
**Verdict:** 6 `must fix`, 10 `should fix`, 6 `nice to have`

## `must fix`

1. **`CourseComplete.tsx:68-73`** — 3-keyframe array `[1, 1.06, 1]` on a `spring` transition; use tween `{ type: 'tween', duration: ms.emphasis, ease: standardEase, times: [0, 0.4, 1] }`.
2. **`PaymentSaved.tsx:63-172`** — `AnimatePresence mode="wait"` shifts the entire receipt timeline late by +150 ms; overlap form exit (`0–150 ms`) and receipt entrance (`100–400 ms`) inside a `relative` container and move `0.1` into `MOTION_CONSTANTS`.
3. **`DashboardMotion.tsx:16-33`** — Render-time ref mutation and premature `settledRef = true` break async first-load & month-change animations; use state/`useEffect` with optional `hasData = true` param.
4. **`ClassTick.tsx:90,143`** — Ring snaps to green at `t = 0` on completion, hiding `CourseComplete`'s red-to-green fade; keep red until `alreadyComplete`.
5. **`ClassTick.tsx:217-225`** — Under-ring lines cross-fade takes 600 ms instead of `t 150–300 ms`; remove delay on exit.
6. **`CourseComplete.tsx:43-56`** — `firedRef.current = true` set before timeout fires; set inside timeout callback.

## `should fix`

1. `CountUp.tsx` & `CourseComplete.tsx` — move ref syncs into `useEffect`.
2. `CountUp.tsx` — avoid skipping first-load animation under StrictMode when `from` is omitted.
3. `Counter.tsx` — pass `custom={direction}` variants to `AnimatePresence` so reversing `+1 → −1` doesn't collide.
4. `ClassTick.tsx` — explicit `exit={{ pathLength: 0, opacity: 0, transition: listItemIn }}` on segments.
5. `ClassTick.tsx` — keep non-segmented circle mounted for `0 ↔ 1` animation.
6. `CourseComplete.tsx` — remove invalid `aria-label` on plain `<span>` and scale stamp for `md` (`72 px`).
7. `gallery.page.tsx` — compute `next` outside `setClassesDone` updater.
8. `gallery.page.tsx` — `PaymentSaved` `"Replay"` button should replay (or reset cleanly).
9. `motion.test.tsx` — expand coverage for in-app switch, play-once, `−1` & non-segmented ring, async `DashboardMotion`.
10. `ClassTick.tsx` — note duplicated ring geometry vs `components/ui/ProgressRing.tsx` for future consolidation.

## `nice to have`

1. `PaymentSaved.tsx` `aria-valuetext` on fee progress bar.
2. `CourseComplete.tsx` explicit `rotate: -8` in motion.
3. `gallery.page.tsx` clarify caption timing (`450 ms` tick + `450 ms` stamp = `900 ms` total).
4. `gallery.page.tsx` cleanup `RowHighlight` demo timeout on unmount.
5. `CountUp.tsx` reformat on `formatter` change.
6. `CourseComplete.tsx` document latching `active` after completion.

## Resolution

All **6 `must fix`** items and high-impact `should fix` items were fixed and re-verified on 2026-12-20 (`pnpm lint` clean, `pnpm typecheck` clean, `pnpm test` 15 files / 80 passed / 0 failed, build 140.57 kB JS gzipped):

- **`must fix` 1 (closed):** `CourseComplete.tsx` switched 3-keyframe `[1, 1.06, 1]` pulse from `spring` to tween `{ type: 'tween', duration: ms.emphasis, ease: standardEase, times: [0, 0.4, 1] }`.
- **`must fix` 2 (closed):** `PaymentSaved.tsx` replaced `mode="wait"` with `mode="popLayout"` inside a `relative` container so form exit (`0–150 ms`) and receipt entrance (`100–400 ms`) overlap anchored at `t = 0`; moved `0.1` into `MOTION_CONSTANTS.receiptEnterDelayS`.
- **`must fix` 3 (closed):** `DashboardMotion.tsx` removed render-time ref mutations and uses pure React state + `useEffect` with optional `hasData = true` and a 600 ms settle timer.
- **`must fix` 4 (closed):** `ClassTick.tsx` keeps the ring arc red during `M-class-tick` so `CourseComplete` cleanly fades green over red (green immediately only when `alreadyComplete` is `true`).
- **`must fix` 5 (closed):** `ClassTick.tsx` removed exit delay on under-ring cross-fade and overlapped exit/enter inside `t 150–300 ms`.
- **`must fix` 6 (closed):** `CourseComplete.tsx` sets `firedRef.current = true` inside the `setTimeout` callback so StrictMode / dependency re-runs cannot drop `onCompleteToast`.
- **`should fix` closed (8 of 10):** `CountUp.tsx` & `CourseComplete.tsx` ref syncs in `useEffect`; `CountUp.tsx` StrictMode-safe `lastSettledRef`; `Counter.tsx` `custom={direction}` variants; `ClassTick.tsx` explicit `exit` transition on segments + mounted non-segmented circle; `CourseComplete.tsx` removed invalid `aria-label` on `<span>`, scaled compact `md` stamp, explicit `rotate: -8`; `gallery.page.tsx` pure click handler + `"1 class left"` singularization + `"Reset form"` label + clarified caption; `PaymentSaved.tsx` `aria-valuetext`.
- **Open (notes for later):** `ClassTick.tsx` ring geometry duplication vs `components/ui/ProgressRing.tsx` (cross-folder consolidation deferred); extra unit tests for `−1` reversal & non-segmented ring can be added in F14 QA pass.
