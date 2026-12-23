// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
// The playground with the REAL engines: moving an engine's own control must reach
// the panel, the JSON box and the save request, without remounting the engine.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import messages from "@/messages/en";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => {
  const cache = new Map<string, any>();
  return {
    useLocale: () => "en",
    useTranslations: (namespace: string) => {
      if (!cache.has(namespace)) {
        cache.set(namespace, (key: string, params?: Record<string, unknown>) => {
          const value = `${namespace}.${key}`.split(".").reduce<any>((node, part) => node?.[part], messages);
          if (typeof value !== "string") throw new Error(`missing message ${namespace}.${key}`);
          return value.replace(/\{(\w+)\}/g, (_, name) => String(params?.[name] ?? ""));
        });
      }
      return cache.get(namespace);
    },
  };
});
vi.mock("next/dynamic", async () => {
  const React = await import("react");
  return {
    default: (load: () => Promise<any>) => {
      const Lazy = React.lazy(async () => ({ default: await load() }));
      return (props: any) => (
        <React.Suspense fallback={null}>
          <Lazy {...props} />
        </React.Suspense>
      );
    },
  };
});
vi.mock("@/lib/auth-client", () => ({ useSession: () => ({ data: { user: { id: "u1" } } }) }));
vi.mock("@/i18n/routing", () => ({ Link: ({ href, children }: any) => <a href={href}>{children}</a> }));

import { Playground, type PlaygroundPreset } from "./playground";

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as any;
  HTMLCanvasElement.prototype.getContext = (() => null) as any;
});

let root: Root | undefined;
let host: HTMLElement;
let saves: any[] = [];

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

async function mount(engine: string, presets: PlaygroundPreset[] = []) {
  saves = [];
  const usage = { count: 0, maxCount: 20, bytes: 0, maxBytes: 65536 };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        saves.push(JSON.parse(init.body as string));
        return { ok: false, status: 503, json: async () => ({ error: "unavailable" }) };
      }
      return { ok: true, status: 200, json: async () => ({ setups: [], usage }) };
    }),
  );
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(<Playground engine={engine} presets={presets} locale="en" />));
  for (let i = 0; i < 50 && !host.querySelector('[role="slider"]'); i++) await flush();
}

afterEach(() => {
  act(() => root?.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const engineFrame = () => host.querySelector<HTMLElement>("[data-viz-frame]")!;
const json = () => JSON.parse(host.querySelector<HTMLTextAreaElement>("textarea")!.value);
const field = (label: string) => {
  const found = [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label) && !engineFrame().contains(l));
  if (!found) throw new Error(`no panel field "${label}"`);
  return document.getElementById(found.getAttribute("for")!) as HTMLInputElement;
};
const slider = (name: string) => {
  const found = [...engineFrame().querySelectorAll<HTMLElement>('[role="slider"]')].find((s) =>
    s.getAttribute("aria-label")?.startsWith(name) || s.closest("[aria-label]")?.getAttribute("aria-label")?.startsWith(name),
  );
  if (!found) throw new Error(`no engine slider "${name}"`);
  return found;
};
const key = (target: Element, name: string) =>
  act(() => void target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true })));
const click = (target: Element) => act(() => void (target as HTMLElement).click());
const button = (text: string, within: ParentNode = host) =>
  [...within.querySelectorAll("button")].find((b) => b.textContent?.trim() === text || b.getAttribute("aria-label") === text)!;
