import { s } from "velite";
import { describe, expect, it } from "vitest";
import { vizEngines, libraryVizEngines, MIN_PUBLISHED_YEAR, optionalDate, withoutBlanks } from "./velite.config";

// Schema-level check for the only change to this file (the
// vizEngines tuple) — a full `pnpm generate` build-time check against a
// composed-scene fixture file was also run manually during implementation
// and passed; this test keeps that
// coverage exercised on every run without needing a committed fixture MDX
// file just for the test.
// Schema-level check for the only change to this file (the
// vizEngines tuple) — a full `pnpm generate` build-time check against a
// composed-scene fixture file was also run manually during implementation
// and passed; this test keeps that
// coverage exercised on every run without needing a committed fixture MDX
// file just for the test.
//
// "programmable-scene" was later added to the same tuple, the same way.
describe("velite.config vizEngines", () => {
  const schema = s.enum(vizEngines);

  it("accepts composed-scene", () => {
    expect(schema.safeParse("composed-scene").success).toBe(true);
  });

  it("accepts programmable-scene", () => {
    expect(schema.safeParse("programmable-scene").success).toBe(true);
  });

  it("accepts celestial-sphere-explorer", () => {
    expect(schema.safeParse("celestial-sphere-explorer").success).toBe(true);
  });

  it("accepts relative-period-sandbox", () => {
    expect(schema.safeParse("relative-period-sandbox").success).toBe(true);
  });

  it("accepts blackbody-spectrum-comparison", () => {
    expect(schema.safeParse("blackbody-spectrum-comparison").success).toBe(true);
  });

  it("still accepts all four pre-existing values, unchanged", () => {
    for (const value of ["graph-array-stepper", "trajectory-sandbox", "orbital-sandbox", "none"]) {
      expect(schema.safeParse(value).success).toBe(true);
    }
  });

  it("rejects a value outside the enum", () => {
    expect(schema.safeParse("not-a-real-engine").success).toBe(false);
  });

  it("accepts library, the reference to a standalone visualization", () => {
    expect(schema.safeParse("library").success).toBe(true);
  });
});

// Two junk editorials (content/editorials/astronomy/dsadas.mdx and
// content/editorials/physics/apaya.mdx, both now deleted) shipped with
// `publishedAt` values in the years 0011 and 0031. This guard turns an
// implausible publishedAt into a build-time failure instead of a silent
// merge. Isolated here the same way the vizEngines tests above isolate
// their sub-schema, since s.path()/s.mdx() need Velite's own file-context
// metadata and can't be exercised via a bare .safeParse() call.
describe("velite.config publishedAt guard", () => {
  const publishedAtSchema = s
    .isodate()
    .refine((value) => new Date(value).getUTCFullYear() >= MIN_PUBLISHED_YEAR, (value) => ({
      message: `publishedAt "${value}" is before ${MIN_PUBLISHED_YEAR} — looks like placeholder/test data, not a real publish date.`,
    }));

  it("rejects the exact junk publishedAt values previously shipped in the now-deleted dsadas.mdx / apaya.mdx", () => {
    expect(publishedAtSchema.safeParse("0011-01-01").success).toBe(false);
    expect(publishedAtSchema.safeParse("0031-01-01").success).toBe(false);
  });

  it(`rejects any date before ${MIN_PUBLISHED_YEAR}`, () => {
    expect(publishedAtSchema.safeParse("2019-12-31").success).toBe(false);
  });

  it(`accepts a date from ${MIN_PUBLISHED_YEAR} onward`, () => {
    expect(publishedAtSchema.safeParse(`${MIN_PUBLISHED_YEAR}-01-01`).success).toBe(true);
    expect(publishedAtSchema.safeParse("2024-06-15").success).toBe(true);
  });

  it("still throws for a value that isn't a valid ISO date at all (pre-existing s.isodate() behavior — it throws rather than a graceful safeParse failure; unaffected by this guard, which only adds a .refine() after it)", () => {
    expect(() => publishedAtSchema.safeParse("not-a-date")).toThrow();
  });
});

// Confirms every real editorial clears
// the new guard — reads their actual frontmatter directly (via
// gray-matter, already a project dependency) rather than depending on a
// full `pnpm generate` run.
describe("velite.config publishedAt guard — real content", () => {
  it("every real editorial's publishedAt is at or after MIN_PUBLISHED_YEAR", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const matter = (await import("gray-matter")).default;

    const root = join(__dirname, "content/editorials");
    // Originals only: a translation (`<slug>.id.mdx`) has no publishedAt of its own.
    const files = readdirSync(root, { recursive: true, encoding: "utf-8" }).filter(
      (entry) => entry.toString().endsWith(".mdx") && !/\.[a-z]{2}\.mdx$/.test(entry.toString()),
    );

    // Only guards against the glob silently matching nothing; the number of
    // editorials is expected to grow, so it is not pinned.
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const raw = readFileSync(join(root, file.toString()), "utf-8");
      const { data } = matter(raw);
      const year = new Date(data.publishedAt).getUTCFullYear();
      expect(year).toBeGreaterThanOrEqual(MIN_PUBLISHED_YEAR);
    }
  });
});

// The engines a library visualization may use are every real engine, listed
// once more as a literal tuple (s.enum needs a non-empty tuple type, which a
// .filter() of vizEngines cannot give it). This keeps the two lists in
// lockstep: adding an engine to vizEngines without adding it here fails.
describe("velite.config libraryVizEngines", () => {
  it("is vizEngines minus \"none\" and \"library\", in the same order", () => {
    expect([...libraryVizEngines]).toEqual(vizEngines.filter((e) => e !== "none" && e !== "library"));
  });

  it("cannot itself point at the library or at nothing", () => {
    expect(libraryVizEngines as readonly string[]).not.toContain("library");
    expect(libraryVizEngines as readonly string[]).not.toContain("none");
  });
});

// Materials' optional provenance fields (publishedAt, updatedAt, authors,
// coAuthors): the empty state the content template writes must be accepted.
describe("velite.config material provenance fields", () => {
  const date = optionalDate("publishedAt");

  it('accepts "" (not recorded) and keeps it as ""', () => {
    const result = date.safeParse("");
    expect(result.success).toBe(true);
    expect(result.success && result.data).toBe("");
  });

  it("accepts a real date and rejects placeholder or malformed ones", () => {
    expect(date.safeParse("2026-03-31").success).toBe(true);
    expect(date.safeParse("0011-01-01").success).toBe(false);
    expect(date.safeParse("2019-12-31").success).toBe(false);
    expect(date.safeParse("March").success).toBe(false);
  });

  it('drops the blank name in the template\'s [""] and keeps real ones', () => {
    expect(withoutBlanks([""])).toEqual([]);
    expect(withoutBlanks([" Renée ", "", "Ari"])).toEqual(["Renée", "Ari"]);
  });
});
