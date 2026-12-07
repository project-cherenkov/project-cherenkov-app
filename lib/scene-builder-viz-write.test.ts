import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GithubClient } from "./scene-builder-github";
import { relativeVisualizationPath, saveVisualization, type SaveVisualizationParams } from "./scene-builder-viz-write";

afterEach(() => {
  vi.unstubAllEnvs();
});

const composed = {
  canvas: { widthPx: 320, heightPx: 200 },
  elements: [{ id: "el1", templateId: "shape-circle", params: { x: 60, y: 60, radius: 20, color: "blue" } }],
};
const programmable = { canvas: { widthPx: 320, heightPx: 200 }, program: { kind: "sequence", body: [] } };

function params(overrides: Partial<SaveVisualizationParams> = {}): SaveVisualizationParams {
  return { slug: "two-circles", title: "Two circles", engine: "composed-scene", config: composed, overwrite: false, ...overrides };
}

const explodingFs = {
  readFile: vi.fn(async () => {
    throw new Error("readFile should not have been called");
  }),
  writeFile: vi.fn(async () => {
    throw new Error("writeFile should not have been called");
  }),
  mkdir: vi.fn(async () => {
    throw new Error("mkdir should not have been called");
  }),
};

describe("relativeVisualizationPath", () => {
  it("is content/visualizations/<slug>.json, with forward slashes", () => {
    expect(relativeVisualizationPath("two-circles")).toBe("content/visualizations/two-circles.json");
  });
});

