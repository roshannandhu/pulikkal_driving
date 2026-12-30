# 07 · Design system

Tokens, layout and every interface component of the web app. The same token values are exported from `packages/shared/src/tokens.ts` for the Android app. Animation values are owned by `08`. Screens are owned by `09` (web) and `10` (Android). Web screens refer to the component IDs (`CMP-…`) defined here. The Android app has its own small component kit built from the same tokens, with the sizes `10` gives.

Items marked **(check)** rest on an outside product's naming and are confirmed when the web app is set up.

## 1. Brand

| Topic | Rule |
|---|---|
| Name | **Pulikkal Motor Driving School**, "Since 2011". The demo's "Pural Kerala Motor" is wrong and must not appear anywhere |
| Logo | The owner's roundel: a black outer ring with thin cream lines inside it; a cream centre with a large black "P" whose bowl holds a black steering wheel with two hands, and "Since 2011" under the "P"; "PULIKKAL MOTOR" on an arc along the top in black display capitals, the "L" in red; "DRIVING SCHOOL" in cream on a black banner along the bottom. Source file: `pulikkalmotor.pdf` at the repository root (one page, 375 × 375 pt, vector artwork; D-089) |
| Derived files | Made once from the source into `apps/web/public/brand/`: `logo-64.webp`, `logo-128.webp`, `logo-256.webp`, `logo-512.png`. The PDF is rendered at 3000 px, trimmed to the roundel (the artboard has about 10% empty margin around it) and scaled down; every file is transparent outside the circle. The Android app uses a copy of `logo-512.png` as `apps/mobile/assets/logo.png`. No other version is drawn |
| How it is shown | Always inside a circular mask (`border-radius: 50%`), which keeps the edge of the roundel clean; the files are transparent outside the circle, so the mask hides nothing. Clear space around it: one quarter of its diameter. Smallest size: 28 px |
| Never | Recoloured, stretched, cropped, outlined, given a shadow or glow, or covered by text. It rotates only in the login intro (`08`, M-login-intro) |
| Sizes in use | Sidebar 40 px · phone top bar 32 px · login 112 px · receipt 56 px · WhatsApp preview header 28 px · favicon 32 px |
| Three colours | Red, black, white. Green, amber and blue appear only as small status signals and always with a word beside them |
| Proportion on a screen | White and light grey about 80%, black about 15% (frame and dark cards), red at most 5% (one main action, active markers, progress) |
| Red on black | Contrast is 3.7:1, so on black surfaces red is used for bars, icons, rings and numerals of 24 px or more, never for body text. Text on black is white or `colors.textOnBlack` |

## 2. Tokens

`tokens.ts` name, CSS custom property and value are one-to-one. Components use the CSS variable (through a Tailwind utility); no component contains a raw hex value.

### 2.1 Colour

| `tokens.ts` | CSS variable | Value | Use |
|---|---|---|---|
| `colors.red` | `--color-red` | `#D91E2A` | Primary button, active nav marker, progress, links on white |
| `colors.redHover` | `--color-red-hover` | `#B81621` | Hover of red surfaces |
| `colors.redSoft` | `--color-red-soft` | `#FEF2F2` | Danger badge background, row highlight, drag-over |
| `colors.redBorder` | `--color-red-border` | `#FECACA` | Border of danger badge and danger-outline button |
| `colors.black` | `--color-black` | `#111318` | Sidebar, top bar, dark button, dark card, focus ring, checked controls |
| `colors.charcoal` | `--color-charcoal` | `#1F242D` | Hover and fields on black; track of ring and gauge on black |
| `colors.white` | `--color-white` | `#FFFFFF` | Text on red and black |
| `colors.bg` | `--color-bg` | `#F5F6F8` | Page background |
| `colors.surface` | `--color-surface` | `#FFFFFF` | Cards, dialogs, tables, fields |
| `colors.subtle` | `--color-subtle` | `#F9FAFB` | Filter bar, dialog footer, table header |
| `colors.border` | `--color-border` | `#E5E7EB` | Card and table lines, ring track on white |
| `colors.borderStrong` | `--color-border-strong` | `#D1D5DB` | Field and secondary-button border |
| `colors.text` | `--color-text` | `#111318` | Main text |
| `colors.textSecondary` | `--color-text-secondary` | `#374151` | Secondary text; any text placed directly on `colors.bg` |
| `colors.textMuted` | `--color-text-muted` | `#6B7280` | Captions and meta, only on `surface` or `subtle` (4.8:1 and 4.6:1; on `bg` it is 4.47:1, too low) |
| `colors.success` | `--color-success` | `#059669` | Completed ring, success icons and dots |
| `colors.warning` | `--color-warning` | `#D97706` | Warning icons and dots |
| `colors.info` | `--color-info` | `#1D4ED8` | Info icons, info badge text |
| `colors.whatsapp` | `--color-whatsapp` | `#16A34A` | WhatsApp icons and status dots |

