import { describe, expect, it, vi } from "vitest";

// "#content" is Velite's build-time output. buildVizBank is pure, so empty collections will do.
vi.mock("#content", () => ({
  editorials: [],
  materials: [],
  editorialTranslations: [],
  materialTranslations: [],
  visualizations: [],
}));

import { buildVizBank, inlineEntryId, pageKey, usagePreview, type BankPage } from "./viz-bank";

type Config = BankPage["rawConfig"];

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

const orbit: Config = { discriminant: "orbital-sandbox", value: {} };

describe("buildVizBank", () => {
  it("gives a page with its own visualization one inline entry that is used in that page only", () => {
    const { entries, byPage } = buildVizBank([page("editorial", "a", stepper)], []);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: inlineEntryId("editorial", "physics", "a"),
      source: "inline",
      title: "Title a",
      engine: "graph-array-stepper",
    });
    expect(entries[0]!.usedIn.map((u) => u.href)).toEqual(["/archive/physics/a"]);
    expect(byPage.get(pageKey("editorial", "physics", "a"))).toBe(entries[0]!.id);
  });

  it("merges every page that references one library visualization into a single entry", () => {
    const bank = buildVizBank(
      [page("editorial", "e1", ref("orbit"), orbit), page("material", "m1", ref("orbit"), orbit)],
      [{ slug: "orbit", title: "Orbit sandbox", subject: "astronomy" }],
    );
    expect(bank.entries).toHaveLength(1);
    const entry = bank.entries[0]!;
    expect(entry).toMatchObject({ id: "orbit", source: "library", title: "Orbit sandbox", engine: "orbital-sandbox" });
    expect(entry.usedIn.map((u) => u.href)).toEqual(["/archive/physics/e1", "/materials/physics/m1"]);
    expect(bank.byPage.get(pageKey("editorial", "physics", "e1"))).toBe("orbit");
    expect(bank.byPage.get(pageKey("material", "physics", "m1"))).toBe("orbit");
  });

  it("skips pages with no visualization and references whose target is gone", () => {
    const bank = buildVizBank(
      [
        page("editorial", "plain", none),
        page("editorial", "broken", ref("missing"), none),
        page("editorial", "unknown-slug", ref("not-in-library"), orbit),
      ],
      [{ slug: "orbit", title: "Orbit sandbox" }],
    );
    expect(bank.entries).toEqual([]);
    expect(bank.byPage.size).toBe(0);
  });

  it("never lists a library entry that no page uses", () => {
    const bank = buildVizBank([], [{ slug: "unfinished", title: "Unfinished" }]);
    expect(bank.entries).toEqual([]);
  });

  it("puts the most reused entries first, then sorts by title", () => {
    const bank = buildVizBank(
      [
        page("editorial", "zeta", stepper),
        page("editorial", "alpha", stepper),
        page("editorial", "e1", ref("orbit"), orbit),
        page("material", "m1", ref("orbit"), orbit),
      ],
      [{ slug: "orbit", title: "Orbit sandbox" }],
    );
    expect(bank.entries.map((e) => e.id)).toEqual([
      "orbit",
      inlineEntryId("editorial", "physics", "alpha"),
      inlineEntryId("editorial", "physics", "zeta"),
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
