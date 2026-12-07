import { editorialTranslations, materialTranslations, updates, visualizations, editorials as allEditorials, materials as allMaterials } from "./.velite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";

import { isBlackbodySpectrumComparisonConfig } from "./components/viz/blackbody-spectrum-comparison/types";
import { isRelativePeriodSandboxConfig } from "./components/viz/relative-period-sandbox/types";
import { isGraphArrayStepperConfig } from "./components/viz/graph-array-stepper/types";
import { isComposedSceneConfig } from "./components/viz/composed-scene/types";
import { isProgrammableSceneConfig } from "./components/viz/programmable-scene/types";
import { isValidVizSlug } from "./lib/viz-library-slug";
import { isCelestialSphereExplorerConfig, stagesOf, type CelestialSphereExplorerConfig } from "./components/viz/celestial-sphere-explorer/types";
import { checkPlacements, findInteractiveTags } from "./lib/interactive-placements";
import { isSafePracticeUrl } from "./lib/practice-links";
import { SUBJECTS } from "./lib/subjects";
import { getTopicLocation } from "./lib/syllabus";
import { vizEngines } from "./velite.config";

// Materials and editorials point at syllabus topics by id. A typo would not
// fail the Velite build — the page would just silently detach from the
// syllabus — so this is the guard. (Keystatic's topic <select> makes typos
// unlikely through the CMS; hand-edited MDX is what this catches.)
const root = process.cwd();

function readAll(kind: "materials" | "editorials") {
  const files: { subject: string; slug: string; data: Record<string, unknown> }[] = [];
  for (const subject of SUBJECTS) {
    let names: string[] = [];
    try {
      names = readdirSync(join(root, "content", kind, subject)).filter((f) => f.endsWith(".mdx") && !/\.(en|id)\.mdx$/.test(f));
    } catch {
      continue; // no content for this subject yet
    }
    for (const name of names) {
      const { data } = matter(readFileSync(join(root, "content", kind, subject, name), "utf-8"));
      files.push({ subject, slug: name.replace(/\.mdx$/, ""), data });
    }
  }
  return files;
}

describe("materials ↔ syllabus integrity", () => {
  const materials = readAll("materials");

  it("ships at least one material (the starter), so the flow is demonstrable", () => {
    expect(materials.length).toBeGreaterThan(0);
  });

  it("every material's frontmatter subject matches its folder", () => {
    for (const m of materials) expect(m.data.subject, `${m.subject}/${m.slug}`).toBe(m.subject);
  });

  it("every material points at a topic that exists in its subject's syllabus", () => {
    for (const m of materials) {
      expect(getTopicLocation(m.subject, String(m.data.topic)), `${m.subject}/${m.slug} → ${m.data.topic}`).toBeDefined();
    }
  });

  it("at most one material per topic", () => {
    const seen = new Set<string>();
    for (const m of materials) {
      const key = `${m.subject}:${m.data.topic}`;
      expect(seen.has(key), `two materials claim ${key}`).toBe(false);
      seen.add(key);
    }
  });
});

describe("editorials ↔ syllabus integrity", () => {
  it("any syllabusTopic set on an editorial exists in its subject's syllabus", () => {
    for (const e of readAll("editorials")) {
      const topic = e.data.syllabusTopic;
      if (!topic) continue; // optional; Keystatic writes "" for none
      expect(getTopicLocation(e.subject, String(topic)), `${e.subject}/${e.slug} → ${topic}`).toBeDefined();
    }
  });
});

// A material's visualization is optional, but a configured one must be valid:
// an invalid config would only fail at render time, on the reader's screen.
describe("materials ↔ visualization integrity", () => {
  for (const m of readAll("materials")) {
    const viz = m.data.vizConfig as { discriminant?: string; value?: unknown } | undefined;
    if (!viz || viz.discriminant === "none") continue;
    it(`${m.subject}/${m.slug} uses a known engine with a config that engine accepts`, () => {
      expect(vizEngines as readonly string[]).toContain(viz.discriminant);
      if (viz.discriminant === "graph-array-stepper") {
        expect(isGraphArrayStepperConfig(viz.value)).toBe(true);
      }
      if (viz.discriminant === "relative-period-sandbox") {
        expect(isRelativePeriodSandboxConfig(viz.value)).toBe(true);
      }
      if (viz.discriminant === "celestial-sphere-explorer") {
        expect(isCelestialSphereExplorerConfig(viz.value)).toBe(true);
      }
    });
  }
});

