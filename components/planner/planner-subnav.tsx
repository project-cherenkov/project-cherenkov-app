"use client";

import { useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/routing";
import { pageShellClasses } from "@/components/ui/page-shell";

// Links between the study tools: plan, progress, missed questions and timer
// (R2-R4). Lives in app/[locale]/planner/layout.tsx so every planner page
// shares it; the timer page renders it too, so the tools feel like one place.
const ITEMS = [
  { href: "/planner", key: "plan", exact: true },
  { href: "/planner/progress", key: "progress", exact: false },
  { href: "/practice", key: "practice", exact: false },
  { href: "/timer", key: "timer", exact: false },
] as const;

export function PlannerSubnav() {
  const t = useTranslations("studyTools");
  const pathname = usePathname();

  // Match LibrarySubnav's desktop offset so the tabs clear the hanging ribbons.
  return (
    <nav aria-label={t("navLabel")} className="border-b border-border min-[960px]:pt-11">
      <ul className={`${pageShellClasses("app")} flex gap-1 overflow-x-auto label-caps`}>
        {ITEMS.map((item) => {
          const active =
            item.key === "practice"
              ? pathname.startsWith(item.href) || pathname.startsWith("/planner/review")
              : item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={[
                  "-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 transition-colors",
                  active
                    ? "border-cherenkov-blue-600 font-semibold text-foreground dark:border-cherenkov-blue-pastel"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                ].join(" ")}
              >
                {t(item.key)}
              </Link>
            </li>
          );
        })}
        <li className="ml-auto">
          <Link
            href="/docs/study-planner"
            className="inline-flex min-h-11 shrink-0 items-center px-3 font-sans text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {t("help")}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
