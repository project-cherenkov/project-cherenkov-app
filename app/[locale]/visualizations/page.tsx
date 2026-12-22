import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Eyebrow } from "@/components/site/eyebrow";
import { VizBankCard } from "@/components/site/viz-bank-card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageShellClasses } from "@/components/ui/page-shell";
import { pageMetadata } from "@/lib/seo-metadata";
import { getVizBank, sortEntriesByName } from "@/lib/viz-bank";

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
  // Alphabetical by the engine's name as the visitor reads it.
  const entries = sortEntriesByName(
    getVizBank(locale).entries,
    (engine) => t(`engines.${engine}` as never),
    locale,
  );

  return (
    <div className={pageShellClasses("wide") + " py-10"}>
      <Eyebrow text={t("eyebrow")} />
      <h1 className="mt-2 text-3xl font-bold text-foreground">{t("title")}</h1>
      <p className="mt-2 text-foreground/75">{t("description")}</p>
      <div className="ui-section-head mt-6">
        <p className="text-sm text-muted-foreground">{t("count", { count: entries.length })}</p>
        <span aria-hidden="true" className="ui-strip-text ui-caps hidden ui-show-inline text-xs text-muted-foreground">
          {String(entries.length).padStart(2, "0")}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="mt-6">
          <EmptyState>{t("empty")}</EmptyState>
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => (
            <li key={entry.engine} className="min-w-0">
              <VizBankCard entry={entry} locale={locale} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
