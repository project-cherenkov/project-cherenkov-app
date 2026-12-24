import { defineCollection, defineConfig, s } from "velite";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

import { extractToc, rehypeHeadingIds } from "./lib/docs-headings";
import { CONTENT_LOCALES, DEFAULT_CONTENT_LANGUAGE, splitTranslationSuffix } from "./lib/content-language";
import { isSafePracticeUrl } from "./lib/practice-links";

// Mirrors the frontmatter schema documented for editorials.
//
// OPEN QUESTION: `principle` / `errorType` are left as free
// strings on purpose — the taxonomy isn't finalized. Don't tighten these to
// z.enum([...]) until there are enough real editorials to see the real
// vocabulary. When that happens, this is the only file that needs to change.
//
// NOTE — flagging, not guessing: the project brief says "every published editorial
// ships with a working interactive visualization... there is no such thing
// as an editorial page without one," but the schema lists "none" as a
// valid `vizEngine`. Those two lines conflict. This schema keeps "none" per
// the literal type (so nothing here silently forecloses the option), but
// the archive/editorial UI treats it as a content error rather than a
// legitimate state — see `lib/content.ts`. Flag this back to confirm which
// rule wins before Phase 1 ships for real.
// Exported (only change beyond adding "composed-scene" itself) so
// velite.config.test.ts can assert against the schema directly rather than
// only via a full `pnpm generate` build-time check.
export const vizEngines = [
  "graph-array-stepper",
  "trajectory-sandbox",
  "orbital-sandbox",
  "blackbody-spectrum-comparison",
  "relative-period-sandbox",
  "composed-scene",
  "programmable-scene",
  "celestial-sphere-explorer",
  "earth-precession-sandbox",
  // A reference to a standalone visualization in content/visualizations/
  // (value: { slug }). Resolved to the referenced visualization's real
  // engine + config before anything renders (lib/viz-library.ts), so no
  // engine ever sees this discriminant.
  "library",
  "none",
] as const;

// The engines a standalone library visualization can use: every real engine,
// but not "none" (nothing to store) and not "library" (a library entry
// pointing at another library entry would need cycle handling for no gain).
// A literal tuple (not a .filter()) because s.enum needs a non-empty tuple
// type; velite.config.test.ts asserts it stays equal to vizEngines minus
// those two, so a new engine cannot be added to one list and forgotten here.
export const libraryVizEngines = [
  "graph-array-stepper",
  "trajectory-sandbox",
  "orbital-sandbox",
  "blackbody-spectrum-comparison",
  "relative-period-sandbox",
  "composed-scene",
  "programmable-scene",
  "celestial-sphere-explorer",
  "earth-precession-sandbox",
] as const;

const subjects = ["informatics", "physics", "astronomy"] as const;

// Visibility of an editorial or material. "published" is visible to every
// visitor; "draft" is visible to editors only (lib/editor-access.ts) and is
// left out of every public surface: the archive and materials lists, the home
// page, the syllabus and planner, search, the sitemap and llms.txt. It
// defaults to "published" so content written before this field existed (and
// anything Keystatic saves without it) keeps its current behaviour.
export const contentStatuses = ["published", "draft"] as const;

// Guard: reject placeholder/test `publishedAt` values (the two junk
// editorials removed in this same change had `publishedAt` values in the
// years 0011 and 0031) with a hard build failure rather than a silent
// merge. 2020 predates this project by a comfortable margin, so any real
// editorial will clear it easily.
export const MIN_PUBLISHED_YEAR = 2020;

// Globs (relative to a collection's folder) that match translation files.
const TRANSLATION_IGNORE = CONTENT_LOCALES.map((locale) => `**/*.${locale}.mdx`);
const TRANSLATION_PATTERN = (folder: string) =>
  TRANSLATION_IGNORE.map((glob) => `${folder}/${glob}`);

// Optional provenance fields on materials: "" (not recorded) or a real date.
// "" is kept as "" rather than turned into undefined, so what the frontmatter
// says is what the content has.
export function optionalDate(name: string) {
  return s
    .string()
    .default("")
    .refine((value) => value === "" || (/^\d{4}-\d{2}-\d{2}/.test(value) && !Number.isNaN(Date.parse(value))), (value) => ({
      message: `${name} "${value}" must be empty or a date like 2026-03-31.`,
    }))
    .refine((value) => value === "" || new Date(value).getUTCFullYear() >= MIN_PUBLISHED_YEAR, (value) => ({
      message: `${name} "${value}" is before ${MIN_PUBLISHED_YEAR}: looks like placeholder data, not a real date.`,
    }));
}

