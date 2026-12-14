import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { getMaterial, isDraftMaterial } from "@/lib/content";
import { isEditorRequest } from "@/lib/editor-access";
import { MaterialView } from "@/app/[locale]/materials/[subject]/[slug]/material-view";

// Draft materials, for editors only. middleware.ts rewrites
// /<locale>/materials/<subject>/<slug> here when that material is a draft (see
// lib/draft-preview.ts). force-dynamic because the editor check reads the
// session, which the statically generated public route can't do.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DraftMaterialPage({
  params,
}: {
  params: Promise<{ locale: string; subject: string; slug: string }>;
}) {
  const { locale, subject, slug } = await params;
  setRequestLocale(locale);
  if (!isDraftMaterial(subject, slug)) notFound();
  if (!(await isEditorRequest())) notFound();
  const material = getMaterial(subject, slug, { includeDrafts: true });
  if (!material) notFound();
  return <MaterialView locale={locale} material={material} />;
}
