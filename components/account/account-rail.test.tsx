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
  it("renders a link per section, in order", () => {
    place({ "section-profile": 0, "section-appearance": 500, "section-danger": 900 });
    const el = mount();
    const links = [...el.querySelectorAll("a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["#section-profile", "#section-appearance", "#section-danger"]);
  });

  /** Sections at the given tops (px from the viewport top), as the browser would report them. */
  function place(tops: Record<string, number>) {
    for (const item of ITEMS) {
      const section = document.createElement("section");
      section.id = item.id;
      const top = tops[item.id] ?? 0;
      section.getBoundingClientRect = () => ({ top, bottom: top + 400 }) as DOMRect;
      document.body.appendChild(section);
    }
  }
  function currentOf(el: HTMLElement) {
    return [...el.querySelectorAll("a")]
      .filter((a) => a.getAttribute("aria-current") === "location")
      .map((a) => a.getAttribute("href"));
  }
  function setScroll(y: number, innerHeight: number, scrollHeight: number) {
    vi.stubGlobal("scrollY", y);
    vi.stubGlobal("innerHeight", innerHeight);
    Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: scrollHeight });
  }

  it("marks the last section whose top has passed the reading line", () => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => (cb(0), 1));
    setScroll(400, 800, 3000);
    place({ "section-profile": -300, "section-appearance": 100, "section-danger": 700 });
    const el = mount();
    expect(currentOf(el)).toEqual(["#section-appearance"]);
  });

  it("does not keep the previous section when a link lands the next one at the offset", () => {
    setScroll(400, 800, 3000);
    // The previous section's tail is still on screen; the target sits at the scroll offset (89px).
    place({ "section-profile": -500, "section-appearance": 89, "section-danger": 700 });
    const el = mount();
    expect(currentOf(el)).toEqual(["#section-appearance"]);
  });

  it("falls back to the first section above the first one", () => {
    setScroll(0, 800, 3000);
    place({ "section-profile": 300, "section-appearance": 900, "section-danger": 1500 });
    const el = mount();
    expect(currentOf(el)).toEqual(["#section-profile"]);
  });

  it("marks the last section at the bottom of the page even if it never reaches the line", () => {
    setScroll(2200, 800, 3000);
    place({ "section-profile": -2000, "section-appearance": -900, "section-danger": 400 });
    const el = mount();
    expect(currentOf(el)).toEqual(["#section-danger"]);
  });

  it("follows scrolling and clicks", () => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => (cb(0), 1));
    setScroll(0, 800, 3000);
    const tops = { "section-profile": 100, "section-appearance": 900, "section-danger": 1500 };
    place(tops);
    const el = mount();
    expect(currentOf(el)).toEqual(["#section-profile"]);
    for (const item of ITEMS) {
      const section = document.getElementById(item.id)!;
      const before = tops[item.id as keyof typeof tops];
      section.getBoundingClientRect = () => ({ top: before - 900, bottom: before - 500 }) as DOMRect;
    }
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(currentOf(el)).toEqual(["#section-appearance"]);
    act(() => {
      el.querySelector<HTMLAnchorElement>('a[href="#section-danger"]')!.click();
    });
    expect(currentOf(el)).toEqual(["#section-danger"]);
  });

  it("sets the danger link apart and numbers the items decoratively", () => {
    const el = mount();
    expect(el.querySelector('li[data-danger="true"]')).toBeTruthy();
    expect(el.querySelectorAll('.ui-index[aria-hidden="true"]').length).toBe(3);
    expect([...el.querySelectorAll(".ui-index")].map((n) => n.textContent)).toEqual(["01", "02", "03"]);
  });
});
