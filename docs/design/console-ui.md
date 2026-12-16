# Detector console interface style (phase 1)

Status: phase 1 is the global primitives and the home page. Dialogs, form
fields, the planner, the account pages and the reading templates are phase 2
(checklist at the end). The approved mock was a single HTML file; this document
records how it was adapted to the real site and where the two differ.

## What it is

A second, switchable look called **console**: the page as the front panel of a
particle detector. Blue is the phenomenon (structure, readouts, primary keys);
pink is what the reader controls or chose (hover and focus rims, the chosen pick,
state lamps, sliders). The original look stays available as **classic (smooth)**
and is the fallback for anyone who asks for forced colours or more contrast.

Console is the default. The choice is made in **Account > Appearance** and in the
footer's **Display settings** dialog (so signed-out visitors can reach it). It is
deliberately not in the navbar.

## How it is switched

- `lib/interface-style.ts` holds the two values, the parser, the default rule,
  the storage interface and the inline script text.
- The visitor's choice lives in `localStorage` key `ui-style-v1` (a swappable
  `InterfaceStyleStore`, so account sync can replace it later; that needs a
  database migration, which is the owner's decision).
- A blocking inline script in `<head>` sets `data-ui` on `<html>` before first
  paint, as next-themes does for the theme. No cookie is read, so the pages stay
  statically generated (checked in the production build output). The script is
  plain ES5 and a test runs it against `resolveInterfaceStyle` on every input.
- With no explicit choice: console, except classic when `forced-colors: active`
  or `prefers-contrast: more` matches. An explicit choice always wins.
- Theme is `.dark` on `<html>` (next-themes `attribute="class"`), not the mock's
  `data-theme`. Console tokens therefore key off `:root[data-ui="console"].dark`.

## How classic is kept exactly as it was

1. **All console CSS is in `app/console.css`** and every rule starts with
   `:root[data-ui="console"]`. Classic needs no overrides because nothing in the
   file can match it.
2. **Markup keeps every original class.** Components gain `ui-*` hook classes
   beside them (`ui-key`, `ui-card`, `ui-unit`, ...). Console-only elements
   (strips, glyphs, lamp, hero layers) carry Tailwind `hidden` plus a
   `ui-show-*` class that console CSS uses to reveal them, so in classic they are
   `display: none` and also absent from the accessibility tree.
3. **The Neutrino panel is guarded.** The companion hosts `Button`, `Slider`,
   `Input` and `ToggleChip`, and must render exactly as before in both its pixel
   and smooth styles. Every component rule ends in `:not(.nt-panel *)`
   (`.nt-panel` is the panel root in both styles).
   `__tests__/console-css.test.ts` fails if a rule is ungated or unguarded, and
   proves with real selector matching that the guard excludes both panel styles.
   (Searching the repo for `nt-pixel` also matches `font-pixel`: use `.nt-panel`.)
4. Tests assert the original classic class tokens are still present on every
   restyled primitive.

## Token map

Three layers: primitives (the brand hex values in `tailwind.config.ts`), semantic
`--ui-*` tokens (roles, defined at the top of `console.css`), component rules
(only the semantic tokens). **No new colour was added**; a test fails if
`console.css` contains a hex the project does not already define.

| Token | Role | Light | Dark | Reused from |
|---|---|---|---|---|
| `--ui-edge` | control and unit edge | `#0C698D` | `#07A7E4` | blue-800 (= `--brand`); blue-600 |
| `--ui-rim` | hover, focus, chosen | `#E73155` | `#EF9FAF` | pink-500; pink-300 |
| `--ui-primary` | primary key fill | `#5BCEFA` | `#5BCEFA` | cherenkov-blue |
| `--ui-primary-under` | primary key under-edge | `#0C698D` | `#0C698D` | blue-800 |
| `--ui-screen` | recessed well (chosen pick) | `#DCEFF8` | `#071A29` | `--ribbon-fill`; the error-screen field |
| `--ui-dither` | offset shadow | blue-800 at 22% | `#1F4A66` at 80% | `--border` |
| `--ui-grid`, `--ui-track-rgb` | grid lines, particle tracks | blue-800 | cherenkov-blue | brand |
| `--ui-radius` 5px, `--ui-edge-width` 1.5px, `--ui-depth` 3px, `--ui-shadow-offset` 5px | shape | | | |

