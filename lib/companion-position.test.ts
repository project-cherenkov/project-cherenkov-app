import { describe, expect, it } from "vitest";
import {
  DOCK_MARGIN,
  GAMEBOY_MIN_PANEL_SIZE,
  MAXIMISED_INSET,
  MIN_PANEL_SIZE,
  MINIMISED_PANEL_HEIGHT,
  PANEL_CHROME_TIGHT,
  PANEL_CONTENT_FLOOR,
  PANEL_MARGIN,
  PANEL_SHELL_BORDER,
  SHEET_MAX_HEIGHT,
  clampPixels,
  keyboardResize,
  parseStoredPanelSize,
  panelChromeBudget,
  parseStoredPosition,
  pixelsToPosition,
  placePanel,
  positionToPixels,
  resizeFrame,
  windowFrame,
  type PanelFrame,
} from "./companion-position";

const desktop = { width: 1280, height: 800 };
const size = 76;

describe("dock position", () => {
  it("puts the default (1,1) in the bottom-right corner with a margin", () => {
    const { left, top } = positionToPixels({ x: 1, y: 1 }, desktop, size);
    expect(left).toBe(desktop.width - size - DOCK_MARGIN);
    expect(top).toBe(desktop.height - size - DOCK_MARGIN);
  });

  it("round-trips pixels and fractions", () => {
    const position = pixelsToPosition(300, 200, desktop, size);
    const { left, top } = positionToPixels(position, desktop, size);
    expect(left).toBeCloseTo(300);
    expect(top).toBeCloseTo(200);
  });

  it("keeps the mascot on screen after the window shrinks", () => {
    const small = { width: 390, height: 600 };
    const { left, top } = positionToPixels({ x: 1, y: 1 }, small, size);
    expect(left + size).toBeLessThanOrEqual(small.width);
    expect(top + size).toBeLessThanOrEqual(small.height);
  });

  it("clamps drags that leave the viewport", () => {
    const clamped = clampPixels(-500, 5000, desktop, size);
    expect(clamped.left).toBe(DOCK_MARGIN);
    expect(clamped.top).toBe(desktop.height - size - DOCK_MARGIN);
  });

  it("does not divide by zero when the viewport is smaller than the mascot", () => {
    const tiny = { width: 60, height: 60 };
    const position = pixelsToPosition(0, 0, tiny, size);
    expect(Number.isFinite(position.x)).toBe(true);
    expect(Number.isFinite(position.y)).toBe(true);
  });
});

describe("parseStoredPosition", () => {
  it("accepts and clamps valid values", () => {
    expect(parseStoredPosition('{"x":0.25,"y":2}')).toEqual({ x: 0.25, y: 1 });
  });
  it("rejects garbage", () => {
    expect(parseStoredPosition(null)).toBeNull();
    expect(parseStoredPosition("not json")).toBeNull();
    expect(parseStoredPosition('{"x":"a","y":1}')).toBeNull();
    expect(parseStoredPosition('{"x":1}')).toBeNull();
  });
});

describe("placePanel", () => {
  it("uses a bottom sheet on phones", () => {
    expect(placePanel({ left: 300, top: 500, size }, { width: 390, height: 800 })).toEqual({ mode: "sheet" });
  });

  it("opens above a mascot in the bottom-right corner and stays inside the viewport", () => {
    const anchor = { left: desktop.width - size - 16, top: desktop.height - size - 16, size };
    const placement = placePanel(anchor, desktop);
    if (placement.mode !== "floating") throw new Error("expected floating");
    expect(placement.top + placement.height).toBeLessThanOrEqual(anchor.top);
    expect(placement.left).toBeGreaterThanOrEqual(16);
    expect(placement.left + placement.width).toBeLessThanOrEqual(desktop.width - 16);
  });

  it("opens below a mascot dragged to the top", () => {
    const placement = placePanel({ left: 600, top: 16, size }, desktop);
    if (placement.mode !== "floating") throw new Error("expected floating");
    expect(placement.top).toBeGreaterThanOrEqual(16 + size);
    expect(placement.top + placement.height).toBeLessThanOrEqual(desktop.height);
  });
});

function floating(anchor: { left: number; top: number; size: number }, viewport = desktop, requested = {}) {
  const placement = placePanel(anchor, viewport, requested);
  if (placement.mode !== "floating") throw new Error("expected floating");
  return placement;
}

