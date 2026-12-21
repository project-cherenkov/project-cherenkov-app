import { PIXEL_SEGMENTS, litSegments } from "@/lib/neutrino-load";
import type { PageLoadPhase } from "@/components/study/use-page-loading";

// The ring around Neutrino's dock while a page loads. It borrows the two
// looks of the focus timer (components/study/study-timer.tsx and led-display.tsx),
// chosen by Neutrino's OWN style setting, not by the site's interface style:
//
//  - smooth: the timer's classic ring, a track and a stroke that fills clockwise.
//  - pixel:  the console timer's ring of separate boxes that light one by one.
//
// The pixel ring is drawn here with its own classes instead of reusing the
// console's `.ui-led-*` rules: those only exist while the site is in the
// console style (and skip anything inside Neutrino's panel), and Neutrino's
// style is a separate choice. Decoration only: aria-hidden, no focus, no pointer.

// How far the ring sits outside the dock, in CSS px. Must match `-inset-2` below.
const OUTSET_PX = 8;

export function NeutrinoLoadRing({
  pixel,
  phase,
  progress,
  size,
}: {
  /** Neutrino's style: pixel draws boxes, smooth draws a continuous stroke. */
  pixel: boolean;
  phase: PageLoadPhase;
  /** 0..1 */
  progress: number;
  /** The dock's size in px (56, 76 or 104). */
  size: number;
}) {
  if (phase === "idle") return null;

  // Everything below is in the 100 x 100 viewBox, which spans the dock plus the
  // outset on every side. `unit` turns a size in px into viewBox units, so the
  // ring hugs the dock at every dock size.
  const unit = 100 / (size + OUTSET_PX * 2);
  const radius = (size / 2 + 5) * unit;
  const lit = litSegments(progress, PIXEL_SEGMENTS);
  const circumference = 2 * Math.PI * radius;

  const boxWidth = 4.5 * unit;
  const boxHeight = 7 * unit;

  return (
    <div
      aria-hidden="true"
      data-nt-load-ring={pixel ? "pixel" : "smooth"}
      data-phase={phase}
      className="pointer-events-none absolute -inset-2 transition-opacity duration-300 motion-reduce:transition-none data-[phase=done]:opacity-0 data-[phase=done]:delay-200"
    >
      {pixel ? (
        <svg viewBox="0 0 100 100" focusable="false" shapeRendering="crispEdges" className="h-full w-full">
          {Array.from({ length: PIXEL_SEGMENTS }, (_, index) => (
            <rect
              key={index}
              data-on={index < lit}
              className={index < lit ? "fill-brand" : "fill-border"}
              x={50 - boxWidth / 2}
              y={50 - radius - boxHeight / 2}
              width={boxWidth}
              height={boxHeight}
              transform={`rotate(${(index / PIXEL_SEGMENTS) * 360} 50 50)`}
            />
          ))}
        </svg>
      ) : (
        <svg viewBox="0 0 100 100" focusable="false" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={radius} fill="none" strokeWidth={4 * unit} className="stroke-border" />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            strokeWidth={4 * unit}
            strokeLinecap="round"
            className="stroke-brand transition-[stroke-dashoffset] duration-200 ease-linear motion-reduce:transition-none"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - Math.min(1, Math.max(0, progress)))}
          />
        </svg>
      )}
    </div>
  );
}