// A material may place its visualization several times, each with a stage. A
// stage that the config lacks would only show as an error on the reader's
// screen, and the same stage twice is almost certainly a paste mistake.
describe("materials ↔ <Interactive /> placements", () => {
  for (const m of readAll("materials")) {
    const raw = readFileSync(join(root, "content", "materials", m.subject, `${m.slug}.mdx`), "utf-8");
    const body = matter(raw).content;
    const { tags, problems } = findInteractiveTags(body);
    if (tags.length === 0 && problems.length === 0) continue;
    it(`${m.subject}/${m.slug} places its tags validly`, () => {
      const viz = m.data.vizConfig as { discriminant?: string; value?: unknown } | undefined;
      const hasStages = viz?.discriminant === "celestial-sphere-explorer" && isCelestialSphereExplorerConfig(viz.value);
      const offered = hasStages ? stagesOf(viz!.value as CelestialSphereExplorerConfig) : null;
      expect([...problems, ...checkPlacements(tags, offered)]).toEqual([]);
    });
  }
});

// The two sidereal-period pages share one engine but pose different questions,
// so each is locked to its own mode.
describe("sidereal-period pages are mode-locked", () => {
  const cfg = (kind: "materials" | "editorials", slug: string) => {
    const entry = readAll(kind).find((x) => x.slug === slug);
    const viz = entry?.data.vizConfig as { value?: Record<string, unknown> } | undefined;
    return viz?.value;
  };
  it("the material opens in planetary-orbits with no mode switch", () => {
    const v = cfg("materials", "sidereal-synodic-periods");
    expect(v?.mode).toBe("planetary-orbits");
    expect(v?.allowModeSwitch).toBe(false);
  });
  it("the editorial opens in earth-day with no mode switch", () => {
    const v = cfg("editorials", "why-a-sidereal-day-is-shorter");
    expect(v?.mode).toBe("earth-day");
    expect(v?.allowModeSwitch).toBe(false);
  });
});

// An editorial's visualization must use a known engine, and the engines whose
// configs are hand-written in frontmatter must pass their own type guard: an
// invalid one would only show as a config error on the reader's screen.
describe("editorials ↔ visualization integrity", () => {
  for (const e of readAll("editorials")) {
    const viz = e.data.vizConfig as { discriminant?: string; value?: unknown } | undefined;
    if (!viz) continue;
    it(`${e.subject}/${e.slug} uses a known engine`, () => {
      expect(vizEngines as readonly string[]).toContain(viz.discriminant);
    });
    if (viz.discriminant === "relative-period-sandbox") {
      it(`${e.subject}/${e.slug} has a config the relative-period engine accepts`, () => {
        expect(isRelativePeriodSandboxConfig(viz.value)).toBe(true);
      });
    }
    if (viz.discriminant === "blackbody-spectrum-comparison") {
      it(`${e.subject}/${e.slug} has a config the blackbody engine accepts`, () => {
        expect(isBlackbodySpectrumComparisonConfig(viz.value)).toBe(true);
      });
    }
  }
});

// The visualization library (content/visualizations/*.json). Editorials and
// materials point at an entry by slug; a typo or a deleted file would not fail
// the Velite build — the page would just show "visualization missing" — so
// this is the guard, same reasoning as the syllabus-topic checks above.
describe("visualization library integrity", () => {
  const slugs = new Set(visualizations.map((v) => v.slug));

  it("every library file has a valid slug", () => {
    for (const v of visualizations) expect(isValidVizSlug(v.slug), v.slug).toBe(true);
  });

  for (const v of visualizations) {
    it(`${v.slug} has a config its engine accepts`, () => {
      if (v.engine === "composed-scene") expect(isComposedSceneConfig(v.config)).toBe(true);
      if (v.engine === "programmable-scene") expect(isProgrammableSceneConfig(v.config)).toBe(true);
      if (v.engine === "graph-array-stepper") expect(isGraphArrayStepperConfig(v.config)).toBe(true);
      if (v.engine === "relative-period-sandbox") expect(isRelativePeriodSandboxConfig(v.config)).toBe(true);
      if (v.engine === "blackbody-spectrum-comparison") expect(isBlackbodySpectrumComparisonConfig(v.config)).toBe(true);
      if (v.engine === "celestial-sphere-explorer") expect(isCelestialSphereExplorerConfig(v.config)).toBe(true);
    });
  }

  const referencing = [
    ...allEditorials.map((e) => ({ kind: "editorial", id: `${e.subject}/${e.slug}`, status: e.status, config: e.vizConfig })),
    ...allMaterials.map((m) => ({ kind: "material", id: `${m.subject}/${m.slug}`, status: m.status, config: m.vizConfig })),
  ].filter((item) => item.config.discriminant === "library");

  for (const item of referencing) {
    it(`${item.kind} ${item.id} references a library visualization that exists`, () => {
      // Read straight from the value (not via lib/viz-library, which needs the
      // "#content" alias that this file avoids by importing ./.velite directly).
      const slug = (item.config.value as { slug?: unknown }).slug;
      expect(typeof slug, "a library reference needs a string value.slug").toBe("string");
      expect(slugs.has(slug as string), `no content/visualizations/${slug}.json`).toBe(true);
    });
  }
});

