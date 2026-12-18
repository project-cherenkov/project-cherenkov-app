import { Eyebrow } from "@/components/site/eyebrow";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo-metadata";
import { getAllEditorials, getAllMaterials, localizeEditorial, localizeMaterial } from "@/lib/content";
import { buildSubjectCoverage } from "@/lib/library";
import { getAllSyllabi, localize } from "@/lib/syllabus";
import { pageShellClasses } from "@/components/ui/page-shell";
import { cardClasses, interactiveCardClasses, unitClasses } from "@/components/ui/card";
import { materialIdFor } from "@/lib/edition";
import { CardHeadStrip } from "@/components/site/card-strips";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "materials" });
  return pageMetadata({
    locale,
    path: "/materials",
    title: t("title"),
    description: t("description"),
  });
}

// Same shape as the syllabus (subject → section → topic), because materials
// ARE the syllabus broken down — only sections that have a material show up.
export default async function MaterialsIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("materials");
  const ts = await getTranslations("syllabus");
  const materials = getAllMaterials().map((material) => localizeMaterial(material, locale));
  const editorials = getAllEditorials().map((editorial) => localizeEditorial(editorial, locale));
  // Console style only: MAT-NNN ids, derived from the published list (lib/edition.ts).
  const published = getAllMaterials();

  return (
    <div className={pageShellClasses("wide") + " py-10"}>
      <Eyebrow text={t("eyebrow")} />
      <h1 className="mt-2 text-3xl font-bold text-foreground">{t("title")}</h1>
      <p className="mt-2 max-w-2xl text-foreground/75">{t("description")}</p>

      <div className="mt-8 space-y-10">
        {getAllSyllabi().map((syllabus) => {
          const coverage = buildSubjectCoverage(syllabus, materials, editorials);
          // One card per material, in syllabus order. A material on a subtopic
          // is listed after its parent topic's own, labelled "Topic › Subtopic".
          const withMaterial = coverage.sections
            .map((entry) => ({
              section: entry.section,
              items: entry.topics.flatMap((topic) => [
                ...(topic.material
                  ? [{ key: topic.topic.id, material: topic.material, label: localize(topic.topic.name, locale) }]
                  : []),
                ...topic.subtopics.flatMap((sub) =>
                  sub.material
                    ? [
                        {
                          key: sub.subtopic.id,
                          material: sub.material,
                          label: `${localize(topic.topic.name, locale)} › ${localize(sub.subtopic.name, locale)}`,
                        },
                      ]
                    : [],
                ),
              ]),
            }))
            .filter((entry) => entry.items.length > 0);

          return (
            <section key={syllabus.subject} id={syllabus.subject} aria-labelledby={`${syllabus.subject}-heading`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
                <h2 id={`${syllabus.subject}-heading`} className="text-xl font-semibold text-foreground">
                  {ts(`subjects.${syllabus.subject}`)}
                </h2>
                <p className="label-code">
                  {t("coverage", {
                    covered: coverage.coveredTopicCount,
                    total: coverage.topicCount,
                  })}{" "}
                  ·{" "}
                  <Link
                    href={`/syllabus/${syllabus.subject}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {t("viewSyllabus")}
                  </Link>
                </p>
              </div>

              {withMaterial.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  {t("emptyForSubject")}
                </p>
              ) : (
                <div className="mt-4 space-y-6">
                  {withMaterial.map(({ section, items }) => (
                    <div key={section.id}>
                      <h3 className="heading-section mb-2 text-lg">{localize(section.name, locale)}</h3>
                      <ul className="grid gap-3 sm:grid-cols-2">
                        {items.map(({ key, material, label }) => {
                          const materialId = materialIdFor(material, published);
                          return (
                            <li key={key}>
                              <Link
                                href={`/materials/${syllabus.subject}/${material.slug}`}
                                className={`group flex h-full min-w-0 flex-col p-4 ${cardClasses} ${interactiveCardClasses} ${unitClasses} ui-unit-card`}
                              >
                                {/* Header strip: console only (hidden in classic). The
                                    tag is the subject, which is true of every card. */}
                                {materialId ? <CardHeadStrip id={materialId} tag={ts(`subjects.${syllabus.subject}`)} /> : null}
                                <div className="ui-unit-body">
                                  <span className="ui-title block font-semibold text-foreground group-hover:underline">
                                    {material.title}
                                  </span>
                                  <span className="mt-1 block text-sm text-foreground/75">
                                    {label}
                                  </span>
                                </div>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
