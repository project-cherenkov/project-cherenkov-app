import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { isAdminSurfaceEnabled } from "./lib/admin-guard";
import { hasValidSession } from "./lib/auth-guard";
import { draftPreviewPath } from "./lib/draft-preview";

const intlMiddleware = createIntlMiddleware(routing);

// COMPATIBILITY FIX (phase-2 patch application): hasValidSession() (via
// lib/auth-guard.ts) imports the full Better Auth server instance
// (lib/auth.ts), not just a lightweight cookie check. Better Auth's server
// build pulls in Node-only code (its telemetry module uses dynamic code
// evaluation), which the default Edge middleware runtime rejects at build
// time ("Dynamic Code Evaluation ... not allowed in Edge Runtime"). Next.js
// 15.5 stabilized Node.js as a middleware runtime option — opting in here
// keeps auth-guard.ts's real getSession() DB check (rather than trading it
// for a cookie-presence-only check), at the cost of middleware no longer
// running on the Edge network for this project.
export const runtime = "nodejs";

// The CMS "write surface" as a whole — see lib/admin-guard.ts for exactly
// why these routes are gated together as one unit, not individually.
// "/keystatic/scene-builder" needs no separate entry here — it's already
// covered by the existing "/keystatic" prefix.
const ADMIN_SURFACE_PREFIXES = [
  "/keystatic",
  "/api/keystatic",
  "/api/team-photo",
  "/api/scene-builder",
];

function isAdminSurfacePath(pathname: string): boolean {
  return ADMIN_SURFACE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

// The study-planner "gated surface", alongside (not replacing)
// ADMIN_SURFACE_PREFIXES above. Every /[locale]/planner path except the legacy
// practice URL (redirected to its new public route below) requires a session.
const PLANNER_GATED_PREFIXES = ["/planner"];

// Strips a leading /<locale> segment if present, so the planner check works
// the same way whether the request already has a locale prefix
// (/id/planner) or not (a bare /planner request that next-intl's own
// middleware would otherwise locale-prefix first).
function stripLocalePrefix(pathname: string): {
  locale: string | null;
  rest: string;
} {
  for (const locale of routing.locales) {
    if (pathname === `/${locale}`) return { locale, rest: "/" };
    if (pathname.startsWith(`/${locale}/`)) {
      return { locale, rest: pathname.slice(`/${locale}`.length) };
    }
  }
  return { locale: null, rest: pathname };
}

function isPlannerPath(pathname: string): boolean {
  const { rest } = stripLocalePrefix(pathname);
  return PLANNER_GATED_PREFIXES.some(
    (prefix) => rest === prefix || rest.startsWith(`${prefix}/`),
  );
}

function isLegacyPracticePath(pathname: string): boolean {
  return stripLocalePrefix(pathname).rest === "/planner/practice";
}

// Deployment-readiness fix: previously this
// file only ran next-intl's locale middleware, with /api and /keystatic
// excluded from its matcher entirely (comment below explains why they stay
// excluded from locale-prefixing specifically). That left nothing at all
// checking whether the admin surface should be reachable — see
// lib/admin-guard.ts for the risk this closes. Widening the matcher to
// include those paths and branching here (rather than editing each of the
// four admin route/page files individually) keeps the gate in one place,
// keeps this a "smallest coherent change," and runs the check at the edge
// before a request ever reaches Keystatic's own handler.
export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isAdminSurfacePath(pathname)) {
    if (!isAdminSurfaceEnabled()) {
      return new NextResponse("Not found", { status: 404 });
    }
    return NextResponse.next();
  }

  // Every other /api route (/api/auth/**, plus the two
  // admin-surface ones above) stays excluded from locale-prefixing, exactly
  // as before.
  if (pathname.startsWith("/api")) {
    return NextResponse.next();
  }

  if (isLegacyPracticePath(pathname)) {
    const { locale } = stripLocalePrefix(pathname);
    const practiceUrl = new URL(
      `/${locale ?? routing.defaultLocale}/practice`,
      request.url,
    );
    practiceUrl.search = request.nextUrl.search;
    return NextResponse.redirect(practiceUrl);
  }

  // Planner-auth branch. Redirect, don't render partial data and
  // don't 404 — checked before intlMiddleware so a bare
  // /planner request (no locale prefix yet) is caught in the same pass as a
  // locale-prefixed one, in one redirect instead of two.
  if (isPlannerPath(pathname)) {
    const authed = await hasValidSession(request);
    if (!authed) {
      const { locale } = stripLocalePrefix(pathname);
      const loginUrl = new URL(
        `/${locale ?? routing.defaultLocale}/login`,
        request.url,
      );
      loginUrl.searchParams.set(
        "next",
        `${pathname}${request.nextUrl.search}`,
      );
      return NextResponse.redirect(loginUrl);
    }
  }

  // Draft editorials/materials: serve them from the force-dynamic
  // /draft-preview/ route, which does the editor check, instead of the
  // statically generated public page, which can't read the session (doing so
  // there was a 500). A rewrite, so the address bar keeps the public URL. Only
  // locale-prefixed paths match; a bare /archive/... is locale-prefixed by
  // intlMiddleware first and lands here on the follow-up request.
  const draftTarget = draftPreviewPath(pathname);
  if (draftTarget) {
    const url = request.nextUrl.clone();
    url.pathname = draftTarget;
    return NextResponse.rewrite(url);
  }

  return intlMiddleware(request);
}

export const config = {
  // Run on every route except Next internals and static files. /api and
  // /keystatic used to be excluded here too (the admin shell must load at
  // /keystatic directly, not get locale-prefixed to /id/keystatic or
  // /en/keystatic); they're included now so the
  // admin-surface gate above can run on them, and the function itself
  // routes them away from intlMiddleware before any locale logic applies.
  matcher: ["/((?!_next|_vercel|.*\\..*).*)"],
};