describe("editorials ↔ practice links and solutions", () => {
  const editorials = readAll("editorials");

  it("every practice link is https with a valid checked-on date", () => {
    for (const e of editorials) {
      const links = (e.data.practiceLinks ?? []) as { title?: unknown; url?: unknown; checkedOn?: unknown }[];
      for (const link of links) {
        const where = `${e.subject}/${e.slug} → ${String(link.url)}`;
        expect(isSafePracticeUrl(String(link.url)), where).toBe(true);
        expect(Number.isNaN(Date.parse(String(link.checkedOn))), `${where} checkedOn`).toBe(false);
        expect(String(link.title ?? "").length, `${where} title`).toBeGreaterThan(0);
      }
    }
  });

  it("every <Solution> tag is closed (an unclosed one would swallow the page)", () => {
    for (const e of editorials) {
      const raw = readFileSync(join(root, "content", "editorials", e.subject, `${e.slug}.mdx`), "utf-8");
      const open = (raw.match(/^<Solution>\s*$/gm) ?? []).length;
      const close = (raw.match(/^<\/Solution>\s*$/gm) ?? []).length;
      expect(open, `${e.subject}/${e.slug}`).toBe(close);
    }
  });
});

// --- Docs -----------------------------------------------------------------------
// Docs are one MDX file per page per language under content/docs/<locale>/.
// English is the source of truth; these checks keep the set coherent without
// needing a Velite build (frontmatter is read straight from the files).
describe("docs integrity", () => {
  const docsRoot = join(root, "content", "docs");
  const locales = readdirSync(docsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  function readDocs(locale: string) {
    return readdirSync(join(docsRoot, locale))
      .filter((name) => name.endsWith(".mdx"))
      .map((name) => {
        const raw = readFileSync(join(docsRoot, locale, name), "utf-8");
        const parsed = matter(raw);
        return { locale, slug: name.replace(/\.mdx$/, ""), data: parsed.data, body: parsed.content };
      });
  }

  const english = readDocs("en");
  const englishSlugs = new Set(english.map((doc) => doc.slug));
  const sections = ["start", "reading", "contributing"];

  it("ships English documentation (the source language)", () => {
    expect(english.length).toBeGreaterThan(0);
  });

  it("only uses locale folders the site actually serves", () => {
    for (const locale of locales) expect(["en", "id"], locale).toContain(locale);
  });

  it("every translation has an English original (so it can't create an orphan page)", () => {
    for (const locale of locales.filter((l) => l !== "en")) {
      for (const doc of readDocs(locale)) {
        expect(englishSlugs.has(doc.slug), `${locale}/${doc.slug} has no English original`).toBe(true);
      }
    }
  });

  it("frontmatter is complete and within the limits the pages and meta tags assume", () => {
    for (const locale of locales) {
      for (const doc of readDocs(locale)) {
        const where = `${locale}/${doc.slug}`;
        expect(typeof doc.data.title, `${where} title`).toBe("string");
        expect(String(doc.data.title).length, `${where} title length`).toBeLessThanOrEqual(100);
        expect(typeof doc.data.description, `${where} description`).toBe("string");
        expect(String(doc.data.description).length, `${where} description length`).toBeLessThanOrEqual(200);
        expect(sections, `${where} section`).toContain(doc.data.section);
      }
    }
  });

  it("slugs are URL-safe", () => {
    for (const doc of english) expect(doc.slug, doc.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("no doc body starts its own <h1> (the page title is the h1)", () => {
    for (const doc of english) {
      const withoutFences = doc.body.replace(/```[\s\S]*?```/g, "");
      expect(/^# /m.test(withoutFences), `${doc.slug} has a top-level heading`).toBe(false);
    }
  });

  it("every internal /docs/... link resolves to a real page", () => {
    for (const locale of locales) {
      for (const doc of readDocs(locale)) {
        for (const match of doc.body.matchAll(/\]\((\/docs\/[^)#\s]+)/g)) {
          const slug = match[1]!.replace("/docs/", "");
          expect(englishSlugs.has(slug), `${locale}/${doc.slug} links to missing /docs/${slug}`).toBe(true);
        }
      }
    }
  });
});

// A translation's step notes must line up with the original's steps, one entry
// per step, and exist only where the original has notes to translate.
function expectNotesLineUp(label: string, config: { discriminant: string; value?: unknown }, notes: string[] | undefined) {
  const steps =
    config.discriminant === "graph-array-stepper"
      ? ((config.value as { steps: { note?: string }[] }).steps ?? [])
      : [];
  const hasNotes = steps.some((step) => step.note);
  if (!hasNotes) {
    expect(notes, `${label}: has no step notes to translate`).toBeUndefined();
    return;
  }
  expect(notes, `${label}: vizNotes`).toBeDefined();
  expect(notes!.length, `${label}: one vizNotes entry per step`).toBe(steps.length);
  steps.forEach((step, index) => {
    if (step.note) expect(notes![index], `${label}: note for step ${index + 1}`).toBeTruthy();
  });
}

describe("translations and updates", () => {
  it("every editorial and material translation has an original with the same subject and slug", () => {
    for (const t of editorialTranslations) {
      expect(
        allEditorials.some((e) => e.subject === t.subject && e.slug === t.slug && e.language !== t.locale),
        `editorial translation ${t.subject}/${t.slug}.${t.locale}`,
      ).toBe(true);
    }
    for (const t of materialTranslations) {
      expect(
        allMaterials.some((m) => m.subject === t.subject && m.slug === t.slug && m.language !== t.locale),
        `material translation ${t.subject}/${t.slug}.${t.locale}`,
      ).toBe(true);
    }
  });

  // Reader-facing text that lives in the original's frontmatter (the caption
  // and the step notes) has to be translated with it, or a translated page
  // would show English captions and notes (lib/viz-text.ts).
  it("every translation carries the visualization text its original has", () => {
    for (const t of editorialTranslations) {
      const original = allEditorials.find((e) => e.subject === t.subject && e.slug === t.slug)!;
      const label = `editorial translation ${t.subject}/${t.slug}.${t.locale}`;
      if (original.vizDescription !== undefined) expect(t.vizDescription, `${label}: vizDescription`).toBeTruthy();
      else expect(t.vizDescription, `${label}: has no caption to translate`).toBeUndefined();
      expectNotesLineUp(label, original.vizConfig, t.vizNotes);
    }
    for (const t of materialTranslations) {
      const original = allMaterials.find((m) => m.subject === t.subject && m.slug === t.slug)!;
      expectNotesLineUp(`material translation ${t.subject}/${t.slug}.${t.locale}`, original.vizConfig, t.vizNotes);
    }
  });

  it("every published editorial, material, update and documentation page exists in Indonesian", () => {
    const hasId = (language: string, translations: { locale: string }[]) =>
      language === "id" || translations.some((t) => t.locale === "id");
    for (const e of allEditorials) {
      if (e.status !== "published" || e.tags.includes("fixture")) continue;
      const versions = editorialTranslations.filter((t) => t.subject === e.subject && t.slug === e.slug);
      expect(hasId(e.language, versions), `editorial ${e.subject}/${e.slug}`).toBe(true);
    }
    for (const m of allMaterials) {
      if (m.status !== "published") continue;
      const versions = materialTranslations.filter((t) => t.subject === m.subject && t.slug === m.slug);
      expect(hasId(m.language, versions), `material ${m.subject}/${m.slug}`).toBe(true);
    }
    for (const u of updates.filter((entry) => entry.isOriginal)) {
      expect(
        updates.some((entry) => entry.slug === u.slug && entry.locale === "id") || u.locale === "id",
        `update ${u.slug}`,
      ).toBe(true);
    }
    const docsRoot = join(root, "content", "docs");
    const idDocs = new Set(readdirSync(join(docsRoot, "id")));
    for (const name of readdirSync(join(docsRoot, "en"))) expect(idDocs.has(name), `docs/${name}`).toBe(true);
  });

  it("every update has exactly one original with a date and a type, and no orphan translation", () => {
    const slugs = new Set(updates.map((u) => u.slug));
    for (const slug of slugs) {
      const versions = updates.filter((u) => u.slug === slug);
      const originals = versions.filter((u) => u.isOriginal);
      expect(originals, slug).toHaveLength(1);
      expect(originals[0]!.date, slug).toBeDefined();
      expect(originals[0]!.type, slug).toBeDefined();
      const locales = versions.map((u) => u.locale);
      expect(new Set(locales).size, `${slug}: one version per language`).toBe(locales.length);
    }
  });

  it("no content uses the retired status \"archived\"", () => {
    for (const e of allEditorials) expect(e.status).not.toBe("archived");
    for (const m of allMaterials) expect(m.status).not.toBe("archived");
  });
});
