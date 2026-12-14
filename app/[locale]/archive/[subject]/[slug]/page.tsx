import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { getAllEditorials, getEditorial, isDraftEditorial, resolveEditorialText } from "@/lib/content";
import { isIndexableEditorial } from "@/lib/seo";
import { pageMetadata } from "@/lib/seo-metadata";
import { EditorialView } from "./editorial-view";

// Only published editorials are prerendered, and this route only ever serves
// published ones. middleware.ts rewrites a draft's URL to
// app/[locale]/draft-preview/archive/[subject]/[slug], which renders per
// request and checks the session there. This route must never read the
// session: it is statically generated, and calling headers() while Next.js
// renders an on-demand static page answers 500 ("Page changed from static to
// dynamic at runtime").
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
  // Published only. A draft reaches this route only if middleware did not
  // rewrite it, and then it is indistinguishable from a page that does not
  // exist.
  const editorial = getEditorial(subject, slug);
  if (!editorial) notFound();
  return <EditorialView locale={locale} editorial={editorial} />;
}
