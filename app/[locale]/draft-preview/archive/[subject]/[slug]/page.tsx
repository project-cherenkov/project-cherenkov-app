import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { getEditorial, isDraftEditorial } from "@/lib/content";
import { isEditorRequest } from "@/lib/editor-access";
import { EditorialView } from "@/app/[locale]/archive/[subject]/[slug]/editorial-view";

// Draft editorials, for editors only. middleware.ts rewrites
// /<locale>/archive/<subject>/<slug> here when that editorial is a draft (see
// lib/draft-preview.ts), so the visitor still sees the public URL.
//
// force-dynamic because the editor check reads the session (request headers).
// That is exactly what the statically generated public route can't do.
export const dynamic = "force-dynamic";

// Never expose a draft's title/description, and keep it out of search.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DraftEditorialPage({
  params,
}: {
  params: Promise<{ locale: string; subject: string; slug: string }>;
}) {
  const { locale, subject, slug } = await params;
  setRequestLocale(locale);
  // Drafts only (a published editorial has its own page), and only for an
  // editor. For anyone else this is indistinguishable from a missing page.
  if (!isDraftEditorial(subject, slug)) notFound();
  if (!(await isEditorRequest())) notFound();
  const editorial = getEditorial(subject, slug, { includeDrafts: true });
  if (!editorial) notFound();
  return <EditorialView locale={locale} editorial={editorial} />;
}