// `authors: [""]` is the template's empty state; blank names are dropped.
export const withoutBlanks = (names: string[]) => names.map((name) => name.trim()).filter((name) => name !== "");

const editorials = defineCollection({
  name: "Editorial",
  // `<slug>.id.mdx` / `<slug>.en.mdx` are translations of `<slug>.mdx`: they
  // live in their own collection below, so they are not editorials of their own.
  pattern: ["editorials/**/*.mdx", ...TRANSLATION_IGNORE.map((glob) => `!editorials/${glob}`)],
  schema: s
    .object({
      title: s.string().max(120),
      subject: s.enum(subjects),
      status: s.enum(contentStatuses).default("published"),
      // The language the original is written in. A translation file adds
      // another; see lib/content-language.ts for why no flag marks a gap.
      language: s.enum(CONTENT_LOCALES).default(DEFAULT_CONTENT_LANGUAGE),
      hook: s.string().max(280),
      tags: s.array(s.string()),
      principle: s.string(), // open string — see note above
      errorType: s.string().optional(), // open string — see note above
      // One plain sentence stating what the visualization shows (its result),
      // rendered as a visible caption. Canvases are invisible to crawlers,
      // AI tools and screen readers, so this is the text equivalent.
      vizDescription: s.string().max(400).optional(),
      vizConfig: s
        .object({
          discriminant: s.enum(vizEngines),
          value: s.record(s.string(), s.unknown()).default({}),
        })
        .default({ discriminant: "none", value: {} }),
      publishedAt: s
        .isodate()
        .refine((value) => new Date(value).getUTCFullYear() >= MIN_PUBLISHED_YEAR, (value) => ({
          message: `publishedAt "${value}" is before ${MIN_PUBLISHED_YEAR} — looks like placeholder/test data, not a real publish date.`,
        })),
      updatedAt: s.isodate().optional(),
      authors: s.array(s.string()).default([]),
      coAuthors: s.array(s.string()).default([]),
      // Optional link into the syllabus (a topic id from lib/syllabus). Empty
      // string is what Keystatic writes for "none", so normalise it away.
      syllabusTopic: s
        .string()
        .optional()
        .transform((value) => value || undefined),
      // External practice problems: links only, https only, each with a
      // "checked on" date so a stale link is visible. See lib/practice-links.ts.
      practiceLinks: s
        .array(
          s.object({
            title: s.string().max(120),
            url: s.string().refine(isSafePracticeUrl, {
              message: "practice link must be an https:// URL with a real host",
            }),
            checkedOn: s.isodate(),
          }),
        )
        .default([]),
      // Full proof + prose body, compiled to a renderable MDX component.
      body: s.mdx(),
      // Derived from the file path (content/editorials/<subject>/<slug>.mdx),
      // not from frontmatter — keeps the URL and the file location in sync.
      slug: s.path(),
    })
    .transform((data) => ({
      ...data,
      // content/editorials/physics/foo.mdx -> "foo"
      slug: data.slug.split("/").pop() as string,
      url: `/archive/${data.subject}/${data.slug.split("/").pop()}`,
    })),
});

