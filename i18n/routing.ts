import { createNavigation } from "next-intl/navigation";
import { defineRouting } from "next-intl/routing";

// ASSUMPTION (locales were not pinned down; the plan only said "nest under a
// [locale] segment via next-intl middleware"): defaulting to
// Indonesian as primary with English as a secondary locale, since this is
// an Indonesian OSN project. Flag back if that's wrong — adding/removing a
// locale is just editing this array plus messages/<locale>.json.
export const routing = defineRouting({
  locales: ["id", "en"],
  defaultLocale: "id",
});

export type Locale = (typeof routing.locales)[number];

// Locale-aware wrappers — use these instead of next/navigation everywhere
// under app/[locale], so links stay on the current locale automatically.
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
