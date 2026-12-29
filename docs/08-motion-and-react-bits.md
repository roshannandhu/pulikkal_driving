# 08 · Motion and React Bits

Every animation in the system, with its numbers, and how React Bits and React Bits Pro are used. Components (`CMP-…`) and colour tokens are in `07`. Screens are in `09` and `10`.

Items marked **(check)** rest on an outside product and are confirmed when that part is built.

## 1. Principles

The owner's choice is **polished but quick**: staff use this all day and instructors use ordinary phones.

| # | Principle | What it means in practice |
|---|---|---|
| P-1 | Feedback in under 100 ms | The pressed state starts on pointer-down (80 ms). A button shows its loading state on the same frame as the click |
| P-2 | Nothing blocks input | No animation delays a click, a keystroke or navigation. Old pages leave at once. Content is clickable while it fades in |
| P-3 | Movement uses `transform`, fades use `opacity` | Never animated: width, height, top, left, margin, padding, blur filters. Allowed paint-only exceptions: colour on hover and press, SVG stroke on rings, gauges and check marks, card shadow on hover |
| P-4 | One animation library | `motion`, imported from `motion/react`, pinned to `^12.23.12` (the version React Bits components declare), so copied components and our code share one copy |
| P-5 | Not used | GSAP, three.js, `ogl`, `matter-js`, any WebGL or canvas background, cursor effects, confetti, sound |
| P-6 | Short | An entrance takes at most 450 ms. Three are longer and are given in the tables below: the first count-up and the gauge sweep (350 ms, D-131), and the login intro (650 ms in all). Loops exist only for the skeleton, the spinner, the login background and the shine on the login page |
| P-7 | Once | Entrance animations play when content first appears, never again on background refetch |
| P-8 | Showy only at the door | The login and loading screens may carry a signature effect. Work screens carry feedback and state changes only |

Always-on small transitions (not separate patterns): colour changes on hover and focus take 150 ms; an `interactive` card lifts 2 px in 150 ms. Hover effects apply only under `@media (hover: hover)`, so they never stick on touch screens.

## 2. Motion tokens

This file owns these values. They are exported from `packages/shared/src/tokens.ts` and mirrored as CSS custom properties.

