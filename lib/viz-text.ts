import type { Editorial, Material } from "#content";
import type { EditorialText, MaterialText } from "@/lib/content";
import { resolveVizConfig } from "@/lib/viz-library";

// The reader-facing words that live in an item's frontmatter rather than its
// body: an editorial's visualization caption (`vizDescription`) and the notes
// under each step of a step-through visualization. A translation file can
// carry both (`vizDescription`, `vizNotes`), so a translated page shows
// translated visualization text instead of English inside an Indonesian page.
//
// `vizNotes` lines up with the original's `steps` by position, one entry per
// step; an empty string keeps that step without a note.

type VizConfig = Editorial["vizConfig"];

// The config's `value` is validated by the engine's own schema at build time;
// here only the step list is needed.
interface StepLike {
  note?: string;
  [key: string]: unknown;
}
function stepsOf(config: VizConfig): StepLike[] {
  if (config.discriminant !== "graph-array-stepper") return [];
  const steps = (config.value as { steps?: unknown }).steps;
  return Array.isArray(steps) ? (steps as StepLike[]) : [];
}

export interface ResolvedViz {
  config: VizConfig;
  /** The caption to show, when the item has one. */
  description?: string;
  /** Language of `description` and the step notes. */
  lang: string;
}

/** How many steps carry a note; 0 for every other kind of visualization. */
export function stepNoteCount(config: VizConfig): number {
  return stepsOf(config).filter((step) => Boolean(step.note)).length;
}

/** Number of steps in a step-through visualization, or 0. */
export function stepCount(config: VizConfig): number {
  return stepsOf(config).length;
}

/** `config` with its step notes replaced by `notes`; unchanged if they do not line up. */
export function localizeVizConfig(config: VizConfig, notes: readonly string[] | undefined): VizConfig {
  if (!notes || config.discriminant !== "graph-array-stepper") return config;
  const steps = stepsOf(config);
  if (notes.length !== steps.length) return config;
  return {
    ...config,
    value: {
      ...(config.value as object),
      steps: steps.map((step, index) => (notes[index] ? { ...step, note: notes[index] } : step)),
    },
  };
}

// All or nothing: a translation either supplies every piece of visualization
// text the original has, or the original's text is shown as it is (and marked
// with its own language), so a page never mixes the two.
export function resolveEditorialViz(editorial: Editorial, text: EditorialText): ResolvedViz {
  // A `library` reference becomes the referenced visualization's real engine +
  // config here, before step notes or anything else looks at it.
  const baseConfig = resolveVizConfig(editorial.vizConfig);
  const original: ResolvedViz = {
    config: baseConfig,
    description: editorial.vizDescription,
    lang: editorial.language,
  };
  if (text.isOriginal) return original;
  const needsDescription = editorial.vizDescription !== undefined;
  const needsNotes = stepNoteCount(baseConfig) > 0;
  if ((needsDescription && text.vizDescription === undefined) || (needsNotes && text.vizNotes === undefined)) {
    return original;
  }
  return {
    config: localizeVizConfig(baseConfig, text.vizNotes),
    description: text.vizDescription ?? editorial.vizDescription,
    lang: text.locale,
  };
}

// A material's caption is its summary, which every translation has, so only
// the step notes can be missing.
export function resolveMaterialViz(material: Material, text: MaterialText): ResolvedViz {
  const baseConfig = resolveVizConfig(material.vizConfig);
  const original: ResolvedViz = { config: baseConfig, description: material.summary, lang: material.language };
  if (text.isOriginal) return original;
  if (stepNoteCount(baseConfig) > 0 && text.vizNotes === undefined) return original;
  return {
    config: localizeVizConfig(baseConfig, text.vizNotes),
    description: text.summary,
    lang: text.locale,
  };
}
