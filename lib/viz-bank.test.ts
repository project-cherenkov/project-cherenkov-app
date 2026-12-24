import { describe, expect, it, vi } from "vitest";

// "#content" is Velite's build-time output. buildVizBank is pure, so empty collections will do.
vi.mock("#content", () => ({
  editorials: [],
  materials: [],
  editorialTranslations: [],
  materialTranslations: [],
  visualizations: [],
}));

import {
  BANK_ENGINES,
  buildVizBank,
  isBankEngine,
  pageKey,
  presetId,
  sortEntriesByName,
  usagePreview,
  type BankPage,
} from "./viz-bank";

type Config = BankPage["rawConfig"];

const orbit: Config = { discriminant: "orbital-sandbox", value: {} };
const scene: Config = { discriminant: "composed-scene", value: {} };
const none: Config = { discriminant: "none", value: {} };
const stepper: Config = { discriminant: "graph-array-stepper", value: { steps: [] } };
const ref = (slug: string): Config => ({ discriminant: "library", value: { slug } });

function page(
  kind: "editorial" | "material",
  slug: string,
  rawConfig: Config,
  resolvedConfig: Config = rawConfig,
  subject: "physics" | "astronomy" | "informatics" = "physics",
): BankPage {
  const folder = kind === "editorial" ? "archive" : "materials";
  return {
    usage: { kind, subject, slug, title: `Title ${slug}`, titleLang: "en", href: `/${folder}/${subject}/${slug}` },
    rawConfig,
    resolved: { config: resolvedConfig, description: `About ${slug}`, lang: "en" },
  };
}


describe("buildVizBank", () => {
  it("always has one entry per bank engine, in id order, even with no pages", () => {
    const { entries, byPage } = buildVizBank([]);
    expect(entries.map((e) => e.engine)).toEqual([...BANK_ENGINES]);
    expect(entries.every((e) => e.usedIn.length === 0 && e.presets.length === 0 && e.subjects.length === 0)).toBe(true);
    expect(byPage.size).toBe(0);
    expect([...BANK_ENGINES]).toEqual([...BANK_ENGINES].sort());
  });

  it("groups pages by engine, whatever data each page gives it", () => {
    const a = page("editorial", "a", stepper);
    const b = page("material", "b", stepper);
    const c = page("editorial", "c", orbit);
    const { entries, byPage } = buildVizBank([a, b, c]);
    const stepperEntry = entries.find((e) => e.engine === "graph-array-stepper")!;
    expect(stepperEntry.usedIn.map((u) => u.slug)).toEqual(["a", "b"]);
    expect(entries.find((e) => e.engine === "orbital-sandbox")!.usedIn.map((u) => u.slug)).toEqual(["c"]);
    expect(byPage.get(pageKey("material", "physics", "b"))).toBe("graph-array-stepper");
  });

  it("makes one preset per page, named by the page and carrying that page's resolved config", () => {
    const first = page("editorial", "a", stepper);
    const { entries } = buildVizBank([first]);
    const entry = entries.find((e) => e.engine === "graph-array-stepper")!;
    expect(entry.presets).toHaveLength(1);
    expect(entry.presets[0]).toMatchObject({
      id: presetId(first.usage),
      usage: { title: "Title a" },
      config: stepper,
      description: "About a",
    });
  });

  it("counts a page that references a library entry under the entry's real engine", () => {
    const { entries } = buildVizBank([page("editorial", "e1", ref("orbit"), orbit), page("material", "m1", ref("orbit"), orbit)]);
    expect(entries.find((e) => e.engine === "orbital-sandbox")!.usedIn).toHaveLength(2);
    expect(entries.find((e) => e.engine === "orbital-sandbox")!.presets[0]!.config).toBe(orbit);
  });

  it("skips pages with no visualization and references whose target is gone", () => {
    const bank = buildVizBank([page("editorial", "plain", none), page("editorial", "broken", ref("missing"), none)]);
    expect(bank.entries.every((e) => e.usedIn.length === 0)).toBe(true);
    expect(bank.byPage.size).toBe(0);
  });

  it("does not list the scene engines, even when a published page uses one", () => {
    const bank = buildVizBank([page("editorial", "s", scene)]);
    expect(bank.entries.map((e) => e.engine)).not.toContain("composed-scene");
    expect(bank.byPage.size).toBe(0);
    expect(isBankEngine("composed-scene")).toBe(false);
    expect(isBankEngine("programmable-scene")).toBe(false);
    expect(isBankEngine("orbital-sandbox")).toBe(true);
  });

  it("lists editorials before materials and keeps the given order within a kind", () => {
    const { entries } = buildVizBank([
      page("material", "m1", stepper),
      page("editorial", "e1", stepper),
      page("material", "m2", stepper),
      page("editorial", "e2", stepper),
    ]);
    expect(entries.find((e) => e.engine === "graph-array-stepper")!.usedIn.map((u) => u.slug)).toEqual(["e1", "e2", "m1", "m2"]);
  });

  it("gives the distinct subjects of the pages that use the engine, alphabetically", () => {
    const { entries } = buildVizBank([
      page("editorial", "a", stepper, stepper, "physics"),
      page("editorial", "b", stepper, stepper, "informatics"),
      page("material", "c", stepper, stepper, "physics"),
    ]);
    expect(entries.find((e) => e.engine === "graph-array-stepper")!.subjects).toEqual(["informatics", "physics"]);
  });
});

describe("sortEntriesByName", () => {
  it("orders by the name the visitor reads, not by the id", () => {
    const { entries } = buildVizBank([]);
    const names: Record<string, string> = {
      "blackbody-spectrum-comparison": "Z last",
      "celestial-sphere-explorer": "B",
      "earth-precession-sandbox": "F",
      "graph-array-stepper": "A first",
      "orbital-sandbox": "D",
      "relative-period-sandbox": "C",
      "trajectory-sandbox": "E",
    };
    const sorted = sortEntriesByName(entries, (engine) => names[engine]!, "en");
    expect(sorted.map((e) => e.engine)).toEqual([
      "graph-array-stepper",
      "celestial-sphere-explorer",
      "relative-period-sandbox",
      "orbital-sandbox",
      "trajectory-sandbox",
      "earth-precession-sandbox",
      "blackbody-spectrum-comparison",
    ]);
  });
});

describe("usagePreview", () => {
  const usage = (n: number) => ({ kind: "editorial" as const, subject: "physics" as const, slug: `p${n}`, title: `P${n}`, titleLang: "en", href: `/archive/physics/p${n}` });
  const entryWith = (n: number) => ({ usedIn: Array.from({ length: n }, (_, i) => usage(i)) });

  it("shows everything up to the limit and reports nothing left over", () => {
    for (const n of [1, 2, 3]) {
      const { shown, more } = usagePreview(entryWith(n));
      expect(shown).toHaveLength(n);
      expect(more).toBe(0);
    }
  });

  it("shows three and counts the rest when there are more", () => {
    const { shown, more } = usagePreview(entryWith(7));
    expect(shown.map((u) => u.slug)).toEqual(["p0", "p1", "p2"]);
    expect(more).toBe(4);
  });
});