| `tokens.ts` | CSS variable | Value | Used for |
|---|---|---|---|
| `duration.instant` | `--duration-instant` | 80 ms | Press down, pressed colour |
| `duration.fast` | `--duration-fast` | 150 ms | Hover, exits, page fade, small cross-fades |
| `duration.base` | `--duration-base` | 200 ms | Dialogs, drawers, toasts, list items, check mark |
| `duration.slow` | `--duration-slow` | 300 ms | Bottom sheet, ring change, receipt card, class tick |
| `duration.emphasis` | `--duration-emphasis` | 450 ms | Ring first draw, course complete, login logo, value change count |
| `ease.standard` | `--ease-standard` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entrances and movement: fast start, soft landing |
| `ease.exit` | `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Exits: accelerate away |
| `ease.spring` | — | `{ type: "spring", stiffness: 420, damping: 32, mass: 1 }` | Release after a press, sliding underline, rolling number, gauge needle. Settles in about 250 ms with about 2% overshoot |

```ts
export const duration = { instant: 80, fast: 150, base: 200, slow: 300, emphasis: 450 } as const   // milliseconds
export const ease = {
  standard: [0.22, 1, 0.36, 1],
  exit: [0.4, 0, 1, 1],
  spring: { type: 'spring', stiffness: 420, damping: 32, mass: 1 },
} as const
```

`motion` takes seconds, so a transition is written `{ duration: duration.base / 1000, ease: ease.standard }`.

Fixed numbers that are not tokens:

| Number | Value |
|---|---|
| Stagger step and limit | 30 ms between items, first 8 items only |
| Count-up on first load | 350 ms |
| Success check hold | 800 ms from success |
| Skeleton delay and pulse | Shown after 400 ms (D-135; 150 ms before); 1,200 ms loop |
| Row highlight | 300 ms hold, 1,200 ms fade |
| Spinner | One turn per 0.9 s, linear |
| Login lane loop | 8 s, linear |
| Distances | Page rise 4 px · list rise 8 px · dialog rise 12 px · receipt and login card rise 16 px · scale-in from 0.97 · press to 0.98 (0.96 for icon buttons and nav items) |

## 3. Reduced motion

| Layer | Rule |
|---|---|
| System setting | The app is wrapped in `<MotionConfig reducedMotion="user">` (by `MotionProvider`, mounted in `apps/web/src/app/providers.tsx`). With the device's "reduce motion" on, `motion` skips transform and layout animations; opacity and colour still animate |
| In-app switch | "Reduce animations", a CMP-Switch in the user menu. Stored per device in `localStorage` under `pm.reduceMotion` (`"1"` = on; the key list is in `09`, section 2). When on, the provider passes `reducedMotion="always"` and sets `data-reduce-motion="true"` on `<html>` |
| CSS animations | Every keyframe animation (login lanes, skeleton pulse, QR ring, shine) is switched off under both `@media (prefers-reduced-motion: reduce)` and `html[data-reduce-motion="true"]` |
| What still runs | The button spinner, because it is the only sign that work is in progress. Values (ring, gauge, numbers) jump straight to their final state |
| Copied components | A React Bits component is not adopted until it has a reduced-motion path (section 6.2) |
| Haptics on Android | Not motion. They still fire |

Each pattern below states its own reduced-motion behaviour.

## 4. Patterns

### 4.1 General patterns

| ID | Trigger | What moves, from → to | Duration · easing | Reduced motion | Used in |
|---|---|---|---|---|---|
| M-page | Route changes inside the shell | Page container: opacity 0 → 1, y 4 px → 0. The old page is removed at once, with no exit animation | 150 ms · standard | Opacity only, 80 ms | Every route; each CMP-Tabs panel when the tab changes |
| M-list-stagger | A list, card grid or drawer list gets its data for the first time | First 8 children: opacity 0 → 1, y 8 px → 0, one after another; later children appear with the 8th. A list of more than 50 rows fades once as a whole instead | 200 ms each, 30 ms apart · standard | Appear at once | Stat card grids, dashboard lists, student cards on phones, CMP-AlertsDrawer, activity lists. Not on refetch or "Load more" |
| M-count-up | A KPI number is shown for the first time after page load, or changes through the user's own action | Counts from 0 (first time) or from the old value (after an action) to the new value, using the normal formatter; whole rupees while counting, exact value at the end | 350 ms first time, 450 ms after an action · standard | Final value at once | CMP-StatCard, CMP-Gauge centre, dues totals, receipt totals |
| M-ring-draw | CMP-ProgressRing mounts or its value changes | Arc `stroke-dashoffset` from 0 (mount) or the old fraction to completed ÷ total. CMP-ProgressBar changes the same way with `scaleX` from the left | 450 ms on mount, 300 ms on change · standard | Final state at once | Every ring except the spinner; every progress bar |
| M-gauge-sweep | CMP-Gauge mounts or its value changes | Value arc `stroke-dashoffset` and needle rotation, from the zero mark (mount) or the old value to the new one | Arc 350 ms · standard; needle · spring | Final position at once | Dashboard, Super Admin overview, WhatsApp page |
| M-press | Pointer down, or Space / Enter down, on a button, icon button, `interactive` card or bottom-nav item | Scale 1 → 0.98 (buttons, cards) or 0.96 (icon buttons, nav items); back to 1 on release | Down 80 ms · standard; release · spring | No scale; the pressed colour still applies at once | Everything pressable |
| M-dialog | CMP-Dialog or CMP-ConfirmDialog opens or closes at 768 px and up | Open: backdrop opacity 0 → 1; panel opacity 0 → 1, scale 0.97 → 1, y 12 px → 0. Close: panel opacity → 0, scale → 0.98; backdrop → 0 | Open 200 ms · standard; close 150 ms · exit | Opacity only | Dialogs on tablet and desktop |
| M-sheet | The same dialogs below 768 px | Open: sheet y 100% → 0, backdrop opacity 0 → 1. Close: y → 100% | Open 200 ms · standard; close 150 ms · exit | Opacity only | Bottom sheets on phones |
| M-drawer | CMP-Drawer, CMP-AlertsDrawer or the sidebar drawer opens or closes | Panel x 100% → 0 (right) or −100% → 0 (sidebar); backdrop opacity | Open 200 ms · standard; close 150 ms · exit | Opacity only | Drawers |
| M-toast | A toast appears or leaves | In: opacity 0 → 1, y 10 px → 0. Out: opacity → 0, y → 8 px. It can be swiped away | In 200 ms · standard; out 150 ms · exit | Opacity only | CMP-Toast |
| M-tab-underline | The active tab, segment or bottom-nav item changes | The 2 px red underline (CMP-Tabs), the black segment (CMP-SegmentedControl) or the red top bar (CMP-BottomNav) slides to the new item as one shared element (`layoutId`) | spring | Jumps to the new item | CMP-Tabs, CMP-SegmentedControl, CMP-BottomNav |
| M-skeleton | Data is still loading after 400 ms | Blocks pulse opacity 1 → 0.6 → 1. Real content cross-fades in over 150 ms | 1,200 ms loop · ease-in-out | Static blocks | CMP-Skeleton |
| M-row-highlight | A row or card was just created or changed by this user, or the screen was opened to show one record | The row is scrolled into view without animation; an overlay of `colors.redSoft` covers it, then its opacity goes 1 → 0 | Hold 300 ms, then 1,200 ms · standard | Overlay shown for 2 s, then removed with no fade | Lists and tables after a change |
| M-success-check | A money or class action succeeded (`07`, 5.1) | In the button: the spinner fades out while a check scales 0.6 → 1 and its stroke draws 0 → 1. After the hold the idle icon fades back | In 200 ms · spring; held until 800 ms after success; back 150 ms | Check appears at once, same hold | CMP-Button success state |
| M-qr-pulse | A new `qr_payload` arrives while the linking dialog is open | QR block: opacity 0.4 → 1, scale 0.98 → 1. A 2 px red ring around it: opacity 0.6 → 0, scale 1 → 1.04. The countdown ring shortens once a second. On `connected` the QR cross-fades to a 48 px green check | Block 200 ms; ring 450 ms · standard; countdown in 1 s linear steps | QR swaps at once; countdown shown as text ("Expires in 42 s") | CMP-QrCode |

### 4.2 M-class-tick (signature)

The moment an instructor taps +1. Trigger: `EP-CLS-02` with `action: "complete"` succeeds. The count never changes before the server answers.

| At | What happens | Values |
|---|---|---|
| Tap | M-press; the +1 button enters loading; the request is sent with its `Idempotency-Key` | — |
| Success (t = 0) | Button M-success-check. Android: medium impact haptic | — |
| t 0 to 300 ms | The next segment of the `lg` ring turns red: its stroke draws along its length 0 → 1 | 300 ms · standard |
| t 0 to 300 ms | The centre number rolls: the old number moves up by 60% of its height and fades out; the new one rises from 60% below and fades in | spring |
| t 150 to 300 ms | The lines under the ring ("48 h done", "13 classes left") cross-fade to the new values | 150 ms |
| t 450 ms | If the answer has `completed_course: true`, M-course-complete starts | — |

- **Reduce (−1):** the last red segment's stroke un-draws in 200 ms, the number rolls downward, Android gives a light impact haptic.
- **Ring without segments** (the `sm` and `md` rings, and an `lg` ring whose total is over 40): the arc grows one step with M-ring-draw (300 ms).
- **Failure:** the button leaves loading, nothing moves, a toast gives the error. Android: error haptic.
- **Next tap:** the button works again as soon as the answer arrives; the 800 ms check does not block it.
- **Reduced motion:** values swap at once.
- The rolling number is React Bits `Counter` (section 6.4).

### 4.3 M-payment-saved (signature)

Trigger: `EP-PAY-02` succeeds. A refund (`EP-PAY-03`) shows a toast instead (`09`).

| At | What happens | Values |
|---|---|---|
| Success (t = 0) | Submit button M-success-check. Android: success haptic | 800 ms hold |
| t 0 to 150 ms | The form fields fade out | opacity 1 → 0, 150 ms · exit |
| t 100 to 400 ms | The receipt card takes their place in the same dialog or sheet | opacity 0 → 1, y 16 px → 0, 300 ms · standard |
| t 300 to 500 ms | The receipt number stamps in | scale 1.15 → 1, opacity 0 → 1, 200 ms · standard |
| t 300 to 750 ms | "Paid" and "Balance" count from the old values to the new (M-count-up, 450 ms); the fee bar's fill grows by `scaleX` from the old ratio to the new | 450 ms · standard |
| t 450 ms | The message line fades in, with the text `09` SCR-PAYMENT-FORM gives for the `message` value | 150 ms |
| Dialog closed | The new payment row behind it gets M-row-highlight | — |

No confetti, sparks or sound. Reduced motion: the receipt replaces the form at once with final values.

### 4.4 M-course-complete (signature)

Trigger: `EP-CLS-02` answers `completed_course: true`. It plays once, on the screen where the tap happened. A student who is already complete simply shows the finished state. Times are counted from the end of M-class-tick.

| At | What happens | Values |
|---|---|---|
| 0 to 450 ms | A green ring (`colors.success`) fades in over the red one | opacity 0 → 1, 450 ms · standard |
| 0 to 450 ms | The whole ring pulses once. Android: success haptic | scale 1 → 1.06 → 1 · spring |
| 150 to 450 ms | A "COMPLETED" stamp lands across the lower third of the ring: Barlow Condensed 700, upper case, `colors.successText`, 2 px border, radius 4 px, turned −8° | scale 1.4 → 1, opacity 0 → 1, 300 ms · standard |
| 450 ms | Toast, with the text `09` SCR-MY-STUDENTS gives | CMP-Toast, success |

Reduced motion: the ring is green and the stamp is shown at once.

### 4.5 M-login-intro (signature)

Trigger: first paint of a login page (`/b/:slug/login`, `/admin/login`, `/desktop-login`), once per page load.

| At | What happens | Values |
|---|---|---|
| 0 to 450 ms | Logo roundel (112 px) | opacity 0 → 1, scale 0.9 → 1, rotate −15° → 0° · 450 ms · standard |
| 200 to 650 ms | Title "Pulikkal Motor Driving School", word by word | each word opacity 0 → 1, y 6 px → 0, 200 ms, 40 ms apart · standard |
| 350 to 650 ms | Sign-in card | opacity 0 → 1, y 16 px → 0, 300 ms · standard |
| From 650 ms | "Since 2011" carries a slow shine (React Bits `ShinyText`) | Continuous; off with reduced motion |

The Google button takes clicks and keyboard focus from the first frame: the card is in the page from the start and only its opacity and position change. The word-by-word title is modelled on React Bits `BlurText` but uses opacity and position only, with no blur filter. Reduced motion: everything is visible at once.

### 4.6 M-lane-bg (signature)

The login background: dashed lane markings drifting slowly toward the viewer on black, with a faint red glow at the horizon. Our own CSS, no library, no canvas. Rendered only on login routes and removed after sign-in. It fills the black panel of the login page (`09` SCR-LOGIN): the left panel on desktop, the top band on phones.

```css
.lane-bg   { position: absolute; inset: 0; overflow: hidden; background: var(--color-black); }   /* fills its panel */
.lane-bg::before { content: ""; position: absolute; inset: 0;
  background: radial-gradient(60% 40% at 50% 0%, rgba(217,30,42,.14), transparent 70%); }
