import type { Editorial } from "#content";

import {
  getAllEditorials,
  getAllMaterials,
  resolveEditorialText,
  resolveMaterialText,
  type Subject,
} from "@/lib/content";
import { getAllVisualizations, libraryRefSlug } from "@/lib/viz-library";
import { resolveEditorialViz, resolveMaterialViz, type ResolvedViz } from "@/lib/viz-text";

// The visualization bank: every visualization a reader can actually reach,
// with the pages that use it. Built from PUBLISHED editorials and materials
// only (the same visibility rule as the sitemap and the home page), so it can
// never show a draft or an unfinished library entry.
//
// Two kinds of entry:
//  - "library": a standalone visualization (content/visualizations/<slug>.json)
//    that one or more pages reference. Used in every page that references it.
//  - "inline": a visualization written inside one editorial's or material's own
//    frontmatter. It is used in exactly that one page. Listed too, so the bank
//    is not empty until somebody moves a visualization into the library.
//
// A library entry that no published page references is deliberately NOT listed:
// velite.config.ts says such an entry is invisible to readers until a page
// uses it, and a public bank must not weaken that.

type VizConfig = Editorial["vizConfig"];
export type VizBankSource = "library" | "inline";
export type VizUsageKind = "editorial" | "material";

export interface VizUsage {
  kind: VizUsageKind;
  subject: Subject;
  slug: string;
  /** In the visitor's language where the page has a translation, else the original's. */
  title: string;
  titleLang: string;
  /** Path without the locale prefix, for the locale-aware <Link>. */
  href: string;
}

export interface VizBankEntry {
  /** Used in the URL: the library slug, or `<kind>--<subject>--<slug>` for an inline one. */
  id: string;
  source: VizBankSource;
  title: string;
  /** Language of `title` when it is not the visitor's (inline entries take their page's title). */
  titleLang?: string;
  /** The real engine discriminant, never "library" or "none". */
  engine: string;
  subject?: Subject;
  /** What to render: already resolved, with step notes in the primary page's language. */
  config: VizConfig;
  description?: string;
  descriptionLang: string;
  /** Always at least one: pages that use it, editorials first, newest first. */
  usedIn: VizUsage[];
}

/** One published page, reduced to what the bank needs. Built by `collectBankPages`. */
export interface BankPage {
  usage: VizUsage;
  /** The page's own, unresolved vizConfig (a `library` reference stays one). */
  rawConfig: VizConfig;
  /** After library resolution and translation. */
  resolved: ResolvedViz;
}

export interface VizBank {
  entries: VizBankEntry[];
  /** `<kind>:<subject>/<slug>` of a page -> the id of the bank entry it uses. */
  byPage: Map<string, string>;
}

export const pageKey = (kind: VizUsageKind, subject: string, slug: string) => `${kind}:${subject}/${slug}`;

export function inlineEntryId(kind: VizUsageKind, subject: string, slug: string): string {
  return `${kind}--${subject}--${slug}`;
}

type LibraryMeta = { slug: string; title: string; subject?: Subject };

/** Pure: the bank for a list of pages and the library's metadata. */
export function buildVizBank(pages: readonly BankPage[], library: readonly LibraryMeta[]): VizBank {
  const libraryBySlug = new Map(library.map((entry) => [entry.slug, entry]));
  const shared = new Map<string, VizBankEntry>();
  const entries: VizBankEntry[] = [];
  const byPage = new Map<string, string>();

  for (const page of pages) {
    const { usage, rawConfig, resolved } = page;
    // Nothing to show: no visualization, or a library reference whose target is gone.
    if (rawConfig.discriminant === "none" || resolved.config.discriminant === "none") continue;
    const key = pageKey(usage.kind, usage.subject, usage.slug);

    const librarySlug = libraryRefSlug(rawConfig);
    if (librarySlug !== undefined) {
      const meta = libraryBySlug.get(librarySlug);
      if (!meta) continue;
      const existing = shared.get(librarySlug);
      if (existing) {
        existing.usedIn.push(usage);
      } else {
        const created: VizBankEntry = {
          id: librarySlug,
          source: "library",
          title: meta.title,
          engine: resolved.config.discriminant,
          subject: meta.subject,
          config: resolved.config,
          description: resolved.description,
          descriptionLang: resolved.lang,
          usedIn: [usage],
        };
        shared.set(librarySlug, created);
        entries.push(created);
      }
      byPage.set(key, librarySlug);
      continue;
    }

    const id = inlineEntryId(usage.kind, usage.subject, usage.slug);
    entries.push({
      id,
      source: "inline",
      title: usage.title,
      titleLang: usage.titleLang,
      engine: resolved.config.discriminant,
      subject: usage.subject,
      config: resolved.config,
      description: resolved.description,
      descriptionLang: resolved.lang,
      usedIn: [usage],
    });
    byPage.set(key, id);
  }

  // Most reused first, then by title, so the order does not depend on file order.
  entries.sort((a, b) => b.usedIn.length - a.usedIn.length || a.title.localeCompare(b.title));
  return { entries, byPage };
}

/** Every published editorial and material, in the visitor's language. */
export function collectBankPages(locale: string): BankPage[] {
  const editorials: BankPage[] = getAllEditorials().map((editorial) => {
    const { text } = resolveEditorialText(editorial, locale);
    return {
      usage: {
        kind: "editorial",
        subject: editorial.subject,
        slug: editorial.slug,
        title: text.title,
        titleLang: text.locale,
        href: `/archive/${editorial.subject}/${editorial.slug}`,
      },
      rawConfig: editorial.vizConfig,
      resolved: resolveEditorialViz(editorial, text),
    };
  });
  const materials: BankPage[] = getAllMaterials().map((material) => {
    const { text } = resolveMaterialText(material, locale);
    return {
      usage: {
        kind: "material",
        subject: material.subject,
        slug: material.slug,
        title: text.title,
        titleLang: text.locale,
        href: `/materials/${material.subject}/${material.slug}`,
      },
      rawConfig: material.vizConfig,
      resolved: resolveMaterialViz(material, text),
    };
  });
  return [...editorials, ...materials];
}

/** Rows of "used in" a bank card shows before it says there are more. */
export const VIZ_BANK_PREVIEW = 3;

/** The first `max` usages of an entry and how many are left out. */
export function usagePreview(
  entry: Pick<VizBankEntry, "usedIn">,
  max: number = VIZ_BANK_PREVIEW,
): { shown: VizUsage[]; more: number } {
  return { shown: entry.usedIn.slice(0, max), more: Math.max(0, entry.usedIn.length - max) };
}

export function getVizBank(locale: string): VizBank {
  return buildVizBank(collectBankPages(locale), getAllVisualizations());
}

export function getVizBankEntry(id: string, locale: string): VizBankEntry | undefined {
  return getVizBank(locale).entries.find((entry) => entry.id === id);
}