Extra tokens this file adds (taken from the demo's stylesheet, plus four darker text shades needed for 4.5:1 contrast):

| `tokens.ts` | CSS variable | Value | Use |
|---|---|---|---|
| `colors.muted` | `--color-muted` | `#F3F4F6` | Neutral badge, ghost hover, skeleton, disabled field |
| `colors.textSubtle` | `--color-text-subtle` | `#9CA3AF` | Placeholders and disabled text only (2.5:1) |
| `colors.dangerText` | `--color-danger-text` | `#B91C1C` | Text of danger badges and errors |
| `colors.successSoft` / `successBorder` / `successText` | `--color-success-soft` / `-border` / `-text` | `#ECFDF5` / `#A7F3D0` / `#047857` | Success badge. `#059669` on white is 3.8:1, so text uses `successText` |
| `colors.warningSoft` / `warningBorder` / `warningText` | `--color-warning-soft` / `-border` / `-text` | `#FFFBEB` / `#FDE68A` / `#B45309` | Warning badge. `#D97706` on white is 3.2:1, so text uses `warningText` |
| `colors.infoSoft` / `infoBorder` | `--color-info-soft` / `-border` | `#EFF6FF` / `#BFDBFE` | Info badge |
| `colors.whatsappSoft` / `whatsappText` | `--color-whatsapp-soft` / `-text` | `#DCFCE7` / `#15803D` | WhatsApp badge; `whatsappText` is also the WhatsApp button background (white on `#16A34A` is 3.3:1) |
| `colors.whatsappDark` / `whatsappChat` / `whatsappBubble` | `--color-whatsapp-dark` / `-chat` / `-bubble` | `#075E54` / `#EFEAE2` / `#D9FDD3` | CMP-WaPreview only |
| `colors.whatsappMeta` | `--color-whatsapp-meta` | `#54656F` | Time and tick row in CMP-WaPreview |
| `colors.redPressed` | `--color-red-pressed` | `#A3121C` | Pressed `primary` button |
| `colors.blackHover` | `--color-black-hover` | `#262A34` | Hover of the `dark` button |
| `colors.whatsappHover` / `whatsappPressed` | `--color-whatsapp-hover` / `-pressed` | `#166534` / `#14532D` | Hover and pressed `whatsapp` button |
| `colors.rowHover` | `--color-row-hover` | `#FAFAFB` | Table row hover |
| `colors.textOnBlack` | `--color-text-on-black` | `#D1D5DB` | Secondary text on black surfaces |
| `colors.backdrop` / `backdropLight` | `--color-backdrop` / `-light` | `rgba(17,19,24,.52)` / `rgba(17,19,24,.4)` | Behind dialogs and the sidebar drawer / behind CMP-Drawer |
| `colors.focusRing` / `errorRing` | `--color-focus-ring` / `--color-error-ring` | `rgba(17,19,24,.12)` / `rgba(217,30,42,.12)` | The 3 px ring around a focused field / a field in error |
| `colors.spotlight` / `spotlightOnDark` | `--color-spotlight` / `-on-dark` | `rgba(217,30,42,.10)` / `rgba(255,255,255,.08)` | CMP-StatCard hover spotlight on a white card / on a dark card |

### 2.2 Type

Fonts are self-hosted with `@fontsource/inter` (400, 500, 600, 700), `@fontsource/barlow-condensed` (600, 700) and `@fontsource/noto-sans-malayalam` (400, 600) **(check package names)**. No font is loaded from a CDN.

| Role | Font | Size desktop / phone (px) | Weight | Line height | Notes |
|---|---|---|---|---|---|
| Page title | Barlow Condensed | 28 / 24 | 700 | 1.15 | Upper case by CSS, letter-spacing 0.02em |
| Section title | Barlow Condensed | 20 / 18 | 600 | 1.2 | Sentence case |
| Card title, dialog title | Inter | 15 (dialog 17) | 700 | 1.35 | |
| Body | Inter | 14 | 400 | 1.5 | |
| Table cell | Inter | 14 | 400 | 1.4 | Numbers tabular |
| Table header | Inter | 12 | 700 | 1.3 | Upper case, letter-spacing 0.04em, `colors.textMuted` |
| Label | Inter | 13 | 600 | 1.3 | |
| Caption, help, meta | Inter | 12 | 400 | 1.4 | |
| Badge | Inter | 12 | 600 | 1 | |
| Bottom-nav label | Inter | 11 | 500 (600 active) | 1 | Smallest text in the system |
| KPI number | Barlow Condensed | 32 / 26 | 700 | 1 | Tabular |
| Ring centre number | Barlow Condensed | 14 / 24 / 48 (sm / md / lg ring) | 700 | 1 | Tabular |
| Malayalam text | Noto Sans Malayalam | 14 | 400 (600 bold) | 1.7 | Message previews and the template editor, with `lang="ml"` |
| Field text on phones | Inter | 16 | 400 | 1.4 | Stops mobile browsers zooming on focus |

`font-variant-numeric: tabular-nums` is applied to every amount, count, code, phone number and date in tables and cards (utility class `tabular`).

### 2.3 Space, radius, shadow, layers

| Group | Tokens |
|---|---|
| `space` (4 px scale) | `space.1` 4 · `space.2` 8 · `space.3` 12 · `space.4` 16 · `space.5` 20 · `space.6` 24 · `space.8` 32 · `space.10` 40 · `space.12` 48 · `space.16` 64. Tailwind's spacing unit is 4 px, so `p-4` is 16 px. Gaps and margins between components use only this scale; padding inside a component is the exact value section 5 gives |
| `radius` | `radius.sm` 8 (buttons, fields, badges of square shape) · `radius.md` 12 (cards, drop zones) · `radius.lg` 16 (dialogs) · `radius.full` 9999 (pills, avatars) |
| `shadow` | `shadow.xs` `0 1px 2px rgba(17,19,24,.05)` (cards) · `shadow.sm` `0 1px 3px rgba(17,19,24,.06), 0 1px 2px rgba(17,19,24,.04)` (menus) · `shadow.md` `0 4px 12px rgba(17,19,24,.08)` (hovered card, toast) · `shadow.lg` `0 16px 36px rgba(17,19,24,.14)` (dialogs, drawers) |
| Layers (`--z-…`) | top bar 30 · bottom nav 35 · sidebar backdrop 35 · sidebar 40 · search results 50 · dropdown menu 60 · drawer backdrop 70 · drawer 75 · dialog 80 · confirm dialog 95 · toast 110 |
| Motion | `duration.*` and `ease.*`: `08`, section 2 |

### 2.4 `apps/web/src/styles/tokens.css`

```css
@import "tailwindcss";

@theme {
  --color-*: initial;                       /* only the token colours exist as utilities (check) */
  --color-red: #D91E2A;          --color-red-hover: #B81621;
  --color-red-soft: #FEF2F2;     --color-red-border: #FECACA;
  --color-black: #111318;        --color-charcoal: #1F242D;      --color-white: #FFFFFF;
  --color-bg: #F5F6F8;           --color-surface: #FFFFFF;       --color-subtle: #F9FAFB;
  --color-border: #E5E7EB;       --color-border-strong: #D1D5DB;
  --color-text: #111318;         --color-text-secondary: #374151; --color-text-muted: #6B7280;
  --color-success: #059669;      --color-warning: #D97706;       --color-info: #1D4ED8;
  --color-whatsapp: #16A34A;
  /* …the extra colour tokens of 2.1, same pattern… */
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --font-display: "Barlow Condensed", "Inter", sans-serif;
  --font-ml: "Noto Sans Malayalam", "Inter", sans-serif;
  --radius-sm: 8px;  --radius-md: 12px;  --radius-lg: 16px;  --radius-full: 9999px;
  --shadow-xs: 0 1px 2px rgba(17,19,24,.05);
  --shadow-sm: 0 1px 3px rgba(17,19,24,.06), 0 1px 2px rgba(17,19,24,.04);
  --shadow-md: 0 4px 12px rgba(17,19,24,.08);
  --shadow-lg: 0 16px 36px rgba(17,19,24,.14);
  /* --ease-standard, --ease-exit: values in 08, section 2 */
}

:root {
  /* --duration-*: values in 08, section 2 */
  --z-topbar: 30; --z-bottomnav: 35; --z-sidebar-backdrop: 35; --z-sidebar: 40; --z-search: 50;
  --z-dropdown: 60; --z-drawer-backdrop: 70; --z-drawer: 75; --z-dialog: 80; --z-confirm: 95; --z-toast: 110;
  --sidebar-w: 256px; --topbar-h: 64px; --bottomnav-h: 64px;
}
```

Colours, fonts, radii, shadows and easings sit in `@theme` so Tailwind generates utilities (`bg-red`, `text-text-muted`, `font-display`, `rounded-md`, `shadow-xs`). Durations, layers and shell sizes are plain custom properties used through arbitrary-value utilities such as `z-(--z-dialog)` **(check against the Tailwind 4 theme documentation)**. Breakpoints are Tailwind's defaults and are not redefined.

## 3. Breakpoints and layout shell

| Name | Width | Tailwind prefix | What changes |
|---|---|---|---|
| phone | below 768 px | (none) | Bottom navigation shown; dialogs are bottom sheets; tables are cards; forms are one column; fields and buttons 48 px tall |
| tablet | 768 to 1023 px | `md:` | Sidebar is a drawer; tables are tables; forms two columns; no bottom navigation |
| desktop | 1024 px and up | `lg:` | Fixed sidebar |
| wide | 1280 px and up | `xl:` | Stat grids go from 2 to 4 columns; page padding 32 px |

Every screen is checked at 360, 768, 1280 and 1920 px. Nothing scrolls sideways at any of them.

| Region | Desktop and wide | Tablet | Phone |
|---|---|---|---|
| CMP-Sidebar | Fixed, 256 px, `colors.black` | Drawer from the left, 280 px (at most 86% of the width), backdrop `colors.backdrop`, opened from the menu button | Same drawer, opened from "More" in the bottom navigation |
| CMP-TopBar | 64 px, `colors.black`, sticky | 64 px, with a menu button | 56 px: logo 32 px, branch short name (for a Super Admin the branch switcher in its place), search icon, alerts bell |
| Content | Left margin 256 px; padding 24 px (32 px when wide); content column at most 1440 px, centred | Padding 18 px 16 px | Padding 16 px; bottom padding = 64 px + safe-area inset + 24 px |
| CMP-BottomNav | — | — | 64 px + `env(safe-area-inset-bottom)`, `colors.surface`, top border `colors.border` |
| Grids | Stat cards 4 columns when wide, else 2; two-column sections split 7 : 5 on a 12-column grid; gap 16 px | Stat cards 2 columns; sections stack | Stat cards 2 columns, gap 12 px; everything else one column |

The black sidebar and black top bar form one L-shaped frame around a light work area. That frame is the same on every screen.

## 4. Signature elements

Four things make the interface recognisably this school's. They are used exactly where listed and nowhere else.

| Element | Component | Used in | Not used |
|---|---|---|---|
| **Ring**, from the logo's roundel | CMP-ProgressRing | Class progress of a Learning student: `sm` in student rows and cards, `md` on instructor cards and the profile's Overview, `lg` (one segment per class) on the profile's Classes tab. The Android class screen draws the same ring at the size `10` gives. Spinner form on the app loading screen; a countdown ring around the linking QR code | For money, percentages of anything else, or decoration |
| **Lane stripe**, a dashed road centre line | CMP-LaneDivider | Under the page title block; between field groups in long forms; between sidebar sections (white at 12%); on the receipt between header and amounts; between the summary row and the rows under it on the two dashboards; between batch periods on the groups page; as the spine of CMP-Timeline and the connector of CMP-Stepper | Inside tables or between table rows (those use solid 1 px lines) |
| **L-plate**, the learner's red L on white | CMP-LPlate | Beside the name of every student whose type has classes (Learning + Licence and Learning, D-090), in every list, card, header and search result. A Licence Only student gets the black licence-card badge in the same place | As a general "new" or "learning" marker for anything else |
| **Speedometer gauge** | CMP-Gauge | Branch dashboard "Collection" card (`collection_ratio`); one per branch on the Super Admin overview; the branch's WhatsApp page, "Today" against the daily limit; the Android home screen | For class progress (that is the ring) or anywhere a plain number is enough |

## 5. Components

Primitives come from shadcn/ui (Radix-based, copied into `apps/web/src/components/ui/`) and are restyled with the tokens **(check shadcn component names at install)**. "Own" means written here without a primitive. CMP-Sidebar, CMP-TopBar, CMP-BottomNav, CMP-BranchSwitcher, CMP-AlertsDrawer and CMP-CommandMenu are built by `web-builder` in `components/shell/`; every other component by `design-system-builder` in `components/ui/`.

### 5.1 CMP-Button

Built on shadcn `button`. Props: `variant`, `size`, `icon`, `iconRight`, `loading`, `success`, `fullWidth`.

| Variant | Use | Default | Hover | Pressed |
|---|---|---|---|---|
| `primary` | The one main action of a view. Each of the three cards of the student action layout (section 5.7) counts as its own view, so each has one `primary` button (D-116) | bg `colors.red`, text white | bg `colors.redHover` | bg `colors.redPressed` |
| `dark` | Strong secondary action; active option in a set | bg `colors.black`, text white | bg `colors.blackHover` | bg `colors.charcoal` |
| `secondary` | Ordinary actions | bg white, 1 px `colors.borderStrong`, text `colors.text` | border `colors.black`, bg `colors.subtle` | bg `colors.muted` |
| `ghost` | Low-weight actions, table row actions | transparent, text `colors.textSecondary` | bg `colors.muted`, text `colors.text` | bg `colors.border` |
| `danger-outline` | Cancel payment, archive, delete a student (D-120), log out a sender | bg white, 1 px `colors.redBorder`, text `colors.dangerText` | bg `colors.redSoft`, border `colors.red` | bg `colors.redBorder` |
| `whatsapp` | Open in WhatsApp, send link, send reminder | bg `colors.whatsappText` (`#15803D`), text white | bg `colors.whatsappHover` | bg `colors.whatsappPressed` |

| Size | Height | Side padding | Text | Icon | Radius | Where |
|---|---|---|---|---|---|---|
| `sm` | 32 px | 12 px | 13 px / 600 | 16 px | 8 px | Table rows, card headers, filter bar (desktop and tablet) |
| `md` | 40 px | 16 px | 14 px / 600 | 16 px | 8 px | Default on desktop and tablet |
| `lg` | 48 px | 20 px | 15 px / 600 | 18 px | 8 px | Everything on phones; the +1 and −1 class buttons everywhere |

| State | Behaviour |
|---|---|
| Default, hover, pressed | Colours above. Pressed also scales (`08`, M-press) |
| Focus-visible | 2 px outline `colors.black`, offset 2 px (white outline on black surfaces). Shown for keyboard focus only |
| Disabled | Opacity 0.5, `cursor: not-allowed`, no hover or press, `aria-disabled="true"`. A disabled button whose reason is not obvious carries a `title` saying why |
| Loading | A spinner (same size as the icon, one turn per 0.9 s) replaces the icon, or sits left of the label when there is none. The label stays. Width is locked to the width before loading. `aria-busy="true"`. Further clicks are ignored, and the other buttons of the same form or dialog footer are disabled |
| Success | The icon becomes a check for 800 ms (`08`, M-success-check), then returns. Only on: record payment, refund, +1 class, −1 class, salary payment, save expense |

Rules:

1. Icons are lucide. Gap between icon and label 8 px. An icon-only action is a CMP-IconButton with an `aria-label`.
2. One `primary` button per view. A dialog, a tab panel, a card with its own form (a settings card) and a repeated item card (a student's "+1 class", a number's "Link") each count as their own view. The sidebar's "Add student" is the one `primary` of the frame.
3. Dialog footer on desktop and tablet: buttons right-aligned, primary rightmost, dismiss button to its left. In a bottom sheet: full width, stacked, primary on top, 8 px apart.
4. A destructive action always opens CMP-ConfirmDialog. In that dialog the dismiss button reads "Go back", never "Cancel", because the action itself is often called "Cancel payment".
5. Touch target at least 44 px on phones. Where an `sm` button must appear in a phone card, its hit area is extended to 44 px with invisible padding.
6. Labels start with a verb and say what happens: "Record payment", "Send reminder". Never "OK" or "Submit". A button that only opens a page or a panel may be named by what it opens ("Receipt", "Templates", "Limits", "New class").
7. A form's submit button is never disabled because a field is wrong: pressing it shows the errors. It is disabled while submitting, and where a screen says there is nothing to send yet (no change, nothing chosen, a count of 0).

### 5.2 Fields and controls

Common to all fields: height 40 px (48 px on phones), radius 8 px, 1 px `colors.borderStrong`, bg `colors.surface`, side padding 12 px, placeholder `colors.textSubtle`. A select that shows its placeholder draws it in `colors.textMuted` instead, because the shown option is real text to a screen reader and to the automated scan (D-071). Focus: border `colors.black` plus a 3 px ring of `colors.focusRing`. Error: border `colors.red` plus a 3 px ring of `colors.errorRing`. Disabled: bg `colors.muted`, text `colors.textSubtle`. Read-only: bg `colors.subtle`.

| ID | Built on | Specification | Keyboard and phone |
|---|---|---|---|
| CMP-Input | shadcn `input` | Single-line text. Optional leading icon (16 px) or prefix text, optional trailing clear button. `maxLength` from the schema | Enter submits the form |
| CMP-Select | Native `<select>`, styled | Fixed lists where a screen asks for a select (stage, licence class, filters, a report's range). Variant `search`, on shadcn `popover` + `command`, for choosing a student or staff member from the server (`EP-DASH-04`, 2 characters minimum) | Native picker on phones. `search` variant: arrows move, Enter chooses, Esc closes; on phones it opens as a full-height sheet |
| CMP-DateField | Native `<input type="date">` | Value `YYYY-MM-DD`. `min` and `max` from the rule (for example not after today). Variant `month`: two native selects, month and year. Variant `time`: `<input type="time">`, value `HH:MM` | Native date and time pickers |
| CMP-MoneyField | CMP-Input | Prefix "₹". `inputmode="decimal"`. Shows Indian grouping on blur (`5,000`). Gives the form integer paise: it converts the typed rupees once, with `toPaise` from `packages/shared`, and nothing converts again. Optional helper under it ("Balance ₹5,000") and optional chips that fill the field ("Full balance", "Half of balance") | Numeric keypad on phones |
| CMP-PhoneField | CMP-Input | Prefix "+91". `type="tel"`, `inputmode="numeric"`. On blur cleans the value by BR-STU-03 and shows `98470 55000` | Numeric keypad |
| CMP-Textarea | shadcn `textarea` | Grows from 3 to 8 lines, then scrolls. Character counter when a maximum is set (templates: 1,000). Variant `ml` uses `--font-ml`, line height 1.7, `lang="ml"`; in the template editor it starts 8 lines tall and grows to 16 | Enter adds a line; Ctrl+Enter submits |
| CMP-Checkbox | shadcn `checkbox` | 18 px box, radius 4 px. Checked: bg `colors.black`, white tick. Label to the right, 14 px. Whole row is the hit area | Space toggles. Row height 44 px on phones |
| CMP-Switch | shadcn `switch` | Track 36 × 20 px, thumb 16 px white. On: track `colors.black`. Off: track `colors.borderStrong`. Always has a visible label; state is also said in words where it matters ("On" / "Off") | Space toggles |
| CMP-SegmentedControl | shadcn `toggle-group` | Track `colors.muted`, radius 8 px, height 36 px (48 px on phones). Selected segment: bg `colors.black`, text white, moves between options (`08`, M-tab-underline). 2 to 4 options. It may start with no option chosen where a screen says so (attendance) | Arrow keys move the selection |

Selection controls (checkbox, switch, segmented control) are black when on. Red is kept for the main action, the active place in navigation and progress, so "on" is never confused with "error".

### 5.3 Display components

| ID | Built on | Specification |
|---|---|---|
| CMP-Badge | Own | Pill, height 22 px, padding 0 9 px, 12 px / 600, optional 6 px leading dot or 12 px icon. Tones: `neutral` (bg `muted`, text `textSecondary`), `success`, `warning`, `info`, `danger` (soft bg, matching border, darker text from 2.1), `dark` (bg `black`, text white), `whatsapp`. Which value gets which tone: section 8. Variant `chip`: a badge that is also a button (it inserts a variable or switches a filter) or carries a remove "×"; 28 px tall, with a 44 px hit area on phones |
| CMP-LPlate | Own | Square, radius 4 px, bg white, 1.5 px `colors.red`, a red "L" in Barlow Condensed 700. Sizes 16, 20 and 28 px. `aria-label="Learning student"`. Variant `licence`: same sizes, bg `colors.black`, white lucide `id-card` glyph, `aria-label="Licence Only student"` |
| CMP-Card | shadcn `card` | bg `surface`, 1 px `border`, radius 12 px, `shadow.xs`. Header padding 16 px 20 px with a card title and an optional `sm` action. Body padding 20 px (`compact`: 14 px 16 px). Variant `dark`: bg `black`, white text, no border. Variant `interactive`: whole card is a link; hover lifts 2 px with `shadow.md` |
| CMP-StatCard | CMP-Card | Label (12 px / 600, `textMuted`), KPI number, icon chip 36 px with radius 10 px, optional comparison line ("12% more than last month", `successText` or `dangerText` with an arrow icon), optional link to the list it summarises. Number counts up on first load (`08`, M-count-up). Hover spotlight on desktop only The number takes its size (26 px, 32 px from 768) unless that is too wide for its column; then it shrinks, to at least 16 px, so that its last digit never runs under the icon chip. |
| CMP-ProgressRing | Own, SVG | Sizes `sm` 40 px (stroke 4), `md` 72 px (stroke 6), `lg` 160 px (stroke 10). Track `border` (on black: `charcoal`); arc `red`; at 100% the arc is `success`. Starts at 12 o'clock, clockwise, round caps. Centre: completed count (and "/ 25" beneath in `md` and `lg`). `lg` draws one segment per class with 2° gaps when the total is 40 or fewer, otherwise a continuous arc. `role="progressbar"` with `aria-valuenow`, `aria-valuemax` and a text label. Variant `spinner`: a quarter arc turning once per 0.9 s |
| CMP-ProgressBar | Own | Track 8 px (`lg`: 12 px), radius full, bg `muted`; fill `red`, or `success` at 100%. Used for fee paid against total fee, import progress, and the messages a WhatsApp number has sent this hour and today. Same ARIA as the ring |
| CMP-Gauge | Own, SVG | 240° arc open at the bottom, ticks every 10%. Sizes `sm` 120 px and `md` 180 px wide. On a `dark` card: track `charcoal`, value arc `red`, white needle with a red hub, centre value in KPI style with a 12 px label under it. Variant `usage` (WhatsApp sent today): value arc white, `warning` from 80%, `red` at 100%. `role="meter"` with value, minimum, maximum and text |
| CMP-Avatar | shadcn `avatar` | Circle with initials (first letters of the first two words), bg `black`, white 600 text. Sizes 24, 32, 52 px. A signed-in user's Google picture replaces the initials in the top bar |
| CMP-Timeline | Own | Vertical lane-stripe spine, dots 10 px: `red` (default), `warning` (reduce or correction), `success` (course completed), `borderStrong` (neutral). Each item: title 14 px / 600, meta 12 px `textMuted` (who, when), optional note. Newest first |
| CMP-LaneDivider | Own | Dashes 16 px long, 12 px apart, 2 px thick, `colors.border` (on black: white at 12%). Horizontal by default; `vertical` for spines and connectors. `role="separator"` |
| CMP-EmptyState | Own | Centred: lucide icon 40 px `textSubtle`, one sentence 14 px `textSecondary`, at most two buttons (one `primary`, one `secondary`). Padding 40 px 20 px |
| CMP-Skeleton | shadcn `skeleton` | Blocks of `muted`, radius 8 px, in the shape of what is loading (text line 12 px, stat card, five table rows, ring). Shown only when loading lasts over 400 ms (D-135) |
| CMP-WaPreview | Own | A phone-style frame, at most 360 px wide: header `whatsappDark` with the logo (28 px) and branch name in white; chat area `whatsappChat` with a 16 px dotted grid; one bubble `whatsappBubble`, radius 10 px 10 px 2 px 10 px, right-aligned, at most 92% wide, `white-space: pre-wrap`, Malayalam type; under the text a time and tick row (11 px, `colors.whatsappMeta`). With an `attachment` (D-138, the receipt of a "Payment received" message) a document block sits inside the bubble above the text, as WhatsApp draws it: a red PDF icon, the file name `Receipt-{receipt_no}.pdf` with the receipt number found in the text, else `Receipt.pdf` (13 px, one line, cut with an ellipsis) and "PDF · 1 page" (11 px, `colors.whatsappMeta`), on a slightly darker band, radius 6 px. Below the frame: the outbox status badge and the actions Copy text, Open in WhatsApp (`manual_link`), Mark as sent (BR-WA-18) |
| CMP-QrCode | Own, with the `qrcode` npm package loaded only with the linking dialog **(check)** | The sender's `qr_payload` as an SVG, 240 px, black on white with a 16 px quiet zone, nothing drawn over it. Around it a countdown ring to `link_expires_at`. States: waiting (skeleton square), showing, refreshed (`08`, M-qr-pulse), timed out (dimmed with "Timed out. Try again"), connected (green check and the linked number). Variant `code` shows the 8-character pairing code in Barlow Condensed 700, 40 px, letter-spacing 0.2em |

### 5.4 Data components

| ID | Built on | Specification |
|---|---|---|
| CMP-DataTable | shadcn `table` | Header row bg `subtle`, sticky inside its scroll area. Cells padding 12 px 16 px, rows at least 48 px, row hover `colors.rowHover`, 1 px `border` between rows. Each column declares `align`, `width` and a `card` role (section 7). Amounts right-aligned. Clicking a row opens the record; the name cell is also a real link. At most two visible row actions, the first two a screen lists, the rest in an overflow menu. They are `sm`, and `ghost` or `secondary`, or `danger-outline` or `whatsapp` for the uses section 5.1 names. Sorting only on columns the endpoint can sort. Optional selection column: ticking rows shows a bar fixed above the bottom edge of the screen, above the bottom navigation on phones ("3 selected", the bulk actions, "Clear"). Below 768 px it renders cards. Variant `scroll`, for report tables only: it keeps its columns on phones and scrolls sideways inside its own frame, with the first column fixed. That frame can be reached with the keyboard: `tabindex="0"`, `role="region"` and the table's name as its `aria-label` (D-071). A column may declare `hideBelow` (1024, 1280 or 1536 px): the table leaves it out below that width so that the row actions stay in view, and the phone card still shows it (the screens say which columns). |
| CMP-FilterBar | Own | Bar with bg `subtle`, padding 14 px 18 px: a search field (36 px tall, at least 210 px wide, waits 300 ms after typing) then the filters, then "Clear filters" when any is set. Filter values live in the URL query. On phones: the search field at full width and a "Filters (n)" button that opens a bottom sheet with the same fields and Apply / Clear |
| CMP-LoadMore | Own | Lists use cursors, so there are no page numbers. Under the list: "Showing 50" and a `secondary` "Load more" button while `next_cursor` is not null. New rows are appended; scroll position is kept |
| CMP-Tabs | shadcn `tabs` | Tab height 44 px, 14 px / 600, `textMuted`; active tab `red` text with a 2 px red underline that moves (`08`, M-tab-underline). Optional count pill. Arrow keys move, Home and End jump. On phones the row scrolls sideways inside itself with faded edges |
| CMP-Stepper | Own (behaviour modelled on React Bits Stepper, `08`) | Numbered circles 28 px joined by a lane stripe. Done: bg `black`, white check. Current: bg `red`, white number. Upcoming: 1 px `borderStrong`, `textMuted` number. Step name under each circle. On phones: one line "Step 2 of 4 · Columns" over a CMP-ProgressBar. Variant `status`: read-only, a fixed list of stages with the current one marked (licence progress) Variant `status` is a vertical list while its own card is narrower than 640 px (a row from there), so a narrow card on a wide screen keeps the list. **The licence step bar (D-116)** is this variant with the five steps of `LICENCE_BAR` (`packages/shared/src/licence-steps.ts`): Enrolled, Learner's applied, Learner's passed, Driving test, Licence. The step the student stands on comes from `licenceBarIndex(stage)`; earlier steps are done, and after Licence issued all five are done. Prop `failed`: the current step is drawn as failed, circle bg `red` with a white cross icon in place of the number, and its caption in `dangerText`; colour is never the only sign, the caption says it. One caption line (12 px, `textMuted`) sits under the current step: "Test on {date}" at Test scheduled, "Test failed" at Test failed (with `failed`), "Test passed" at Test passed. The bar is named for screen readers "Licence: step {n} of 5, {step name}" with the caption. |
| CMP-Dropzone | Own | Dashed 1.5 px `borderStrong`, radius 12 px, padding 28 px: icon 32 px, one line of text, accepted types in caption. Drag-over: bg `redSoft`, border `red`. Click, Enter or Space opens the file chooser. On phones it becomes two `lg` buttons, "Take photo" (`capture="environment"`) and "Choose file". For a file that is not a picture (the import's spreadsheet) the phone form is the one button "Choose file" |
| CMP-ExportExcel | Own, with a shadcn `popover` and the `write-excel-file` package loaded by `import()` only when "Download" is pressed (D-111, V-24). Built as `ExportExcelButton` | A `secondary` button "Download Excel" (icon `FileSpreadsheet`, 36 px tall) that opens a popover 280 px wide: a CMP-SegmentedControl "Month" / "Whole year"; under it, for Month a CMP-DateField `month`, and for Whole year a CMP-Select of calendar years (from the first year with data to this year); a `primary` "Download" button. The default is the month or the year the page is showing, else this month. Below 640 px it opens as a CMP-Dialog `sm`. While the file is made "Download" shows a spinner and is disabled; success closes the popover with a CMP-Toast "File saved."; failure leaves it open with the toast "Could not make the file.". Props: the report `kind`, the page's filters, the default period, the branch slug and name. The file layout is written once, in `09` SCR-REPORTS, "Export Excel". Roles SA ST only: no instructor or Vehicle In-charge screen carries it |

### 5.5 Overlays and feedback

| ID | Built on | Specification |
|---|---|---|
| CMP-Dialog | shadcn `dialog` | Widths `sm` 440, `md` 640, `lg` 820 px; at most 90% of the height; radius 16 px; `shadow.lg`. Header padding 18 px 22 px with title and a close CMP-IconButton; body 20 px 22 px, scrolls; footer 14 px 22 px on `subtle`. Backdrop `colors.backdrop` with 2 px blur. Focus is trapped and returns to the opener. Esc and backdrop click close it, after a "Discard changes?" confirm when the form was edited. **Below 768 px it is a bottom sheet**: full width, radius 18 px 18 px 0 0, at most 92% of the height, sticky footer with stacked `lg` buttons, bottom safe-area padding. It closes by the close button, the backdrop or the phone's Back button (a history entry is added when it opens); there is no drag gesture. One dialog is the exception and cannot be closed: "Choose your own password" of SCR-SHELL (D-121). It has this look, but no close button; Esc and the backdrop do nothing, and the phone's Back button does not close it; "Sign out" is its only way out without a new password (`09`, SCR-SHELL) |
| CMP-ConfirmDialog | shadcn `alert-dialog` | Width `sm`. Title as a question ("Cancel this payment?"), one sentence on the consequence, and where a rule needs it a reason field (CMP-Textarea, 5 to 200 characters, BR-GEN-05). Buttons: "Go back" (`secondary`) and the action named by its verb, in the variant the screen gives it (`primary` unless stated). Also shows soft-rule confirmations (BR-GEN-04): the title "Please confirm", the text for each code, then "Go back" and "Continue anyway". Layer 95. **Focus (D-139):** on open the focus moves to "Go back" and stays inside; Esc closes; on close it goes back to the control that opened it, or to the next control after it when that control is gone (an Approve whose row left the list), so Enter never acts on the page behind |
| CMP-Drawer | shadcn `sheet` | Slides from the right, 390 px wide (full width on phones), backdrop `colors.backdropLight`. Header with title and close; body scrolls |
| CMP-Toast | shadcn `sonner` | bg `black`, white text 14 px, radius 12 px, 4 px left bar in `success`, `red` or `info`, `shadow.md`, width 260 to 400 px. Desktop and tablet: bottom right, 24 px from the edges. Phone: bottom, full width less 16 px margins, above the bottom navigation. Success and info hide after 3.4 s; an error stays until dismissed. At most 3 at once. Success `aria-live="polite"`, error `assertive`. **One action (D-116):** a toast may carry one action button at its right ("Undo"): white text 14 px / 600, underlined, at least 44 px tall on phones, reachable with Tab. A toast with an action stays 10 s, and hides at once when the action is pressed. No toast has two actions. **Phone and an open drawer (D-139):** on a phone a screen leaves out a success toast that would lie over an open drawer when the drawer itself already shows the same result line (the instructor's "Send for approval": the Payment card reads "₹… sent for approval"); errors are always shown |
| CMP-AlertsDrawer | CMP-Drawer | Lists `Alert[]` from `EP-DASH-03`: a level icon (`danger` red, `warning` amber, `info` blue), the message, a count and a link to the screen that fixes it. Refetched every 60 s and when the window regains focus. The bell in the top bar shows the number of `danger` and `warning` alerts in a red dot. Empty: "Nothing needs attention" |
| CMP-CommandMenu | shadcn `command` in a dialog | Opens from the top bar's search field or with Ctrl+K (Cmd+K on a Mac). Typing 2 or more characters searches students (`EP-DASH-04`, 250 ms wait, 8 results): name, L-plate or licence badge, `code · phone`. With an empty field it lists the shortcuts `09`, section 4.3 gives. Arrows move, Enter opens, Esc closes. On phones it fills the screen with the keyboard open |

### 5.6 Shell components

| ID | Built on | Specification |
|---|---|---|
| CMP-Sidebar | Own | bg `black`. Top: logo 40 px, "PULIKKAL MOTOR" in Barlow Condensed 700 white, and the branch short name under it in `colors.textSubtle`. Under that, for a Super Admin and Branch Staff inside a branch, a full-width `primary` "Add student" button. Sections separated by a CMP-LaneDivider with a section label (11 px, upper case, `colors.textSubtle`). Item: 40 px tall, radius 8 px, icon 18 px, 14 px / 500, text `colors.textOnBlack`; hover bg `charcoal`, text white; active bg `charcoal`, text white / 600, red icon and a 3 px red bar on the left edge. Optional count at the right. Bottom: the user's name and role; pressing it opens the profile menu (`09`, section 4.3). Items shown depend on the role (`09`) |
| CMP-TopBar | Own | bg `black`, white icons. Left: menu button (768 to 1023 px); on phones the logo and the branch short name instead. Centre-left: search field, bg `charcoal`, 36 px tall, at most 420 px wide, placeholder "Search students", hint "Ctrl K"; on phones a search icon. Right: CMP-BranchSwitcher (Super Admin; on phones it takes the place of the branch short name), alerts bell, and from 768 px CMP-Avatar, which opens the profile menu |
| CMP-BottomNav | Own | Up to 5 items, each at least 64 px wide and 64 px tall: icon 20 px over an 11 px label, `textMuted`; active item `red` with a 3 px red bar on its top edge that moves between items. The last item is "More" and opens the sidebar drawer. Hidden while the on-screen keyboard is open |
| CMP-BranchSwitcher | shadcn `dropdown-menu` | Super Admin only. A white pill in the top bar: "Viewing: Pulikkal" with a chevron. Menu: "Owner view" then each active branch; the current one is ticked. Choosing one clears the query cache and opens `/admin` or that branch's home. The branch name is therefore always visible while working inside a branch |
| CMP-IconButton | shadcn `button` | Square 32, 40 or 48 px (48 px on phones), radius 8 px, variants `ghost` (default), `secondary`, `dark`. Always has `aria-label` and a `title` |

### 5.7 Pattern: student actions (D-116)

One layout for one student, used on four screens: SCR-STUDENT-PROFILE and the SCR-MY-STUDENTS drawer (`09`), MOB-STUDENT-PROFILE and MOB-CLASS-TAP (`10`). It is a pattern made of existing components (CMP-Card, CMP-Button, CMP-Stepper, CMP-ProgressRing, a shadcn `dropdown-menu`), not a new component ID.

```
Rahul K   PLK-00042   Balance ₹2,500

 CLASSES            PAYMENT             LICENCE
 12 of 25           Balance ₹2,500      Enrolled › Learner's applied › [Learner's passed] › Driving test › Licence
 [+1 class]         [Take payment]      [Set driving test date]
 −1 · Add extra     Send reminder

 [More]
```

| Part | Specification |
|---|---|
| Order and width | Three CMP-Card in a row from 1024 px, in the order Classes, Payment, Licence; one column below that, in the same order. On a phone each card is full width with its main button full width, 48 px tall |
| Card | Title in caption type, upper-cased by CSS ("Classes", "Payment", "Licence"); one line of fact; **one** `primary` button; under it at most two low-weight controls (`ghost`, `secondary` or `whatsapp`, never `primary`; at least 44 px tall on phones) |
| Classes card | "{done} of {total}" and the hours; `primary` "+1 class"; "−1"; "Add extra classes". When the course is complete, "Add extra classes" is the `primary` button. Not drawn for a Licence Only student |
| Payment card | "Balance ₹…", or "Fully paid"; `primary` "Take payment" (for an instructor hidden when the balance is 0, as before); "Send reminder" (`whatsapp`, `sm`; staff and Super Admin, balance above 0). An instructor without `collect_fees` sees the balance line only |
| Licence card | The licence step bar (CMP-Stepper `status`, section 5.4) and the next-step button or buttons from `nextLicenceSteps` (`04` section 1). Two buttons after a scheduled test: "Test passed" `primary`, "Test failed" `secondary`. Blocked: no button, the line "Needs the application number." and, for staff, the `secondary` button "Add application number"; for an instructor the line "Ask the office to add the application number." After Licence issued: the bar full and "Licence issued on {date}." Not drawn for a Learning student |
| More | One `secondary` button "More" under the cards. It opens a menu on the web and a bottom sheet on phones and on Android. Destructive items come last, in `dangerText`: Archive, then "Delete student" as the very last item (D-120). The button that confirms a delete is `danger-outline`, as every destructive button is; there is no solid danger variant |
| Success | Toast "{button label} saved for {name}." with "Undo" (section 5.5) where the screen allows it |
| Android | The same three cards from the kit's Card and Button. The bar is `StepBar` in `apps/mobile/src/ui/` (`10`): the same five steps, current and failed marks and caption, drawn as five dots joined by a line with the current step's name and caption written under it, so it fits 360 dp at 130% font size |

## 6. Forms

1. Label above its field, 13 px / 600. A required field has a red asterisk after the label and `aria-required="true"`.
2. Help text under the field, 12 px `textMuted`. An error replaces it: 12 px `dangerText` with a 12 px alert icon, linked by `aria-describedby`.
3. Two columns with a 16 px gap from 768 px; one column below. Address, notes and reasons span the full width.
4. Fields are checked when they lose focus and again on submit, using the shared Zod schema. On a failed submit the first wrong field is focused and scrolled into view.
5. Server errors are handled as `09`, section 2.3 says: `VALIDATION` puts each `fields` message under its field; a rule code shows its text inside the dialog, above the buttons; `CONFIRM_REQUIRED` opens CMP-ConfirmDialog.
6. Numbers are typed into text fields with the right `inputmode`; no spinner arrows.
7. Leaving an edited form asks "Discard changes?".
8. A form that creates money, class or message rows makes an `Idempotency-Key` when it opens, keeps it for the same body until a definite answer, also across closing and reopening (D-084), and follows the client rule of `05`, section 1: the same key again only while there is no definite answer. A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it. A changed body always gets a new key (D-082). A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first.

## 7. Tables as cards on phones

Below 768 px CMP-DataTable shows one card per row (radius 12 px, padding 14 px 16 px, 8 px apart). Each column has a `card` role: `title` (14 px / 600), `subtitle` (12 px `textMuted`), `meta` (12 px lines), `value` (top right, 16 px / 700 tabular), `badge`, `actions` (bottom row) or `hidden`. The table below shows how typical lists use the roles. `09` decides what each screen's card holds; this section decides how each role looks. The `scroll` variant of CMP-DataTable shows no cards.

| List (shape in `05`) | Title | Subtitle | Meta | Value / badge | Actions |
|---|---|---|---|---|---|
| Students (`StudentRow`) | `name` with CMP-LPlate or licence badge | `code` · `whatsapp` | `licence_class`; stage badge; test date when set; the learner's test date while it is set and no pass date is recorded (D-106) | A type with classes: `sm` ring. Payment status badge | Tap opens the profile; overflow: Record payment |
| Dues (`EP-PAY-06`) | `name` | `code` · test date | `test_soon` or `overdue` badge; last reminded | `balance_paise` | Remind, Record payment |
| Payments (`Payment`) | `student.name` | `receipt_no` · `paid_on` | method; refund or cancelled badge; `created_by_name` | `amount_paise` (struck through when cancelled) | Tap opens the receipt |
| Money (`Transaction`) | `category.name` | `txn_date` · method | `note`; petrol: `vehicle_no` and litres | `amount_paise` | Tap opens the entry |
| Vehicle log (`VehicleLog`) | `vehicle.label` · `vehicle.vehicle_no` | `log_date` · `driver.name` | "45,280 to 45,330 km"; fuel amount and litres; other expenses; cancelled badge | `km` with "km"; `total_paise` under it | Tap opens the entry; staff: Cancel |
| Paperwork (`Job`) | `customer_name` | `phone` · `vehicle_no` | Kind label · `received_on`; "Paid ₹x of ₹y" | `balance_paise`; status badge | Tap opens the job; Take payment |
| Salary (`EP-STF-08`) | `staff.name` | `staff.designation` | "Paid ₹x of ₹y" | `pending_paise` | Pay |
| Messages (`OutboxItem`) | `student.name` | Template name · time | First two lines of `body` | Status badge | Tap opens CMP-WaPreview |
| Group members (`GroupMember`) | `student.name` | `student.code` · `student.whatsapp` | How added, when | "Invite sent" badge | Resend invite |
| Attendance (`Attendance`) | `student.name` | `student.code` | — | Present / Absent CMP-SegmentedControl | — |
| Users (`User`) | `name` | `email` | Role · branch | Active CMP-Switch | Edit |
| History (`AuditEntry`) | `summary` | `actor_name` · `at` | — | — | Tap shows before and after |

## 8. Badge tones

| Value | Label | Tone |
|---|---|---|
| `payment_status` `no_fee` / `paid` / `partial` / `pending` | No fee / Paid / Partially paid / Pending | neutral / success / warning / danger |
| `class_status` `not_started` / `in_progress` / `almost` / `completed` | Not started / In progress / Almost completed / Completed | neutral / info / warning / success |
| `category` `learning_licence` / `learning` / `licence_only` | Learning + Licence / Learning / Licence Only (always in this order, D-090) | The two types with classes are shown by CMP-LPlate, Licence Only by its `licence` variant. Where the word is written beside it: neutral / neutral / dark |
| `stage` | Enrolled / Learner's applied / Learner's passed / Test on 27 Dec / Test failed / Test passed / Licence issued | neutral / info / info / dark / danger / success / success |
| Dues flags `test_soon` / `overdue` | Test in 3 days / Test date passed | warning / danger |
| Student flags `wa_invalid` / `wa_blocked` / archived / `past` | Not on WhatsApp / Do not message / Archived / Past | warning / neutral / neutral / neutral |
| Group state of a student or a member, from `group.state` of a student and `state` of a `GroupMember` (BR-GRP-17, D-129; derived from `wa_added_at`, `add_queued_at` and `invite_sent_at`) | To add / Adding / Link sent / In group / No group; "Set gender" for no group and no gender (there is no "Waiting for the group" chip since D-129) | warning / info / info / whatsapp / neutral; warning |
| `wrong_gender` of a student or a member (BR-GRP-17, D-129): the mark beside the group state | Wrong group | danger |
| Step taken for a student placed in a group at enrolment (`GroupStep`, BR-GRP-04; the labels of `09` SCR-STUDENTS) | Being added / Link sent / Waiting for the group / Daily limit reached / Needs adding by staff / In the group | info / info / neutral / warning / warning / whatsapp |
| Outbox `pending` / `leased` / `sent` / `sent_manual` / `failed` / `expired` / `cancelled` / `skipped` | Waiting / Sending / Sent / Sent by hand / Failed / Expired / Cancelled / Skipped | neutral / info / whatsapp / whatsapp / danger / warning / neutral / neutral |
| Sender `unlinked` / `pairing` / `connected` / `disconnected` / `logged_out`; `paused` | Not linked / Linking / Connected / Disconnected / Logged out; Paused | neutral / info / whatsapp / warning / danger; warning |
| Group `wa_status` `pending` / `creating` / `ready` / `failed` / `manual` | Not created / Creating / Ready / Failed / Link pasted | neutral / info / whatsapp / danger / neutral |
| Attendance `invited` / `present` / `absent` | Invited / Present / Absent | neutral / success / danger |
| Road Safety Class `scheduled` / `done` / `cancelled` | Scheduled / Done / Cancelled | info / success / neutral |
| Payment kind `refund`; cancelled row | Refund / Cancelled | warning / neutral, with the amount struck through and the row's other text muted |
| Paperwork job `status` `received` / `submitted` / `finished` / `delivered` / `cancelled` (D-108) | Received / Submitted at RTO / Finished / Delivered / Cancelled | neutral / info / warning / success / neutral |
| Linked money row, from `Transaction.link.kind` `vehicle_log` / `job` (D-110, D-108) | Vehicle log / Paperwork | neutral / neutral; shown in place of Edit and Cancel |
| Other labels: Opening, Salary, Instructor, Vehicle In-charge, Petrol, Diesel, Inactive, Boys, Girls, No test date | as written | neutral |

A badge always carries its word. Colour alone never states a status.

## 9. Loading, empty and error states

| Situation | What shows |
|---|---|
| Page or list loading | CMP-Skeleton in the shape of the content, after 400 ms (D-135). No full-page spinner |
| App starting or session being checked | The intro: the logo (112 px, round) alone in the middle of a `black` screen. The `spinner` ring around it is drawn only when the wait passes 3 seconds (D-135). The page `index.html` draws the same picture before the script has loaded |
| Action in progress | The button's loading state. The rest of the screen stays usable unless it would conflict |
| Empty list | CMP-EmptyState with the action that fills it ("No students yet", "Add student") |
| Empty search or filter result | CMP-EmptyState with the screen's own text (`09`), for example "No students match these filters.", and "Clear filters" |
| Request failed | In place of the content: an alert icon, the error message, "Try again". The shell stays |
| Offline | A red strip under the top bar with the text `09` SCR-ERROR gives. Buttons that save are disabled until the connection returns (NFR-6) |
| `SERVICE_LIMIT` | Full-page message from `02`, section 10 |
| Signed out by the server (`UNAUTHENTICATED`) | Return to the login page of the current area, which shows "Please sign in again." (`09`, section 2.3) |

## 10. Icons

lucide, 2 px stroke, sizes 12 px (badges), 16 px (buttons), 18 px (sidebar, `lg` buttons), 20 px (bottom navigation), 40 px (empty states). Names marked * were used by the demo with lucide 0.469; the others are **(check)** against the installed version. A navigation item that is not in this table takes the icon `09`, section 4 gives.

| Destination or meaning | Icon | Destination or meaning | Icon |
|---|---|---|---|
| Dashboard, Overview | `layout-dashboard`* | Staff and salary | `award`* |
| Students | `users`* | WhatsApp | `message-circle`* |
| Bulk import | `upload-cloud`* | Reports | `bar-chart-3`* |
| Payments | `indian-rupee`* | Settings | `settings`* |
| Dues | `clock`* | Users | `user-check`* |
| Groups | `messages-square` | Branches | `building-2` |
| Road Safety Class | `shield-check`* | Audit, history | `activity`* |
| Money (expenses) | `wallet`* | Petrol | `fuel` |
| Add | `plus`* · `user-plus`* | Reduce | `minus`* |
| Search | `search`* | Alerts | `bell`* |
| Edit | `pencil`* | Print | `printer` |
| Cancel (void), archive | `ban` | Refund | `undo-2` |
| Send | `send` | Copy | `copy` |
| Link a number | `qr-code` | Warning, error | `alert-triangle`* · `alert-circle`* |
| Done | `check-circle-2`* | Course completed | `trophy`* |

## 11. Accessibility

1. Text contrast at least 4.5:1; large text (24 px, or 19 px bold) and interface marks at least 3:1. The pairings in section 2.1 meet this; the limits noted there (`textMuted` only on `surface` and `subtle`, red on black not for text, `success` and `warning` not for text) are part of the rule.
2. Everything works by keyboard. Focus order follows reading order. A "Skip to content" link is the first focusable element. Focus is always visible (section 5.1).
3. Dialogs: `role="dialog"`, `aria-modal="true"`, named by their title; focus trapped inside and returned on close. Confirm dialogs use `role="alertdialog"`.
4. Tabs: `tablist`, `tab`, `tabpanel` roles with arrow-key movement. Tables: real `<table>` with `<th scope="col">`. Card lists: `role="list"`.
5. Icon-only controls have an `aria-label`. Decorative icons are `aria-hidden`.
6. Status is never shown by colour alone: badges carry words, the ring carries its number, the gauge carries its value.
7. Touch targets at least 44 × 44 px on phones, with at least 8 px between neighbours.
8. The layout holds at 200% browser zoom and with the system font size set to large.
9. Malayalam text blocks carry `lang="ml"`.
10. Motion respects the reduced-motion setting and the in-app switch (`08`, section 3).

## 12. Interface text

| Rule | Example |
|---|---|
| Sentence case everywhere; page titles are upper-cased by CSS, not typed in capitals | "Record payment", not "Record Payment" |
| Buttons start with a verb | "Add student", "Send reminder", "Mark as passed" |
| One name for each action, on the web and on Android (D-116) | "+1 class", "−1", "Add extra classes", "Take payment", "Send reminder", "Give discount", "Refund", "Edit details", "More". The main button of a dialog or sheet says what it does: "Save payment", "Add classes", "Save step", "Save discount", "Save refund", "Reduce"; never a bare "Confirm", "Save" or "Add" on these. A confirm dialog keeps "Go back" as the way out |
| Stage names | From `STAGE_LABELS` of `packages/shared/src/licence-steps.ts`, the one copy (D-116): Enrolled, Learner's applied, Learner's passed, Test scheduled, Test failed, Test passed, Licence issued. A badge of the test stage may read "Test on 27 Dec" (section 8) |
| Money | `₹5,000`; paise only when not zero: `₹1,523.45`. Indian grouping: `₹1,25,000` |
| Dates | `20 Dec 2026`; with time `20 Dec 2026, 4:15 pm`. Relative time ("2 hours ago") only in activity lists, with the exact time in a `title` |
| Phones | `+91 98470 55000` |
| Counts | `12 / 25 classes`, `48 h` |
| Errors say what happened and what to do | "The amount is more than the balance of ₹5,000. Enter ₹5,000 or less." |
| Words we use | "Cancel payment" (not void), "Road Safety Class" (never exam), "Learner's test", "Licence" (not license), "Branch staff", "Do not message" |
| The school's name | "Pulikkal Motor Driving School". Never "Pural Kerala" |
| Interface language | English. Malayalam appears only inside WhatsApp message text |

## 13. What changed from the demo's stylesheet

| Demo | Now | Why |
|---|---|---|
| Breakpoints 1180, 1023, 767 px | 1280, 1024, 768 px | Tailwind's defaults; one set for every agent |
| Buttons 32 / 38 / 44 px | 32 / 40 / 48 px | 4 px scale; 48 px meets the phone touch target |
| Table text 13.5 px, header 11.5 px, labels 12.5 px | 14, 12 and 13 px | Whole numbers; nothing under 11 px |
| Headings in Plus Jakarta Sans | Barlow Condensed | Echoes the logo lettering |
| Red focus ring on fields | Black focus ring | Red is reserved for errors on fields |
| WhatsApp button `#16A34A` | `#15803D` | White text reaches 5:1 |
| Avatars 30 px, red for Learning students | 32 px, all black | The L-plate marks Learning students |
| Colours, radii, shadows, layer order, dialog sizes, drawer width, toast timing, WhatsApp preview | Kept as they were | They already fit the brand |