.lane-road { position: absolute; inset: 0; transform-origin: 50% 100%;
  transform: perspective(600px) rotateX(55deg) scale(1.6); }
.lane      { position: absolute; top: -96px; bottom: 0; width: 6px; margin-left: -3px;
  background: repeating-linear-gradient(to bottom, rgba(255,255,255,.12) 0 48px, transparent 48px 96px);
  animation: lane-move 8s linear infinite; will-change: transform; }
.lane:nth-child(1) { left: 25%; }  .lane:nth-child(2) { left: 50%; }  .lane:nth-child(3) { left: 75%; }
@keyframes lane-move { from { transform: translateY(0); } to { transform: translateY(96px); } }

@media (max-width: 767px) {              /* phones: one flat centre lane */
  .lane-road { transform: none; }
  .lane:nth-child(1), .lane:nth-child(3) { display: none; }
}
.lane-bg[data-paused="true"] .lane { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) { .lane { animation: none; } }
html[data-reduce-motion="true"] .lane   { animation: none; }
```

| Property | Value |
|---|---|
| Lanes | Three at 25%, 50% and 75% of the width; one at 50% below 768 px |
| Dash | 48 px on, 48 px off, 6 px wide, white at 12% |
| Movement | 96 px (one dash period) every 8 s, by `transform` only, so the loop has no seam |
| Paused | A `visibilitychange` listener sets `data-paused="true"` on `.lane-bg` while the tab is hidden |
| Reduced motion | The dashes are drawn but do not move |

## 5. Performance budget

| Budget | Limit | How it is kept |
|---|---|---|
| Initial JavaScript (entry + login screen: `index-*.js` + `login.page-*.js`, D-076) | At most 250 KB gzipped | Every feature folder is a lazy route. Recharts (`DashboardCharts-*.js`), `qrcode`, `read-excel-file` and `write-excel-file` (D-111, V-24) load in separate async chunks outside this initial budget (`T-OPS-11` governs signed-in dashboard speed on throttled 4G). Noto Sans Malayalam loads only on screens that show Malayalam |
| Frame rate | 60 frames a second on a low-cost Android phone (about 3 GB of memory) in Chrome | P-3; at most 8 elements animating at once; `will-change` only while an element animates |
| Long lists | No layout animation on a list of more than 50 rows; no `layout` prop on table rows at all | M-list-stagger's 50-row rule |
| Count-up | First load and the user's own actions only | P-7 |
| Charts | Lazy-loaded; chart entry animation switched off below 768 px **(check: Recharts `isAnimationActive`)** | — |
| Entrance time | Content is visible within 450 ms of its data arriving | P-6 |
| Images | Logo files from `07`, section 1: the 64 px and 128 px files are under 15 KB each | — |
| Fonts | Inter 400 and 600 and Barlow Condensed 700 are preloaded as `woff2`; all use `font-display: swap` | — |

If the `motion` chunk pushes the first load over the limit, its components are switched to `LazyMotion` with the `m` component **(check)**. The `responsive-checker` agent measures the bundle and records a performance trace of the students list, the dashboard and the class screen at every phase gate (`13`).

## 6. React Bits

### 6.1 The decision

| Topic | Rule |
|---|---|
| React Bits Pro | **Look-and-behaviour reference only** (owner's decision). Builders study the public previews on `pro.reactbits.dev` and match the feel. No Pro source code, markup or styles are copied |
| What we build with | Free React Bits components copied into the repository, or our own code with `motion` |
| If a Pro licence is bought later | A decision is recorded in `16` first. Facts known today: one-time US$129, US$249 or US$349 per developer; made for Next.js, with Vite support unconfirmed; the licence allows installing into a client's private repository and forbids any public one; each developer who pulls from the Pro registry needs their own seat and a key kept in `.env.local`, never committed |
| Free React Bits licence | MIT + Commons Clause: free to use inside this app; the components themselves may not be sold, sublicensed or redistributed |
| Free React Bits baseline | React 19 and Tailwind 4, the same as this project |

### 6.2 Bringing in a free component

1. Add the registry to `apps/web/components.json`: `"registries": { "@react-bits": "https://reactbits.dev/r/{name}.json" }`.
2. Install the TypeScript + Tailwind variant: `npx shadcn@latest add @react-bits/<Name>-TS-TW` (for example `@react-bits/CountUp-TS-TW`).
3. Move the file to `apps/web/src/components/motion/` and keep its original name.
4. Replace any Hugeicons import with the lucide equivalent. Hugeicons is not added to the project.
5. Replace the default purple `#5227FF` and any other hard-coded colour with brand tokens.
6. Confirm it reacts to reduced motion; if its source has no `prefers-reduced-motion` check, add one using `useReducedMotion` from `motion/react`.
7. Confirm it imports nothing from section 6.5. A component that needs GSAP is not adopted.
8. For a component from the "Micro" category whose behaviour is known only by its name, open it on `reactbits.dev` and check what it does before adopting it.
9. Add a top-of-file comment with the source name, the date copied and the changes made.