describe("placePanel with a chosen size", () => {
  const corner = { left: desktop.width - size - 16, top: desktop.height - size - 16, size };

  it("keeps the default size when none is chosen", () => {
    const placement = floating(corner);
    expect(placement.width).toBe(384);
    expect(placement.height).toBe(640);
  });

  it("uses the chosen size and keeps the panel on screen", () => {
    const placement = floating(corner, desktop, { width: 520, height: 400 });
    expect(placement.width).toBe(520);
    expect(placement.height).toBe(400);
    expect(placement.left + placement.width).toBeLessThanOrEqual(desktop.width - PANEL_MARGIN);
    expect(placement.top).toBeGreaterThanOrEqual(PANEL_MARGIN);
  });

  it("never exceeds the viewport or drops below the minimum", () => {
    const huge = floating(corner, desktop, { width: 9000, height: 9000 });
    expect(huge.width).toBe(desktop.width - PANEL_MARGIN * 2);
    // Too big for above, below or beside: it keeps the size and covers the mascot.
    expect(huge.height).toBe(desktop.height - PANEL_MARGIN * 2);
    expect(huge.overlapsMascot).toBe(true);
    const tiny = floating(corner, desktop, { width: 10, height: 10 });
    expect(tiny.width).toBe(MIN_PANEL_SIZE.width);
    expect(tiny.height).toBe(MIN_PANEL_SIZE.height);
  });

  it("attaches to the mascot's side and says which edges are free", () => {
    const right = floating(corner);
    expect(right.freeHorizontal).toBe("left");
    expect(right.freeVertical).toBe("top");
    expect(right.left + right.width).toBe(corner.left + size);

    const topLeft = floating({ left: 16, top: 16, size });
    expect(topLeft.freeHorizontal).toBe("right");
    expect(topLeft.freeVertical).toBe("bottom");
    expect(topLeft.left).toBe(16);
    expect(topLeft.top).toBe(16 + size + 12);
  });

  it("uses the sheet on a short landscape screen, where a floating panel cannot fit", () => {
    expect(placePanel({ left: 400, top: 150, size }, { width: 900, height: 380 })).toEqual({ mode: "sheet" });
  });

  it("stays inside the viewport at the shortest height that still floats", () => {
    const short = { width: 900, height: SHEET_MAX_HEIGHT };
    for (const top of [16, 150, short.height - size - 16]) {
      const placement = floating({ left: 400, top, size }, short);
      expect(placement.top).toBeGreaterThanOrEqual(PANEL_MARGIN);
      expect(placement.top + placement.height).toBeLessThanOrEqual(short.height - PANEL_MARGIN);
    }
  });
});

describe("placePanel never shrinks a panel to make it fit", () => {
  const wide = { width: 1440, height: 900 };

  it("goes beside a mascot with too little room above and below", () => {
    const anchor = { left: wide.width - size - 16, top: 420, size };
    const placement = floating(anchor, wide);
    expect(placement).toMatchObject({ width: 384, height: 640, freeHorizontal: "left", freeVertical: "top", overlapsMascot: false });
    expect(placement.left + placement.width).toBe(anchor.left - 12);
    expect(placement.top).toBeGreaterThanOrEqual(PANEL_MARGIN);
    expect(placement.top + placement.height).toBeLessThanOrEqual(wide.height - PANEL_MARGIN);
  });

  it("goes to the right of a mascot on the left half", () => {
    const anchor = { left: 16, top: 300, size };
    const placement = floating(anchor, wide);
    expect(placement.left).toBe(anchor.left + size + 12);
    expect(placement.freeHorizontal).toBe("right");
    expect(placement.freeVertical).toBe("bottom");
  });

  it("covers the mascot when neither above, below nor beside fits", () => {
    const narrow = { width: 700, height: 800 };
    const placement = floating({ left: 312, top: 360, size }, narrow);
    expect(placement).toMatchObject({ width: 384, height: 640, overlapsMascot: true });
  });

  it("keeps the same size wherever the mascot goes", () => {
    for (let left = 16; left <= wide.width - size - 16; left += 97) {
      for (let top = 16; top <= wide.height - size - 16; top += 61) {
        const p = floating({ left, top, size }, wide);
        expect([p.width, p.height]).toEqual([384, 640]);
        expect(p.left).toBeGreaterThanOrEqual(PANEL_MARGIN);
        expect(p.top).toBeGreaterThanOrEqual(PANEL_MARGIN);
        expect(p.left + p.width).toBeLessThanOrEqual(wide.width - PANEL_MARGIN);
        expect(p.top + p.height).toBeLessThanOrEqual(wide.height - PANEL_MARGIN);
      }
    }
  });
});

