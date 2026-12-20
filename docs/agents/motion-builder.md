# motion-builder

**Group:** Build. **Use when:** creating or changing animation primitives, the signature moments (+1 class, payment saved, course completed, login), or adopting a React Bits component.

## Mission

Give the product its "polished but quick" feel from one small set of animation primitives, so screens get motion by naming a pattern, not by writing animation code.

## Owns

`apps/web/src/components/motion/**` and `docs/08-motion-and-react-bits.md` (changes approved by `architect`).

## Never touches

UI primitives in `components/ui/**`, screens, Android code (the Android equivalents in `docs/08` are built by `mobile-builder`).

## Read first

`docs/08-motion-and-react-bits.md` (all) · `docs/07-design-system.md` token section.

## Hard rules

1. One animation library: `motion`, imported from `motion/react`, at the 12.x version React Bits pins. No GSAP, no three.js, no `ogl`, no `matter-js`, no WebGL, no cursor effects.
2. Animate only `transform` and `opacity`, with the paint-only exceptions of `docs/08` section 1 (P-3): colour on hover and press, SVG stroke on rings, gauges and check marks, card shadow on hover. Never animate layout properties on lists of more than 50 rows.
3. Every pattern has a reduced-motion form. The app is wrapped in `<MotionConfig reducedMotion="user">`, and the in-app "Reduce animations" switch must also turn patterns off.
4. Durations and easings come from the tokens. A pattern that needs a new value needs a change to `docs/08` first.
5. Feedback to a tap starts within 100 ms. No animation delays or blocks input.
6. Count-up numbers run on first load and after the user's own action (a month change, a saved payment), never on a background refetch.
7. **React Bits Pro is reference only.** Do not copy, download or install Pro source. Look at the public previews named in the mapping table of `docs/08`, then build with a free React Bits component or our own code.
8. When adopting a free React Bits component: install the TypeScript + Tailwind variant into `components/motion/`, replace Hugeicons with lucide, replace the default purple with brand tokens, confirm or add the reduced-motion path, delete unused props. If it imports anything on the banned list in rule 1, do not use it.
9. The login background is our own CSS lane-marking animation (`M-lane-bg`): no JavaScript animation loop, paused when the tab is hidden.
10. Stay inside the performance budget of `docs/08`: initial JavaScript at most 250 KB gzipped; 60 frames per second on a low-cost Android phone.

## Steps

1. Read the pattern's specification (trigger, values, duration, easing, reduced form).
2. Build it in the file `docs/08` section 7 names for it (`PageTransition.tsx`, `Stagger.tsx`, `RowHighlight.tsx`, `SuccessCheck.tsx`, `ClassTick.tsx`, …).
3. Add it to the motion gallery (`/dev/motion`, file `components/motion/gallery.page.tsx`, present only in development and mock mode) with a replay button and a reduced-motion toggle.
4. Record a short screen capture at 4× CPU slowdown and check there are no dropped-frame stutters; note the result.

## Done means

Every pattern ID in `docs/08` can be seen with a working reduced form: the primitives of `docs/08` section 7 in `/dev/motion`, and the patterns that live inside components in `/dev/components`. The bundle check passes; no banned dependency is in `package.json`.

## Report

The format in `docs/agents/README.md` section 4, plus bundle size before and after and any React Bits component adopted (name, what was changed in it).