Only the four components marked "Adopted" in 6.4 are in the build. Adding another needs a decision in `16`.

### 6.3 Screen areas

| Screen area | React Bits Pro reference | What we build | Dependency | Notes |
|---|---|---|---|---|
| App frame | App Shell, App Sidebar, Navbar | Own code: CMP-Sidebar, CMP-TopBar | `motion` (drawer) | The black L-shaped frame of `07`, section 3 |
| Phone navigation | Mobile; Morphing Dock | Own code: CMP-BottomNav with a sliding indicator | `motion` | Free `Dock` is reference only: its magnify effect is for mouse hover |
| Global search | Command Menu | shadcn `command`: CMP-CommandMenu | shadcn | M-dialog |
| Login | Authentication | Own code: M-login-intro and M-lane-bg; free `ShinyText` on the "Since 2011" line | none | The only place with a continuous effect |
| App loading | Preloader | Own code: logo with the CMP-ProgressRing spinner | none (CSS) | — |
| Dashboard figures | Cards, Dashboard | CMP-StatCard with free `CountUp` and free `SpotlightCard` | `motion` (CountUp) | Spotlight on desktop hover only: `colors.spotlight` on white cards, `colors.spotlightOnDark` on dark cards |
| Dashboard charts | Analytics; Simple Graph | Recharts line, bar and ring charts in brand colours | `recharts` | Chart colours in order: `red`, `black`, `textMuted`, `success`, `warning` |
| Collection and usage meters | Instrument Dial | Own code: CMP-Gauge | `motion` | M-gauge-sweep |
| Recent activity, alerts | Activity Log; Animated List; Notifications | Own code: list with M-list-stagger; CMP-AlertsDrawer | `motion` | Free `AnimatedList` is reference only |
| Lists and tables | Data Table, List, Filtering | CMP-DataTable, CMP-FilterBar, CMP-LoadMore | shadcn | M-row-highlight |
| Student profile | Record View | Own code: header, CMP-Tabs, CMP-ProgressRing, CMP-Timeline | `motion` | — |
| Class counter | Instrument Dial (for the feel of the ring) | CMP-ProgressRing `lg` with free `Counter` for the rolling number | none | M-class-tick, M-course-complete |
| Forms and dialogs | Forms, App Dialog, Alert Dialog, Settings Form | shadcn `dialog` and `alert-dialog` with react-hook-form | shadcn | M-dialog, M-sheet |
| Multi-step flows (bulk import) | Wizard, Onboarding | Own code: CMP-Stepper; the step body changes with M-page | `motion` | Free `Stepper` is reference only |
| Payments, receipt, dues | Billing | Own code | `motion` | M-payment-saved, M-success-check |
| Road Safety Class | Scheduling | Own code: class cards with a date block; attendance list | none | — |
| Users | Members | CMP-DataTable and dialogs | shadcn | — |
| WhatsApp status and log | Monitoring | Own code: status card, CMP-Gauge `usage`, queue counts, CMP-WaPreview | `motion` | M-qr-pulse in the linking dialog |
| Toasts | Notifications | shadcn `sonner`: CMP-Toast | shadcn | Free `SwipeToast` is reference only |
| Tabs and segmented choices | Navbar | Own code: sliding underline and segment | `motion` | M-tab-underline. Free `PillNav` is reference only |
| Empty states | Empty State | CMP-EmptyState | none | No animation |

