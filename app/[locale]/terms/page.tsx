import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Markdown from "react-markdown";

import { readLegalDoc } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo-metadata";
import { pageShellClasses } from "@/components/ui/page-shell";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legal" });
  return pageMetadata({
    locale,
    path: "/terms",
    title: t("terms.title"),
    description: t("terms.description"),
  });
}

export default async function TermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const source = await readLegalDoc("terms", locale);
  return (
    <div className={pageShellClasses("prose") + " py-10"}>
      <article className="prose prose-cherenkov max-w-none">
        <Markdown>{source}</Markdown>
      </article>
    </div>
  );
}
