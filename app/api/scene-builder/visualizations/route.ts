import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-guard";
import { isVerifiedAdmin } from "@/lib/admin-guard";
import { createGithubClient } from "@/lib/scene-builder-github";
import { GITHUB_TOKEN_COOKIE, readCookie, readGithubToken } from "@/lib/scene-builder-oauth";
import { isGithubModeConfigured, type SceneEngine } from "@/lib/scene-builder-write";
import { saveVisualization, type SaveVisualizationParams } from "@/lib/scene-builder-viz-write";

function parseBody(value: unknown): SaveVisualizationParams | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.slug !== "string" || typeof record.title !== "string") return null;
  if (record.engine !== "composed-scene" && record.engine !== "programmable-scene") return null;
  if (!("config" in record)) return null;
  if (record.subject !== undefined && typeof record.subject !== "string") return null;
  return {
    slug: record.slug,
    title: record.title,
    engine: record.engine as SceneEngine,
    config: record.config,
    subject: record.subject as string | undefined,
    // Anything but an explicit `true` means "this is a new visualization".
    overwrite: record.overwrite === true,
  };
}

// Backs "Save to library" in the scene builder: writes
// content/visualizations/<slug>.json (create or update) with no editorial
// involved. Same auth shape as app/api/scene-builder/route.ts — per-request
// session + verified-admin check, independent of middleware.ts's env-level
// admin-surface gate, and checked before the body or any file is touched.
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!isVerifiedAdmin(user)) {
    return NextResponse.json({ error: "Content editor authorization required." }, { status: 403 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const body = parseBody(rawBody);
  if (!body) {
    return NextResponse.json(
      { error: "slug, title, engine and config are all required." },
      { status: 400 },
    );
  }

  let githubClient;
  if (isGithubModeConfigured()) {
    const cookieHeader = request.headers.get("cookie") ?? "";
    const token = readGithubToken(readCookie(cookieHeader, GITHUB_TOKEN_COOKIE));
    if (!token) {
      return NextResponse.json(
        {
          error:
            "GitHub authorization required. Visit /api/scene-builder/github-oauth/start, then try saving again.",
        },
        { status: 401 },
      );
    }
    githubClient = createGithubClient(token);
  }

  const result = await saveVisualization(body, { githubClient });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result);
}
