import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo-metadata";
import { getAllEditorials, getAllMaterials } from "@/lib/content";
import { buildSubjectCoverage } from "@/lib/library";
import { getAllSyllabi } from "@/lib/syllabus";
import { pageShellClasses } from "@/components/ui/page-shell";
import { cardClasses, interactiveCardClasses } from "@/components/ui/card";
import { COVERAGE_CELLS, coverageCells } from "@/lib/coverage-meter";
import { Eyebrow } from "@/components/site/eyebrow";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "syllabus" });
  return pageMetadata({
    locale,
    path: "/syllabus",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function SyllabusIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("syllabus");
  const tNav = await getTranslations("nav");
  const materials = getAllMaterials();
  const editorials = getAllEditorials();

  return (
    <div className={pageShellClasses("wide") + " py-10"}>
      <Eyebrow text={t("eyebrow")} />
      <h1 className="mt-2 text-3xl font-bold text-foreground">{t("title")}</h1>
      <p className="mt-2 max-w-2xl text-foreground/75">{t("description")}</p>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {getAllSyllabi().map((syllabus) => {
          const coverage = buildSubjectCoverage(syllabus, materials, editorials);
          const empty = coverage.materialCount === 0 && coverage.editorialCount === 0;
          const sources = syllabus.sources.map((source) => source.short).join(" · ");
          return (
            <Link
              key={syllabus.subject}
              href={`/syllabus/${syllabus.subject}`}
              className={`group ui-rack flex flex-col ${cardClasses} p-5 ${interactiveCardClasses}`}
            >
              {/* Console (Rack): the exam sources and the word "Syllabus" sit on a
                  left rail. Decoration only: the sources are still real text in
                  the body (visually hidden in console) and the subject name is
                  the heading. Hidden, and out of the accessibility tree, in classic. */}
              <div aria-hidden="true" className="ui-rack-rail ui-caps hidden ui-show-flex">
                <span className="ui-id">{sources}</span>
                <span>{tNav("syllabus")}</span>
              </div>
              <div className="ui-rack-col contents">
              <span className="ui-dup label-code text-cherenkov-blue-800 dark:text-cherenkov-blue-pastel">
                {t(`subjects.${syllabus.subject}`)}
              </span>
              <h2 className="mt-2 text-xl font-semibold text-foreground group-hover:underline">
                {t(`subjects.${syllabus.subject}`)}
              </h2>
              <p className="mt-1 text-sm text-foreground/75">
                {t(`descriptions.${syllabus.subject}`)}
              </p>
              <p className="ui-vh mt-1 text-xs text-muted-foreground">
                {syllabus.sources.map((source) => source.short).join(", ")}
              </p>
              {empty ? (
                <p className="ui-coming mt-4 border-t border-border pt-4 text-sm text-muted-foreground">
                  {t("counts.coming")}
                </p>
              ) : (
                <>
                  <ul className="ui-stats mt-4 grid grid-cols-3 gap-2 border-t border-border pt-4 text-xs text-foreground">
                    <li className="ui-stat">{t("counts.topics", { count: coverage.topicCount })}</li>
                    <li className="ui-stat">{t("counts.materials", { count: coverage.materialCount })}</li>
                    <li className="ui-stat">{t("counts.editorials", { count: coverage.editorialCount })}</li>
                  </ul>
                  <div
                    className="ui-meter-host mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
                    role="img"
                    aria-label={t("coverage.label", { covered: coverage.coveredTopicCount, total: coverage.topicCount })}
                  >
                    <div
                      className="ui-meter-bar h-full rounded-full bg-brand"
                      style={{ width: `${coverage.topicCount ? Math.round((coverage.coveredTopicCount / coverage.topicCount) * 100) : 0}%` }}
                    />
                    {/* Console: the same number as 20 cells (rounded to 5%, never
                        empty or full by rounding; the label above is exact). */}
                    <span aria-hidden="true" className="ui-meter hidden ui-show-grid">
                      {Array.from({ length: COVERAGE_CELLS }, (_, cell) => (
                        <i key={cell} data-on={cell < coverageCells(coverage.coveredTopicCount, coverage.topicCount)} />
                      ))}
                    </span>
                  </div>
                </>
              )}
              <span className="ui-action mt-4 text-sm font-medium text-brand group-hover:underline">
                {t("open")} <span aria-hidden="true">›</span>
              </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
