// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  VIZ_PREPARE_EVENT,
  endPrintSession,
  forceLightTheme,
  freezeCanvases,
  freezeForPrint,
  openAllDetails,
  prepareForPrint,
  snapshotCanvas,
} from "./pdf-export";

// jsdom has no canvas implementation. These tests stand in for the two calls
// the module makes on one, so what is checked is the module's own behaviour:
// what it inserts, hides, restores and in which order.
function stubCanvasSupport() {
  const context = { fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,AAAA");
  return context;
}

function page(html: string): HTMLElement {
  const root = document.createElement("article");
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

beforeEach(() => {
  document.documentElement.className = "";
  document.documentElement.style.colorScheme = "";
  document.title = "Original";
});
afterEach(() => {
  endPrintSession();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("snapshotCanvas", () => {
  it("flattens the canvas onto the colour it sits on and returns a PNG data URL", () => {
    const context = stubCanvasSupport();
    const card = document.createElement("div");
    card.style.backgroundColor = "rgb(15, 48, 73)";
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 100;
    card.appendChild(canvas);
    document.body.appendChild(card);

    expect(snapshotCanvas(canvas)).toBe("data:image/png;base64,AAAA");
    expect(context.fillStyle).toBe("rgb(15, 48, 73)");
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 200, 100);
    expect(context.drawImage).toHaveBeenCalledWith(canvas, 0, 0);
  });

  it("falls back to white where nothing behind the canvas has a colour", () => {
    const context = stubCanvasSupport();
    const canvas = document.createElement("canvas");
    canvas.width = 10;
    canvas.height = 10;
    document.body.appendChild(canvas);
    snapshotCanvas(canvas);
    expect(context.fillStyle).toBe("#ffffff");
  });

  it("returns null for an empty canvas and for one the browser will not read", () => {
    stubCanvasSupport();
    const empty = document.createElement("canvas");
    empty.width = 0;
    expect(snapshotCanvas(empty)).toBeNull();

    const tainted = document.createElement("canvas");
    tainted.width = 10;
    tainted.height = 10;
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(() => {
      throw new DOMException("tainted", "SecurityError");
    });
    expect(snapshotCanvas(tainted)).toBeNull();
  });
});

describe("freezeCanvases", () => {
  it("puts a still image after each canvas, hides the canvas, and takes both back", () => {
    stubCanvasSupport();
    const root = page('<div><canvas width="400" height="200" aria-label="Orbit at t = 3 s"></canvas></div>');
    const canvas = root.querySelector("canvas")!;

    const undo = freezeCanvases(root);
    const image = root.querySelector<HTMLImageElement>("img.print-snapshot")!;
    expect(image).not.toBeNull();
    expect(image.previousElementSibling).toBe(canvas);
    expect(image.getAttribute("src")).toBe("data:image/png;base64,AAAA");
    expect(image.alt).toBe("Orbit at t = 3 s");
    expect(image.style.aspectRatio.replace(/\s/g, "")).toBe("400/200");
    expect(canvas.hasAttribute("data-print-frozen")).toBe(true);

    undo();
    expect(root.querySelector("img")).toBeNull();
    expect(canvas.hasAttribute("data-print-frozen")).toBe(false);
  });

  it("keeps the canvas's own label as text when no image can be made", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const root = page('<canvas width="400" height="200" aria-label="Spectrum at 5772 K"></canvas>');
    freezeCanvases(root);
    const note = root.querySelector(".print-snapshot-text");
    expect(note?.textContent).toBe("Spectrum at 5772 K");
    expect(root.querySelector("img")).toBeNull();
  });

  it("does nothing for a canvas with no image and no label, and never copies a canvas twice", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const bare = page('<canvas width="10" height="10"></canvas>');
    freezeCanvases(bare);
    expect(bare.querySelector(".print-snapshot")).toBeNull();

    stubCanvasSupport();
    const root = page('<canvas width="10" height="10" aria-label="x"></canvas>');
    freezeCanvases(root);
    freezeCanvases(root);
    expect(root.querySelectorAll("img.print-snapshot")).toHaveLength(1);
  });
});

describe("openAllDetails", () => {
  it("opens collapsed solutions for the PDF and closes back only those it opened", () => {
    const root = page("<details id=a></details><details id=b open></details>");
    const undo = openAllDetails(root);
    expect(root.querySelector<HTMLDetailsElement>("#a")!.open).toBe(true);
    undo();
    expect(root.querySelector<HTMLDetailsElement>("#a")!.open).toBe(false);
    expect(root.querySelector<HTMLDetailsElement>("#b")!.open).toBe(true);
  });
});

describe("forceLightTheme", () => {
  it("drops the dark class for the print and restores it with its colour scheme", () => {
    const html = document.documentElement;
    html.classList.add("dark");
    html.style.colorScheme = "dark";
    const undo = forceLightTheme();
    expect(html.classList.contains("dark")).toBe(false);
    expect(html.style.colorScheme).toBe("light");
    undo();
    expect(html.classList.contains("dark")).toBe(true);
    expect(html.style.colorScheme).toBe("dark");
  });

  it("leaves a light page alone, and its undo does not add the class", () => {
    const undo = forceLightTheme();
    undo();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});

describe("freezeForPrint and endPrintSession", () => {
  it("prepares the page once, however often it is called, and restores all of it", () => {
    stubCanvasSupport();
    const html = document.documentElement;
    html.classList.add("dark");
    const root = page(
      '<details id=s></details><canvas width="10" height="10" aria-label="plot"></canvas>',
    );

    freezeForPrint(root, "Why the sky is dark · Project Cherenkov");
    freezeForPrint(root, "ignored second call");
    expect(root.querySelectorAll("img.print-snapshot")).toHaveLength(1);
    expect(root.querySelector<HTMLDetailsElement>("#s")!.open).toBe(true);
    expect(html.classList.contains("dark")).toBe(false);
    expect(document.title).toBe("Why the sky is dark · Project Cherenkov");

    endPrintSession();
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector<HTMLDetailsElement>("#s")!.open).toBe(false);
    expect(html.classList.contains("dark")).toBe(true);
    expect(document.title).toBe("Original");

    // A second print on the same page works again.
    freezeForPrint(root);
    expect(root.querySelectorAll("img.print-snapshot")).toHaveLength(1);
  });

  it("copies a canvas that arrived after the first preparation when printing starts", () => {
    stubCanvasSupport();
    const root = page("<div id=slot></div>");
    freezeForPrint(root);
    expect(root.querySelector("img.print-snapshot")).toBeNull();

    // The engine finishes loading and draws; the browser then fires `beforeprint`.
    root.querySelector("#slot")!.innerHTML = '<canvas width="10" height="10" aria-label="late"></canvas>';
    freezeForPrint(root);
    expect(root.querySelectorAll("img.print-snapshot")).toHaveLength(1);

    endPrintSession();
    expect(root.querySelector("img")).toBeNull();
  });

  it("copies the canvas before it switches the theme, so a dark canvas keeps its dark card", () => {
    const context = stubCanvasSupport();
    const html = document.documentElement;
    html.classList.add("dark");
    const root = page('<div id=card><canvas width="10" height="10" aria-label="plot"></canvas></div>');
    // Stand-in for `.dark .bg-card`: the card is dark only while the class is there.
    const card = root.querySelector<HTMLElement>("#card")!;
    const style = document.createElement("style");
    style.textContent = ".dark #card { background-color: rgb(1, 2, 3); } #card { background-color: rgb(250, 250, 250); }";
    document.head.appendChild(style);
    try {
      freezeForPrint(root);
      expect(card).toBeTruthy();
      expect(context.fillStyle).toBe("rgb(1, 2, 3)");
    } finally {
      style.remove();
    }
  });
});

describe("prepareForPrint", () => {
  it("asks waiting visualizations to mount, waits for them to load, then freezes", async () => {
    stubCanvasSupport();
    const root = page(
      '<div data-viz-frame><div aria-busy="true" id="wait"></div></div><canvas width="10" height="10" aria-label="plot"></canvas>',
    );
    const asked = vi.fn(() => {
      // The visualization arrives a little after it was asked to mount.
      setTimeout(() => root.querySelector("#wait")?.removeAttribute("aria-busy"), 150);
    });
    window.addEventListener(VIZ_PREPARE_EVENT, asked);

    await prepareForPrint(root, "Title");
    window.removeEventListener(VIZ_PREPARE_EVENT, asked);

    expect(asked).toHaveBeenCalledTimes(1);
    expect(root.querySelector("#wait")?.hasAttribute("aria-busy")).toBe(false);
    expect(root.querySelectorAll("img.print-snapshot")).toHaveLength(1);
    expect(document.title).toBe("Title");
  });

  it("does not wait forever for a visualization that never loads", async () => {
    stubCanvasSupport();
    const root = page('<div data-viz-frame><div aria-busy="true"></div></div>');
    const started = Date.now();
    await prepareForPrint(root, undefined, { timeoutMs: 250 });
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
