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
   `Input` and `ToggleChip`; the console stylesheet must not restyle them. Every
   component rule ends in `:not(.nt-panel *)` (`.nt-panel` is the panel root in
   both styles). The pixel-style timer is the deliberate exception: its timer
   tab has a narrowly scoped console frame and LED readout in `globals.css`;
   smooth mode and the rest of the panel are unchanged.
   `__tests__/console-css.test.ts` checks the console guard and this pixel-only
   timer scope. (Searching the repo for `nt-pixel` also matches `font-pixel`:
   use `.nt-panel`.)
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
- The sticky quiz offsets read `--header-h` since phase 4 (the bar is 56px + 1px
  border; see Phase 4).

## Phase 4 (2026-12): navbar height, timer, planner, progress, account

Same rules as before: every selector in `app/console.css` starts with the console
gate and ends in `:not(.nt-panel *)`, no new colours, no `!important`, no blur,
no keyframes in `console.css`. New hook families each have a case in
`__tests__/console-css.test.ts` (matches outside the panel only, nothing in
classic).

### Navbar (both styles)

The bar is 56px (`h-14`, no vertical padding) plus its 1px border, so the search
button and the other 44px controls have 6px of air above and below instead of
touching the edges. Three things follow from the new height:

- `--header-h` (57px) and the ribbon pins are defined once in `globals.css`.
  Everything that sticks under the header reads `--header-h` (quiz session,
  material nav, docs nav, editorial contents, `scroll-padding-top`).