describe("panel height budget", () => {
  it("sums the compact chrome", () => {
    expect(panelChromeBudget({ a: 10, b: 20 })).toBe(30);
    expect(panelChromeBudget()).toBe(PANEL_CHROME_TIGHT.header + PANEL_CHROME_TIGHT.tabs + PANEL_CHROME_TIGHT.bars + PANEL_CHROME_TIGHT.composer);
  });

  it("leaves the content floor above the chrome at the minimum height", () => {
    expect(MIN_PANEL_SIZE.height).toBeGreaterThanOrEqual(panelChromeBudget() + PANEL_CONTENT_FLOOR + PANEL_SHELL_BORDER);
    expect(MIN_PANEL_SIZE.height % 4).toBe(0);
    // The old minimum (320) could not hold the composer at all.
    expect(MIN_PANEL_SIZE.height).toBeGreaterThan(320);
  });

  it("always floats inside the viewport at the minimum", () => {
    expect(MIN_PANEL_SIZE.height + PANEL_MARGIN * 2).toBeLessThanOrEqual(SHEET_MAX_HEIGHT);
  });

  it("heals a size stored by an older version", () => {
    expect(parseStoredPanelSize('{"width":300,"height":320}')).toEqual({ width: 300, height: MIN_PANEL_SIZE.height });
  });
});

describe("Console panel minimum", () => {
  it("uses the 300x320 compact mockup size", () => {
    expect(GAMEBOY_MIN_PANEL_SIZE).toEqual({ width: 300, height: 320 });
    const start: PanelFrame = { left: 700, top: 100, width: 384, height: 400 };
    expect(resizeFrame(start, ["left", "top"], 5000, 5000, desktop, GAMEBOY_MIN_PANEL_SIZE)).toMatchObject({
      width: 300,
      height: 320,
    });
  });

  it("heals stored Console sizes to the compact minimum", () => {
    expect(parseStoredPanelSize('{"width":200,"height":200}', GAMEBOY_MIN_PANEL_SIZE)).toEqual(GAMEBOY_MIN_PANEL_SIZE);
  });
});

describe("resizeFrame", () => {
  const start: PanelFrame = { left: 700, top: 100, width: 384, height: 500 };

  it("dragging the left edge keeps the right edge fixed", () => {
    const next = resizeFrame(start, ["left"], -100, 0, desktop);
    expect(next.width).toBe(484);
    expect(next.left + next.width).toBe(start.left + start.width);
    expect(next.top).toBe(start.top);
    expect(next.height).toBe(start.height);
  });

  it("dragging the top edge keeps the bottom edge fixed", () => {
    const next = resizeFrame(start, ["top"], 0, -60, desktop);
    expect(next.height).toBe(560);
    expect(next.top + next.height).toBe(start.top + start.height);
  });

  it("dragging a corner changes both dimensions", () => {
    const next = resizeFrame(start, ["left", "top"], -50, -40, desktop);
    expect(next.width).toBe(434);
    expect(next.height).toBe(540);
  });

  it("dragging the right and bottom edges grows towards the free side", () => {
    const next = resizeFrame({ left: 16, top: 100, width: 384, height: 400 }, ["right", "bottom"], 80, 70, desktop);
    expect(next.width).toBe(464);
    expect(next.height).toBe(470);
    expect(next.left).toBe(16);
    expect(next.top).toBe(100);
  });

  it("stops at the minimum size without moving the fixed edge", () => {
    const next = resizeFrame(start, ["left", "top"], 900, 900, desktop);
    expect(next.width).toBe(MIN_PANEL_SIZE.width);
    expect(next.height).toBe(MIN_PANEL_SIZE.height);
    expect(next.left + next.width).toBe(start.left + start.width);
    expect(next.top + next.height).toBe(start.top + start.height);
  });

  it("stops at the viewport margin", () => {
    const next = resizeFrame(start, ["left", "top"], -5000, -5000, desktop);
    expect(next.left).toBe(PANEL_MARGIN);
    expect(next.top).toBe(PANEL_MARGIN);
    const grown = resizeFrame({ left: 16, top: 16, width: 384, height: 400 }, ["right", "bottom"], 5000, 5000, desktop);
    expect(grown.left + grown.width).toBe(desktop.width - PANEL_MARGIN);
    expect(grown.top + grown.height).toBe(desktop.height - PANEL_MARGIN);
  });

  it("a drag followed by placing the panel again gives the same frame (no jump on release)", () => {
    const anchor = { left: desktop.width - size - 16, top: desktop.height - size - 16, size };
    const initial = floating(anchor);
    const dragged = resizeFrame(initial, [initial.freeHorizontal, initial.freeVertical], -120, -150, desktop);
    const placed = floating(anchor, desktop, { width: dragged.width, height: dragged.height });
    expect(placed.left).toBe(dragged.left);
    expect(placed.top).toBe(dragged.top);
    expect(placed.width).toBe(dragged.width);
    expect(placed.height).toBe(dragged.height);
  });

  it("does the same when the panel hangs below a mascot at the top left", () => {
    const anchor = { left: 16, top: 16, size };
    const initial = floating(anchor, desktop, { height: 300 });
    const dragged = resizeFrame(initial, [initial.freeHorizontal, initial.freeVertical], 200, 120, desktop);
    const placed = floating(anchor, desktop, { width: dragged.width, height: dragged.height });
    expect(placed).toMatchObject({ left: dragged.left, top: dragged.top, width: dragged.width, height: dragged.height });
  });
});

