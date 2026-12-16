# Neutrino Game Boy style (design note, NOT BUILT)

Status: **proposal only.** The owner asked on 2026-12-16 for this to be recorded
in the internal documentation and **not built yet**. Nothing in the code refers
to it: there is no `gameboy` value in `CompanionStyle`, no migration, no CSS.
Read this before anyone starts. It records the decisions taken so far, the
hazards found while reading the code, and the contrast figures, so the later
session starts from facts.

## What the owner decided

- A Game Boy-style panel for Neutrino, to be designed separately, after the
  global UI work. The earlier wish ("change the default to the Game Boy UI")
  stands as a wish, not as an instruction to build now.
- **No green.** The classic four-green screen "won't match" the site. Use
  **variations of pink, blue and white** instead. So this is a Game
  Boy-*shaped* style (a four-tone screen, chunky bezel, D-pad and A/B button
  language, hard pixel edges), not a Game Boy-coloured one.
- The existing `pixel` style stays as it is (the owner wants it kept).

## Palette (candidate, from tokens the project already has)

No new colour is introduced. The four screen tones, lightest to darkest, with a
pink accent for what the reader chose (the console rule: blue is the phenomenon,
pink is what the reader controls):

| Role | Token | Hex |
| --- | --- | --- |
| Paper (lightest) | `white` | `#FFFFFF` |
| Light | `cherenkov-pink-200` | `#F3CED5` |
| Dark | `cherenkov-blue-800` | `#0C698D` |
| Darkest (text, edges) | `cherenkov-blue-900` | `#0B4C65` |
| Accent (chosen, focus rim) | `cherenkov-pink-500` | `#E73155` |

Contrast ratios, computed (WCAG relative luminance), not eyeballed:

| Pair | Ratio | Use |
| --- | --- | --- |
| blue-900 on white | 9.39 | body text |
| blue-900 on pink-200 | 6.53 | body text on the light tone |
| blue-900 on blue-200 (`#CBEAF6`) | 7.44 | body text on a blue light tone |
| blue-800 on white | 6.14 | secondary text |
| white on blue-800 | 6.14 | text on a dark button |
| pink-800 (`#83162C`) on white | 9.92 | accent text |
| pink-800 on pink-200 | 6.90 | accent text on the light tone |
| blue-800 on blue-200 | 4.86 | passes for text, barely |
| blue-800 on pink-200 | **4.27** | **fails** for text; edges only |
| blue-800 on pink-pastel (`#FFC8E6`) | **4.28** | **fails** for text; edges only |
| pink-500 on white | **4.23** | **fails** for text; a rim or an icon only |
| blue-900 on blue-800 | **1.53** | never adjacent text and ground |

Rules that follow: all text is blue-900 or pink-800 on white or pink-200 (6.5:1
or better). blue-800 and pink-500 are for edges, fills and focus rims, never for
small text on a tinted ground. The dark tone as a *ground* takes white text only.
Dark mode needs its own pass: this table is the light theme.

## What the code looks like today (for whoever builds it)

- `CompanionStyle` is `"pixel" | "smooth"` in `lib/companion-settings.ts`; the
  default is `"pixel"`. The value is stored in the database
  (`lib/db/schema.ts`: `style text NOT NULL DEFAULT 'pixel'` with the check
  constraint `companion_settings_style_check ... IN ('pixel', 'smooth')`).
- Pixel styling is about 500 lines under `.nt-pixel` in `app/globals.css`, plus
  `data-style` and `data-window` attributes in `neutrino-panel.tsx` and
  `neutrino-launcher.tsx`. A third style should have its own scope
  (`.nt-gameboy`) and reuse layout rules rather than edit `.nt-pixel`.
- The panel hosts `Button`, `Slider`, `Input` and `ToggleChip`, and console CSS
  excludes everything inside `.nt-panel` (see `console-ui.md`). Whatever the new
  style does to those controls, it does inside the panel's own CSS.
- Pixelify Sans (`--font-pixel`) is still loaded for the pixel style and would
  serve this one. Do not remove it from `lib/fonts.ts`.

## Decisions still open (ask before building)

1. **Migration.** Adding `gameboy` widens a database check constraint, which is an
   owner-gated step (`docs/engineering/database-migrations.md`). Ask first.
2. **Default.** Changing the default only affects new rows and signed-out
   visitors; existing users have `'pixel'` stored and the database cannot tell
   "chose pixel" from "never chose". Leave existing users alone unless the owner
   says otherwise, and say so in the patch notes.
3. **Faithful shape versus useful panel.** The panel is a working surface (chat,
   timer, settings). A literal handheld bezel costs width in a narrow window and
   in the Document Picture-in-Picture window. Propose the layout first, with a
   screenshot, before writing CSS.
4. **Motion.** Any "boot" or "screen flicker" effect needs a reduced-motion
   version and must not repeat on every open.