// Materials: unsigned, topic-by-topic breakdowns of the syllabus. Deliberately
// a separate collection from editorials — no author, no principle/errorType
// (the archive's index) — because they are indexed by syllabus topic, not by
// principle. A visualization is OPTIONAL here: `vizConfig` has the same
// shape as an editorial's but defaults to "none", and "none" is a legitimate
// state for a material (unlike for an editorial, where it is flagged as a
// content error). A topic's first explanation is where a picture helps most,
// so the field exists; requiring one for every material would stall content.
// `topic` must be a topic id from
// lib/syllabus for the same `subject`; content-integrity.test.ts enforces it.
const materials = defineCollection({
  name: "Material",
  pattern: ["materials/**/*.mdx", ...TRANSLATION_IGNORE.map((glob) => `!materials/${glob}`)],
  schema: s
    .object({
      title: s.string().max(120),
      subject: s.enum(subjects),
      status: s.enum(contentStatuses).default("published"),
      language: s.enum(CONTENT_LOCALES).default(DEFAULT_CONTENT_LANGUAGE),
      topic: s.string(),
      summary: s.string().max(280),
      // Provenance, same fields as an editorial's but all optional: materials
      // were written before these existed. An empty string means "not recorded"
      // (that is what the frontmatter template and Keystatic write). A recorded
      // date must be a real date and not placeholder data. The MAT-NN id on
      // material cards ranks by publishedAt, with undated materials first
      // (they predate the field): see lib/edition.ts.
      publishedAt: optionalDate("publishedAt"),
      updatedAt: optionalDate("updatedAt"),
      authors: s.array(s.string()).default([]).transform(withoutBlanks),
      coAuthors: s.array(s.string()).default([]).transform(withoutBlanks),
      vizConfig: s
        .object({
          discriminant: s.enum(vizEngines),
          value: s.record(s.string(), s.unknown()).default({}),
        })
        .default({ discriminant: "none", value: {} }),
      body: s.mdx(),
      // Derived from the file path, same as editorials.
      slug: s.path(),
    })
    .transform((data) => {
      const slug = data.slug.split("/").pop() as string;
      return { ...data, slug, url: `/materials/${data.subject}/${slug}` };
    }),
});

// Visualization library: a visualization that exists on its own, in
// content/visualizations/<slug>.json, instead of inside one editorial's
// frontmatter. Editorials and materials reference one with
// `vizConfig: { discriminant: library, value: { slug } }`; that reference is
// resolved at read time (lib/viz-library.ts), so inline vizConfig keeps
// working exactly as before and one visualization can serve many pages.
//
// Deliberately NO status field: a library entry is invisible to readers until a
// page references it, and that page has its own draft/published status, so a
// second lifecycle would only add a way for a published page to break.
// `config` is checked by the engine's own guard (at render, and for every
// committed file in content-integrity.test.ts), same as inline vizConfig.value.
const visualizations = defineCollection({
  name: "Visualization",
  pattern: "visualizations/**/*.json",
  schema: s
    .object({
      title: s.string().max(120),
      // Optional: a reusable visualization need not belong to one subject.
      subject: s.enum(subjects).optional(),
      engine: s.enum(libraryVizEngines),
      config: s.record(s.string(), s.unknown()),
      // Derived from the file path, same as editorials.
      slug: s.path(),
    })
    .transform((data) => ({
      ...data,
      // content/visualizations/foo.json -> "foo"
      slug: data.slug.split("/").pop() as string,
    })),
});

// Translations of an editorial or material. Only the reader-facing text is
// translated; the subject, topic, visualization and everything else come from
// the original, so a translation cannot drift from it. The file name decides
// which original it belongs to and which language it is in.
const editorialTranslations = defineCollection({
  name: "EditorialTranslation",
  pattern: TRANSLATION_PATTERN("editorials"),
  schema: s
    .object({
      title: s.string().max(120),
      hook: s.string().max(280),
      // The visualization caption and the step notes live in the original's
      // frontmatter, so a translation carries its own (lib/viz-text.ts).
      // `vizNotes` lines up with the original's steps by position.
      vizDescription: s.string().max(400).optional(),
      vizNotes: s.array(s.string().max(400)).optional(),
      body: s.mdx(),
      slug: s.path(),
    })
    .transform((data) => {
      const { slug, locale } = splitTranslationSuffix(data.slug.split("/").pop() as string);
      return { ...data, slug, locale: locale ?? DEFAULT_CONTENT_LANGUAGE, subject: data.slug.split("/")[1] as string };
    }),
});

const materialTranslations = defineCollection({
  name: "MaterialTranslation",
  pattern: TRANSLATION_PATTERN("materials"),
  schema: s
    .object({
      title: s.string().max(120),
      summary: s.string().max(280),
      // Step notes, as for editorials (lib/viz-text.ts).
      vizNotes: s.array(s.string().max(400)).optional(),
      body: s.mdx(),
      slug: s.path(),
    })
    .transform((data) => {
      const { slug, locale } = splitTranslationSuffix(data.slug.split("/").pop() as string);
      return { ...data, slug, locale: locale ?? DEFAULT_CONTENT_LANGUAGE, subject: data.slug.split("/")[1] as string };
    }),
});

