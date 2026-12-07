import { visualizations, type Editorial, type Visualization } from "#content";

// The visualization library: standalone visualizations that editorials and
// materials reference by slug, instead of each carrying its own copy inside
// frontmatter. See the `visualizations` collection in velite.config.ts.
//
// The reference lives in the existing vizConfig field:
//     vizConfig: { discriminant: library, value: { slug: "my-viz" } }
// and is resolved HERE, once, before anything renders. Every engine, the
// <Interactive /> placement logic and the home carousel only ever see a real
// { discriminant: <engine>, value: <config> }, so none of them changed.

type VizConfig = Editorial["vizConfig"];

export const LIBRARY_DISCRIMINANT = "library" as const;

export function getAllVisualizations(): Visualization[] {
  return [...visualizations].sort((a, b) => a.slug.localeCompare(b.slug));
}

export function getVisualization(slug: string): Visualization | undefined {
  return visualizations.find((v) => v.slug === slug);
}

/** The slug a `library` vizConfig points at, or undefined for any other / malformed config. */
export function libraryRefSlug(config: VizConfig): string | undefined {
  if (config.discriminant !== LIBRARY_DISCRIMINANT) return undefined;
  const slug = (config.value as { slug?: unknown }).slug;
  return typeof slug === "string" && slug.length > 0 ? slug : undefined;
}

// A reference that points nowhere (typo'd slug, file deleted) resolves to
// "none", which the editorial page already shows as the flagged "this
// visualization is missing" notice rather than a blank gap. The same case is
// also caught at test time (content-integrity.test.ts), so it should never
// reach a reader.
const MISSING: VizConfig = { discriminant: "none", value: {} };

/**
 * `config` with a library reference replaced by the referenced visualization's
 * engine and config. Any non-library config is returned untouched (same
 * object), so inline visualizations are unaffected. `lookup` is injectable so
 * this is testable without Velite's generated content.
 */
export function resolveVizConfig(
  config: VizConfig,
  lookup: (slug: string) => Pick<Visualization, "engine" | "config"> | undefined = getVisualization,
): VizConfig {
  if (config.discriminant !== LIBRARY_DISCRIMINANT) return config;
  const slug = libraryRefSlug(config);
  if (slug === undefined) return MISSING;
  const found = lookup(slug);
  if (!found) return MISSING;
  return { discriminant: found.engine, value: found.config };
}
