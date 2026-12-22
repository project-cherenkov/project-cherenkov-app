# Neutrino gameboy style

Status: **built and default**, as a third companion style (`gameboy`) beside
`pixel` and `smooth`. Stored `pixel` or `smooth` values are not rewritten.
The previous `pixel` look receives no new design work. The picker calls it "Console" ("Konsol" in Indonesian); the stored
value stays `gameboy`, so that it is not confused with the site's console
interface style (`data-ui="console"`).

**Before deploying:** run `pnpm db:migrate`. The owner approved the migration
that lets `companion_settings_style_check` accept `gameboy`; without it, a
signed-in student's choice of this style fails to save.

## Decisions

- Not a literal Game Boy: a moulded casing with equal corners (header, dark
  bezel, recessed screen, then the Ask, Study timer and Settings keys on the
  casing). Console UI fonts (`lib/fonts.ts`); no Pixelify Sans.
- **D-pad and A/B buttons: considered and rejected**, with no setting for them.
  They duplicate tapping and clicking and add upkeep.
- Window keys: Float, Maximise/Restore, Close. No Minimise (the shared minimise
  code stays for `pixel`). Float is hidden where Picture-in-Picture is missing.
- Pink, blue and white. Green only on the focus timer; breaks are amber.

## Where the code is

- CSS: the `.nt-gameboy` block at the end of `app/globals.css`. Console rules
  skip `.nt-panel`, so key shapes are mirrored there. Colours are the `--gb-*`
  tokens (light and dark).
- Timer: shares the pixel skin's `.nt-console-timer` rules (each selector lists
  both skins) with overrides in the gameboy block. Under 440px panel height the
  ring goes and only phase, state and seven-segment digits show. From 760px the
  face may grow from 200px to 288px.
- `neutrino-panel.tsx` puts the tabs after the bezel; `neutrino-launcher.tsx`
  gives the mascot extras `.nt-gameboy` classes and uses the segmented load ring.

## Contrast (WCAG 2)

| Pair | Needs | Light | Dark |
| --- | --- | --- | --- |
| Text on screen | 4.5 | 9.39 | 17.13 |
| Text on casing | 4.5 | 7.44 | 10.65 |
| Ink on pink | 4.5 | 7.76 | 7.76 |
| Outline on casing | 3 | 7.44 | 4.00 |
| Outline on screen | 3 | 9.39 | 6.44 |
| Focus rim on screen | 3 | 4.23 | 8.62 |
| Focus rim on casing | 3 | 3.35 | 5.36 |

## Resizing

- The floating panel has width and height edge handles plus a corner grip.
- Keyboard resizing is available on the width and height separators.
- The Console minimum is `300 × 320px`; the mockup's `300 × 320px` compact state
  is the target smallest layout, with the ring removed and the content scrolling.

## Departures from the brief

- The minimum panel size in code is 300 x 372, not 300 x 320.
- At widths under 340px, Float is an icon only (it keeps its accessible name)
  and the mascot avatar is hidden, so that the mode line stays readable.
- Short panels (440 to 599px, the phone sheet) use a 168px timer face so all four
  timer buttons stay in view.
- A panel placed beside the mascot moves above or below it on release if it has
  been shrunk enough to fit there. The owner chose to keep this until further
  notice.
