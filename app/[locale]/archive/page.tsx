import { Eyebrow } from "@/components/site/eyebrow";
import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ArchiveFilters } from "@/components/site/archive-filters";
import { EditorialCard } from "@/components/site/editorial-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Link } from "@/i18n/routing";
import { filterEditorials, getArchiveFacets, localizeEditorial } from "@/lib/content";
import { isEditorRequest } from "@/lib/editor-access";
import { pageMetadata } from "@/lib/seo-metadata";
import { pageShellClasses } from "@/components/ui/page-shell";

interface ArchiveSearchParams {
  subject?: string;
  principle?: string;
  errorType?: string;
  tag?: string;
  sort?: string;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "archive" });
  // Always canonical to the unfiltered archive: ?subject=…&principle=… views
  // are the same page re-sorted, and shouldn't compete with it in search.
  return pageMetadata({
    locale,
    path: "/archive",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function ArchivePage({
  params: routeParams,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<ArchiveSearchParams>;
}) {
  const { locale } = await routeParams;
  setRequestLocale(locale);
  const params = await searchParams;
  const t = await getTranslations("archive");
  // Editors also see draft editorials here (marked with a "Draft"
  // badge on the card); everyone else sees published ones only. This page
  // already renders per request because of searchParams, so reading the
  // session costs nothing extra.
  const includeDrafts = await isEditorRequest();
  const facets = getArchiveFacets(params, { includeDrafts });
  const filtered = filterEditorials(params, { includeDrafts });
  // Newest first unless asked otherwise (?sort=oldest).
  const results = (
    params.sort === "oldest"
      ? [...filtered].sort((a, b) => +new Date(a.publishedAt) - +new Date(b.publishedAt))
      : filtered
  ).map((editorial) => localizeEditorial(editorial, locale));

  return (
    <div className={pageShellClasses("wide") + " py-10"}>
      <Eyebrow text={t("eyebrow")} />
      <h1 className="mt-2 text-3xl font-bold text-foreground">{t("title")}</h1>
      <p className="mt-2 text-foreground/75">{t("description")}</p>

      <div className="mt-6">
        <Suspense>
          <ArchiveFilters
            subjects={facets.subjects}
            principles={facets.principles}
            errorTypes={facets.errorTypes}
          />
        </Suspense>
      </div>

      {/* A polite live region: changing a filter announces the new count. */}
      <p role="status" className="mt-4 label-code">
        {t("count", { count: results.length })}
      </p>

      {results.length === 0 ? (
        <EmptyState
          className="mt-8"
          action={
            <Link href="/archive" className="font-medium text-brand underline underline-offset-4">
              {t("filters.clear")}
            </Link>
          }
        >
          {t("empty")}
        </EmptyState>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((editorial) => (
            <EditorialCard
              headingLevel={2}
              key={`${editorial.subject}-${editorial.slug}`}
              editorial={editorial}
            />
          ))}
        </div>
      )}
    </div>
  );
}
