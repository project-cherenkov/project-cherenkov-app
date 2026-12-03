import { getAllEditorials, getEditorial, localizeEditorial } from "@/lib/content";
import { OG_SIZE, renderOgImage } from "@/lib/og-image";
import en from "@/messages/en";
import id from "@/messages/id";

export const alt = "Cherenkov editorial";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return getAllEditorials().map(({ subject, slug }) => ({ subject, slug }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ locale: string; subject: string; slug: string }>;
}) {
  const { locale, subject, slug } = await params;
  const messages = locale === "id" ? id : en;
  const original = getEditorial(subject, slug);
  const editorial = original ? localizeEditorial(original, locale) : undefined;
  const subjectName =
    (messages.syllabus.subjects as Record<string, string>)[subject] ?? subject;
  return renderOgImage({
    label: subjectName,
    title: editorial?.title ?? messages.site.name,
    description: editorial?.hook ?? messages.site.ogDescription,
  });
}
