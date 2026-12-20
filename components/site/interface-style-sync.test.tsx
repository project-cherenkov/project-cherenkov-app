// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let mockLocale = "en";
vi.mock("next-intl", () => ({ useLocale: () => mockLocale }));

import { INTERFACE_STYLE_STORAGE_KEY } from "@/lib/interface-style";
import { InterfaceStyleSync } from "./interface-style-sync";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-ui");
  mockLocale = "en";
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("InterfaceStyleSync", () => {
  it("applies the stored choice on pages that do not show the setting", () => {
    window.localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, "classic");
    act(() => root.render(<InterfaceStyleSync />));
    expect(document.documentElement.getAttribute("data-ui")).toBe("classic");
  });

  it("restores data-ui after <html> is replaced by a language switch", () => {
    window.localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, "console");
    act(() => root.render(<InterfaceStyleSync />));
    expect(document.documentElement.getAttribute("data-ui")).toBe("console");

    // What the locale navigation does: the new element has no data-ui.
    document.documentElement.removeAttribute("data-ui");
    mockLocale = "id";
    act(() => root.render(<InterfaceStyleSync />));
    expect(document.documentElement.getAttribute("data-ui")).toBe("console");
  });

  it("follows a change made in another tab", () => {
    window.localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, "console");
    act(() => root.render(<InterfaceStyleSync />));
    window.localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, "classic");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: INTERFACE_STYLE_STORAGE_KEY }));
    });
    expect(document.documentElement.getAttribute("data-ui")).toBe("classic");
  });
});
