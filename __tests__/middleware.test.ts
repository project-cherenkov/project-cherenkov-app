import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";

// middleware.ts looks up draft status (lib/draft-preview.ts → lib/content),
// and "#content" is a build-time alias Vite doesn't resolve. A tiny stand-in
// is enough: one published and one draft item of each kind.
vi.mock("#content", () => ({
  editorials: [
    { subject: "physics", slug: "published-one", status: "published", publishedAt: "2026-01-01" },
    { subject: "astronomy", slug: "draft-one", status: "draft", publishedAt: "2026-01-01" },
  ],
  materials: [
    { subject: "physics", slug: "published-material", status: "published" },
    { subject: "physics", slug: "draft-material", status: "draft" },
  ],
  visualizations: [],
  editorialTranslations: [],
  materialTranslations: [],
}));

import middleware from "../middleware";

function makeRequest(pathname: string): NextRequest {
  return new NextRequest(new URL(pathname, "http://localhost:3000"));
}

// Required test: "unauthenticated request to /id/planner
// and /en/planner/informatics/anything both redirect to the matching-locale
// /login, never 200."
//
// No mocking of lib/auth-guard or the database: with DATABASE_URL unset in
// this test environment, auth.api.getSession's underlying query throws, and
// lib/auth-guard.ts's fail-closed design (see its own comment) treats that
// identically to "no session" — so this exercises the real code path, not a
// stand-in for it.
describe("middleware — /planner requires auth", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
  });

  it("redirects an unauthenticated /id/planner request to /id/login", async () => {
    const response = await middleware(makeRequest("/id/planner"));

    expect(response?.status).toBe(307);
    expect(new URL(response!.headers.get("location")!).pathname).toBe(
      "/id/login",
    );
  });

  it("redirects an unauthenticated /en/planner/informatics/anything request to /en/login", async () => {
    const response = await middleware(
      makeRequest("/en/planner/informatics/anything"),
    );

    expect(response?.status).toBe(307);
    expect(new URL(response!.headers.get("location")!).pathname).toBe(
      "/en/login",
    );
  });

  it("never lets an unauthenticated planner request through as a 200", async () => {
    const response = await middleware(makeRequest("/id/planner"));
    expect(response?.status).not.toBe(200);
  });

  it("does not gate non-planner locale routes", async () => {
    // /id/archive isn't in PLANNER_GATED_PREFIXES — should fall through to
    // next-intl's own middleware, not get redirected to /login.
    const response = await middleware(makeRequest("/id/archive"));
    const location = response?.headers.get("location");
    expect(location ? new URL(location).pathname : null).not.toBe("/id/login");
  });

  it("allows anonymous visitors to reach the public Practice route", async () => {
    const response = await middleware(makeRequest("/id/practice"));
    const location = response?.headers.get("location");
    expect(location ? new URL(location).pathname : null).not.toBe("/id/login");
  });

  it("redirects the old planner practice URL to public practice without requiring login", async () => {
    const response = await middleware(
      makeRequest("/en/planner/practice?subject=physics"),
    );

    expect(response?.status).toBe(307);
    expect(new URL(response!.headers.get("location")!).pathname).toBe(
      "/en/practice",
    );
    expect(new URL(response!.headers.get("location")!).search).toBe(
      "?subject=physics",
    );
  });
});

// Required test: "/api/scene-builder" joins the
// existing admin-surface gate, matching "/keystatic" and "/api/team-photo"'s
// existing behavior exactly — a production build with no
// KEYSTATIC_GITHUB_CLIENT_ID set 404s the whole write surface.
// "/keystatic/scene-builder" needs no separate ADMIN_SURFACE_PREFIXES entry
// (already covered by the existing "/keystatic" prefix) — asserted here
// anyway since the acceptance criterion is about observed behavior, not
// just the prefixes array.
describe("middleware — admin surface gate covers /api/scene-builder", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("404s /api/scene-builder in production without KEYSTATIC_GITHUB_CLIENT_ID", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("KEYSTATIC_GITHUB_CLIENT_ID", "");

    const response = await middleware(makeRequest("/api/scene-builder"));
    expect(response?.status).toBe(404);
  });

  it("404s /keystatic/scene-builder in production without KEYSTATIC_GITHUB_CLIENT_ID", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("KEYSTATIC_GITHUB_CLIENT_ID", "");

    const response = await middleware(makeRequest("/keystatic/scene-builder"));
    expect(response?.status).toBe(404);
  });

  it("lets /api/scene-builder through (not a 404) once KEYSTATIC_GITHUB_CLIENT_ID and KEYSTATIC_SECRET are both set", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("KEYSTATIC_GITHUB_CLIENT_ID", "test-client-id");
    // isAdminSurfaceEnabled() now also
    // requires KEYSTATIC_SECRET once KEYSTATIC_GITHUB_CLIENT_ID is set —
    // see lib/admin-guard.ts and lib/admin-guard.test.ts.
    vi.stubEnv("KEYSTATIC_SECRET", "test-secret");

    const response = await middleware(makeRequest("/api/scene-builder"));
    expect(response?.status).not.toBe(404);
  });

  it("still 404s /api/scene-builder in production when KEYSTATIC_GITHUB_CLIENT_ID is set but KEYSTATIC_SECRET is not", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("KEYSTATIC_GITHUB_CLIENT_ID", "test-client-id");
    vi.stubEnv("KEYSTATIC_SECRET", "");

    const response = await middleware(makeRequest("/api/scene-builder"));
    expect(response?.status).toBe(404);
  });
});

// Draft pages: the public archive/materials routes are statically generated
// and can't read the session (doing so was a 500), so middleware rewrites a
// draft's URL to the force-dynamic /draft-preview/ route that does the editor
// check. Published items and unknown slugs must keep their normal routes.
describe("middleware — draft editorials/materials go to the draft-preview route", () => {
  function rewriteTarget(response: Response | undefined): string | null {
    const header = response?.headers.get("x-middleware-rewrite");
    return header ? new URL(header).pathname : null;
  }

  it("rewrites a draft editorial to /draft-preview/archive, keeping the public URL", async () => {
    const response = await middleware(makeRequest("/id/archive/astronomy/draft-one"));
    expect(rewriteTarget(response)).toBe("/id/draft-preview/archive/astronomy/draft-one");
    expect(response?.headers.get("location")).toBeNull();
  });

  it("rewrites a draft material to /draft-preview/materials", async () => {
    const response = await middleware(makeRequest("/en/materials/physics/draft-material"));
    expect(rewriteTarget(response)).toBe("/en/draft-preview/materials/physics/draft-material");
  });

  it("leaves published items and unknown slugs on their normal routes", async () => {
    for (const path of [
      "/id/archive/physics/published-one",
      "/id/archive/physics/does-not-exist",
      "/en/materials/physics/published-material",
      // A draft editorial's slug under materials is not a draft material.
      "/id/materials/astronomy/draft-one",
    ]) {
      const target = rewriteTarget(await middleware(makeRequest(path)));
      expect(target?.includes("/draft-preview/") ?? false).toBe(false);
    }
  });
});
