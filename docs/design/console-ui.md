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
   use the existing system mono. The eyebrow was kept in Pixelify (`label-pixel`) in phase 1 and moved to mono in phase 2 (below). The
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

## Phase 2 (2026-12-16): what changed, and why

Owner decisions are in the right-hand column of her answers; where I chose, the
reason is given. Nothing below was seen in a browser unless it says so.

### Console typefaces

Headings Chakra Petch (500/600/700), body IBM Plex Sans (400/500/600/700), mono
IBM Plex Mono (400/500/700), all Latin subset, `display: swap`
(`lib/fonts.ts`). This is the owner's "Chamfered Hardware" pairing with the body
face from her "Lab-Manual" option: Inter was rejected as too smooth, and Plex Sans
keeps long reading text engineered rather than decorative. Applied only under
`:root[data-ui="console"]` through `--font-console-heading|body|mono`; classic
keeps Space Grotesk and Inter, and every original stack stays as the fallback.
Kept on the classic body face on purpose: visualization canvases (they read
`getComputedStyle(canvas).fontFamily` and their text layout is measured in it)
and the Neutrino panel. Risks I did not test: Chakra Petch is wide, so long
Indonesian headings may wrap more; typography cannot be judged without Google
Fonts, so the choice is untested visually. Licences: all three are SIL Open Font
Licence 1.1 (as served by Google Fonts; not re-checked here). Cost: three more
families are declared for every visit, classic included, because next/font
preloads them; measure First Load before deciding to lazy-load them.

### Particle speed

A 0 to 200% setting, step 10, default 100% (`lib/hero-motion.ts`), shown only
while console is in effect, in the same three places as the style setting
(`/account`, the footer dialog, Neutrino's Settings tab). The particles exist
only in the home page hero, by decision. The label is a plain 0 to 200% with 100%
as the default; the real pace is that percentage times `PARTICLE_SPEED_BASE` (3).
Range reasoning: a track moves 18 to 78 px/s (average 48) before scaling. The mock
moves tracks a fixed distance per animation frame (average 1.2 px), so it runs at
72 px/s on a 60 Hz screen and 144 to 173 px/s on 120 to 144 Hz; this page is timed
on the clock, so 100% (average 144 px/s after the base of 3) matches the mock on a
fast screen. At 200% the fastest track is 468 px/s, a streak, by choice. 0% holds
them still for anyone who finds any motion distracting. Speed never changes
opacity, so the track contrast test still holds. Under reduced motion the canvas
is already still, so the slider is disabled and says why.

### Ripples and their frequency

The mock's ripples are back: now and then a ring spreads from a track head
(18-sided, radius 6 to 76 px over 1.1 s, fading out), drawn on the hero canvas in
`components/site/hero-tracks.tsx`. "Ripple frequency" is in ripples per minute,
0 to 60, step 2, default 24 (`lib/hero-motion.ts`). Reasoning: the mock fires one
every 5 to 9 s (about 8.6 a minute), which read as too rare, so the default is one
every 2.5 s on average; each ring lives 1.1 s, so at the ceiling of 60 a minute
there is on average about one ring on screen; 0 turns them off. The
mock drew rings at 60% opacity, which would cross text, so rings are held to the
track ceiling (`TRACK_ALPHA_MAX`, 30%), for which the 4.5:1 contrast test exists.
The setting is independent of Particle speed and sits beside it in all three
places. (An earlier measurement in headless Chromium gave 139 ring strokes over
about 9 s at the old ceiling of 24 a minute, 0 at 0, and 0 under reduced motion;
it was not repeated for the new range.)

### Page floor

The hero's floor grid now closes every page in console style
(`.ui-page-floor`, rendered once in the locale layout after `<main>`'s
content). It is in the flow after the content, never behind text, so no text
needs a contrast check against it, and it is hidden on the home page (which has
its own) with `main:has(.hero-band)`. It is hidden in print and forced colours.

### Cards

The editorial card footer is deleted entirely (this also removes the defect where
its label could be false). The little screen is shown only when there is a
glyph for the engine; with no visualization, or an engine without an icon, it
simply is not rendered. A test fails if an engine in `viz-engine.tsx` has no
glyph. Material cards on `/materials` now use the card anatomy with a header strip
(`MAT-NNN` and the subject) and no footer.

`MAT-NNN`: rank among published materials by `publishedAt`, oldest first, with
undated materials first (they predate the field), then subject, then slug
(`lib/edition.ts`). Putting undated ones first means adding a dated material does
not renumber the existing ones; adding an *undated* one does, so date new
materials. Materials gained `publishedAt`, `updatedAt`, `authors`, `coAuthors`
(all optional; `""` and `[""]` mean "not recorded"), in the schema, in Keystatic
and in the three existing files.

### Neutrino settings

The Settings tab now repeats `/account`'s ordinary settings (appearance and
interface style, particle speed, calendar, data) through the same components.
Password and account deletion are not in the panel, by decision: it shows a
notice and a button to `/account`. `lib/account-sections.ts` and its test fail if
`/account` gains a section the panel has not been told about. Deleting the
account now needs the username typed exactly. Not verified: the panel in a
browser, the Picture-in-Picture window, and that changing the theme from inside
the panel changes the main window.

