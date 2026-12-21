"use client";

import { useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/routing";
import { pageShellClasses } from "@/components/ui/page-shell";

// Shared by the Library sections (syllabus, materials, editorials, practice). It
// is a plain link bar — <nav> + aria-current — not an ARIA tablist: each tab
// is its own URL, so links are the correct semantics, they work without JS
// and they stay reachable by keyboard and touch (no hover dependence).
//
// Editorials keep their existing /archive URLs; only the *grouping* is new.
const TABS = [
  { href: "/syllabus", labelKey: "syllabus" },
  { href: "/materials", labelKey: "materials" },
  { href: "/archive", labelKey: "editorials" },
  { href: "/practice", labelKey: "practice" },
  { href: "/visualizations", labelKey: "visualizations" },
] as const;

export function isTabActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function LibrarySubnav() {
  const t = useTranslations("nav");
  const pathname = usePathname();

  // min-[960px]:pt-8 — on desktop the header's hanging ribbons reach 74px
  // below the viewport top (86px for the lowered active one, measured). The
  // 57px header (--header-h) covers 57 of that, and 57 + 32 leaves the tabs
  // 3px clear of the lowered tip, so the ribbons never sit on top of (or
  // steal clicks from) them. Below 960px the ribbons collapse into the Menu
  // drawer, so no extra space is needed.
  return (
    <nav aria-label={t("librarySections")} className="border-b border-border min-[960px]:pt-8 print:hidden">
      <ul className={`${pageShellClasses("wide")} flex gap-1 overflow-x-auto label-caps`}>
        {TABS.map(({ href, labelKey }) => {
          const active = isTabActive(pathname, href);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={[
                  "-mb-px inline-flex min-h-11 items-center border-b-2 px-3 transition-colors",
                  active
                    ? "border-cherenkov-blue-600 font-semibold text-foreground dark:border-cherenkov-blue-pastel"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                ].join(" ")}
              >
                {t(labelKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
