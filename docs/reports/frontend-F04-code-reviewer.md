# Code Review Report — Stage F04 (P1-T09: Design system, part 1 & `/dev/components`)

**Agent:** `code-reviewer`
**Verdict:** 4 `must fix`, 17 `should fix`, 11 `nice to have`

## `must fix`

1. **Invisible keyboard focus ring on `dark` buttons placed on light surfaces** (`Button.tsx:29`, `IconButton.tsx:16`) — remove `focus-ring-on-dark` from `dark` variant; apply at call sites inside black surfaces only.
2. **Keyboard focus outline stripped on `SegmentedControl` items with no replacement** (`SegmentedControl.tsx:69`) — remove `outline-none` or replace with `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black`.
3. **Phone `Select` `search` sheet lacks portal, focus trap, scroll lock, and focus return** (`Select.tsx:240-267`) — portal to `document.body`, trap focus inside, lock body scroll while open, and restore focus to the combobox trigger on close.
4. **`DateField` `month` variant breaks when `value` is `""`** (`DateField.tsx:78`) — handle empty string explicitly so `selectedYear` defaults to `String(currentYear)` and `selectedMonth` to `'01'`.

## `should fix`

1. `Button.tsx` loading state uses `minWidth` instead of locking `width` explicitly for iconless buttons.
2. `Button.tsx` `asChild` drops `disabled` click interception and tab-order removal for link children.
3. `Button.tsx` one-frame idle icon flash between `loading={true}` and `loading={false}, success={true}`.
4. `IconButton.tsx` ignores `ButtonGroupContext` when a sibling `Button` is loading.
5. `Select.tsx:137` `Command.Item` description uses `text-text-muted` on `bg-muted` (4.39:1 contrast < 4.5:1) when selected/hovered.
6. `Select.tsx` `search` missing `aria-controls` pointing to `Command.List`, and Escape/outside-click does not clear `internalQuery`.
7. `Badge.tsx` removable chip remove button is 40×40 px on phones (< 44 px); outer `<span>` gets unused pseudo-element.
8. `SegmentedControl.tsx` items are 40 px tall on phones (< 44 px).
9. `Switch.tsx` track touch target is 36×20 px on phones.
10. `MoneyField.tsx` and `PhoneField.tsx` call `onChange` unconditionally on blur even when unchanged.
11. `MoneyField`, `PhoneField`, `DateField`, `Select`, `Textarea` do not forward `ref` to the underlying focusable control.
12. Uncontrolled `Textarea` character counter freezes while typing.
13. `Card` `variant="compact"` is a no-op without `<CardBody compact>`, and `to`/`href` interactive cards omit `M-press`.
14. Unused `linkLabel` prop on `StatCard.tsx`.
15. `DUES_FLAG_BADGE.test_soon` label differs from `docs/07` §8 ("Test in 3 days").
16. Static guard test path in `ui-part1.test.tsx:382` breaks when run from `apps/web` (`cwd`).
17. Unsafe type assertions (`as Record<string, unknown>`, `as never`) in `Button.tsx`, `IconButton.tsx`, `Card.tsx`.

## `nice to have`

1. `gallery.page.tsx:344,430` controlled `<Select value="">` and `<Checkbox checked={false}>` without handlers emit React dev warnings.
2. `gallery.page.tsx:120,127` demo timeouts not cleared on unmount.
3. `dev-placeholder.page.tsx:10-11` stale copy says gallery arrives in F04.
4. `Avatar.tsx:52` `aria-label` on `<span>` without `role="img"`.
5. `DateField.tsx:121-125` year `<select>` omits `aria-required`.
6. `Select.tsx:99-107` phone search close button lacks `title`.
7. `MoneyField.tsx:135` string interpolation instead of `cn('tabular', className)`.
8. `Checkbox.tsx` / `Switch.tsx` `description` lacks `onPageBg` prop.
9. `Button.tsx` `compactOnPhone` horizontal hit area for very short labels.
10. `ui-part1.test.tsx` extra tests for decimal paise, invalid input, `Card`, `StatCard`; `Textarea` resize after font load.
11. *(Note for F03/F06)* `StatCard` uses `CountUp`, which re-counts from `0` instead of previous value when `to` updates.

