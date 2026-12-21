import {
  getAllEditorials,
  getAllMaterials,
  resolveEditorialText,
  resolveMaterialText,
  type Subject,
} from "@/lib/content";
import { isHomeVizKey } from "@/lib/home-viz-picks";
import { getVizBank, pageKey } from "@/lib/viz-bank";
import { resolveEditorialViz, resolveMaterialViz } from "@/lib/viz-text";

// What the home hero can show: every published editorial or material that has
// a visualization. Built on the server and passed to the client picker as
// plain data, so it never keeps its own copy of a visualization's configuration.
export interface HomeVizCandidate {
  /** "<subject>/<slug>", the identity a pick is saved under. */
  key: string;
  kind: "editorial" | "material";
  subject: Subject;
  slug: string;
  /** In the page's language when the content has a translation, else the original's. */
  title: string;
  titleLang: string;
  /** The description or summary, in `descriptionLang` (the translation's language when it has one). */
  description?: string;
  descriptionLang: string;
  vizConfig: ReturnType<typeof getAllEditorials>[number]["vizConfig"];
  /** The visualization bank entry this page's visualization belongs to. */
  bankId?: string;
  /** How many published pages use that visualization (1 unless it is shared). */
  usedInCount?: number;
}

export function getHomeVizCandidates(locale: string): HomeVizCandidate[] {
  const bank = getVizBank(locale);
  const bankInfo = (kind: "editorial" | "material", subject: string, slug: string) => {
    const bankId = bank.byPage.get(pageKey(kind, subject, slug));
    const usedInCount = bank.entries.find((entry) => entry.id === bankId)?.usedIn.length ?? 1;
    return { bankId, usedInCount };
  };
  const editorials: HomeVizCandidate[] = getAllEditorials()
    .filter((editorial) => editorial.vizConfig.discriminant !== "none")
    .map((editorial) => {
      const { text } = resolveEditorialText(editorial, locale);
      const viz = resolveEditorialViz(editorial, text);
      return {
        key: `${editorial.subject}/${editorial.slug}`,
        kind: "editorial",
        subject: editorial.subject,
        slug: editorial.slug,
        title: text.title,
        titleLang: text.locale,
        description: viz.description,
        descriptionLang: viz.lang,
        vizConfig: viz.config,
        ...bankInfo("editorial", editorial.subject, editorial.slug),
      };
    });

  const materials: HomeVizCandidate[] = getAllMaterials()
    .filter((material) => material.vizConfig.discriminant !== "none")
    .map((material) => {
      const { text } = resolveMaterialText(material, locale);
      const viz = resolveMaterialViz(material, text);
      return {
        key: `${material.subject}/${material.slug}`,
        kind: "material",
        subject: material.subject,
        slug: material.slug,
        title: text.title,
        titleLang: text.locale,
        description: viz.description,
        descriptionLang: viz.lang,
        vizConfig: viz.config,
        ...bankInfo("material", material.subject, material.slug),
      };
    });

  // Filtered again AFTER resolution: a library reference passes the checks
  // above (it is not "none") but resolves to "none" if its target is gone.
  return [...editorials, ...materials]
    .filter((candidate) => candidate.vizConfig.discriminant !== "none")
    .filter((candidate) => isHomeVizKey(candidate.key));
}
