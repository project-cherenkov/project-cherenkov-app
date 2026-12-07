import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/i18n/routing";
import { humanizeSlug } from "@/lib/utils";
import { getAllEditorials, getEditorial, isDraftEditorial, localizeEditorial, resolveEditorialText } from "@/lib/content";
import { resolveEditorialViz } from "@/lib/viz-text";
import { isEditorRequest } from "@/lib/editor-access";
import { EditorialMDX } from "@/components/editorial-mdx";
import { EditorialCard } from "@/components/site/editorial-card";
import { EditorialContents } from "@/components/site/editorial-contents";
import { chipClasses } from "@/components/ui/chip";
import { PdfDownloadButton } from "@/components/site/pdf-download-button";
import { PracticeLinks } from "@/components/site/practice-links";
import { PrintFooter, PrintHeader } from "@/components/site/print-provenance";
import { TranslationNotice } from "@/components/site/translation-notice";
import { UnderstoodButton } from "@/components/understood-button";
import { JsonLd } from "@/components/seo/json-ld";
import {
  OG_IMAGE_VERSION,
  articleJsonLd,
  breadcrumbJsonLd,
  isIndexableEditorial,
  localizedUrl,
} from "@/lib/seo";
import { pageMetadata } from "@/lib/seo-metadata";
// Imported here, not in app/globals.css — KaTeX's CSS should only ship to
// pages that actually render math (Non-Functional Requirements §8).
import "katex/dist/katex.min.css";

// Published editorials resolve for everyone. An draft one resolves only for
// an editor; for anyone else it is indistinguishable from a page that does not
// exist. The editor check (which reads the session, making the request
// dynamic) runs only when the item is a draft, so published pages stay
// statically generated.
async function resolveEditorial(subject: string, slug: string) {
  const published = getEditorial(subject, slug);
  if (published) return published;
  if (!isDraftEditorial(subject, slug)) return undefined;
  if (!(await isEditorRequest())) return undefined;
  return getEditorial(subject, slug, { includeDrafts: true });
}

