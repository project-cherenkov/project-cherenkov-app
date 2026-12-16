import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/i18n/routing";
import { buttonVariants } from "@/components/ui/button";
import { EditorialCard } from "@/components/site/editorial-card";
import { JsonLd } from "@/components/seo/json-ld";
import { getRecentEditorials, localizeEditorial } from "@/lib/content";
import { getHomeVizCandidates } from "@/lib/home-viz-candidates";
import { organizationJsonLd, websiteJsonLd } from "@/lib/seo";
import { pageMetadata } from "@/lib/seo-metadata";
import { HomeVisualizations } from "@/components/site/home-visualizations";
import { Credo } from "@/components/site/credo";
import { HeroTracks } from "@/components/site/hero-tracks";
import { CardFootStrip, CardHeadStrip } from "@/components/site/card-strips";
import { PlanLink } from "@/components/site/plan-link";
import { cardClasses, interactiveCardClasses, unitClasses } from "@/components/ui/card";
import { pageShellClasses } from "@/components/ui/page-shell";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "site" });
  return pageMetadata({
    locale,
    path: "/",
    title: t("homeTitle"),
    absoluteTitle: true,
    description: t("homeDescription"),
  });
}

const MODULES = [
  { key: "syllabus", href: "/syllabus" },
  { key: "materials", href: "/materials" },
  { key: "editorials", href: "/archive" },
  { key: "planner", href: "/planner" },
] as const;

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const tSite = await getTranslations("site");
  const recent = getRecentEditorials().map((editorial) => localizeEditorial(editorial, locale));
  const vizCandidates = getHomeVizCandidates(locale);

  return (
    <div>
      <JsonLd
        data={[
          organizationJsonLd(tSite("name")),
          websiteJsonLd({ siteName: tSite("name"), description: tSite("homeDescription"), locale }),
        ]}
      />
      <section className="hero-band">
        {/* Console style only (hidden in classic): the floor grid and the particle tracks. */}
        <div aria-hidden="true" className="ui-hero-floor hidden ui-show-block" />
        <HeroTracks />
        <div className={pageShellClasses("wide") + " py-14"}>
          <div className="grid gap-y-8 lg:grid-cols-2 lg:grid-rows-[auto_auto] lg:gap-x-8 lg:items-start">
            <div className="lg:col-start-1 lg:row-start-1">
              <p className="label-pixel text-cherenkov-blue-800 dark:text-cherenkov-blue-300" aria-hidden="true">{t("eyebrow")}</p>
              {/* The tagline is English in both languages by decision (see
                  docs/project/product-identity.md), so it is marked as such. */}
              {/* O1 (open): the hero line keeps the heading face. To make it
                  pixel, add `font-pixel` to this one element. */}
              <h1 lang="en" className="mt-3 max-w-2xl text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
                {t("heroTitle")}
              </h1>
              {/* The credo sits directly under the hero line, where it reads as
                  the line's signature. It used to close the hero, below the
                  visualization, so its position moved whenever the stage did. */}
              <Credo className="mt-3" />
              <p className="mt-4 max-w-xl text-lg text-foreground/80">{t("heroBody")}</p>

              {/* One primary and one secondary action. Syllabus, Docs and About
                  are in the header menu and the footer. */}
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/archive" className={buttonVariants({ size: "lg" })}>
                  {t("ctaArchive")}
                </Link>
                {/* Signed in, this opens their own plan instead of the docs. */}
                <PlanLink
                  signedOutHref="/docs/study-planner"
                  signedInHref="/planner"
                  signedOutLabel={t("ctaPlan")}
                  signedInLabel={t("ctaMyPlan")}
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                />
              </div>
            </div>
            {/* ONE instance: the picker shares the top row with the hero text,
                while its visualization stage spans the full row below. */}
            <HomeVisualizations candidates={vizCandidates} />
          </div>
        </div>
      </section>

      {/* The site is several things; this says what, in one place, before the
          recent editorials. */}
      <section aria-labelledby="whats-here" className={pageShellClasses("wide") + " pt-10"}>
        <div className="ui-section-head">
          <h2 id="whats-here" className="heading-section">
            <span aria-hidden="true" className="ui-index hidden ui-show-inline">01 //</span>
            {t("whatsHere.heading")}
          </h2>
          <span aria-hidden="true" className="ui-strip-text ui-caps hidden ui-show-inline text-xs text-muted-foreground">
            {t("whatsHere.count", { count: MODULES.length })}
          </span>
        </div>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODULES.map((entry, index) => {
            const inner = (
              <>
                <CardHeadStrip id={`MOD-${String(index + 1).padStart(2, "0")}`} tag={t(`whatsHere.${entry.key}.tag`)} />
                <div className="ui-unit-body">
                  <span className="ui-title block font-semibold text-foreground">{t(`whatsHere.${entry.key}.title`)}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{t(`whatsHere.${entry.key}.body`)}</span>
                </div>
                <CardFootStrip label={t(`whatsHere.${entry.key}.foot`)} action={t("whatsHere.open")} />
              </>
            );
            const className = `block h-full p-4 ${cardClasses} ${interactiveCardClasses} ${unitClasses} ui-unit-card`;
            return (
              <li key={entry.key}>
                {entry.key === "planner" ? (
                  <PlanLink signedOutHref="/docs/study-planner" signedInHref="/planner" className={className}>
                    {inner}
                  </PlanLink>
                ) : (
                  <Link href={entry.href} className={className}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={pageShellClasses("wide") + " pb-14 pt-10"}>
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="heading-section">
            <span aria-hidden="true" className="ui-index hidden ui-show-inline">02 //</span>
            {t("recentHeading")}
          </h2>
          <Link
            href="/archive"
            className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline"
          >
            {t("seeAll")}
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("recentEmpty")}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recent.slice(0, 3).map((editorial) => (
              <EditorialCard
                key={`${editorial.subject}-${editorial.slug}`}
                editorial={editorial}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
