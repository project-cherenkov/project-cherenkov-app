import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Eyebrow } from "@/components/site/eyebrow";
import { Chip } from "@/components/ui/chip";
import { pageShellClasses } from "@/components/ui/page-shell";
import { VizEngine } from "@/components/viz/viz-engine";
import { Link } from "@/i18n/routing";
import { DEFAULT_LOCALE } from "@/lib/seo";
import { pageMetadata } from "@/lib/seo-metadata";
import { getVizBank, getVizBankEntry } from "@/lib/viz-bank";

// The ids do not depend on the language, so the default locale's bank is
// enough to know which pages to prerender (the parent layout adds the locales).
export function generateStaticParams() {
  return getVizBank(DEFAULT_LOCALE).entries.map((entry) => ({ id: entry.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  const entry = getVizBankEntry(id, locale);
  if (!entry) return {};
  const t = await getTranslations({ locale, namespace: "visualizations" });
  return pageMetadata({
    locale,
    path: `/visualizations/${id}`,
    title: entry.title,
    description: entry.description ?? t("metaDescription"),
  });
}

export default async function VisualizationBankEntryPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const entry = getVizBankEntry(id, locale);
  if (!entry) notFound();

  const t = await getTranslations("visualizations");
  const tSubjects = await getTranslations("syllabus.subjects");
  const other = (lang: string | undefined) => (lang === undefined || lang === locale ? undefined : lang);

  return (
    <div className={pageShellClasses("wide") + " py-10"}>
      <Link
        href="/visualizations"
        className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline"
      >
        <span aria-hidden="true">← </span>
        {t("backToBank")}
      </Link>
      <Eyebrow text={t("eyebrow")} className="mt-2" />
      <h1 lang={other(entry.titleLang)} className="mt-2 text-3xl font-bold text-foreground">
        {entry.title}
      </h1>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {entry.subject ? (
          <Chip variant="subject" className="label-code text-brand">
            {tSubjects(entry.subject)}
          </Chip>
        ) : null}
        <Chip variant="outline" className="label-code text-foreground">
          {t(entry.source === "library" ? "sourceLibrary" : "sourceInline")}
        </Chip>
        <span className="label-mono">
          {t("engineLabel")}: {t(`engines.${entry.engine}` as never)}
        </span>
      </div>
      {entry.description ? (
        <p lang={other(entry.descriptionLang)} className="mt-4 max-w-prose text-foreground/80">
          {entry.description}
        </p>
      ) : null}

      {/* The whole visualization, with every control, not a preview. */}
      <div className="mt-6">
        <VizEngine editorial={{ vizConfig: entry.config }} contentLang={other(entry.descriptionLang)} />
      </div>

      <section aria-labelledby="viz-used-in" className="mt-10">
        <h2 id="viz-used-in" className="heading-section">
          {t("usedInHeading")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(entry.source === "library" ? "sourceLibraryNote" : "sourceInlineNote")} {t("usedInHelp")}
        </p>
        <ul className="ui-uses mt-4 divide-y divide-border rounded-lg border border-border text-sm">
          {entry.usedIn.map((usage) => (
            <li key={`${usage.kind}-${usage.subject}-${usage.slug}`}>
              <Link
                href={usage.href}
                className="group flex min-h-11 items-center gap-3 px-3 py-2 hover:bg-muted/50"
              >
                <span className="ui-uses-kind">
                  <span className="ui-vh">{t(usage.kind)}: </span>
                  <span aria-hidden="true" className="ui-uses-tag hidden ui-show-inline">
                    {t(usage.kind === "editorial" ? "editorialShort" : "materialShort")}
                  </span>
                </span>
                <span lang={other(usage.titleLang)} className="min-w-0 flex-1 font-medium text-foreground group-hover:underline">
                  {usage.title}
                </span>
                <span className="label-mono hidden sm:inline">{tSubjects(usage.subject)}</span>
                <span aria-hidden="true" className="ui-action text-brand">
                  {t("open")} →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
