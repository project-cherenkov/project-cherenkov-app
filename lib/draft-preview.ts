// Where a draft's public URL is actually served.
//
// /<locale>/archive/<subject>/<slug> and /<locale>/materials/<subject>/<slug>
// are statically generated for published items. A draft can't be served there:
// only an editor may see it, so the page has to read the session, and reading
// request headers while Next.js renders an on-demand static page fails with a
// 500 ("Page changed from static to dynamic at runtime"). middleware.ts
// therefore rewrites a draft's URL (the address bar keeps the public URL) to
// a sibling route under /<locale>/draft-preview/, which is force-dynamic and
// does the editor check itself. Published items and unknown slugs are left
// alone, so they keep their static pages and their normal 404s.
import { routing } from "@/i18n/routing";
import { isDraftEditorial, isDraftMaterial } from "@/lib/content";

export const DRAFT_PREVIEW_SEGMENT = "draft-preview";

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

// The rewrite target for `pathname`, or null when it isn't a draft's page.
export function draftPreviewPath(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length !== 4) return null;
  const [locale, section, rawSubject, rawSlug] = parts;
  if (!locale || !section || !rawSubject || !rawSlug) return null;
  if (!(routing.locales as readonly string[]).includes(locale)) return null;
  const subject = decode(rawSubject);
  const slug = decode(rawSlug);
  if (subject === null || slug === null) return null;

  const isDraft =
    section === "archive"
      ? isDraftEditorial(subject, slug)
      : section === "materials"
        ? isDraftMaterial(subject, slug)
        : false;
  if (!isDraft) return null;
  return `/${locale}/${DRAFT_PREVIEW_SEGMENT}/${section}/${rawSubject}/${rawSlug}`;
}