// Only published editorials are prerendered; draft ones render on demand.
export function generateStaticParams() {
  return getAllEditorials().map((editorial) => ({
    subject: editorial.subject,
    slug: editorial.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; subject: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, subject, slug } = await params;
  // Draft: never expose its title/description in metadata (this runs for
  // every visitor, editor or not) and keep it out of search either way.
  if (isDraftEditorial(subject, slug)) {
    return { robots: { index: false, follow: false } };
  }
  const editorial = getEditorial(subject, slug);
  if (!editorial) return {};
  const { text, isFallback, locales } = resolveEditorialText(editorial, locale);
  return pageMetadata({
    locale,
    path: `/archive/${subject}/${slug}`,
    title: text.title,
    description: text.hook,
    ogType: "article",
    // A fallback is the original's text under another language's URL: keep it
    // out of search and point at the real page. Implementation fixtures and
    // placeholder-author stubs stay out of search even once the rest is open.
    noindex: isFallback || !isIndexableEditorial(editorial),
    followLinks: isFallback,
    // Pages that pass an explicit og:image must name their own card, or they
    // share the site-wide one (see buildPageMetadata).
    imagePath: `/archive/${subject}/${slug}/opengraph-image`,
    canonicalLocale: isFallback ? text.locale : locale,
    availableLocales: locales,
    article: {
      publishedTime: editorial.publishedAt,
      modifiedTime: editorial.updatedAt ?? editorial.publishedAt,
      authors: editorial.authors,
      tags: editorial.tags,
      section: editorial.subject,
    },
  });
}

export default async function EditorialPage({
  params,
}: {
  params: Promise<{ locale: string; subject: string; slug: string }>;
}) {
  const { locale, subject, slug } = await params;
  setRequestLocale(locale);
  const editorial = await resolveEditorial(subject, slug);
  if (!editorial) notFound();
  const draft = editorial.status === "draft";
  // The visitor's language where a translation exists, else the original.
  const { text, isFallback } = resolveEditorialText(editorial, locale);
  const viz = resolveEditorialViz(editorial, text);

  // Other editorials that share the principle or the error type first, then
  // the same subject; two at most. Only published ones (the default list).
  const related = getAllEditorials()
    .filter((other) => !(other.subject === subject && other.slug === slug))
    .map((other) => ({
      other,
      score:
        (other.principle === editorial.principle ? 4 : 0) +
        (editorial.errorType && other.errorType === editorial.errorType ? 3 : 0) +
        (other.subject === editorial.subject ? 1 : 0) +
        other.tags.filter((tag) => editorial.tags.includes(tag)).length * 0.5,
    }))
    .filter(({ score }) => score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, 2)
    .map(({ other }) => other);

  const t = await getTranslations("editorial");
  const tSite = await getTranslations("site");
  const tArchive = await getTranslations("archive");
  const tSyllabus = await getTranslations("syllabus");

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 xl:grid xl:max-w-[67rem] xl:grid-cols-[minmax(0,48rem)_14rem] xl:justify-center xl:gap-12 xl:px-6 print:!block print:!max-w-none print:!p-0">
    <article lang={text.locale} className="min-w-0">
      <PrintHeader url={localizedUrl(locale, `/archive/${subject}/${slug}`)} />
      {isIndexableEditorial(editorial) && !isFallback && (
        <JsonLd
          data={[
            breadcrumbJsonLd(locale, [
              { name: tArchive("title"), path: "/archive" },
              { name: text.title },
            ]),
            articleJsonLd({
              locale,
              path: `/archive/${subject}/${slug}`,
              headline: text.title,
              description: text.hook,
              author: editorial.authors,
              publishedAt: editorial.publishedAt,
              modifiedAt: editorial.updatedAt ?? editorial.publishedAt,
              keywords: editorial.tags,
              section: tSyllabus(`subjects.${editorial.subject}`),
              siteName: tSite("name"),
              textLanguage: text.locale,
              image: `${localizedUrl(locale, `/archive/${subject}/${slug}/opengraph-image`)}?v=${OG_IMAGE_VERSION}`,
              authorUrl: localizedUrl(locale, "/about"),
            }),
          ]}
        />
      )}
      <Link href="/archive" className="label-code inline-flex min-h-11 items-center hover:text-foreground print:hidden">
        ← {t("backToArchive")}
      </Link>

      {isFallback && (
        <TranslationNotice
          message={tSite("translationNotice", {
            requestedLanguage: tSite(`languageNames.${locale}`),
            displayedLanguage: tSite(`languageNames.${text.locale}`),
          })}
        />
      )}

      {draft && (
        <p
          role="note"
          className="mt-4 rounded-md border border-border-strong bg-muted px-3 py-2 text-sm text-foreground"
        >
          <span className="label-code mr-2">{t("draftBadge")}</span>
          {t("draftNotice")}
        </p>
      )}

      {/* Title first. The error type used to be 12px mono text in a stack of
          metadata above the title, so the first screen was mostly filing
          information. Order now: title, dek, the mistake this fixes, one meta
          row. */}
      <h1 className="font-pixel mt-4 text-balance text-3xl font-bold text-foreground">{text.title}</h1>
      <p className="mt-2 text-lg text-foreground/75">{text.hook}</p>

      {/* "Filed by the mistake it corrects": the site's differentiator, so it
          gets the page's one pink element (a rule), with ink text. */}
      {editorial.errorType && (
        <aside className="mt-6 border-l-4 border-cherenkov-pink-500 pl-4">
          <p className="text-sm text-muted-foreground">{t("mistakeLabel")}</p>
          <Link
            href={`/archive?errorType=${encodeURIComponent(editorial.errorType)}`}
            title={t("filterByErrorType")}
            className="inline-flex min-h-6 items-center text-lg font-medium text-foreground underline-offset-4 [overflow-wrap:anywhere] hover:underline"
          >
            {humanizeSlug(editorial.errorType)}
          </Link>
        </aside>
      )}

      <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <Link
          href={`/archive?subject=${encodeURIComponent(editorial.subject)}`}
          className="inline-flex min-h-6 items-center rounded bg-muted px-2 py-0.5 text-brand hover:underline"
        >
          {tSyllabus(`subjects.${editorial.subject}`)}
        </Link>
        <Link
          href={`/archive?principle=${encodeURIComponent(editorial.principle)}`}
          title={t("filterByPrinciple")}
          className="inline-flex min-h-6 items-center text-foreground underline underline-offset-4 [overflow-wrap:anywhere] hover:text-brand"
        >
          {humanizeSlug(editorial.principle)}
        </Link>
        <span>
          {t("lastUpdatedLabel")}{" "}
          {new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(
            new Date(editorial.updatedAt ?? editorial.publishedAt),
          )}
        </span>
        <span>
          {t.rich("byAuthorLink", {
            author: editorial.authors[0] ?? "",
            link: (chunks) => (
              <Link
                href="/about#team"
                className="inline-flex min-h-6 items-center underline underline-offset-4 hover:text-foreground"
              >
                {chunks}
              </Link>
            ),
          })}
        </span>
      </p>

      <PdfDownloadButton
        documentTitle={`${text.title} · ${tSite("name")}`}
        className="mt-4"
      />

      <div className="print:hidden">
        <EditorialContents bodyId="editorial-body" variant="jump" />
      </div>

      {/* Progress is only recorded for published pages (the study-session
          action validates against the public list), so draft pages omit it. */}
      {!draft && (
        <div className="print:hidden">
          <UnderstoodButton kind="editorial" subject={editorial.subject} slug={editorial.slug} />
        </div>
      )}

      <div id="editorial-body" className="prose prose-cherenkov mt-8 max-w-none">
        {/* EditorialMDX itself decides whether to also render the "forgot
            the tag" visualization fallback, based on the actual rendered
            body — see components/editorial-mdx.tsx (F-05). */}
        <EditorialMDX
          code={text.body}
          vizConfig={viz.config}
          // The caption and the step notes are in the translation's language
          // when it supplies them; otherwise both are the original's, and
          // `contentLang` marks them so a screen reader switches voice.
          vizDescription={viz.description}
          contentLang={viz.lang === text.locale ? undefined : viz.lang}
        />
      </div>

      {/* The same control again where reading ends, so nobody scrolls back up. */}
      {!draft && (
        <div className="print:hidden">
          <UnderstoodButton
            kind="editorial"
            subject={editorial.subject}
            slug={editorial.slug}
            className="mt-8"
          />
        </div>
      )}

      <PracticeLinks links={editorial.practiceLinks} />

      <section className="mt-10 grid gap-4 border-t border-border pt-6 sm:grid-cols-2" aria-label={t("creditsHeading")}>
        <div>
          <h2 className="label-code text-muted-foreground">{t("authorsLabel")}</h2>
          <p className="mt-1 text-sm text-foreground">{editorial.authors.join(", ")}</p>
        </div>
        <div>
          <h2 className="label-code text-muted-foreground">{t("coAuthorsLabel")}</h2>
          <p className="mt-1 text-sm text-foreground">{editorial.coAuthors.length ? editorial.coAuthors.join(", ") : "—"}</p>
        </div>
      </section>

      <div className="mt-10 flex flex-wrap gap-1.5 border-t border-border pt-6">
        <span className="label-code mr-1">{t("sections.tags")}:</span>
        {editorial.tags.map((tag) => (
          <Link
            key={tag}
            href={`/archive?tag=${encodeURIComponent(tag)}`}
            title={t("filterByTag", { tag })}
            className={`${chipClasses("tag")} inline-flex min-h-6 items-center hover:underline`}
          >
            {humanizeSlug(tag)}
          </Link>
        ))}
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-10 border-t border-border pt-6 print:hidden">
          <h2 id="related-heading" className="heading-section">
            {t("relatedHeading")}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {related.map((item) => (
              <EditorialCard key={`${item.subject}-${item.slug}`} editorial={localizeEditorial(item, locale)} />
            ))}
          </div>
        </section>
      )}
      <PrintFooter hasVisualization={viz.config.discriminant !== "none"} />
    </article>
    <aside className="hidden xl:block xl:pt-16 print:!hidden">
      <EditorialContents bodyId="editorial-body" variant="rail" />
    </aside>
    </div>
  );
}