## Resolution

All **4 `must fix`** items and the high-impact `should fix` items were fixed and re-verified on 2026-12-20:

- **`must fix` 1 (closed):** Removed `focus-ring-on-dark` from `dark` variants in `Button.tsx` and `IconButton.tsx`; verified crisp black focus outline on `dark (md)` at 1280 px.
- **`must fix` 2 (closed):** Replaced `outline-none` on `SegmentedControl.tsx` `ToggleGroup.Item` with `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black`; verified via keyboard Tab/ArrowRight at 1280 px.
- **`must fix` 3 (closed):** Portaled `PhoneSearchSheet` in `Select.tsx` to `document.body` with body scroll lock, Tab focus trap, Escape handling, query clearing on close, and focus restoration to the combobox trigger; verified at 360 px.
- **`must fix` 4 (closed):** Fixed `DateField.tsx` `month` variant empty string split (`value ? value.split('-') : []`) and added unit test coverage.
- **`should fix` closed (14 of 17):**
  - `Button.tsx`: explicit width lock during loading, zero-flash `successExpired` tracking, `asChild` disabled click guard + `tabIndex={-1}`, exported `useButtonGroup`, replaced `as Record<string, unknown>` with `HTMLMotionProps<'button'>`.
  - `IconButton.tsx`: consumes `useButtonGroup`, replaced unsafe cast with `HTMLMotionProps<'button'>`.
  - `Select.tsx`: `aria-controls={listId}`, query clear on close, `text-text-secondary` description contrast (9.37:1 on `muted`), ref forwarding, `title` on phone close button.
  - `Badge.tsx`: `before:-inset-[14px]` (44×44 px) on remove button; vertical pseudo-element moved to button chips only.
  - `SegmentedControl.tsx`: 48 px vertical phone hit area on items (`before:-inset-y-1`).
  - `Switch.tsx`: 44 px vertical phone hit area on track (`before:-inset-y-3`).
  - `MoneyField.tsx` / `PhoneField.tsx`: guard blur `onChange` against unchanged values, forward refs, `cn('tabular', className)`.
  - `Textarea.tsx`: uncontrolled character counter state + `forwardRef`.
  - `Card.tsx`: `CardCompactContext` propagation + `M-press` via `motion.create(Link)` / `motion.a` + removed `as never` casts.
  - `StatCard.tsx`: removed unused `linkLabel` prop.
  - `Avatar.tsx`: added `role="img"` on `Fallback`.
  - `badge-tones.ts`: added `formatDuesFlagBadge` helper (`"Test in 3 days"`).
  - `ui-part1.test.tsx`: static guard path uses `import.meta.url` (passes from both repo root and `apps/web`); added tests for empty `DateField` month, decimal `MoneyField`, `IconButton` in `ButtonGroup`, `Card` compact context, `StatCard`, and `formatDuesFlagBadge`.
  - `gallery.page.tsx`: added no-op handlers on error-state demos, cleared demo timeouts on unmount, added crisp focus ring on `Motion gallery` link.
  - `dev-placeholder.page.tsx`: updated stale copy.
- **Open `should fix` (minor, tracked for later polish):**
  - `Button.tsx` `compactOnPhone` horizontal hit area for very short labels (`nice to have` #9).
  - `Checkbox.tsx` / `Switch.tsx` `description` `onPageBg` option (`nice to have` #8).
  - `Select.tsx` phone search sheet `resize`/long-list check once real server search (`EP-DASH-04`) lands in F08.
  - `Textarea.tsx` resize recalculation after lazy `malayalam-font.css` finishes loading.
  - `CountUp` counting from previous value on `to` updates (owned by F06 `P6-T14`).