### 6.4 Free React Bits components

Dependencies and reduced-motion notes come from the component registry and source as researched in December 2026 **(check each at install)**.

| Component | Category | Dependency | Own reduced-motion check | Status | Where, or why not |
|---|---|---|---|---|---|
| `CountUp` | Text Animations | `motion` | yes | **Adopted** | M-count-up |
| `Counter` | Components | none | yes | **Adopted** | Rolling class count in M-class-tick |
| `SpotlightCard` | Components | none | yes | **Adopted** | CMP-StatCard hover on desktop |
| `ShinyText` | Text Animations | none | yes | **Adopted** | "Since 2011" on the login page |
| `BlurText` | Text Animations | `motion` | no | Reference only | Login title is our own word reveal without blur (P-3) |
| `AnimatedList` | Components | Hugeicons | yes | Reference only | M-list-stagger is 20 lines of our own code |
| `Stepper` | Components | Hugeicons | yes | Reference only | CMP-Stepper needs lane-stripe connectors and a one-line phone form |
| `PillNav` | Components | none | yes | Reference only | CMP-SegmentedControl is a shared-layout element |
| `Dock` | Components | `react-dom` 19 | yes | Reference only | Hover magnification has no use on touch |
| `SwipeToast` | Micro | `motion`, Hugeicons | no | Reference only | `sonner` is already in the build |
| `ClickSpark` | Animations | none (2D canvas) | yes | Not used | Press feedback is M-press; sparks are outside "polished but quick" |

