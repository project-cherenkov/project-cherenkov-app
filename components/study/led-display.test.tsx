import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { LedDisplay, RING_BOXES, SEGMENTS, litBoxes } from "./led-display";

const props = { phase: "focus", state: "running", fraction: 0.5, phaseLabel: "Focus", stateLabel: "Running" } as const;

describe("litBoxes", () => {
  it("rounds the elapsed fraction onto 60 boxes and clamps", () => {
    expect(litBoxes(0)).toBe(0);
    expect(litBoxes(0.5)).toBe(30);
    expect(litBoxes(1)).toBe(RING_BOXES);
    expect(litBoxes(7)).toBe(RING_BOXES);
    expect(litBoxes(-1)).toBe(0);
    expect(litBoxes(Number.NaN)).toBe(0);
  });
});

describe("SEGMENTS", () => {
  it("lights the standard segments for each digit", () => {
    expect(SEGMENTS["8"]).toBe("abcdefg");
    expect(SEGMENTS["1"]).toBe("bc");
    expect(Object.keys(SEGMENTS)).toHaveLength(10);
  });
});

describe("LedDisplay", () => {
  it("is decoration: hidden from assistive technology and console-only", () => {
    const html = renderToStaticMarkup(<LedDisplay text="24:57" {...props} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("hidden ui-show-block");
  });

  it("draws one digit per number, a colon, and lights half the ring at half time", () => {
    const html = renderToStaticMarkup(<LedDisplay text="24:57" {...props} />);
    expect(html.match(/class="ui-led-digit"/g)).toHaveLength(4);
    expect(html.match(/class="ui-led-colon"/g)).toHaveLength(1);
    expect(html.match(/class="ui-led-box" data-on="true"/g)).toHaveLength(30);
    expect(html).toContain('data-six="false"');
  });

  it("uses the smaller digits for h:mm:ss and lights every box when complete", () => {
    const html = renderToStaticMarkup(<LedDisplay text="1:29:57" {...props} state="complete" fraction={0.2} />);
    expect(html).toContain('data-six="true"');
    expect(html.match(/class="ui-led-box" data-on="true"/g)).toHaveLength(RING_BOXES);
    expect(html).toContain('data-lit="false"');
  });

  it("carries the break phase and the state word as text, not colour alone", () => {
    const html = renderToStaticMarkup(<LedDisplay text="05:00" {...props} phase="break" phaseLabel="Break" state="paused" stateLabel="Paused" />);
    expect(html).toContain('data-phase="break"');
    expect(html).toContain("Break");
    expect(html).toContain("Paused");
  });
});