### Eyebrows, credo, headers

The pixel face is gone from the eyebrows (`.label-eyebrow`, mono), the credo and
every page `<h1>`. Quiz question numbers still use it (see `visual-identity.md`).

### Picker count

The picker header shows "1 of 3" in console (decorative; the live status line
already announces the position).

## Phase 3

Search, filters, the syllabus index, the quiz page, the practice hub, `/about`
and the terminal eyebrows. Owner's decisions: **a mix** of the two proposed
designs (syllabus cards: Rack; quiz page: Bays; team members: Bays), the search
dialog restyled now, the hub restyled in the same language but not the same
look, terminal text in mono.

### Fonts (both styles)

- Inter is gone. IBM Plex Sans is the body face in classic and console
  (`--font-body`; `--font-console-body` no longer exists). Canvas text layout in
  the visualizations is measured in the body face, so re-check the engines'
  label widths when fonts load (not verified here: Google Fonts was mocked).
- The pixel face is Neutrino-only. The quiz question number and the score were
  the last two uses outside it: classic uses the heading face, console the mono
  (`.ui-qnum`, `.ui-score`). In console the number is shown as `Q-01 / 12` on the
  bay's strip, derived from the position.

### Elements

- **Search.** Trigger = recessed readout (`.ui-readout`, `.ui-kbd`). The dialog
  primitive carries `.ui-dialog` (edge, hard offset shadow), so the other two
  dialogs (display settings, viz chooser) get the same frame. The search field is
  a `FIND` cell plus input (`.ui-find`, label from `search.findLabel`, hidden in
  classic), the selected result has a pink left bar.
- **Fields.** `controlClasses` carries `.ui-field` (recessed, edge, pink edge on
  focus); native selects stay native with a drawn chevron.
- **Filters.** Archive: dropdowns, `.ui-pill` tag, `.ui-key` Clear. Syllabus
  source and updates type: one segmented bank (`.ui-bank`, `display: contents`
  in classic so layout is unchanged; `.ui-bank-cell`). `ToggleChip` gained a
  hidden lamp (`.ui-lamp-box`) and `.ui-toggle`.
- **Syllabus cards (Rack).** Left rail with the sources and "Syllabus"
  (decoration; the real sources text is `.ui-vh`, visually hidden, and the
  duplicated subject label is `.ui-dup`, dropped). Coverage meter: 20 cells from
  `lib/coverage-meter.ts` (rounds to 5%, never shows empty or full by rounding);
  the `role="img"` label is still exact.
- **Quiz (Bays).** Each question is a bay (`.ui-bay`, strip with number and a
  repeat of the difficulty; the real chip is `.ui-vh-chip`). Rail chips are 44px
  keys (`data-state`), options have a pink left bar, the numeric answer is a
  recessed field with the unit fixed on the right, the summary is a unit.
- **Practice hub.** Topic cards are a miniature bay (strip with section and
  question count, no offset shadow because they sit in a dense list).
- **/about.** Copy rewritten and shortened (EN and ID), with links to the
  archive, syllabus, materials, practice, planner, docs and updates (next-intl
  rich text tags). The description is a mono terminal window (`.ui-term`).
  Members are bays, headings carry an index, the repository and contact links are
  keys. Personal contacts that are GitHub, LinkedIn, Instagram or a `mailto:`
  link are drawn as the service's logo (`lib/contact-service.ts`, paths from
  Simple Icons, CC0); the accessible name is the label (the address, for email).
  Anything else stays text. Renee's bio was shortened (EN and ID); the other
  members are untouched.
- **Terminal eyebrows.** `components/site/eyebrow.tsx` renders every eyebrow:
  `$ cat about.md▮` in console (command from `lib/eyebrow.ts`: `unzip -l` for
  `.zip`, else `cat`). Still `aria-hidden`, file name text unchanged; the `$` is
  blue (pink is 4.23:1 on white), the cursor is pink and blinks only without
  reduced motion (`@keyframes ui-blink` lives in `globals.css` because the
  console test forbids non-gated rules in `console.css`).

### Hazards

- `.ui-vh` and `.ui-vh-chip` keep real text in the accessibility tree while
  console draws a decorative copy; do not turn them into `display: none`.
- `.ui-field` also reaches every `Input`, `Select` and `Textarea` in console
  (auth, planner). The Neutrino panel is excluded by the guard.
- The sticky quiz offsets (`top-[45px]`) are unchanged because the header height
  is: the search trigger is still 44px with a 1px header border.

## Still to do

The planner, the syllabus subject pages (cards inside a subject), account and auth
pages, tabs inside engines, docs and material reading templates, the 404/error
screens, and account-synced storage for the setting. The owner has not yet said
whether to apply the console language to those pages directly or to see a card
style proposal first; ask. The Game Boy style is documented in
[neutrino-gameboy](neutrino-gameboy.md) and deliberately not built.