describe("keyboardResize", () => {
  const frame: PanelFrame = { left: 700, top: 100, width: 384, height: 500 };

  it("moves the edge itself: ArrowLeft on the left edge widens, ArrowRight narrows", () => {
    expect(keyboardResize(frame, "left", "ArrowLeft", false, desktop)?.width).toBe(408);
    expect(keyboardResize(frame, "left", "ArrowRight", false, desktop)?.width).toBe(360);
  });

  it("uses a bigger step with Shift and the vertical arrows for top and bottom", () => {
    expect(keyboardResize({ ...frame, top: 300 }, "top", "ArrowUp", true, desktop)?.height).toBe(596);
    // From top 100 the same step would pass the screen margin, so it stops there.
    expect(keyboardResize(frame, "top", "ArrowUp", true, desktop)?.height).toBe(584);
    expect(keyboardResize(frame, "bottom", "ArrowDown", false, { width: 1280, height: 900 })?.height).toBe(524);
  });

  it("ignores keys that mean nothing on that edge", () => {
    expect(keyboardResize(frame, "left", "ArrowUp", false, desktop)).toBeNull();
    expect(keyboardResize(frame, "top", "ArrowLeft", false, desktop)).toBeNull();
    expect(keyboardResize(frame, "left", "a", false, desktop)).toBeNull();
  });
});

describe("parseStoredPanelSize", () => {
  it("accepts a valid size and enforces the minimum", () => {
    expect(parseStoredPanelSize('{"width":500.4,"height":600}')).toEqual({ width: 500, height: 600 });
    expect(parseStoredPanelSize('{"width":10,"height":10}')).toEqual(MIN_PANEL_SIZE);
  });
  it("rejects garbage", () => {
    expect(parseStoredPanelSize(null)).toBeNull();
    expect(parseStoredPanelSize("nope")).toBeNull();
    expect(parseStoredPanelSize('{"width":"500","height":600}')).toBeNull();
    expect(parseStoredPanelSize('{"width":500}')).toBeNull();
    expect(parseStoredPanelSize('{"width":1e999,"height":600}')).toBeNull();
  });
});

describe("windowFrame", () => {
  const frame: PanelFrame = { left: 800, top: 100, width: 400, height: 600 };

  it("leaves a normal window alone", () => {
    expect(windowFrame(frame, "normal", "top", desktop)).toEqual(frame);
  });

  it("rolls a panel above the mascot up towards the mascot (its bottom edge stays)", () => {
    const rolled = windowFrame(frame, "minimised", "top", desktop);
    expect(rolled.height).toBe(MINIMISED_PANEL_HEIGHT);
    expect(rolled.top + rolled.height).toBe(frame.top + frame.height);
    expect(rolled.left).toBe(frame.left);
    expect(rolled.width).toBe(frame.width);
  });

  it("rolls a panel below the mascot up towards the mascot (its top edge stays)", () => {
    const rolled = windowFrame(frame, "minimised", "bottom", desktop);
    expect(rolled.top).toBe(frame.top);
    expect(rolled.height).toBe(MINIMISED_PANEL_HEIGHT);
  });

  it("never makes a short frame taller when rolling up", () => {
    expect(windowFrame({ ...frame, height: 30 }, "minimised", "bottom", desktop).height).toBe(30);
  });

  it("maximises to the viewport minus a small inset, on every side", () => {
    expect(windowFrame(frame, "maximised", "top", desktop)).toEqual({
      left: MAXIMISED_INSET,
      top: MAXIMISED_INSET,
      width: desktop.width - MAXIMISED_INSET * 2,
      height: desktop.height - MAXIMISED_INSET * 2,
    });
  });

  it("keeps the rolled-up bar inside the title-bar budget of the tight tier", () => {
    // Title bar 40 + glass frame 8 = the 48px the tight tier budgets for the header.
    expect(MINIMISED_PANEL_HEIGHT).toBeLessThanOrEqual(PANEL_CHROME_TIGHT.header);
  });
});