### 6.5 Never used

| Group | Components | Reason |
|---|---|---|
| Need GSAP | SplitText, Shuffle, ScrambledText, TextType, TextLoop, MaskedHeading, FadeContent, AnimatedContent, StaggeredMenu, BubbleMenu, ImageTrail, AccordionGallery, DepthCarousel, and the scroll-driven text effects ScrollFloat and ScrollReveal **(check)** | A second animation library (P-4) |
| Import three.js | Hyperspeed, ColorBends, BlobCursor, Lanyard, PaperCrumple, ModelViewer | Very large download; graphics load a low-cost phone cannot carry |
| Import `ogl` | EvilEye, MicroSlats, PatternWaves, CrystalizedBall, DitherVeil, ElectricLogo, RippleDistortion, FlexCarousel, MorphSlider, WarpText | WebGL (P-5) |
| Import `matter-js` | FallingText, FolderFloat | Physics engine with no use here |
| Backgrounds category | All of it, including Aurora, SoftAurora, Silk, Threads, DarkVeil, Grainient, DotGrid, LightRays, Beams, Ballpit, LiquidEther, Galaxy, Particles, Plasma | Each creates its own WebGL context. The login background is M-lane-bg |
| WebGL2 components | FluidGlass, GlassSurface, GlassIcons, Folder, GooeyNav, HoloCard, CircularGallery, DecayCard, InfiniteMenu, LiquidDrag, SpecularButton, SloshGauge, SignalOrb, FocusLens, FlyingButton | Same |
| Cursor effects | SplashCursor, GhostCursor, GlowCursor, SwarmCursor and any other effect that follows the pointer | No pointer on phones; distracting in a data screen |