// Updates: a dated, typed log of changes that someone relying on the site
// would act on differently for knowing (a syllabus change, new content, a
// feature, a fix that affected them, a notice). The closed set of types is on
// purpose: no "miscellaneous", so every entry has to say what kind of change
// it is. Files are `updates/<date>-<slug>.mdx`, with an optional translation
// `updates/<date>-<slug>.id.mdx`. `date` and `type` belong to the original; a
// translation carries only the translated text.
export const updateTypes = ["syllabus", "content", "feature", "fix", "notice"] as const;

const updates = defineCollection({
  name: "Update",
  pattern: "updates/**/*.mdx",
  schema: s
    .object({
      title: s.string().max(120),
      summary: s.string().max(280),
      date: s.isodate().optional(),
      type: s.enum(updateTypes).optional(),
      language: s.enum(CONTENT_LOCALES).optional(),
      author: s.string().optional(),
      // Pinned updates always appear at the top of /updates regardless of date.
      // Only originals should set this; translations inherit the value from their original.
      pinned: s.boolean().default(false),
      body: s.mdx(),
      slug: s.path(),
    })
    .transform((data, { addIssue }) => {
      const fileSlug = data.slug.split("/").pop() as string;
      const { slug, locale } = splitTranslationSuffix(fileSlug);
      const isOriginal = locale === undefined;
      if (isOriginal && (!data.date || !data.type)) {
        addIssue({ code: "custom", message: `update "${fileSlug}" needs a date and a type` });
      }
      return {
        ...data,
        slug,
        isOriginal,
        locale: locale ?? data.language ?? DEFAULT_CONTENT_LANGUAGE,
      };
    }),
});

// Docs: reader- and contributor-facing documentation, rendered at
// /[locale]/docs. One file per page per language:
//   content/docs/<locale>/<slug>.mdx        e.g. content/docs/en/getting-started.mdx
// The English set is the source of truth; a page that has no file in the
// reader's language falls back to English (see lib/docs.ts), so adding an
// Indonesian translation is just adding the same-named file under docs/id/.
// Deliberately NOT the same collection as editorials/materials: docs have no
// subject, author or syllabus topic, and they carry a table of contents.
// The developer-facing notes in the repo's top-level docs/ folder (env vars,
// deployment, architecture) are NOT part of this collection and are never
// published on the site.
export const docSections = ["start", "reading", "contributing"] as const;
export const docLocales = ["en", "id"] as const;

const docs = defineCollection({
  name: "Doc",
  pattern: "docs/**/*.mdx",
  schema: s
    .object({
      title: s.string().max(100),
      // Becomes the page's <meta name="description"> and its card text.
      description: s.string().max(200),
      section: s.enum(docSections),
      // Lower first, within a section.
      order: s.number().int().default(100),
      // ISO date of the last substantive edit; feeds the sitemap + JSON-LD.
      updatedAt: s.isodate().optional(),
      // Heading ids are added per-field so editorials/materials are unchanged.
      body: s.mdx({ rehypePlugins: [rehypeHeadingIds] }),
      toc: s
        .custom((value) => value === undefined || typeof value === "string")
        .transform((value, { meta }) =>
          // meta.content is the Markdown body (frontmatter already stripped).
          extractToc(typeof value === "string" ? value : String(meta.content ?? "")),
        ),
      slug: s.path(),
    })
    .transform((data) => {
      // "docs/en/getting-started" -> locale "en", slug "getting-started"
      const [, locale = "", ...rest] = data.slug.split("/");
      const slug = rest.join("/");
      return { ...data, locale, slug, url: `/docs/${slug}` };
    }),
});

export default defineConfig({
  root: "content",
  collections: { editorials, materials, visualizations, editorialTranslations, materialTranslations, updates, docs },
  mdx: {
    // $inline$ and $$display$$ math in editorial prose compiles to static
    // KaTeX HTML at build time — no client JS, no reflow ('s reason
    // for choosing KaTeX in the first place). The CSS that markup needs is
    // imported per-page in app/[locale]/archive/[subject]/[slug]/editorial-view.tsx,
    // not globally, per the code-splitting rule.
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
  },
});
