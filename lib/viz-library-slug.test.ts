import { describe, expect, it } from "vitest";
import { MAX_VIZ_TITLE_LENGTH, isValidVizSlug, isValidVizTitle, slugifyTitle } from "./viz-library-slug";

describe("isValidVizSlug", () => {
  it.each(["binary-search", "a", "scene-2", "x1-y2-z3"])("accepts %s", (slug) => {
    expect(isValidVizSlug(slug)).toBe(true);
  });

  it.each(["", "Has-Caps", "two--hyphens", "-leading", "trailing-", "has space", "../escape", "a/b", "a\\b", "a.json", "under_score"])(
    "rejects %j",
    (slug) => {
      expect(isValidVizSlug(slug)).toBe(false);
    },
  );
});

describe("isValidVizTitle", () => {
  it("accepts a normal title and trims before measuring", () => {
    expect(isValidVizTitle("A title")).toBe(true);
    expect(isValidVizTitle("x".repeat(MAX_VIZ_TITLE_LENGTH))).toBe(true);
    expect(isValidVizTitle(`  ${"x".repeat(MAX_VIZ_TITLE_LENGTH)}  `)).toBe(true);
  });

  it("rejects blank and over-long titles", () => {
    expect(isValidVizTitle("   ")).toBe(false);
    expect(isValidVizTitle("x".repeat(MAX_VIZ_TITLE_LENGTH + 1))).toBe(false);
  });
});

describe("slugifyTitle", () => {
  it("produces a valid slug from ordinary titles", () => {
    expect(slugifyTitle("Binary search, step by step!")).toBe("binary-search-step-by-step");
    expect(isValidVizSlug(slugifyTitle("Binary search, step by step!"))).toBe(true);
  });

  it("returns an empty string when nothing usable is left (so the form stays disabled)", () => {
    expect(slugifyTitle("  !!! ")).toBe("");
  });
});
