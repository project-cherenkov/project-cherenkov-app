import { describe, expect, it, vi } from "vitest";

vi.mock("#content", () => ({ editorials: [], materials: [], editorialTranslations: [], materialTranslations: [], visualizations: [] }));

import { editorials, materials } from "../../.velite";
import { getPlaygroundSpec } from "./specs";
import { validateFull } from "./validate";

// A published setup must be one a student can save as it is: otherwise the first
// change made with the engine's own controls produces a setup the server refuses.
describe("published setups", () => {
  it("all pass the playground's full checks", () => {
    for (const page of [...editorials, ...materials]) {
      const spec = getPlaygroundSpec(page.vizConfig.discriminant);
      if (spec) expect(validateFull(spec, page.vizConfig.value), page.slug).toEqual([]);
    }
  });
});
