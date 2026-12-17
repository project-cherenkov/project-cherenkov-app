// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    ({ label: "Interface style", console: "Console", classic: "Classic (smooth)", help: "Help text" })[key] ?? key,
}));

import { INTERFACE_STYLE_STORAGE_KEY } from "@/lib/interface-style";
import { PARTICLE_SPEED_STORAGE_KEY } from "@/lib/hero-motion";
import { InterfaceStyleSetting } from "./interface-style-setting";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no ResizeObserver; the Radix slider (the particle-speed control) needs one.
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-ui");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const buttons = () => [...host.querySelectorAll("button")];

describe("InterfaceStyleSetting", () => {
  it("renders a labelled group with both choices and the help text", () => {
    const html = renderToStaticMarkup(<InterfaceStyleSetting />);
    expect(html).toContain('role="group"');
    expect(html).toContain("Console");
    expect(html).toContain("Classic (smooth)");
    expect(html).toContain("Help text");
  });

  it("shows nothing selected on the server render, so there is no wrong flash", () => {
    expect(renderToStaticMarkup(<InterfaceStyleSetting />)).not.toContain('aria-pressed="true"');
  });

  it("marks the default (console) once mounted, with nothing stored", () => {
    act(() => root.render(<InterfaceStyleSetting />));
    const [consoleBtn, classicBtn] = buttons();
    expect(consoleBtn!.getAttribute("aria-pressed")).toBe("true");
    expect(classicBtn!.getAttribute("aria-pressed")).toBe("false");
    expect(window.localStorage.getItem(INTERFACE_STYLE_STORAGE_KEY)).toBeNull();
  });

  it("choosing Classic stores it, applies data-ui and updates the buttons", () => {
    act(() => root.render(<InterfaceStyleSetting />));
    act(() => buttons()[1]!.click());
    expect(window.localStorage.getItem(INTERFACE_STYLE_STORAGE_KEY)).toBe("classic");
    expect(document.documentElement.getAttribute("data-ui")).toBe("classic");
    expect(buttons()[1]!.getAttribute("aria-pressed")).toBe("true");
    act(() => buttons()[0]!.click());
    expect(window.localStorage.getItem(INTERFACE_STYLE_STORAGE_KEY)).toBe("console");
    expect(document.documentElement.getAttribute("data-ui")).toBe("console");
  });

  it("starts from a stored classic choice", () => {
    window.localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, "classic");
    act(() => root.render(<InterfaceStyleSetting />));
    expect(buttons()[1]!.getAttribute("aria-pressed")).toBe("true");
  });

  it("follows a change made in another tab", () => {
    act(() => root.render(<InterfaceStyleSetting />));
    act(() => {
      window.localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, "classic");
      window.dispatchEvent(new StorageEvent("storage", { key: INTERFACE_STYLE_STORAGE_KEY }));
    });
    expect(buttons()[1]!.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("InterfaceStyleSetting: particle speed", () => {
  const thumb = () => host.querySelector('[role="slider"]');

  it("shows the particle speed slider while console is in effect", () => {
    act(() => root.render(<InterfaceStyleSetting />));
    expect(thumb()).not.toBeNull();
    expect(thumb()!.getAttribute("aria-valuenow")).toBe("100");
  });

  it("shows the ripple frequency slider beside it, defaulting to 24 a minute", () => {
    act(() => root.render(<InterfaceStyleSetting />));
    const sliders = [...host.querySelectorAll('[role="slider"]')];
    expect(sliders).toHaveLength(2);
    expect(sliders[1]!.getAttribute("aria-valuenow")).toBe("24");
  });

  it("does not show it in classic, and shows it again when console returns", () => {
    window.localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, "classic");
    act(() => root.render(<InterfaceStyleSetting />));
    expect(thumb()).toBeNull();
    act(() => buttons()[0]!.click());
    expect(thumb()).not.toBeNull();
  });

  it("reads a stored speed, and ignores a junk value", () => {
    window.localStorage.setItem(PARTICLE_SPEED_STORAGE_KEY, "150");
    act(() => root.render(<InterfaceStyleSetting />));
    expect(thumb()!.getAttribute("aria-valuenow")).toBe("150");
    act(() => root.unmount());
    root = createRoot(host);
    window.localStorage.setItem(PARTICLE_SPEED_STORAGE_KEY, "fast");
    act(() => root.render(<InterfaceStyleSetting />));
    expect(thumb()!.getAttribute("aria-valuenow")).toBe("100");
  });
});
