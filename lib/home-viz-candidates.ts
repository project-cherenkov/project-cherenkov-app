import {
  getAllEditorials,
  getAllMaterials,
  resolveEditorialText,
  resolveMaterialText,
  type Subject,
} from "@/lib/content";
import { isHomeVizKey } from "@/lib/home-viz-picks";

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
  /** The authored description or summary, in its original language. */
  description?: string;
  descriptionLang: string;
  vizConfig: ReturnType<typeof getAllEditorials>[number]["vizConfig"];
}

export function getHomeVizCandidates(locale: string): HomeVizCandidate[] {
  const editorials: HomeVizCandidate[] = getAllEditorials()
    .filter((editorial) => editorial.vizConfig.discriminant !== "none")
    .map((editorial) => {
      const { text } = resolveEditorialText(editorial, locale);
      return {
        key: `${editorial.subject}/${editorial.slug}`,
        kind: "editorial",
        subject: editorial.subject,
        slug: editorial.slug,
        title: text.title,
        titleLang: text.locale,
        description: editorial.vizDescription,
        descriptionLang: editorial.language,
        vizConfig: editorial.vizConfig,
      };
    });

  const materials: HomeVizCandidate[] = getAllMaterials()
    .filter((material) => material.vizConfig.discriminant !== "none")
    .map((material) => {
      const { text } = resolveMaterialText(material, locale);
      return {
        key: `${material.subject}/${material.slug}`,
        kind: "material",
        subject: material.subject,
        slug: material.slug,
        title: text.title,
        titleLang: text.locale,
        description: material.summary,
        descriptionLang: material.language,
        vizConfig: material.vizConfig,
      };
    });

  return [...editorials, ...materials].filter((candidate) => isHomeVizKey(candidate.key));
}
