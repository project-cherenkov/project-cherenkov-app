import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isComposedSceneConfig } from "@/components/viz/composed-scene/types";
import { isProgrammableSceneConfig } from "@/components/viz/programmable-scene/types";
import { isKnownSubject } from "@/lib/subjects";
import type { GithubClient, GithubFileContent } from "@/lib/scene-builder-github";
import { parseRepoEnv, isGithubModeConfigured, type SceneEngine } from "@/lib/scene-builder-write";
import { isValidVizSlug, isValidVizTitle } from "@/lib/viz-library-slug";

// Saves a scene as a standalone library visualization
// (content/visualizations/<slug>.json) instead of into an editorial's
// frontmatter. The counterpart to writeSceneConfig (update an editorial's
// vizConfig) and createSceneStub (create a placeholder editorial): this one
// needs neither an editorial nor a placeholder, which is the point — making a
// visualization no longer creates an editorial.
//
// One function covers create AND update, because the author's intent decides
// which: `overwrite: false` (a brand-new visualization) refuses to replace an
// existing file (409), `overwrite: true` (the builder opened an existing one)
// replaces it. That keeps typing an already-used slug into the New
// visualization form from silently clobbering someone else's work.

export interface SaveVisualizationParams {
  slug: string;
  title: string;
  engine: SceneEngine;
  config: unknown;
  /** Optional — a reusable visualization need not belong to one subject. */
  subject?: string;
  /** True only when the caller loaded the existing file and means to replace it. */
  overwrite: boolean;
}

export type SaveVisualizationResult =
  | { ok: true; mode: "local"; path: string; created: boolean }
  | { ok: true; mode: "github"; branch: string; commitUrl: string; created: boolean }
  | { ok: false; status: 400 | 401 | 409 | 500 | 502; error: string };

export interface VizFsDeps {
  readFile: (path: string) => Promise<string>;
  writeFile: (path: string, content: string) => Promise<void>;
  /** Creates the directory (and parents); content/visualizations/ does not exist until the first save. */
  mkdir: (path: string) => Promise<void>;
}

export const realVizFsDeps: VizFsDeps = {
  readFile: (p) => readFile(p, "utf8"),
  writeFile: (p, content) => writeFile(p, content, "utf8"),
  mkdir: async (p) => {
    await mkdir(p, { recursive: true });
  },
};

export interface SaveVisualizationDeps {
  fsDeps?: VizFsDeps;
  githubClient?: GithubClient;
  /** Injected for deterministic branch-name assertions in tests. */
  now?: () => number;
  /** Overrides process.cwd() for local-mode path resolution. */
  contentRoot?: string;
}

export function relativeVisualizationPath(slug: string): string {
  return path.posix.join("content", "visualizations", `${slug}.json`);
}

// Same shape the Velite `visualizations` collection reads. Key order is fixed
// (title, subject, engine, config) so re-saving an unchanged scene produces a
// byte-identical file and therefore an empty diff.
function serialize(params: SaveVisualizationParams): string {
  const data: Record<string, unknown> = { title: params.title.trim() };
  if (params.subject) data.subject = params.subject;
  data.engine = params.engine;
  data.config = params.config;
  return `${JSON.stringify(data, null, 2)}\n`;
}

function validate(params: SaveVisualizationParams): string | null {
  if (!isValidVizSlug(params.slug)) return `Invalid slug: "${params.slug}".`;
  if (!isValidVizTitle(params.title)) return "Title is required (max 120 characters).";
  if (params.subject !== undefined && params.subject !== "" && !isKnownSubject(params.subject)) {
    return `Unknown subject: "${params.subject}".`;
  }
  if (params.engine === "composed-scene") {
    if (!isComposedSceneConfig(params.config)) return "The scene is not a valid composed-scene configuration.";
  } else if (params.engine === "programmable-scene") {
    if (!isProgrammableSceneConfig(params.config)) return "The program is not a valid programmable-scene configuration.";
  } else {
    return `Unknown engine: "${String(params.engine)}".`;
  }
  return null;
}

async function saveLocal(
  absolutePath: string,
  content: string,
  overwrite: boolean,
  fsDeps: VizFsDeps,
): Promise<SaveVisualizationResult> {
  // Same simplification as the editorial writers: "the read failed" is treated
  // as "no file there yet".
  const exists = await fsDeps.readFile(absolutePath).then(() => true, () => false);
  if (exists && !overwrite) {
    return {
      ok: false,
      status: 409,
      error: "A visualization with this slug already exists. Open it from the library to edit it.",
    };
  }
  try {
    await fsDeps.mkdir(path.dirname(absolutePath));
    await fsDeps.writeFile(absolutePath, content);
  } catch {
    return { ok: false, status: 500, error: "Failed to write the visualization file." };
  }
  return { ok: true, mode: "local", path: absolutePath, created: !exists };
}

async function saveGithub(
  relativePath: string,
  content: string,
  params: SaveVisualizationParams,
  client: GithubClient,
  now: () => number,
): Promise<SaveVisualizationResult> {
  const repoInfo = parseRepoEnv();
  if (!repoInfo) {
    return { ok: false, status: 500, error: "KEYSTATIC_GITHUB_REPO is not configured correctly." };
  }
  const { owner, repo } = repoInfo;

  let existing: GithubFileContent | null;
  try {
    existing = await client.getFileContent(owner, repo, relativePath);
  } catch {
    return { ok: false, status: 502, error: "Failed to check for an existing file on GitHub." };
  }
  if (existing !== null && !params.overwrite) {
    return {
      ok: false,
      status: 409,
      error: "A visualization with this slug already exists in the repository. Open it from the library to edit it.",
    };
  }

  const branch = `keystatic/scene-builder-viz-${params.slug}-${now()}`;
  let baseSha: string;
  try {
    baseSha = await client.getDefaultBranchSha(owner, repo);
  } catch {
    return { ok: false, status: 502, error: "Failed to look up the repository's base branch." };
  }
  try {
    await client.createBranch(owner, repo, branch, baseSha);
  } catch {
    return { ok: false, status: 502, error: "Failed to create a branch for this change." };
  }

  const created = existing === null;
  try {
    const result = await client.putFileContent(owner, repo, relativePath, {
      message: `scene-builder: ${created ? "create" : "update"} visualization ${params.slug}`,
      contentBase64: Buffer.from(content, "utf8").toString("base64"),
      // GitHub requires the current blob SHA to overwrite; omitted for a new file.
      sha: existing?.sha,
      branch,
    });
    return { ok: true, mode: "github", branch, commitUrl: result.commitUrl, created };
  } catch {
    return { ok: false, status: 502, error: "Failed to commit the visualization to GitHub." };
  }
}

export async function saveVisualization(
  params: SaveVisualizationParams,
  deps: SaveVisualizationDeps = {},
): Promise<SaveVisualizationResult> {
  const problem = validate(params);
  if (problem) return { ok: false, status: 400, error: problem };

  const content = serialize(params);
  const relativePath = relativeVisualizationPath(params.slug);

  if (!isGithubModeConfigured()) {
    const fsDeps = deps.fsDeps ?? realVizFsDeps;
    const absolutePath = path.join(deps.contentRoot ?? process.cwd(), relativePath);
    return saveLocal(absolutePath, content, params.overwrite, fsDeps);
  }

  if (!deps.githubClient) {
    return {
      ok: false,
      status: 401,
      error: "GitHub authorization required to save a visualization in this deployment.",
    };
  }
  return saveGithub(relativePath, content, params, deps.githubClient, deps.now ?? (() => Date.now()));
}
