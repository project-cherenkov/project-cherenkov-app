import type { Editorial } from "#content";

import {
  getAllEditorials,
  getAllMaterials,
  resolveEditorialText,
  resolveMaterialText,
  type Subject,
} from "@/lib/content";
import { resolveEditorialViz, resolveMaterialViz } from "@/lib/viz-text";

// The visualization bank: the engines a student can try for themselves, with
// the published pages that use each one.
//
// The unit is the ENGINE (the discriminant in components/viz/viz-engine.tsx),
// not a page's visualization. Two pages that use the same engine with
// different data are one entry here, because what a student can do with them
// is the same: open the engine and set it up their own way.
//
// Two engines are deliberately not listed: `composed-scene` and
// `programmable-scene`. They are authoring tools (the scene builder writes
// them), not instruments a student explores, so the bank leaves them out even
// when a published page uses one.
//
// Built from PUBLISHED editorials and materials only (the same visibility
// rule as the sitemap and the home page). A library reference is resolved to
// its real engine before pages are grouped, so a page that points at a library
// entry counts under that entry's engine.

type VizConfig = Editorial["vizConfig"];
export type VizUsageKind = "editorial" | "material";

/** The engines the bank lists, in the fixed order of their ids (alphabetical). */
export const BANK_ENGINES = [
  "blackbody-spectrum-comparison",
  "celestial-sphere-explorer",
  "earth-precession-sandbox",
  "graph-array-stepper",
  "orbital-sandbox",
  "relative-period-sandbox",
  "trajectory-sandbox",
] as const;
export type BankEngine = (typeof BANK_ENGINES)[number];

export function isBankEngine(id: string): id is BankEngine {
  return (BANK_ENGINES as readonly string[]).includes(id);
}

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

/**
 * How one published page sets the engine up. The student can start from it.
 * Its name is the page's title.
 */
export interface VizPreset {
  /** `<kind>--<subject>--<slug>`: unique, and stable across languages. */
  id: string;
  usage: VizUsage;
  /** Already resolved (library reference followed, step notes in the page's language). */
  config: VizConfig;
  description?: string;
  descriptionLang: string;
}

export interface VizBankEntry {
  /** The engine's discriminant; also the id in the URL. */
  engine: BankEngine;
  /** Subjects of the pages that use it, distinct and alphabetical. Empty when none does. */
  subjects: Subject[];
  /** Every published page that uses the engine: editorials first, then materials. */
  usedIn: VizUsage[];
  /** One per page in `usedIn`, in the same order. */
  presets: VizPreset[];
}

/** One published page, reduced to what the bank needs. Built by `collectBankPages`. */
export interface BankPage {
  usage: VizUsage;
  /** The page's own, unresolved vizConfig (a `library` reference stays one). */
  rawConfig: VizConfig;
  /** After library resolution and translation. */
  resolved: { config: VizConfig; description?: string; lang: string };
}

export interface VizBank {
  /** Always one entry per bank engine, in `BANK_ENGINES` order. */
  entries: VizBankEntry[];
  /** `<kind>:<subject>/<slug>` of a page -> the engine its visualization uses. */
  byPage: Map<string, BankEngine>;
}

export const pageKey = (kind: VizUsageKind, subject: string, slug: string) => `${kind}:${subject}/${slug}`;

export function presetId(usage: Pick<VizUsage, "kind" | "subject" | "slug">): string {
  return `${usage.kind}--${usage.subject}--${usage.slug}`;
}

/** Pure: the bank for a list of pages. Every engine gets an entry, used or not. */
export function buildVizBank(pages: readonly BankPage[]): VizBank {
  const byEngine = new Map<BankEngine, VizPreset[]>(BANK_ENGINES.map((engine) => [engine, []]));
  const byPage = new Map<string, BankEngine>();

  for (const page of pages) {
    const { usage, rawConfig, resolved } = page;
    // Nothing to show: no visualization, or a library reference whose target is gone.
    if (rawConfig.discriminant === "none" || resolved.config.discriminant === "none") continue;
    const engine = resolved.config.discriminant;
    if (!isBankEngine(engine)) continue;
    byEngine.get(engine)!.push({
      id: presetId(usage),
      usage,
      config: resolved.config,
      description: resolved.description,
      descriptionLang: resolved.lang,
    });
    byPage.set(pageKey(usage.kind, usage.subject, usage.slug), engine);
  }

  const entries = BANK_ENGINES.map((engine): VizBankEntry => {
    // Editorials before materials; within a kind the caller's order (newest first) is kept.
    const presets = [...byEngine.get(engine)!].sort(
      (a, b) => Number(a.usage.kind === "material") - Number(b.usage.kind === "material"),
    );
    const subjects = [...new Set(presets.map((preset) => preset.usage.subject))].sort();
    return { engine, subjects, usedIn: presets.map((preset) => preset.usage), presets };
  });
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

/** Subject chips on a bank card: at most two, so the header strip never wraps into a column. */
export const VIZ_BANK_CHIPS = 2;

/** The first `max` usages of an entry and how many are left out. */
export function usagePreview(
  entry: Pick<VizBankEntry, "usedIn">,
  max: number = VIZ_BANK_PREVIEW,
): { shown: VizUsage[]; more: number } {
  return { shown: entry.usedIn.slice(0, max), more: Math.max(0, entry.usedIn.length - max) };
}

/**
 * The entries ordered alphabetically by the engine's name as the visitor reads
 * it (so Indonesian order follows the Indonesian names, not the English ids).
 */
export function sortEntriesByName(
  entries: readonly VizBankEntry[],
  nameOf: (engine: BankEngine) => string,
  locale: string,
): VizBankEntry[] {
  const collator = new Intl.Collator(locale);
  return [...entries].sort((a, b) => collator.compare(nameOf(a.engine), nameOf(b.engine)));
}

export function getVizBank(locale: string): VizBank {
  return buildVizBank(collectBankPages(locale));
}

export function getVizBankEntry(engine: string, locale: string): VizBankEntry | undefined {
  if (!isBankEngine(engine)) return undefined;
  return getVizBank(locale).entries.find((entry) => entry.engine === engine);
}
