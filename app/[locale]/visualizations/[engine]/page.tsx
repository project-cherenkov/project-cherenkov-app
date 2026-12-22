import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Eyebrow } from "@/components/site/eyebrow";
import { Playground, type PlaygroundPreset } from "@/components/site/viz-playground/playground";
import { pageShellClasses } from "@/components/ui/page-shell";
import { Link } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo-metadata";
import { BANK_ENGINES, getVizBankEntry } from "@/lib/viz-bank";

// One page per bank engine; the ids do not depend on the language.
export function generateStaticParams() {
  return BANK_ENGINES.map((engine) => ({ engine }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; engine: string }>;
}): Promise<Metadata> {
  const { locale, engine } = await params;
  const entry = getVizBankEntry(engine, locale);
  if (!entry) return {};
  const t = await getTranslations({ locale, namespace: "visualizations" });
  return pageMetadata({
    locale,
    path: `/visualizations/${engine}`,
    title: t(`engines.${entry.engine}` as never),
    description: t(`engineDescriptions.${entry.engine}` as never),
  });
}

export default async function VisualizationEnginePage({
  params,
}: {
  params: Promise<{ locale: string; engine: string }>;
}) {
  const { locale, engine } = await params;
  setRequestLocale(locale);
  const entry = getVizBankEntry(engine, locale);
  if (!entry) notFound();

  const t = await getTranslations("visualizations");
  const tSubjects = await getTranslations("syllabus.subjects");
  const other = (lang: string | undefined) => (lang === undefined || lang === locale ? undefined : lang);
  // Plain data for the client playground: one setup per page that uses the engine.
  const presets: PlaygroundPreset[] = entry.presets.map((preset) => ({
    id: preset.id,
    name: preset.usage.title,
    titleLang: preset.usage.titleLang,
    kind: preset.usage.kind,
    config: preset.config,
    description: preset.description,
    descriptionLang: preset.descriptionLang,
  }));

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
      <h1 className="mt-2 text-3xl font-bold text-foreground">{t(`engines.${entry.engine}` as never)}</h1>
      <p className="mt-4 max-w-prose text-foreground/80">{t(`engineIntros.${entry.engine}` as never)}</p>

      <div className="mt-8">
        <Playground engine={entry.engine} presets={presets} locale={locale} />
      </div>

      <section aria-labelledby="viz-used-in" className="mt-10">
        <h2 id="viz-used-in" className="heading-section">
          {t("usedInHeading")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {entry.usedIn.length === 0 ? t("notUsed") : t("usedInHelp")}
        </p>
        {entry.usedIn.length > 0 ? (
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
                  <span
                    lang={other(usage.titleLang)}
                    className="min-w-0 flex-1 font-medium text-foreground group-hover:underline"
                  >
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
        ) : null}
      </section>
    </div>
  );
}
