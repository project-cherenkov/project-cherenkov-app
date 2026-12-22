import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import en from "@/messages/en/visualizations.json";
import id from "@/messages/id/visualizations.json";

// "#content" is Velite's build-time output, and lib/viz-bank imports lib/content.
vi.mock("#content", () => ({
  editorials: [],
  materials: [],
  editorialTranslations: [],
  materialTranslations: [],
  visualizations: [],
}));

import { BANK_ENGINES } from "@/lib/viz-bank";
import { hasEngineGlyph } from "./engine-glyph";

// The engines the visualization switch knows, minus the two authoring tools
// the bank leaves out on purpose. A new engine in viz-engine.tsx fails here
// until someone either lists it (BANK_ENGINES, a glyph, a name and a sentence
// in both languages) or adds it to AUTHORING_ONLY.
const AUTHORING_ONLY = ["composed-scene", "programmable-scene"];

const switchEngines = [...readFileSync(join(__dirname, "../viz/viz-engine.tsx"), "utf8").matchAll(/case\s+"([a-z-]+)"/g)]
  .map((m) => m[1]!)
  .filter((name) => name !== "none");

describe("visualization bank coverage", () => {
  it("lists every engine of the visualization switch, except the authoring-only ones", () => {
    expect([...BANK_ENGINES].sort()).toEqual(switchEngines.filter((e) => !AUTHORING_ONLY.includes(e)).sort());
  });

  for (const [lang, messages] of [["en", en], ["id", id]] as const) {
    it(`has a name, a one-sentence description and an introduction in ${lang} for each listed engine`, () => {
      const m = messages.visualizations;
      for (const engine of BANK_ENGINES) {
        expect(m.engines[engine], `${lang} name for ${engine}`).toBeTruthy();
        expect(m.engineDescriptions[engine], `${lang} description for ${engine}`).toBeTruthy();
        expect(m.engineIntros[engine], `${lang} introduction for ${engine}`).toBeTruthy();
      }
    });
  }

  it("has a glyph for every listed engine", () => {
    expect(BANK_ENGINES.filter((engine) => !hasEngineGlyph(engine))).toEqual([]);
  });
});
