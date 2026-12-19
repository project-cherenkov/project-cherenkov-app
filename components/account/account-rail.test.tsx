// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AccountRail } from "./account-rail";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ITEMS = [
  { id: "section-profile", label: "Profile" },
  { id: "section-appearance", label: "Appearance" },
  { id: "section-danger", label: "Delete", danger: true },
];

let root: Root | null = null;
let host: HTMLElement | null = null;

function mount() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(<AccountRail items={ITEMS} label="Sections" />));
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("AccountRail", () => {
  it("renders a link per section, in order, with no current item and no observer", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const el = mount();
    const links = [...el.querySelectorAll("a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["#section-profile", "#section-appearance", "#section-danger"]);
    expect(links.some((a) => a.hasAttribute("aria-current"))).toBe(false);
  });

  it("marks the first section in view as the current location", () => {
    let callback: IntersectionObserverCallback = () => {};
    class FakeObserver {
      constructor(cb: IntersectionObserverCallback) {
        callback = cb;
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    for (const item of ITEMS) {
      const section = document.createElement("section");
      section.id = item.id;
      document.body.appendChild(section);
    }
    const el = mount();
    act(() => {
      callback(
        [{ isIntersecting: true, target: document.getElementById("section-appearance")! } as unknown as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    const current = [...el.querySelectorAll("a")].filter((a) => a.getAttribute("aria-current") === "location");
    expect(current.map((a) => a.getAttribute("href"))).toEqual(["#section-appearance"]);
  });

  it("sets the danger link apart and numbers the items decoratively", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const el = mount();
    expect(el.querySelector('li[data-danger="true"]')).toBeTruthy();
    expect(el.querySelectorAll('.ui-index[aria-hidden="true"]').length).toBe(3);
    expect([...el.querySelectorAll(".ui-index")].map((n) => n.textContent)).toEqual(["01", "02", "03"]);
  });
});
