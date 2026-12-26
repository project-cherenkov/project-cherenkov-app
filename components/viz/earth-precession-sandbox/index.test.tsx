// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

import { EarthPrecessionSandbox } from "./index";
import type { EarthPrecessionSandboxConfig } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const render = (config: EarthPrecessionSandboxConfig, onValuesChange = vi.fn()) => {
  act(() => root.render(<EarthPrecessionSandbox config={config} onValuesChange={onValuesChange} />));
  return onValuesChange;
};
const press = (key: string) =>
  act(() => {
    container.querySelector('[role="slider"]')!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
const button = () => [...container.querySelectorAll("button")].find((b) => b.textContent === "reset")!;

describe("EarthPrecessionSandbox", () => {
  it("material: no zodiac language, no toggle, and reports nothing on mount", () => {
    const report = render({ mode: "material", elapsedYears: 0 });
    expect(container.querySelector('input[type="checkbox"]')).toBeNull();
    expect(container.textContent).not.toMatch(/Signs|Equinox|Vernal/);
    expect(container.textContent).toContain("precessionTorque");
    expect(report).not.toHaveBeenCalled();
  });

  it("editorial: toggle and equinox drift, no torque cue", () => {
    render({ mode: "editorial", epochOffsetYears: -2000, showTropicalSigns: true });
    expect(container.textContent).toContain("+27.78°");
    expect(container.textContent).toContain("precessionTropicalSigns");
    expect(container.textContent).toContain("precessionVirgoSign");
    expect(container.textContent).not.toContain("precessionTorque");
  });

  it("reports slider and toggle changes, and Reset restores the starting values", () => {
    const report = render({ mode: "editorial", epochOffsetYears: 0, showTropicalSigns: true });
    press("ArrowLeft");
    expect(report).toHaveBeenLastCalledWith({ epochOffsetYears: -10 });
    const box = container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    act(() => box.click());
    expect(report).toHaveBeenLastCalledWith({ showTropicalSigns: false });
    act(() => button().click());
    expect(report).toHaveBeenLastCalledWith({ epochOffsetYears: 0, showTropicalSigns: true });
    expect(box.checked).toBe(true);
  });

  it("plays forward without reporting, and the slider stops playback", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const report = render({ mode: "editorial", epochOffsetYears: 0, showTropicalSigns: true });
    const find = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);
    act(() => find("play")!.click());
    act(() => frames.shift()!(0));
    act(() => frames.shift()!(1000));
    expect(container.textContent).toContain("-27.78°");
    expect(report).not.toHaveBeenCalled();
    press("ArrowRight");
    expect(find("play")).toBeDefined();
  });

  it("falls back to the material presentation for a config the guard refuses", () => {
    render({ mode: "editorial" } as EarthPrecessionSandboxConfig);
    expect(container.textContent).toContain("precessionSkyMaterial");
  });
});
