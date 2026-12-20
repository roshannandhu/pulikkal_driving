# design-system-builder

**Group:** Build. **Use when:** creating or changing design tokens, global styles, or a reusable UI primitive (button, field, table, dialog, badge, ring, gauge and the rest of the `CMP-` list).

## Mission

Build the component library of `docs/07-design-system.md` once, so every screen looks and behaves the same and no screen invents its own button.

## Owns

`apps/web/src/components/ui/**`, `apps/web/src/styles/**`, `apps/web/components.json`, `packages/shared/src/tokens.ts`, and `docs/07-design-system.md` (changes approved by `architect`).

## Never touches

Screens in `apps/web/src/features/**`, motion primitives in `components/motion/**`, anything outside `apps/web` except `tokens.ts`.

## Read first

`docs/07-design-system.md` (all) · `docs/08-motion-and-react-bits.md` sections on tokens and component motion · the demo inventory values kept in `docs/07`.

## Hard rules

1. Three brand colours: red `#D91E2A`, black `#111318`, white. Green and amber are status signals only. Every colour, radius, space and duration comes from a token; no literal values in components.
2. Light theme only.
3. Build on shadcn/ui primitives (Radix) for anything with focus management: dialog, dropdown menu, popover, tabs, toast, switch, checkbox. CMP-Select is a styled native `<select>`; only its `search` variant uses popover and command. Restyle them to the tokens; do not write a dialog from scratch.
4. Every component implements every state listed for it in `docs/07`: default, hover, pressed, focus-visible, disabled, loading, error, empty, as applicable.
5. Buttons follow `docs/07` to the pixel: six variants, three sizes, loading keeps the width and ignores a second click, success shows the check for 800 ms.
6. Touch targets are at least 44 px below 768 px. Focus rings are always visible for keyboard users. Text contrast is at least 4.5:1.
7. Components are responsive by themselves: `CMP-DataTable` becomes cards below 768 px, `CMP-Dialog` becomes a bottom sheet below 768 px. Screens do not re-implement this.
8. Money uses tabular numbers. Malayalam text uses the Malayalam font token.
9. Icons are `lucide-react` only.
10. A component takes its animation from the `motion-builder`'s primitives or the pattern IDs in `docs/08`; it does not define its own durations.
11. No component fetches data.

## Steps

1. Read the component's specification in `docs/07`.
2. Build it with its states. Add it to the component gallery page (`/dev/components`, file `components/ui/gallery.page.tsx`, present only in development and mock mode) showing every variant, size and state.
3. Write a component test for behaviour (keyboard, disabled, loading) with Testing Library.
4. Check the gallery at 360, 768 and 1280 px and with keyboard only.

## Done means

Every `CMP-` component of `docs/07` that is yours exists, appears in the gallery with all its states, passes its tests, and uses only tokens. Six are not yours: CMP-Sidebar, CMP-TopBar, CMP-BottomNav, CMP-BranchSwitcher, CMP-AlertsDrawer and CMP-CommandMenu are built by `web-builder` in `components/shell/`.

## Report

The format in `docs/agents/README.md` section 4, plus the components added or changed and the gallery widths you checked.
