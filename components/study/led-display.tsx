// The console timer's seven-segment LED countdown (console only: the caller
// renders it `hidden ui-show-block`, and classic never sees it). Everything
// here is decoration: it is aria-hidden, and the real `role="timer"` text and
// the phase word stay in the accessibility tree (visually hidden in console).
//
// Segment map and polygon points are the spec's (a = top, b = top right,
// c = bottom right, d = bottom, e = bottom left, f = top left, g = middle).
// The unlit segments stay faintly drawn, like a real unit. The ring is the
// old ring restyled: the same fraction (elapsed / planned), drawn as 60
// discrete boxes that light as time passes; nothing new is computed.

export type LedPhase = "focus" | "break";
export type LedState = "running" | "paused" | "complete";

export const SEGMENTS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abdeg",
  "3": "abcdg",
  "4": "bcfg",
  "5": "acdfg",
  "6": "acdefg",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
};

const POINTS: Record<string, string> = {
  a: "8,0 32,0 28,5 12,5",
  d: "12,65 28,65 32,70 8,70",
  g: "9,32.5 12,30 28,30 31,32.5 28,35 12,35",
  b: "34.5,6 38.5,10 38.5,29 34.5,33 30.5,29 30.5,10",
  c: "34.5,37 38.5,41 38.5,60 34.5,64 30.5,60 30.5,41",
  f: "5.5,6 9.5,10 9.5,29 5.5,33 1.5,29 1.5,10",
  e: "5.5,37 9.5,41 9.5,60 5.5,64 1.5,60 1.5,41",
};

export const RING_BOXES = 60;

/** How many of the 60 boxes are lit for a fraction elapsed (0..1). */
export function litBoxes(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0;
  return Math.round(Math.min(1, Math.max(0, fraction)) * RING_BOXES);
}

function Digit({ char }: { char: string }) {
  const on = SEGMENTS[char] ?? "";
  return (
    <svg className="ui-led-digit" viewBox="0 0 40 70" aria-hidden="true" focusable="false">
      {"abcdefg".split("").map((key) => (
        <polygon key={key} className="ui-led-seg" data-on={on.includes(key)} points={POINTS[key]} />
      ))}
    </svg>
  );
}

export function LedDisplay({
  text,
  phase,
  state,
  fraction,
  phaseLabel,
  stateLabel,
}: {
  /** formatClock output: "mm:ss", or "h:mm:ss" from one hour. */
  text: string;
  phase: LedPhase;
  state: LedState;
  /** Elapsed / planned, 0..1: the same fraction the classic ring uses. */
  fraction: number;
  phaseLabel: string;
  stateLabel: string;
}) {
  const lit = state === "complete" ? RING_BOXES : litBoxes(fraction);
  const six = text.replace(":", "").length > 4;
  return (
    <div className="ui-led-display hidden ui-show-block" data-phase={phase} data-state={state} data-six={six} aria-hidden="true">
      <svg className="ui-led-ring" viewBox="0 0 100 100" focusable="false">
        {Array.from({ length: RING_BOXES }, (_, index) => (
          <rect
            key={index}
            className="ui-led-box"
            data-on={index < lit}
            x="48.9"
            y="2.2"
            width="2.2"
            height="4.6"
            transform={`rotate(${(index / RING_BOXES) * 360} 50 50)`}
          />
        ))}
      </svg>
      <div className="ui-led-core">
        <span className="ui-led-tag ui-caps">{phaseLabel}</span>
        <div className="ui-led-digits" data-blink={state === "running"}>
          {[...text].map((char, index) =>
            char === ":" ? (
              <span key={index} className="ui-led-colon" data-lit={state === "running"}>
                <i />
                <i />
              </span>
            ) : (
              <Digit key={index} char={char} />
            ),
          )}
        </div>
        <span className="ui-led-state ui-caps" data-off={state !== "running"}>
          {stateLabel}
        </span>
      </div>
    </div>
  );
}