Computed contrast (WCAG 2.x, against page / against card):

| Pair | Light | Dark |
|---|---|---|
| Control edge | 5.69 / 6.14 | 5.80 / 4.97 |
| Pink rim | 3.92 / 4.23 | 7.76 / 6.66 |
| Ink on primary key fill | 9.9 | 9.9 |
| Muted body text behind the brightest hero track head | 5.0 | 5.2 |

The mock's dark control edge `#4FA8CC` (5.91 / 5.07) has no token; blue-600 has
practically the same contrast, so it was reused. The mock's pastel pink
`#F5A9B8` as a rim is 1.73:1 in light and fails 3:1, so pink-500 is used there.
Tracks are capped at 0.30 opacity because 0.45 would put muted text at 3.6:1
(`components/site/hero-tracks.test.ts` recomputes this).

## What changed (phase 1)

- **Keys** (`Button`, `buttonVariants`, icon buttons): 5px radius, 1.5px edge, a
  hard 3px under-edge, pink rim on hover and focus, pressed-in on `:active` and
  when chosen (`aria-pressed`). Minimum 44px; the small size stays 36px.
- **Chips**: 2px radius.  **Slider**: pink range, square-ish thumb with a pink
  edge and under-edge (24px target kept).
- **Cards**: `cardClasses` is the one card recipe; the hand-written copies in 13
  files now use it (identical Tailwind tokens, so classic is unchanged). Cards get
  the control edge; `unitClasses` adds the dithered shadow where a box can show it.
  Left as they were: the dialog (phase 2), the docs index and `solution-disclosure`
  (reading area), all Neutrino/companion files, and the loading skeleton.
- **Focus**: one outline (2px, 3px offset, `--ring`) replaces the ring in console.
  Tailwind draws rings with `box-shadow`, which the keys use for their under-edge,
  so a ring would have been silently replaced.
- **Visualization frame**: nameplate strip with the real engine id (its
  discriminant), corner ticks, dithered shadow, and a state lamp in the playback
  controls ("playing" or "paused" as text, driven by `isPlaying`, outside the live
  region). No title is shown because no caller has one (the home stage already
  prints it above the frame). The canvas and everything behind it are untouched.
- **Home**: picker as a unit with pink chosen tab; stage frame edge; hero glow
  replaced by a floor grid and particle tracks (`HeroTracks`: time-based, runs only
  while on screen and the tab is visible, one still frame under reduced motion,
  does nothing in classic); "What is here" and "Recent editorials" cards with
  header strip, body and footer strip. Editorial cards show the engine glyph, an
  edition id and a footer label that depends on whether the editorial really has a
  visualization.

## Decisions to review

1. **Edition ids (`ED-004`)** are the rank by `publishedAt` among published
   editorials (ties by subject then slug) and are derived, not stored. They are
   stable only while new editorials are dated after existing ones; backdating one
   renumbers later ones (tested and documented in `lib/edition.ts`). Drafts get no
   id. The alternative is to show subject and date instead.
2. **Frame height.** The nameplate takes the frame's top padding and the bottom
   padding gives back the rest. Measured in a real browser on all five published
   editorials at 1280px: frame height identical in both styles; at 390px the
   frame delta equals the engine delta in every case, so the chrome adds 0px.
3. **Mock versus project.** The mock's Space Mono is not a project font; strips
   use the existing system mono. The eyebrow keeps Pixelify (`label-pixel`). The
   mock's "LIVE DRAFTS" footer for Materials is untrue and not used; card tags
   and footers are in `home.json` and describe what each page is.
4. **Plain cards in lists** get the control edge and radius but not the dithered
   shadow (it would clutter dense planner lists and cannot show inside scrolling
   or clipping boxes).

## Verifying

`pnpm test` covers the setting, the script, the guard, the class-preservation
checks, the lamp, the edition helper and the track contrast. Visual checks used
a headless Chromium against a local dev server (fonts mocked, since Google Fonts
is unreachable in the sandbox): classic and console, light and dark, 1280/390/320
widths, reduced motion, and a click-through of the footer dialog.

## Phase 2 checklist

Dialogs (currently classic-styled in both), form fields and selects, the
planner, quiz, account and auth pages, tabs inside engines, docs and material
reading templates, the navbar ribbons, the 404/error screens, and account-synced
storage for the setting.