## 7. Files

`apps/web/src/components/motion/` (owned by the `motion-builder` agent):

| File | Contents |
|---|---|
| `MotionProvider.tsx` | `MotionConfig`, the "Reduce animations" setting, the `useReduceMotion()` hook, the `data-reduce-motion` attribute |
| `transitions.ts` | Ready-made transition objects built from the tokens (`fadeRise`, `dialogIn`, `dialogOut`, `sheetIn`, `sheetOut`, `drawerIn`, `spring`) so no screen writes a duration by hand |
| `PageTransition.tsx`, `Stagger.tsx`, `RowHighlight.tsx`, `SuccessCheck.tsx` | M-page, M-list-stagger, M-row-highlight, M-success-check |
| `CountUp.tsx`, `Counter.tsx`, `SpotlightCard.tsx`, `ShinyText.tsx` | The four adopted React Bits components (6.4) |
| `LaneBackground.tsx`, `lane-background.css` | M-lane-bg |
| `LoginIntro.tsx` | M-login-intro |
| `ClassTick.tsx`, `PaymentSaved.tsx`, `CourseComplete.tsx` | M-class-tick, M-payment-saved, M-course-complete |
| `gallery.page.tsx` | The motion gallery at `/dev/motion`, present only in development and mock mode (`17`, section 3) |