- The ribbons are pinned by their **tip**, not by the bar. `--ribbon-tip` is the
  resting tip (74px) and the row's top is derived from it (`ribbon 7rem tall,
  -mt-2`); `--menu-ribbon-tip` does the same for the mobile Menu ribbon (58px).
  Measured before and after in Chromium: rest 74, hover 82, active 86 and the
  Menu ribbon 58, all within 1px, for both styles at 960, 1280 and 1440.
- The library and planner sub-navs went from `pt-11` to `pt-8` (57 + 32 = 89,
  3px clear of the lowered 86px tip, as 45 + 44 was before).

### Timer: seven-segment LED display (console only)

`components/study/led-display.tsx` draws the countdown as seven-segment digits
inside a round bezel, with the old ring restyled as 60 discrete boxes on the same
elapsed / planned fraction. It is `hidden ui-show-block` and `aria-hidden`; the
real `role="timer"` text and the phase word stay in the accessibility tree via
`.ui-vh-led`. In forced colours and print the LED goes and `.ui-vh-led` is shown
again, so the time is never lost.

Exception to "no pixel face outside Neutrino" (owner decision): the digits are
drawn polygons, not a font, and they are the one seven-segment element outside
Neutrino. LED colours are tokens in `globals.css` (`--led-*`), holding the
**dark-theme** values in both themes because the tube is dark either way
(green 9.2:1, amber 10.6:1, pink 8.6:1 on the tube; the light-theme tokens would
fail). Focus is green and the break is amber (option B, owner). Unlit segments
use `--led-off`, not `--ui-grid`, which is nearly invisible on the tube in the
light theme.

The timer and the log-by-hand form are `ui-frame ui-unit` units with a
`FrameStrip` (hidden in classic). `ui-frame`, `ui-frame-body`, `ui-strip` are the
shared pieces; per section only the strip label, the frame and one signature
element differ.

### Planner and progress

- Sub-nav: a `.ui-bank` whose current item is `aria-current="page"`; cells tighten
  below 480px so four tabs fit at 320px.
- Plan: register line for stage, subject, days and hours; "Next up" is one unit
  with one primary Start; the queue is a `.ui-log` with text kind tags; `<details>`
  keep their element and get a summary bar; the topic bar has four fill patterns
  (solid, hatch, crosshatch, dots) next to the counted legend; onboarding steps are
  two squared numbered cells (`.ui-step`, decoration over the text label).
- Progress: week as seven bays with a lamp and a minutes column (inactive days are
  dashed, never red); planned and logged as two neutral bars on one scale; the
  chart has a grid at 30 and 60, mono axis and a pink cap on today (it scrolls in
  its own box under 560px so the axis text stays 12px); 30-cell topic meters;
  subject row as a bank; coverage cards with four distinct left-edge patterns plus
  symbol and word; sessions as a log with 44px delete targets. The rules the code
  already states are kept: no streaks, "not enough data" is its own state, status is
  never colour alone, the chart has its table twin.

### Account

- Layout: `app` width, two columns from 820px (a sticky rail, 12.5rem) and a
  horizontal strip below. `AccountRail` tracks the current section with an
  `IntersectionObserver` (`aria-current="location"`); without it there is no
  current item and every link still works. Account page only; the quiz rail is
  untouched. The rail skips Security when email is not configured, because
  `PasswordSettings` renders nothing then.
- Sections are `ui-frame` units with a numbered strip: ID plate (decorative initial,
  never a photo), Access, Theme and Interface, the calendar's two strips, Neutrino,
  Saved data and a danger unit (danger tokens, hatched shadow, the word
  "Irreversible"). Headings and strips use console mono.
- Neutrino settings (`companion-preferences.tsx`, `own-key-settings.tsx`,
  `companion-data.tsx`) use the shared `.ui-field` and `.ui-key`, plus two
  label-based controls because `.ui-bank-cell` and `.ui-toggle` assume
  `aria-pressed` buttons: `.ui-opts`/`.ui-opt` (a segmented bank over radio
  inputs, with a lamp lit for the chosen option) and `.ui-sw`/`.ui-sw-input`
  (a switch over a checkbox; its custom drawing is dropped in forced colours).
  The real inputs stay. The legend uses `.ui-legend` (mono caps). The same
  component renders inside `.nt-panel` (`variant="compact"`), where every one of
  these hooks is inert; `components/study/neutrino-settings-hooks.test.tsx`
  renders it in both places against the real stylesheet.
- Saved data: `ChatMeter` keeps its `role="meter"`; the classic bar carries
  `ui-dup` and a 20-cell `.ui-meter` (hidden, aria-hidden) is added for console,
  rounded by `coverageCells` so it never reads empty or full by rounding. The
  data card carries `ui-flat`, so it loses its own edge inside the frame.
- Planner step 2 (`self-rating-form.tsx`): `ui-rate-set` (framed section),
  `ui-rate-legend`, `ui-rate-row`, and `ui-rate-bar` (the sticky submit bar;
  console sets `--tw-backdrop-blur` empty rather than writing a blur, so the
  bar is solid). The chosen value is rimmed in pink on top of its fill, outline
  and check mark.

- Account rail: the current section is the last one whose top has passed a
  reading line (root `scroll-padding-top` plus 24px), and the last item at the
  bottom of the page. The sections carry no `scroll-mt` of their own: it stacked
  with the root scroll padding and landed each section 178px down, which kept the
  previous item current.
- Segmented banks of three stack below 480px (`data-cols="3"`); in print the
  chosen option is outlined and the switches are native checkboxes.

### Hazards

- `controlClasses`, `ToggleChip` and `Select` are shared with the Neutrino panel;
  keep `:not(.nt-panel *)` on every rule and make any new hook inert in the panel.
- `.ui-bay` already exists for the quiz page; the progress week uses `.ui-day`.
- The LED tokens are hex in `globals.css` so the "no new colour" test passes; do
  not copy them into `console.css`.

## Visualization bank (`/visualizations`)

The unit is the **engine**, not a page's visualization: one card per engine, six of them
(`BANK_ENGINES` in `lib/viz-bank.ts`). `composed-scene` and `programmable-scene` are authoring
tools and are never listed. Cards are in alphabetical order of the engine's name in the visitor's
language, and an engine no published page uses is still listed. Cards use the editorial card anatomy,
without a footer strip (owner decision):

- **Header strip:** the engine's real id (`trajectory-sandbox`) with the LED on the left, then up to two subject chips (`VIZ_BANK_CHIPS`) for the pages that use it; none when no page does. No derived `VIZ-NNN` number, so nothing can renumber.
- **Engine glyph**, then the body: the engine's name, and one sentence on what it lets you explore (`visualizations.engineDescriptions`).
- **Usage readout** (`.ui-uses`): a recessed screen at the foot of the body. Its head says "Used in N pages", or "Not used in any page yet"; up to three rows (`VIZ_BANK_PREVIEW`) name the pages, each with a decorative `ED` or `MAT` tag beside the full kind word (`.ui-vh`, which stays in the accessibility tree); more than three adds a "+N more" row. The engine's own page lists every use. The readout reserves room for the head and three rows in console, so a card with one use is as tall as a card with three; the "+N more" row makes only its own card one line taller (the grid evens out a row).
- The page's eyebrow is `visualizations.zip` (a bundle), rendered `$ unzip -l visualizations.zip`.
- Only published pages count (see `lib/viz-bank.ts`); a library reference is followed to its real engine first.
- `/visualizations/<engine>` is the engine's page. The home picker's second button ("Try this engine") links to it.

Not seen in a browser: spacing of the readout, the glyph on hover, and long Indonesian names.

### The engine's page: the playground

`/visualizations/<engine>` shows the live engine in its usual frame with a settings panel beside it
(wide screens) or below it (narrow). It adds no CSS: the panel is a `ui-frame` with a `FrameStrip`
and a `ui-flat` card, its fields are `Field` + `Input`/`Select`/`Textarea`/`Switch` (so `.ui-field`
reaches them), and its buttons are `Button` (`.ui-key`).

- The **setup** select lists Default, one setup per published page that uses the engine (named by the
  page's title and kind), and Custom. Editing any field switches to Custom; Custom keeps the student's
  values while they look at a page's setup. All six listed engines have an editor
  (`lib/viz-playground/specs.ts`); an engine without one would list only the pages' setups and say so.
- Every edit is checked (`lib/viz-playground/validate.ts`): the field's bounds, the relations the spec
  states, then the engine's own type guard. A refused edit is not applied, the last valid setup keeps
  running, and the reason shows beside the field and once in an alert. Nothing that changes while a
  number is typed is in a live region; only an action (changing setup, reset, copy, apply) is announced,
  once, in a polite status line.
- The engines read their configuration only as starting values, so a panel edit remounts the engine
  (`key`). Changes made with the engine's own controls do the reverse: the engine reports them, keeps
  running, and the panel and JSON follow. The caption is rendered by the playground, so losing it
  does not remount the engine.
- The array stepper's steps are generated from a typed array (`lib/viz-playground/algorithms/`), never
  edited by hand. A list field applies on Enter or on leaving it. Long arrays scroll inside the
  engine, which keeps the highlighted cell in view.
- The JSON box copies the setup and applies pasted text. Pasted text is parsed, size-limited
  (`MAX_CONFIG_BYTES`) and checked like a control edit; it is never rendered as markup.
- A new engine needs a spec (`lib/viz-playground/specs/<engine>.ts`) with labels in both languages;
  `lib/viz-playground/specs.test.ts` fails until the labels exist and every bound passes the guard.

Signed-in students can also save a setup under a name, update or delete it, and share it by link
(`components/site/viz-playground/saved-setups.tsx`, API under `app/api/viz-setups`, table `viz_setups`).
A link is `?setup=<token>` on the engine's page: read after load so the page stays static, fetched
without sign-in, and checked like pasted JSON. Only a saved setup with no unsaved edits can be shared,
so the link shows what the student sees. The allowance (20 setups, 64 KB in all, 8 KB each) is in
`lib/viz-setups-limits.ts` with the reasoning for the free Neon database; the account page's Data
section (`setups-data.tsx`) shows the student their usage and the limits.

Checked in headless Chromium on 2026-12-23 (before the stepper generator): no horizontal overflow at
320, 390 or 1280 px. Every engine page was loaded in console light; the celestial sphere and trajectory
pages also in classic and dark. Only a 320 px Indonesian screenshot was looked at. No real phone.

## Still to do

The planner, the syllabus subject pages (cards inside a subject), account and auth
pages, tabs inside engines, docs and material reading templates, the 404/error
screens, and account-synced storage for the setting. The owner has not yet said
whether to apply the console language to those pages directly or to see a card
style proposal first; ask. The Game Boy style is documented in
[neutrino-gameboy](neutrino-gameboy.md) (built and default for Neutrino).
