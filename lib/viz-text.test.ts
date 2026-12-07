import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// "#content" is a build-time alias to Velite's output; load the generated JSON
// (run `pnpm generate` first, as CI does) so the tests use the real content.
vi.mock("#content", () => {
  const read = (name: string) => JSON.parse(readFileSync(path.resolve(process.cwd(), ".velite", name), "utf8"));
  return {
    editorials: read("editorials.json"),
    materials: read("materials.json"),
    editorialTranslations: read("editorialTranslations.json"),
    materialTranslations: read("materialTranslations.json"),
    // A library visualization the tests below reference; the real folder is
    // empty until someone saves one.
    visualizations: [
      {
        slug: "fixture-scene",
        title: "Fixture scene",
        engine: "composed-scene",
        config: { canvas: { widthPx: 320, heightPx: 200 }, elements: [] },
      },
    ],
  };
});

import { getEditorial, getMaterial, resolveEditorialText, resolveMaterialText } from "./content";
import { localizeVizConfig, resolveEditorialViz, resolveMaterialViz, stepCount, stepNoteCount } from "./viz-text";

const binary = () => getEditorial("informatics", "binary-search-on-answer")!;
const binaryMaterial = () => getMaterial("informatics", "binary-search")!;

describe("localizeVizConfig", () => {
  it("replaces the step notes by position and keeps the rest of each step", () => {
    const config = binary().vizConfig;
    const notes = ["a", "b", "c", "d"];
    const localized = localizeVizConfig(config, notes);
    const steps = (localized.value as { steps: { note: string; pointers: unknown }[] }).steps;
    expect(steps.map((s) => s.note)).toEqual(notes);
    expect(steps[0]!.pointers).toEqual((config.value as { steps: { pointers: unknown }[] }).steps[0]!.pointers);
    // The original is untouched.
    expect((config.value as { steps: { note: string }[] }).steps[0]!.note).toContain("Window");
  });

  it("returns the original when the notes do not line up, or for another engine", () => {
    const config = binary().vizConfig;
    expect(localizeVizConfig(config, ["only one"])).toBe(config);
    expect(localizeVizConfig(config, undefined)).toBe(config);
    const other = getEditorial("physics", "projectile-range-symmetry")!.vizConfig;
    expect(localizeVizConfig(other, ["x"])).toBe(other);
    expect(stepCount(other)).toBe(0);
    expect(stepNoteCount(other)).toBe(0);
  });
});

describe("resolveEditorialViz", () => {
  it("uses the translation's caption and notes for an Indonesian reader", () => {
    const editorial = binary();
    const { text } = resolveEditorialText(editorial, "id");
    const viz = resolveEditorialViz(editorial, text);
    expect(viz.lang).toBe("id");
    expect(viz.description).toContain("lower bound");
    expect(viz.description).toContain("posisi true pertama");
    const first = (viz.config.value as { steps: { note: string }[] }).steps[0]!.note;
    expect(first).toContain("Jendela [0, 8)");
  });

  it("keeps the original text, marked with its own language, for an English reader", () => {
    const editorial = binary();
    const { text } = resolveEditorialText(editorial, "en");
    const viz = resolveEditorialViz(editorial, text);
    expect(viz.lang).toBe("en");
    expect(viz.config).toBe(editorial.vizConfig);
    expect(viz.description).toBe(editorial.vizDescription);
  });
});

describe("resolveMaterialViz", () => {
  it("translates the summary and the notes together", () => {
    const material = binaryMaterial();
    const { text } = resolveMaterialText(material, "id");
    const viz = resolveMaterialViz(material, text);
    expect(viz.lang).toBe("id");
    expect(viz.description).toBe(text.summary);
    expect((viz.config.value as { steps: { note: string }[] }).steps[3]!.note).toContain("jendelanya kosong");
  });
});

describe("library references", () => {
  const libraryRef = (slug: string) => ({ discriminant: "library" as const, value: { slug } });

  it("resolves an editorial's reference to the library visualization's engine and config", () => {
    const editorial = { ...binary(), vizConfig: libraryRef("fixture-scene") };
    const { text } = resolveEditorialText(editorial, "en");
    const viz = resolveEditorialViz(editorial, text);
    expect(viz.config).toEqual({
      discriminant: "composed-scene",
      value: { canvas: { widthPx: 320, heightPx: 200 }, elements: [] },
    });
    // The caption still comes from the editorial, not the library entry.
    expect(viz.description).toBe(editorial.vizDescription);
  });

  it("resolves a material's reference too (materials gain a scene authoring path)", () => {
    const material = { ...binaryMaterial(), vizConfig: libraryRef("fixture-scene") };
    const { text } = resolveMaterialText(material, "id");
    const viz = resolveMaterialViz(material, text);
    expect(viz.config.discriminant).toBe("composed-scene");
    expect(viz.description).toBe(text.summary);
  });

  it("a translated page referencing a library scene has no step notes to swap, so it takes the translation", () => {
    const editorial = { ...binary(), vizConfig: libraryRef("fixture-scene") };
    const { text } = resolveEditorialText(editorial, "id");
    const viz = resolveEditorialViz(editorial, text);
    expect(viz.lang).toBe("id");
    expect(viz.config.discriminant).toBe("composed-scene");
  });

  it("a reference to a visualization that does not exist resolves to \"none\"", () => {
    const editorial = { ...binary(), vizConfig: libraryRef("not-in-the-library") };
    const { text } = resolveEditorialText(editorial, "en");
    expect(resolveEditorialViz(editorial, text).config.discriminant).toBe("none");
  });
});
