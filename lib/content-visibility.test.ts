import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// "#content" is a build-time alias to Velite's output, which Vite doesn't
// resolve. Load the generated JSON (run `pnpm generate` first, as CI does
// before `pnpm build`) so these tests run against the real content files.
vi.mock("#content", () => {
  const read = (name: string) =>
    JSON.parse(readFileSync(path.resolve(process.cwd(), ".velite", name), "utf8"));
  return {
    editorials: read("editorials.json"),
    materials: read("materials.json"),
    visualizations: read("visualizations.json"),
  };
});

import {
  filterEditorials,
  getAllEditorials,
  getAllMaterials,
  getArchiveFacets,
  getEditorial,
  isDraftEditorial,
} from "@/lib/content";
import { isIndexableEditorial } from "@/lib/seo";

const FIXTURE = ["informatics", "programmable-scene-fixture"] as const;

describe("published / draft visibility", () => {
  it("the programmable scene fixture is draft", () => {
    expect(isDraftEditorial(...FIXTURE)).toBe(true);
  });

  it("public helpers never return draft editorials", () => {
    expect(getAllEditorials().every((e) => e.status === "published")).toBe(true);
    expect(getEditorial(...FIXTURE)).toBeUndefined();
    expect(filterEditorials({}).some((e) => e.slug === FIXTURE[1])).toBe(false);
  });

  it("includeDrafts (editors only) returns them", () => {
    expect(getAllEditorials({ includeDrafts: true }).some((e) => e.slug === FIXTURE[1])).toBe(true);
    expect(getEditorial(...FIXTURE, { includeDrafts: true })?.status).toBe("draft");
    expect(filterEditorials({}, { includeDrafts: true }).length).toBeGreaterThan(
      filterEditorials({}).length,
    );
  });

  it("archive facets follow the same visibility", () => {
    const fixture = getEditorial(...FIXTURE, { includeDrafts: true })!;
    const publicFacets = getArchiveFacets();
    const editorFacets = getArchiveFacets({}, { includeDrafts: true });
    // The fixture's principle is its own; it only shows up for editors.
    expect(publicFacets.principles).not.toContain(fixture.principle);
    expect(editorFacets.principles).toContain(fixture.principle);
  });

  it("public material list is published-only", () => {
    expect(getAllMaterials().every((m) => m.status === "published")).toBe(true);
  });

  it("a draft editorial is never indexable, whatever its author", () => {
    expect(isIndexableEditorial({ tags: [], authors: ["Renee"], status: "draft" })).toBe(false);
    expect(isIndexableEditorial({ tags: [], authors: ["Renee"], status: "published" })).toBe(true);
  });

  it("the binary search editorial is authored by Sofwan", () => {
    const editorial = getAllEditorials().find((e) => e.slug === "binary-search-on-answer");
    expect(editorial?.authors).toEqual(["Sofwan"]);
  });
});
