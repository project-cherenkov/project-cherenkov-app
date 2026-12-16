import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EngineGlyph, hasEngineGlyph } from "./engine-glyph";

describe("EngineGlyph", () => {
  it("draws nothing for an editorial with no visualization", () => {
    expect(renderToStaticMarkup(<EngineGlyph engine="none" />)).toBe("");
  });

  it("draws nothing, not an empty box, for an engine nobody has drawn an icon for yet", () => {
    expect(hasEngineGlyph("brand-new-engine")).toBe(false);
    expect(renderToStaticMarkup(<EngineGlyph engine="brand-new-engine" />)).toBe("");
  });

  it("draws an icon for every engine the visualization switch knows, so a new engine fails here and prompts someone to draw one", () => {
    const source = readFileSync(join(__dirname, "../viz/viz-engine.tsx"), "utf8");
    const engines = [...source.matchAll(/case\s+"([a-z-]+)"/g)].map((m) => m[1]!).filter((name) => name !== "none");
    expect(engines.length).toBeGreaterThanOrEqual(8);
    expect(engines.filter((name) => !hasEngineGlyph(name))).toEqual([]);
  });
});
