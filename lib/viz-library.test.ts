import { describe, expect, it, vi } from "vitest";

// "#content" is Velite's build-time output; a small fixture stands in for it.
vi.mock("#content", () => ({
  visualizations: [
    { slug: "two-circles", title: "Two circles", engine: "composed-scene", config: { canvas: { widthPx: 320, heightPx: 200 }, elements: [] } },
    { slug: "alpha", title: "Alpha", engine: "programmable-scene", config: { canvas: { widthPx: 320, heightPx: 200 }, program: { kind: "sequence", body: [] } } },
  ],
}));

import { getAllVisualizations, getVisualization, libraryRefSlug, resolveVizConfig } from "./viz-library";

type Config = Parameters<typeof resolveVizConfig>[0];

const scene = { canvas: { widthPx: 320, heightPx: 200 }, elements: [] };
const lookup = vi.fn((slug: string) =>
  slug === "two-circles" ? { engine: "composed-scene" as const, config: scene } : undefined,
);

describe("libraryRefSlug", () => {
  it("reads the slug from a library reference", () => {
    expect(libraryRefSlug({ discriminant: "library", value: { slug: "two-circles" } })).toBe("two-circles");
  });

  it("is undefined for any other engine, even one that happens to have a slug key", () => {
    expect(libraryRefSlug({ discriminant: "composed-scene", value: { slug: "two-circles" } })).toBeUndefined();
    expect(libraryRefSlug({ discriminant: "none", value: {} })).toBeUndefined();
  });

  it("is undefined for a reference with no usable slug", () => {
    expect(libraryRefSlug({ discriminant: "library", value: {} })).toBeUndefined();
    expect(libraryRefSlug({ discriminant: "library", value: { slug: "" } })).toBeUndefined();
    expect(libraryRefSlug({ discriminant: "library", value: { slug: 7 } })).toBeUndefined();
  });
});

describe("resolveVizConfig", () => {
  it("replaces a library reference with the referenced engine and config", () => {
    const resolved = resolveVizConfig({ discriminant: "library", value: { slug: "two-circles" } }, lookup);
    expect(resolved).toEqual({ discriminant: "composed-scene", value: scene });
  });

  it("returns an inline config untouched (same object) without consulting the library", () => {
    const inline: Config = { discriminant: "graph-array-stepper", value: { array: [1, 2, 3], steps: [] } };
    lookup.mockClear();
    expect(resolveVizConfig(inline, lookup)).toBe(inline);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("leaves \"none\" as none", () => {
    const none: Config = { discriminant: "none", value: {} };
    expect(resolveVizConfig(none, lookup)).toBe(none);
  });

  it("resolves a dangling reference to \"none\", which the page flags as a missing visualization", () => {
    expect(resolveVizConfig({ discriminant: "library", value: { slug: "deleted-viz" } }, lookup)).toEqual({
      discriminant: "none",
      value: {},
    });
  });

  it("resolves a malformed reference (no slug) to \"none\" without calling the lookup", () => {
    lookup.mockClear();
    expect(resolveVizConfig({ discriminant: "library", value: {} }, lookup)).toEqual({
      discriminant: "none",
      value: {},
    });
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe("the content-backed library", () => {
  it("looks a visualization up by slug", () => {
    expect(getVisualization("two-circles")?.title).toBe("Two circles");
    expect(getVisualization("nope")).toBeUndefined();
  });

  it("lists every visualization sorted by slug", () => {
    expect(getAllVisualizations().map((v) => v.slug)).toEqual(["alpha", "two-circles"]);
  });

  it("resolveVizConfig uses it by default", () => {
    expect(resolveVizConfig({ discriminant: "library", value: { slug: "alpha" } })).toMatchObject({
      discriminant: "programmable-scene",
    });
    expect(resolveVizConfig({ discriminant: "library", value: { slug: "missing" } }).discriminant).toBe("none");
  });
});