Ring, gauge, dialog, sheet, drawer, toast, tabs and QR animations live inside their components in `components/ui/` (`07`) and take their numbers from `transitions.ts`.

## 8. Android equivalents

The Android app (`10`) uses the same token values from `packages/shared/src/tokens.ts`.

| Topic | Choice |
|---|---|
| Animation | `react-native-reanimated` 4 with `react-native-worklets` (`npx expo install react-native-reanimated react-native-worklets`); needs the New Architecture **(check with the Expo version chosen in V-3)** |
| Ring and gauge | `react-native-svg`, with `strokeDashoffset` driven by `useAnimatedProps` |
| Haptics | `expo-haptics` |
| Not used | Moti (open issues against Reanimated 4), React Native Skia (not needed for these effects) |
| Reduced motion | Reanimated's `useReducedMotion()` together with the app's own "Reduce animations" setting (`10`). With either on, every pattern becomes an instant change |
| Spring | `withSpring(value, { stiffness: 420, damping: 32, mass: 1 })` |
| Standard easing | `Easing.bezier(0.22, 1, 0.36, 1)` |

| Pattern | On Android |
|---|---|
| M-page | The platform's own screen transition from expo-router. Not customised |
| M-list-stagger | Reanimated entering animation `FadeInDown.duration(200).delay(index * 30)` on the first 8 rows |
| M-count-up | A shared value moved with `withTiming` (350 ms, or 450 ms after an action) feeding the displayed number |
| M-ring-draw | `strokeDashoffset` with `withTiming` (450 ms on mount, 300 ms on change) |
| M-gauge-sweep | Arc with `withTiming` (600 ms); needle rotation with `withSpring` |
| M-press | `Pressable` with scale 0.98 by `withTiming` (80 ms) and back by `withSpring` |
| M-dialog | Not used: phones show sheets |
| M-sheet | The app's own Sheet component: it slides up in 300 ms and down in 200 ms while the backdrop fades |
| M-drawer | Not used: there is no drawer on Android |
| M-toast | Own toast view with `FadeInUp` (200 ms) and `FadeOutDown` (150 ms) |
| M-tab-underline | Not used: tabs and segments change without a sliding marker |
| M-skeleton | Opacity loop `withRepeat(withTiming(0.6, { duration: 600 }), -1, true)` |
| M-row-highlight | Not used |
| M-success-check | SVG check drawn with `strokeDashoffset` in 200 ms, held to 800 ms |
| M-class-tick | As 4.2. `Haptics.impactAsync(ImpactFeedbackStyle.Medium)` on +1, `Light` on −1, `Haptics.notificationAsync(NotificationFeedbackType.Error)` on failure |
| M-payment-saved | The save button's check and `Haptics.notificationAsync(NotificationFeedbackType.Success)`, then `MOB-RECEIPT` opens |
| M-course-complete | As 4.4. `Haptics.notificationAsync(NotificationFeedbackType.Success)` when the ring turns green |
| M-login-intro | The logo fades in once (`duration.slow`). Nothing else moves |
| M-lane-bg | Not used: the login screen has a plain black background |
| M-qr-pulse | Not used: linking a WhatsApp number is done on the web |

## 9. How motion is checked

1. Every pattern is viewed with the system reduced-motion setting on, and again with the in-app switch on.
2. The three signature moments on work screens (4.2, 4.3, 4.4) are recorded on a low-cost Android phone and on a desktop; each must finish inside the times in its table and drop no frames.
3. The bundle size of the first load is read from the Vite build report against section 5.
4. A search of `apps/web` for `gsap`, `three`, `ogl`, `matter-js` and `framer-motion` must return nothing.
