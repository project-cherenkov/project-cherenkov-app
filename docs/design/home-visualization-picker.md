# Home visualization picker ("Your picks")

The home hero shows one to three visualizations the visitor chose, one at a time. This records how it works and what was measured. Added 2026-11-14.

## Behaviour

- A pick is a published editorial that has a visualization, identified by `<subject>/<slug>`. Picks are not grouped or filtered by subject: all three may be astronomy.
- Signed out, the choice is kept in the browser (`home-viz-picks-v1`). Signed in, it is kept there first and then in the account (`home_viz_picks`, one row per account). On sign-in the account wins when it has a choice; otherwise the choice made on this device is uploaded. "Use the defaults" clears both.
- New visitors see `DEFAULT_HOME_VIZ_KEYS` in `lib/home-viz-picks.ts`: celestial coordinates, projectile, binary search. An explicit list, not "the newest three", because the newest editorials are not spread across the three subjects. A key that is no longer published is skipped; if none survive, the defaults apply, then the first available.
- When at least two picks are available, the active visualization advances to the next pick after 8 seconds without interaction in its stage. Pointer, keyboard, wheel, and touch interaction restarts the timer; manually selecting a different pick also starts a fresh interval.
- The rotation follows WCAG 2.2.2 (Pause, Stop, Hide). A pause button (beside the previous and next buttons) stops it and resumes it; it also holds still while the pointer is over the picker or the stage and while keyboard focus is inside either (mouse-click focus does not count, the hover rule covers it); and it never runs when the device asks for `prefers-reduced-motion: reduce` (the pause button is then disabled, with a tooltip saying why). The live region is empty until the visitor changes something, so the rotation itself is not announced.
- The list is built on the server from `getAllEditorials()` (`lib/home-viz-candidates.ts`) and passed to the client as props. The home page reads no session, so it stays static; the account copy is fetched from `/api/home/viz-picks` after load.
- Descriptions are the editorials' authored `vizDescription`. Translations carry only title, hook and body, so on `/id` the description and an engine's step notes are English and are marked `lang="en"`.

## Layout and accessibility

`HomeVisualizations` renders two grid items: the tabs (right column, beside the hero text) and the stage (a full-width row below). The credo is not part of it: it sits under the hero line in the left column (`app/[locale]/page.tsx`). DOM order is the reading order: tabs, then the panel they control. The tabs follow the WAI-ARIA tabs pattern with manual activation: arrow keys, Home and End move focus; Enter or Space selects. Manual, because selecting swaps the visible engine. Below `lg` the tabs are one horizontally scrolling row.

The stage is a frame of **fixed height**: `h-[46rem] max-h-[85vh] min-h-[26rem]`, with its own scrolling (`overflow-auto`, `scrollbar-gutter: stable`). The frame is the tab panel and has `tabindex="0"` so a keyboard user can scroll it. Switching pick, by hand or by the rotation, therefore never changes the height of the page: a taller pick scrolls inside the frame. The caption block under the tabs also reserves room for four lines and the link (`min-h-[10.5rem]`, `lg:min-h-[8.5rem]`), for the same reason.

Only the picks the visitor has opened are mounted. The active one is in the normal flow; any pick opened earlier stays mounted but `invisible`, `inert` and `aria-hidden`, absolutely positioned, and the wrapper around them has `overflow-clip` so they cannot add scrollable height. Before the frame existed the page itself changed height by the difference between the engines, which is what this replaces. For reference, measured in headless Chromium (engine height, px, inside the frame):

| Engine | 1280 | 768 | 390 |
|---|---|---|---|
| projectile (trajectory-sandbox) | 596 | 596 | 656 |
| binary search (graph-array-stepper) | 596 | 596 | 656 |
| eccentric orbit (orbital-sandbox) | 599 | 599 | 685 |
| blackbody (blackbody-spectrum-comparison) | 827 | 890 | 916 |
| sidereal day (relative-period-sandbox) | 1190 | 1379 | 1149 |

These figures predate the frame and were not re-measured inside it (no browser was available when the frame was added), so how many picks scroll in it at a given width is unconfirmed; the sidereal-day engine certainly does. The skeletons keep each engine's measured height (`components/viz/placeholder-heights.ts`), so the content of the frame does not jump when an engine arrives. Re-measure when an engine is added or an engine's layout changes.

## Not done

- No cross-tab sync (a second tab sees the change on reload).
- A shared device carries one person's local choice into the next person's account at sign-in, if that account has no choice yet. Low stakes; noted because the merge rule is deliberate.

## Console style

In the console interface style the picker is a unit: a header strip (title,
Change, pause, previous, next), then the three tabs. The chosen tab is a recessed
well with a pink rim. Nothing about behaviour changes: the same markup, roles,
keys, reserved caption height and fixed-height stage apply, and switching pick
does not move the page (measured in both styles). See `console-ui.md`.