const type = (input: HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

async function savedConfig() {
  type(field("Name for this setup"), "mine");
  click(button("Save as new"));
  await flush();
  return saves.at(-1).config;
}

const t = messages.viz as Record<string, string>;
const panel = messages.visualizations.playground.engines;

describe("the engines' own controls reach the playground", () => {
  const rows: [string, string, () => Element, string, (c: any) => unknown, string][] = [
    ["trajectory-sandbox", "speed", () => slider(t.trajectorySpeedName!), "ArrowRight", (c) => c.initial.speed, "Starting speed"],
    ["trajectory-sandbox", "angle", () => slider(t.trajectoryAngleName!), "ArrowRight", (c) => c.initial.angleDeg, "Starting angle"],
    ["trajectory-sandbox", "launch handle", () => slider(t.trajectoryHandleLabel!), "ArrowUp", (c) => c.initial.angleDeg, "Starting angle"],
    ["orbital-sandbox", "eccentricity", () => slider(t.orbitalEccentricityName!), "ArrowRight", (c) => c.eccentricity, "Eccentricity"],
    ["orbital-sandbox", "mass ratio", () => slider(t.orbitalMassRatioName!), "ArrowRight", (c) => c.massRatio, "Planet-to-star mass ratio"],
    ["blackbody-spectrum-comparison", "temperature", () => slider(t.blackbodyTemperature!), "ArrowRight", (c) => c.temperatureK, "Starting temperature"],
    ["relative-period-sandbox", "sidereal rotation", () => slider(t.relativePeriodSiderealRotation!), "ArrowRight", (c) => c.siderealRotationDays, "Earth's rotation period"],
    ["relative-period-sandbox", "Earth's orbit", () => slider(t.relativePeriodEarthOrbitPeriod!), "ArrowRight", (c) => c.earthOrbitPeriodDays, "Earth's orbital period"],
  ];

  it.each(rows)("%s: %s", async (engine, _name, control, press, read, label) => {
    await mount(engine);
    const before = engineFrame();
    const start = read(json());
    key(control(), press);
    const value = read(json()) as number;
    expect(value).not.toBe(start);
    expect(Number(field(label).value)).toBe(value);
    expect(engineFrame()).toBe(before);
    expect(read(await savedConfig())).toBe(value);
  });

  it("relative-period-sandbox: mode, then that mode's two periods", async () => {
    await mount("relative-period-sandbox");
    const before = engineFrame();
    const select = before.querySelector("select")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, "planetary-orbits");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(json().mode).toBe("planetary-orbits");
    for (const [name, k, label] of [
      [t.relativePeriodPeriodA!, "periodADays", "Orbital period of planet A"],
      [t.relativePeriodPeriodB!, "periodBDays", "Orbital period of planet B"],
    ] as const) {
      const start = json()[k];
      key(slider(name), "ArrowRight");
      expect(json()[k]).not.toBe(start);
      expect(Number(field(label).value)).toBe(json()[k]);
    }
    expect(engineFrame()).toBe(before);
    expect(await savedConfig()).toMatchObject({ mode: "planetary-orbits" });
  });

  it("does not remount the engine when a preset with a caption becomes Custom", async () => {
    const preset: PlaygroundPreset = {
      id: "p",
      name: "P",
      kind: "editorial",
      config: { discriminant: "blackbody-spectrum-comparison", value: { temperatureK: 6000 } } as any,
      description: "A caption.",
    };
    await mount("blackbody-spectrum-comparison", [preset]);
    const select = field("Setup") as unknown as HTMLSelectElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, "preset:p");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    for (let i = 0; i < 50 && !host.querySelector('[role="slider"]'); i++) await flush();
    const before = engineFrame();
    key(slider(t.blackbodyTemperature!), "ArrowRight");
    expect(select.value).toBe("custom");
    expect(engineFrame()).toBe(before);
  });

  it("celestial: tabs, sliders, camera and resets, keeping all five views", async () => {
    await mount("celestial-sphere-explorer");
    type(field(panel["celestial-sphere-explorer"].controls.yaw), "40");
    for (let i = 0; i < 50 && !host.querySelector('[role="tab"]'); i++) await flush();
    const tab = [...engineFrame().querySelectorAll<HTMLElement>('[role="tab"]')].find((e) => e.textContent === t.celestialStageHorizontal)!;
    const before = engineFrame();
    act(() => void tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
    expect(json().defaultStage).toBe("horizontal");
    expect(Object.keys(json().stages).sort()).toEqual(["compare", "ecliptic", "equatorial", "horizontal", "overview"]);

    key(slider(t.celestialLatitude!), "ArrowRight");
    expect(json().stages.horizontal.latitudeDeg).toBe(-6);
    expect(Number(field("Observer latitude").value)).toBe(-6);

    key(engineFrame().querySelector("canvas")!, "ArrowLeft");
    const yaw = json().stages.horizontal.camera.yawDeg;
    expect(Number(field("Camera turn").value)).toBe(yaw);

    // Reset goes back to what the engine opened with, not to the values just captured.
    click(button(t.celestialResetView!, engineFrame()));
    expect(json().stages.horizontal.camera.yawDeg).not.toBe(yaw);

    click(button(t.celestialStepForward!, engineFrame()));
    expect(json().stages.horizontal.lstMinutes).toBe(240);
    expect(field("Local sidereal time: hours").value).toBe("4");
    click(button(t.celestialResetTime!, engineFrame()));
    expect(json().stages.horizontal.lstMinutes).toBe(180);

    expect(engineFrame()).toBe(before);
    expect(await savedConfig()).toMatchObject({ defaultStage: "horizontal" });
  });

  it("celestial: refuses 75 minutes instead of rolling it into the next hour", async () => {
    await mount("celestial-sphere-explorer");
    type(field("Local sidereal time: minutes"), "75");
    expect(json()).toEqual({});
    expect(host.textContent).toContain("Use a value from 0 to 59.");
  });
});

describe("the stepper generates a walk-through from what the student types", () => {
  it("applies an array on Enter, writes notes and saves them", async () => {
    await mount("graph-array-stepper");
    for (let i = 0; i < 50 && !host.querySelector("[data-viz-frame] svg"); i++) await flush();
    expect(json().steps[0].note).toContain("Window [0, 8)");
    type(field("Array"), "1, 4, 9, 16, 25");
    expect(json().array).toHaveLength(8); // not applied while typing
    key(field("Array"), "Enter");
    expect(json()).toMatchObject({ array: [1, 4, 9, 16, 25], generator: { id: "lower-bound", target: 10 } });
    expect(json().steps.at(-1).note).toContain("The answer is 3");
    expect((await savedConfig()).steps.at(-1).note).toContain("first value ≥ 10");
    type(field("Array"), "5, 2");
    key(field("Array"), "Enter");
    expect(host.textContent).toContain("ascending order");
    expect(json().array).toEqual([1, 4, 9, 16, 25]);
  });
});
