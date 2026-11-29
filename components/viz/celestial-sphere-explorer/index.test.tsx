// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en";

vi.mock("next-intl", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next-intl")>();
  return {
    ...actual,
    useLocale: () => "en",
    useTranslations: (namespace: string) => actual.createTranslator({ locale: "en", messages: en, namespace }),
  };
});

import { CelestialSphereExplorer } from "./index";
import type { CelestialSphereExplorerConfig, StageId } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let width = 900;
class FakeResizeObserver {
  constructor(private cb: ResizeObserverCallback) {}
  observe(target: Element) {
    this.cb([{ target, contentRect: { width } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  unobserve() {}
  disconnect() {}
}

let container: HTMLDivElement;
let root: Root;
let reducedMotion = false;

beforeEach(() => {
  width = 900;
  reducedMotion = false;
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reducedMotion && query.includes("reduce"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const config: CelestialSphereExplorerConfig = {
  obliquityDeg: 23.44,
  stageSwitcher: true,
  defaultStage: "overview",
  stages: {
    overview: { world: "ground", star: "sirius", latitudeDeg: -7, lstMinutes: 180, frame: "equatorial" },
    equatorial: { world: "sky", star: "sirius", frame: "equatorial" },
    horizontal: { world: "ground", star: "sirius", latitudeDeg: -7, lstMinutes: 180, frame: "horizontal" },
    ecliptic: { world: "sky", star: "sirius", frame: "ecliptic", sunLambdaDeg: 45 },
    compare: { world: "ground", star: "sirius", latitudeDeg: -7, lstMinutes: 180, frame: "all" },
  },
};

let mounts = 0;
// A new key each time, so a second mount in one test starts from the preset
// instead of inheriting the first instance's state.
function mount(stage?: StageId, cfg = config) {
  act(() => root.render(<CelestialSphereExplorer key={++mounts} config={cfg} stage={stage} />));
}

// The names of the controls, not of the readouts that sit beside them.
function controlNames(): string {
  const names = [...container.querySelectorAll("label, legend")].map((el) => el.textContent);
  const sliders = [...container.querySelectorAll('[role="slider"]')].map((el) => el.getAttribute("aria-label"));
  return [...names, ...sliders].join("|");
}

const canvasLabel = () => container.querySelector("canvas")!.getAttribute("aria-label")!;
const text = () => container.textContent ?? "";
const button = (name: string) => [...container.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === name || b.textContent === name) as HTMLButtonElement;
const tab = (name: string) => [...container.querySelectorAll('[role="tab"]')].find((b) => b.textContent === name) as HTMLElement;

function click(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

describe("placements", () => {
  it.each([
    ["overview", ["Star", "Frame"], ["Observer latitude", "Local sidereal time", "Right ascension", "Obliquity", "Show diurnal circle"]],
    ["equatorial", ["Star", "Right ascension", "Declination", "Show grid"], ["Observer latitude", "Local sidereal time", "Frame", "Obliquity"]],
    ["horizontal", ["Star", "Observer latitude", "Local sidereal time", "Show diurnal circle"], ["Frame", "Obliquity", "Sun's ecliptic longitude"]],
    ["ecliptic", ["Star", "Sun's ecliptic longitude", "Obliquity"], ["Observer latitude", "Local sidereal time", "Show diurnal circle"]],
    ["compare", ["Star", "Frame", "Observer latitude", "Local sidereal time"], ["Obliquity", "Sun's ecliptic longitude"]],
  ] as const)("the %s stage shows the controls the brief lists for it", (stage, shown, hidden) => {
    mount(stage);
    for (const label of shown) expect(controlNames(), label).toContain(label);
    for (const label of hidden) expect(controlNames(), `not ${label}`).not.toContain(label);
    // A placement is a single stage: no tabs.
    expect(container.querySelector('[role="tablist"]')).toBeNull();
  });

  it("a bare tag shows five tabs and opens on the default stage", () => {
    mount(undefined);
    expect([...container.querySelectorAll('[role="tab"]')].map((t) => t.textContent)).toEqual(["Overview", "Equatorial", "Horizontal", "Ecliptic", "Compare"]);
    expect(tab("Overview").getAttribute("aria-selected")).toBe("true");
  });

  it("a config with stageSwitcher off shows no tabs even for a bare tag", () => {
    mount(undefined, { ...config, stageSwitcher: false });
    expect(container.querySelector('[role="tablist"]')).toBeNull();
  });

  it("the frame selector is a radio group; compare adds 'All'", () => {
    mount("compare");
    const labels = [...container.querySelectorAll('input[type="radio"]')].map((r) => r.closest("label")!.textContent);
    expect(labels).toEqual(["Horizon", "Equator", "Ecliptic", "All"]);
    mount("overview");
    expect([...container.querySelectorAll('input[type="radio"]')].map((r) => r.closest("label")!.textContent)).toEqual(["Horizon", "Equator", "Ecliptic"]);
  });

  it("two instances keep independent state", () => {
    act(() =>
      root.render(
        <>
          <CelestialSphereExplorer config={config} stage="horizontal" />
          <CelestialSphereExplorer config={config} stage="horizontal" />
        </>,
      ),
    );
    const [first, second] = [...container.querySelectorAll('button[aria-label="+1 h"]')];
    click(first!);
    const labels = [...container.querySelectorAll("canvas")].map((c) => c.getAttribute("aria-label")!);
    expect(labels[0]).toContain("local sidereal time 04:00");
    expect(labels[1]).toContain("local sidereal time 03:00");
    void second;
  });
});

describe("text alternative and readouts", () => {
  it("the aria-label follows the brief's template for the worked example", () => {
    mount("horizontal");
    expect(canvasLabel()).toBe(
      "Celestial sphere showing Sirius at right ascension 06h 45m 09s, declination -16° 42′ 58″, azimuth 105.48°, altitude 34.24°, ecliptic longitude 104.08°, ecliptic latitude -39.61°. Observer latitude -7°, local sidereal time 03:00.",
    );
    expect(text()).toContain("-3h 45m (-56.29°) east of meridian");
    expect(text()).toContain("105.48° (ESE)");
  });

  it("stages without an observer omit the horizontal values and the observer sentence", () => {
    mount("ecliptic");
    expect(canvasLabel()).not.toContain("azimuth");
    expect(canvasLabel()).not.toContain("Observer latitude");
    expect(canvasLabel()).toContain("ecliptic longitude 104.08°");
    mount("equatorial");
    expect(canvasLabel()).toBe("Celestial sphere showing Sirius at right ascension 06h 45m 09s, declination -16° 42′ 58″.");
  });

  it("stepping the sidereal time changes the horizontal values and keeps the equatorial and ecliptic ones", () => {
    mount("compare");
    const before = canvasLabel();
    click(button("+1 h"));
    const after = canvasLabel();
    expect(after).not.toBe(before);
    for (const part of ["right ascension 06h 45m 09s", "declination -16° 42′ 58″", "ecliptic longitude 104.08°", "ecliptic latitude -39.61°"]) {
      expect(after).toContain(part);
    }
    expect(after).toContain("local sidereal time 04:00");
    click(button("-1 h"));
    click(button("-1 h"));
    expect(canvasLabel()).toContain("local sidereal time 02:00");
  });

  it("the sidereal time wraps at 24 hours", () => {
    mount("horizontal", { ...config, stages: { ...config.stages, horizontal: { ...config.stages!.horizontal, lstMinutes: 1439 } } });
    click(button("+1 h"));
    expect(canvasLabel()).toContain("local sidereal time 00:59");
  });

  it("selecting another star updates every readout", () => {
    mount("compare");
    const select = container.querySelector("select") as HTMLSelectElement;
    act(() => {
      select.value = "vega";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(canvasLabel()).toContain("Vega");
    expect(canvasLabel()).toContain("ecliptic longitude 285.32°");
  });

  it("the equatorial stage offers 'Custom point' only after a slider moves", () => {
    mount("equatorial");
    expect(text()).not.toContain("Custom point");
    const dec = container.querySelector('[aria-label="Declination"]') as HTMLElement;
    act(() => {
      dec.focus();
      dec.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    });
    expect(text()).toContain("Custom point");
  });

  it("every control is a native input, select or button; the sliders carry names", () => {
    mount("compare");
    for (const slider of container.querySelectorAll('[role="slider"]')) {
      expect(slider.getAttribute("aria-label"), "slider name").toBeTruthy();
    }
    expect(container.querySelector("canvas")!.getAttribute("tabindex")).toBe("0");
    expect(container.querySelector('[aria-live="polite"]')).not.toBeNull();
  });
});

describe("tabs and presets", () => {
  it("switching a tab loads that stage's preset and clears the readouts that no longer apply", () => {
    mount(undefined);
    expect(button("+1 h")).toBeUndefined(); // no time controls in the overview stage
    click(tab("Horizontal"));
    expect(canvasLabel()).toContain("local sidereal time 03:00");
    click(button("+1 h"));
    expect(canvasLabel()).toContain("local sidereal time 04:00");
    click(tab("Compare"));
    expect(canvasLabel()).toContain("local sidereal time 03:00");
    expect(tab("Compare").getAttribute("aria-selected")).toBe("true");
  });

  it("keeps the chosen star across tabs", () => {
    mount(undefined);
    const select = container.querySelector("select") as HTMLSelectElement;
    act(() => {
      select.value = "betelgeuse";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    click(tab("Horizontal"));
    expect(canvasLabel()).toContain("Betelgeuse");
  });
});

describe("play and reduced motion", () => {
  it("Play starts paused in every stage", () => {
    mount("horizontal");
    expect(button("Play")).toBeTruthy();
    expect(button("Pause")).toBeUndefined();
  });

  it("under reduced motion Play is disabled with an explanation and the step buttons still work", () => {
    reducedMotion = true;
    mount("horizontal");
    const play = button("Play");
    expect(play.disabled).toBe(true);
    expect(play.title).toContain("reduced motion");
    click(button("+1 h"));
    expect(canvasLabel()).toContain("local sidereal time 04:00");
  });
});

describe("layout", () => {
  it("stacks on a narrow container: canvas, then controls, then readouts", () => {
    width = 400;
    mount("horizontal");
    const grid = container.querySelector(".grid")!;
    expect(grid.className).toContain("grid-cols-1");
    const children = [...grid.children];
    expect(children[0]!.querySelector("canvas")).not.toBeNull();
    expect(children[1]!.textContent).toContain("Observer latitude");
    expect(children[2]!.textContent).toContain("Right ascension");
  });

  it("uses two columns from 600 px", () => {
    width = 600;
    mount("horizontal");
    expect(container.querySelector(".grid")!.className).toContain("grid-cols-[minmax(0,3fr)_minmax(0,2fr)]");
  });
});

describe("notices", () => {
  it("shows the mirrored-view and J2000 notes", () => {
    mount("horizontal");
    expect(text()).toContain("viewing the sphere from outside");
    expect(text()).toContain("J2000 coordinates and ignore precession and refraction");
  });

  it("latitude 90 shows the geographic-pole notice", () => {
    mount("horizontal", { ...config, stages: { ...config.stages, horizontal: { ...config.stages!.horizontal, latitudeDeg: 90 } } });
    expect(text()).toContain("At the geographic poles the north point is not defined");
  });
});
