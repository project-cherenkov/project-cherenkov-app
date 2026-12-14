import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { getAllMaterials, getMaterial, isDraftMaterial, resolveMaterialText } from "@/lib/content";
import { pageMetadata } from "@/lib/seo-metadata";
import { MaterialView } from "./material-view";

// Only published materials are prerendered, and this route only ever serves
// published ones. middleware.ts rewrites a draft's URL to
// app/[locale]/draft-preview/materials/[subject]/[slug]. Never read the
// session here (see the editorial page for why).
export function generateStaticParams() {
  return getAllMaterials().map((material) => ({
    subject: material.subject,
    slug: material.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; subject: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, subject, slug } = await params;
  // Draft: no title/description in metadata (this runs for every visitor)
  // and never indexed.
  if (isDraftMaterial(subject, slug)) {
    return { robots: { index: false, follow: false } };
  }
  const material = getMaterial(subject, slug);
  if (!material) return {};
  const { text, isFallback, locales } = resolveMaterialText(material, locale);
  return pageMetadata({
    locale,
    path: `/materials/${subject}/${slug}`,
    title: text.title,
    description: text.summary,
    ogType: "article",
    noindex: isFallback,
    followLinks: isFallback,
    canonicalLocale: isFallback ? text.locale : locale,
    availableLocales: locales,
    article: { section: material.subject },
  });
}

export default async function MaterialPage({
  params,
}: {
  params: Promise<{ locale: string; subject: string; slug: string }>;
}) {
  const { locale, subject, slug } = await params;
  setRequestLocale(locale);
  const material = getMaterial(subject, slug);
  if (!material) notFound();
  return <MaterialView locale={locale} material={material} />;
}
