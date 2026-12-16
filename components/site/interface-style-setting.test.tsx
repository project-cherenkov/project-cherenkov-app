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
import { InterfaceStyleSetting } from "./interface-style-setting";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