describe("saveVisualization — validation (short-circuits before touching fs)", () => {
  it.each([
    ["an invalid slug", { slug: "../escape" }, "Invalid slug"],
    ["a blank title", { title: "  " }, "Title is required"],
    ["an over-long title", { title: "x".repeat(121) }, "Title is required"],
    ["an unknown subject", { subject: "chemistry" }, "Unknown subject"],
    ["an unknown engine", { engine: "none" as never }, "Unknown engine"],
    ["a composed-scene config that fails its guard", { config: { canvas: {}, elements: "nope" } }, "composed-scene"],
    ["a programmable-scene config that fails its guard", { engine: "programmable-scene" as const, config: { program: 1 } }, "programmable-scene"],
  ])("rejects %s", async (_name, override, message) => {
    const result = await saveVisualization(params(override), { fsDeps: explodingFs });
    expect(result).toEqual({ ok: false, status: 400, error: expect.stringContaining(message) });
  });

  it("accepts an empty-string subject as 'no subject'", async () => {
    const root = mkdtempSync(join(tmpdir(), "viz-"));
    try {
      const result = await saveVisualization(params({ subject: "" }), { contentRoot: root });
      expect(result.ok).toBe(true);
      const written = JSON.parse(readFileSync(join(root, "content/visualizations/two-circles.json"), "utf8"));
      expect(written).not.toHaveProperty("subject");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("saveVisualization — local mode (real temp directory)", () => {
  let root: string;
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("creates content/visualizations/ and the file when neither exists yet", async () => {
    root = mkdtempSync(join(tmpdir(), "viz-"));
    const result = await saveVisualization(params({ subject: "physics" }), { contentRoot: root });
    expect(result).toEqual({ ok: true, mode: "local", path: join(root, "content/visualizations/two-circles.json"), created: true });

    const written = JSON.parse(readFileSync(join(root, "content/visualizations/two-circles.json"), "utf8"));
    expect(written).toEqual({ title: "Two circles", subject: "physics", engine: "composed-scene", config: composed });
  });

  it("writes keys in a fixed order and ends with a newline, so an unchanged re-save is an empty diff", async () => {
    root = mkdtempSync(join(tmpdir(), "viz-"));
    await saveVisualization(params({ subject: "physics" }), { contentRoot: root });
    const first = readFileSync(join(root, "content/visualizations/two-circles.json"), "utf8");
    expect(Object.keys(JSON.parse(first))).toEqual(["title", "subject", "engine", "config"]);
    expect(first.endsWith("}\n")).toBe(true);

    await saveVisualization(params({ subject: "physics", overwrite: true }), { contentRoot: root });
    expect(readFileSync(join(root, "content/visualizations/two-circles.json"), "utf8")).toBe(first);
  });

  it("refuses to overwrite an existing visualization unless overwrite is true (409)", async () => {
    root = mkdtempSync(join(tmpdir(), "viz-"));
    await saveVisualization(params({ title: "Original" }), { contentRoot: root });

    const clash = await saveVisualization(params({ title: "Clobber" }), { contentRoot: root });
    expect(clash).toEqual({ ok: false, status: 409, error: expect.stringContaining("already exists") });
    expect(JSON.parse(readFileSync(join(root, "content/visualizations/two-circles.json"), "utf8")).title).toBe("Original");
  });

  it("replaces an existing visualization when overwrite is true, reporting created: false", async () => {
    root = mkdtempSync(join(tmpdir(), "viz-"));
    await saveVisualization(params({ title: "Original" }), { contentRoot: root });

    const result = await saveVisualization(params({ title: "Renamed", overwrite: true }), { contentRoot: root });
    expect(result).toMatchObject({ ok: true, mode: "local", created: false });
    expect(JSON.parse(readFileSync(join(root, "content/visualizations/two-circles.json"), "utf8")).title).toBe("Renamed");
  });

  it("never touches content/editorials — saving a visualization creates no editorial", async () => {
    root = mkdtempSync(join(tmpdir(), "viz-"));
    await saveVisualization(params(), { contentRoot: root });
    expect(existsSync(join(root, "content/editorials"))).toBe(false);
  });

  it("saves a programmable scene", async () => {
    root = mkdtempSync(join(tmpdir(), "viz-"));
    const result = await saveVisualization(params({ engine: "programmable-scene", config: programmable }), { contentRoot: root });
    expect(result.ok).toBe(true);
  });

  it("reports a write failure as 500", async () => {
    root = mkdtempSync(join(tmpdir(), "viz-"));
    const result = await saveVisualization(params(), {
      contentRoot: root,
      fsDeps: {
        readFile: async () => {
          throw new Error("ENOENT");
        },
        mkdir: async () => {},
        writeFile: async () => {
          throw new Error("EACCES");
        },
      },
    });
    expect(result).toEqual({ ok: false, status: 500, error: "Failed to write the visualization file." });
  });
});

function fakeGithub(overrides: Partial<GithubClient> = {}): GithubClient & { calls: Record<string, unknown[]> } {
  const calls: Record<string, unknown[]> = { putFileContent: [], createBranch: [] };
  return {
    calls,
    getDefaultBranchSha: async () => "base-sha",
    getFileContent: async () => null,
    createBranch: async (...args) => {
      calls.createBranch!.push(args);
    },
    putFileContent: async (...args) => {
      calls.putFileContent!.push(args);
      return { commitUrl: "https://github.com/o/r/commit/abc" };
    },
    ...overrides,
  };
}

describe("saveVisualization — GitHub mode", () => {
  function githubEnv() {
    vi.stubEnv("KEYSTATIC_GITHUB_CLIENT_ID", "client-id");
    vi.stubEnv("KEYSTATIC_GITHUB_REPO", "owner/repo");
  }

  it("requires a token-backed client (401) when none is supplied", async () => {
    githubEnv();
    const result = await saveVisualization(params(), {});
    expect(result).toMatchObject({ ok: false, status: 401 });
  });

  it("commits a new file on its own branch, with no sha, and reports created: true", async () => {
    githubEnv();
    const client = fakeGithub();
    const result = await saveVisualization(params(), { githubClient: client, now: () => 1234 });

    expect(result).toEqual({
      ok: true,
      mode: "github",
      branch: "keystatic/scene-builder-viz-two-circles-1234",
      commitUrl: "https://github.com/o/r/commit/abc",
      created: true,
    });
    const [owner, repo, filePath, put] = client.calls.putFileContent![0] as [string, string, string, Record<string, unknown>];
    expect([owner, repo, filePath]).toEqual(["owner", "repo", "content/visualizations/two-circles.json"]);
    expect(put.sha).toBeUndefined();
    expect(put.branch).toBe("keystatic/scene-builder-viz-two-circles-1234");
    expect(put.message).toBe("scene-builder: create visualization two-circles");
    expect(JSON.parse(Buffer.from(put.contentBase64 as string, "base64").toString("utf8")).title).toBe("Two circles");
  });

  it("returns 409 for an existing file without overwrite, and creates no branch", async () => {
    githubEnv();
    const client = fakeGithub({ getFileContent: async () => ({ sha: "old-sha", contentBase64: "" }) });
    const result = await saveVisualization(params(), { githubClient: client });
    expect(result).toMatchObject({ ok: false, status: 409 });
    expect(client.calls.createBranch).toHaveLength(0);
  });

  it("updates an existing file with its current sha when overwrite is true", async () => {
    githubEnv();
    const client = fakeGithub({ getFileContent: async () => ({ sha: "old-sha", contentBase64: "" }) });
    const result = await saveVisualization(params({ overwrite: true }), { githubClient: client, now: () => 1 });
    expect(result).toMatchObject({ ok: true, mode: "github", created: false });
    const put = (client.calls.putFileContent![0] as unknown[])[3] as Record<string, unknown>;
    expect(put.sha).toBe("old-sha");
    expect(put.message).toBe("scene-builder: update visualization two-circles");
  });

  it("maps each GitHub failure to 502 with a specific message", async () => {
    githubEnv();
    const boom = async () => {
      throw new Error("boom");
    };
    expect(await saveVisualization(params(), { githubClient: fakeGithub({ getFileContent: boom }) })).toEqual({
      ok: false, status: 502, error: "Failed to check for an existing file on GitHub.",
    });
    expect(await saveVisualization(params(), { githubClient: fakeGithub({ getDefaultBranchSha: boom }) })).toEqual({
      ok: false, status: 502, error: "Failed to look up the repository's base branch.",
    });
    expect(await saveVisualization(params(), { githubClient: fakeGithub({ createBranch: boom }) })).toEqual({
      ok: false, status: 502, error: "Failed to create a branch for this change.",
    });
    expect(await saveVisualization(params(), { githubClient: fakeGithub({ putFileContent: boom }) })).toEqual({
      ok: false, status: 502, error: "Failed to commit the visualization to GitHub.",
    });
  });

  it("fails clearly (500) when KEYSTATIC_GITHUB_REPO is malformed", async () => {
    vi.stubEnv("KEYSTATIC_GITHUB_CLIENT_ID", "client-id");
    vi.stubEnv("KEYSTATIC_GITHUB_REPO", "not-a-repo");
    const result = await saveVisualization(params(), { githubClient: fakeGithub() });
    expect(result).toMatchObject({ ok: false, status: 500 });
  });
});
