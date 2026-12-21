import { describe, expect, it } from "vitest";

import { LOAD_CEILING, PIXEL_SEGMENTS, isPageNavigationClick, litSegments, trickle, type ClickInfo } from "./neutrino-load";

describe("trickle", () => {
  it("always moves forward while below the ceiling, and never past it", () => {
    let progress = 0;
    for (let step = 0; step < 200; step += 1) {
      const next = trickle(progress);
      expect(next).toBeGreaterThanOrEqual(progress);
      expect(next).toBeLessThanOrEqual(LOAD_CEILING);
      progress = next;
    }
    expect(progress).toBe(LOAD_CEILING);
  });

  it("slows down as it approaches the ceiling", () => {
    expect(trickle(0.1) - 0.1).toBeGreaterThan(trickle(0.8) - 0.8);
  });

  it("recovers from nonsense", () => {
    expect(trickle(Number.NaN)).toBe(0);
    expect(trickle(-1)).toBe(0);
    expect(trickle(1)).toBe(LOAD_CEILING);
  });
});

describe("litSegments", () => {
  it("lights none at 0 and all at 1, and clamps", () => {
    expect(litSegments(0)).toBe(0);
    expect(litSegments(1)).toBe(PIXEL_SEGMENTS);
    expect(litSegments(2)).toBe(PIXEL_SEGMENTS);
    expect(litSegments(-1)).toBe(0);
    expect(litSegments(Number.NaN)).toBe(0);
  });

  it("scales to the number of boxes asked for", () => {
    expect(litSegments(0.5, 10)).toBe(5);
  });
});

describe("isPageNavigationClick", () => {
  const base: ClickInfo = {
    href: "/en/archive",
    origin: "https://example.test",
    pathname: "/en/materials",
    search: "",
    target: null,
    download: false,
    button: 0,
    modifier: false,
  };
  const click = (over: Partial<ClickInfo> = {}) => isPageNavigationClick({ ...base, ...over });

  it("counts a plain click on a link to another page of the site", () => {
    expect(click()).toBe(true);
    expect(click({ href: "https://example.test/en/about" })).toBe(true);
    expect(click({ href: "/en/materials?subject=physics" })).toBe(true);
    expect(click({ target: "_self" })).toBe(true);
  });

  it("ignores the same page, a hash on it, and an unchanged query", () => {
    expect(click({ href: "/en/materials" })).toBe(false);
    expect(click({ href: "#section" })).toBe(false);
    expect(click({ href: "/en/materials#section" })).toBe(false);
    expect(click({ pathname: "/en/archive", search: "?a=1", href: "?a=1" })).toBe(false);
  });

  it("ignores other sites, other protocols, new tabs, downloads, modifier keys and other buttons", () => {
    expect(click({ href: "https://elsewhere.test/en/archive" })).toBe(false);
    expect(click({ href: "mailto:someone@example.test" })).toBe(false);
    expect(click({ target: "_blank" })).toBe(false);
    expect(click({ download: true })).toBe(false);
    expect(click({ modifier: true })).toBe(false);
    expect(click({ button: 1 })).toBe(false);
  });

  it("ignores an href that cannot be parsed", () => {
    expect(click({ href: "http://[" })).toBe(false);
  });
});
