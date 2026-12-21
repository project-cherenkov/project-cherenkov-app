import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Eyebrow } from "@/components/site/eyebrow";
import { Chip } from "@/components/ui/chip";
import { cardClasses, interactiveCardClasses, unitClasses } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageShellClasses } from "@/components/ui/page-shell";
import { Link } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo-metadata";
import { getVizBank } from "@/lib/viz-bank";

// Titles used in the card's "used in" preview. The rest are counted, not listed:
// the entry's own page has the full list.
const PREVIEW_USAGES = 3;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "visualizations" });
  return pageMetadata({
    locale,
    path: "/visualizations",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function VisualizationBankPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("visualizations");
  const tSubjects = await getTranslations("syllabus.subjects");
  const { entries } = getVizBank(locale);
  const other = (lang: string | undefined) => (lang === undefined || lang === locale ? undefined : lang);

  return (
    <div className={pageShellClasses("wide") + " py-10"}>
      <Eyebrow text={t("eyebrow")} />
      <h1 className="mt-2 text-3xl font-bold text-foreground">{t("title")}</h1>
      <p className="mt-2 text-foreground/75">{t("description")}</p>
      <p className="mt-2 text-sm text-muted-foreground">{t("count", { count: entries.length })}</p>

      {entries.length === 0 ? (
        <div className="mt-6">
          <EmptyState>{t("empty")}</EmptyState>
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => (
            <li key={entry.id} className="min-w-0">
              <Link
                href={`/visualizations/${entry.id}`}
                className={`flex h-full min-w-0 flex-col p-5 ${cardClasses} ${interactiveCardClasses} ${unitClasses} ui-unit-card`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {entry.subject ? (
                    <Chip variant="subject" className="label-code text-brand">
                      {tSubjects(entry.subject)}
                    </Chip>
                  ) : null}
                  <Chip variant="outline" className="label-code text-foreground">
                    {t(entry.source === "library" ? "sourceLibrary" : "sourceInline")}
                  </Chip>
                </div>
                <h2 lang={other(entry.titleLang)} className="mt-3 text-lg font-semibold text-foreground">
                  {entry.title}
                </h2>
                <p className="label-mono mt-1">{t(`engines.${entry.engine}` as never)}</p>
                {entry.description ? (
                  <p lang={other(entry.descriptionLang)} className="mt-2 line-clamp-3 text-sm text-foreground/80">
                    {entry.description}
                  </p>
                ) : null}
                <div className="mt-auto pt-4">
                  <p className="text-sm font-medium text-foreground">{t("usedIn", { count: entry.usedIn.length })}</p>
                  <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {entry.usedIn.slice(0, PREVIEW_USAGES).map((usage) => (
                      <li key={`${usage.kind}-${usage.subject}-${usage.slug}`} className="truncate">
                        {t(usage.kind)} ·{" "}
                        <span lang={other(usage.titleLang)}>{usage.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
