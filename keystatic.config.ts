import { config, collection, singleton, fields } from "@keystatic/core";
import { QUESTION_DIFFICULTIES, QUESTION_STATUSES } from "./lib/planner-vocab";
import { quizKeyPattern } from "./lib/quiz-bank/key";
import { QUESTION_TYPES, MAX_STATEMENTS } from "./lib/quiz-types";
import { quizTopicSelectOptions, topicSelectOptions } from "./lib/syllabus";

// Stage presets of the celestial-sphere-explorer engine (see its types.ts).
const CELESTIAL_STAGES = ["overview", "equatorial", "horizontal", "ecliptic", "compare"] as const;

function celestialStagePreset(stage: (typeof CELESTIAL_STAGES)[number]) {
  return fields.object({
    world: fields.select({
      label: "World",
      options: [
        { label: "Ground (observer's horizon fixed)", value: "ground" },
        { label: "Sky (equatorial frame fixed)", value: "sky" },
      ],
      defaultValue: stage === "equatorial" || stage === "ecliptic" ? "sky" : "ground",
    }),
    star: fields.select({
      label: "Star",
      options: ["sirius", "betelgeuse", "vega", "polaris"].map((value) => ({ label: value, value })),
      defaultValue: "sirius",
    }),
    latitudeDeg: fields.number({ label: "Observer latitude (deg)", description: "-90 to 90." }),
    lstMinutes: fields.integer({ label: "Local sidereal time (minutes)", description: "0 to 1439." }),
    frame: fields.select({
      label: "Frame",
      options: [
        { label: "Equatorial", value: "equatorial" },
        { label: "Horizontal", value: "horizontal" },
        { label: "Ecliptic", value: "ecliptic" },
        ...(stage === "compare" ? [{ label: "All", value: "all" }] : []),
      ],
      defaultValue: stage === "compare" ? "all" : stage === "horizontal" ? "horizontal" : stage === "ecliptic" ? "ecliptic" : "equatorial",
    }),
    sunLambdaDeg: fields.number({ label: "Sun's ecliptic longitude (deg)", description: "0 to 360." }),
    camera: fields.object({
      yawDeg: fields.number({ label: "Camera yaw (deg)", description: "-180 to 180." }),
      pitchDeg: fields.number({ label: "Camera pitch (deg)", description: "-85 to 85." }),
    }),
  });
}

// Mirrors velite.config.ts field-for-field. If either
// schema changes, the other must change with it — there is no automated
// sync between them (a known MEDIUM risk).
// keystatic.config.test.ts is the automated check that catches drift going
// forward: it constructs a real reader against this config and asserts it
// can read every real content/editorials/**/*.mdx file.
//
// This file's `vizConfig` field previously
// diverged from velite.config.ts's actual schema — velite.config.ts
// requires `vizConfig: { discriminant: <engine>, value: {...} }`, but this
// file bound `vizConfig` directly to a flat superset-of-fields object and
// kept the engine selector in a separate top-level `vizEngine` field. That
// mismatch made Keystatic's reader reject every real editorial ("Key on
// object value 'discriminant' is not allowed"), confirmed live against the
// repository's own content. The stale in-code claim that this was already
// verified via a "round-trip check" was wrong — it was not; the
// real check is keystatic.config.test.ts, added alongside this fix.
//
// Fix: `vizConfig` is now itself `fields.object({ discriminant, value })`,
// structurally matching velite.config.ts one-to-one — `discriminant` is a
// plain nested fields.select() matching every real content file.
// Everything else below still matches the original design
// as written.
//
//   2. Three separate collections (one per subject), each hardcoded to its
//      own content/editorials/<subject>/* path, instead of one collection
//      with subject as an editable field — makes a folder/frontmatter
//      subject mismatch structurally impossible. `subject` IS still
//      declared as a field (see BUGFIX comment on editorialSchema below,
//      also found via the round-trip check) but as a select with exactly
//      one fixed option per collection, so it's present-but-unchangeable.
//   3. slug is an explicit author-set field, not auto-derived from title —
//      Velite derives its slug from the filename, and retitling a published
//      piece must never silently change its URL.
//   4. principle / errorType stay free-text, not fields.select — the
//      taxonomy is still an open question (velite.config.ts's own comment).
//   5. vizConfig.discriminant's select includes "none" as a legal value,
//      matching velite.config.ts today, even though it is flagged there as
//      conflicting with the project brief. Not resolved here.
//
// A live report showed that informaticsEditorials — and the
// other two subject collections — still showed every engine's fields,
// physics/astronomy included, regardless of subject or the chosen
// discriminant. The original fix shipped `vizConfig.value` as ONE
// flat fields.object() superset covering all three scalar engines' fields
// as optional siblings (graph-array-stepper's array/steps AND
// trajectory-sandbox's gravity/initial AND orbital-sandbox's eccentricity/
// massRatio, all always visible together). The comment that used to sit
// here claimed fields.conditional() couldn't be used instead, because it
// "flattens each branch's fields directly under value on disk" in a way
// that "can't accept" the fully generic, open-ended value shape that
// composed-scene/programmable-scene need. That claim was WRONG for the
// three scalar engines specifically — verified directly, not assumed:
// installed @keystatic/core@0.6.8 in isolation, built vizConfig as
// fields.conditional() with one typed branch per real engine, and
// round-tripped all three real hand-authored editorials
// (binary-search-on-answer.mdx, projectile-range-symmetry.mdx,
// eccentric-transit-duration.mdx) through a real reader — each came back
// with ONLY its own engine's fields, no cross-contamination, then
// confirmed the same against this repo's actual keystatic.config.test.ts
// (all 4 tests still pass; see that file's comments too).
//
// The claim IS still correct for composed-scene/programmable-scene: their
// value is an arbitrary tree (SceneElement[]/SceneControl[]/SceneStep[],
// or a recursive ProgramNode — components/viz/programmable-scene/types.ts)
// that no fixed Keystatic field set can represent, and no generic/JSON
// field type exists in this Keystatic version to fall back on (same
// finding as the `pointers` comment below). So `vizConfig` below is now a
// real fields.conditional() with a typed branch per scalar engine, and a
// placeholder branch for composed-scene/programmable-scene/none — opening
// an EXISTING composed-scene or programmable-scene editorial in this main
// form still fails today exactly as it did before this fix (confirmed:
// programmable-scene-fixture.mdx still throws the same
// "Key on object value ... is not allowed" class of error,
// keystatic.config.test.ts's own "documents ... the known
// programmable-scene limitation" test still passes unchanged) — those two
// engines are authored at the scene builder tool regardless, never
// through this field, so this is not a new regression, just an unchanged,
// already-documented limitation. What changes is real: the three engines
// that ARE authored through this form (every real editorial today) no
// longer show each other's fields.
// `kind` only changes the author-facing hints: the scene builder writes
// EDITORIALS only (lib/scene-builder-write.ts), so for a material the two
// scene engines have no authoring path yet and the hint says so. The field
// shape itself is identical, so the same files round-trip either way.
function vizConfigConditional(
  subject: "astronomy" | "physics" | "informatics",
  kind: "editorial" | "material" = "editorial",
) {
  const sceneHint =
    kind === "material"
      ? 'The scene builder writes editorials directly, so for a material build the scene in the visualization library (/keystatic/scene-builder/new) and pick "Library visualization" here instead.'
      : null;
  return fields.conditional(
    fields.select({
      label: "Visualization engine",
      options: [
        { label: "Graph / array stepper", value: "graph-array-stepper" },
        { label: "Trajectory sandbox", value: "trajectory-sandbox" },
        { label: "Orbital sandbox", value: "orbital-sandbox" },
        { label: "Blackbody spectrum comparison", value: "blackbody-spectrum-comparison" },
        { label: "Relative period sandbox", value: "relative-period-sandbox" },
        { label: "Composed scene", value: "composed-scene" },
        { label: "Programmable scene", value: "programmable-scene" },
        { label: "Celestial sphere explorer", value: "celestial-sphere-explorer" },
        { label: "Earth precession sandbox", value: "earth-precession-sandbox" },
        { label: "Library visualization", value: "library" },
        { label: "None", value: "none" },
      ],
      defaultValue: "none",
      // Carried over from the old outer-object
      // description (see git history): composed-scene/programmable-scene
      // aren't authored here — see each branch's own placeholder below for
      // the concrete scene builder URL.
      description:
        sceneHint ??
        `To reuse a standalone visualization, pick "Library visualization" and enter its slug ` +
          `(build one at /keystatic/scene-builder/new; no editorial is created for it). ` +
          `For "Composed scene" or "Programmable scene" built specifically for this ` +
          `editorial, use /keystatic/scene-builder?subject=${subject}&slug=<this editorial's slug> ` +
          `instead of setting fields here.`,
    }),
    {
      "graph-array-stepper": fields.object({
        array: fields.array(fields.number({ label: "Value" }), {
          label: "Array",
          itemLabel: (props) => String(props.value ?? ""),
        }),
        steps: fields.array(
          fields.object({
            // DEVIATION, found via the round-trip check: `pointers` is
            // documented in components/viz/graph-array-stepper/types.ts as
            // an open `Record<string, number>` (arbitrary named indices).
            // Neither fields.json() (doesn't exist in this Keystatic
            // version — checked against the package) nor fields.text()
            // holding raw JSON (tried; the real data is a genuine YAML
            // mapping, not a string, and Keystatic's reader rejects a
            // string where the file has a mapping) round-trips the real
            // data. What DOES work, verified against every real step in
            // content/editorials/informatics/binary-search-on-answer.mdx,
            // is a fixed-key object matching the only keys any current
            // editorial actually uses: lo, hi, mid (binary search's own
            // vocabulary). This is a genuine narrowing of the true
            // open-record type — an editorial using different pointer
            // names (e.g. a two-pointer technique's "left"/"right") will
            // NOT be authorable through this field as it stands. Flagging
            // as a real limitation, not silently covering for it:
            // extending this object with more optional named-pointer
            // fields as new algorithms are added is the pragmatic path
            // within this Keystatic version's real constraints.
            pointers: fields.object({
              lo: fields.integer({ label: "lo" }),
              hi: fields.integer({ label: "hi" }),
              mid: fields.integer({ label: "mid" }),
            }),
            highlight: fields.array(fields.integer({ label: "Index" }), {
              label: "Highlight indices",
              itemLabel: (props) => String(props.value ?? ""),
            }),
            note: fields.text({ label: "Note", multiline: true }),
          }),
          { label: "Steps", itemLabel: (props) => props.fields.note.value || "Step" },
        ),
      }),

      "trajectory-sandbox": fields.object({
        // physicsType's registry has exactly one entry today
        // (components/viz/trajectory-sandbox/index.tsx's own comment); new
        // scenarios add a registry entry there, not a schema change here.
        physicsType: fields.select({
          label: "Physics type",
          options: [{ label: "Projectile", value: "projectile" }],
          defaultValue: "projectile",
        }),
        gravity: fields.number({ label: "Gravity (m/s²)" }),
        initial: fields.object({
          speed: fields.number({ label: "Initial speed (m/s)" }),
          angleDeg: fields.number({ label: "Initial angle (degrees)" }),
        }),
        speedRange: fields.array(fields.number({ label: "Bound" }), {
          label: "Speed slider range [min, max]",
          itemLabel: (props) => String(props.value ?? ""),
        }),
        angleRange: fields.array(fields.number({ label: "Bound" }), {
          label: "Angle slider range [min, max]",
          itemLabel: (props) => String(props.value ?? ""),
        }),
      }),

      "orbital-sandbox": fields.object({
        eccentricity: fields.number({
          label: "Eccentricity",
          description: "0 = circular, must stay below 1 (types.ts comment).",
        }),
        semiMajorAxisPx: fields.number({
          label: "Semi-major axis (px)",
          description: "Schematic visual scale, not AU.",
        }),
        periodSeconds: fields.number({ label: "Orbit period (s)" }),
        massRatio: fields.number({
          label: "Mass ratio (planet/star)",
          description: "Defaults to 0.05 in the engine if left unset.",
        }),
        transitDepth: fields.number({
          label: "Transit depth (fractional flux drop)",
          description: "Defaults to 0.01 in the engine if left unset.",
        }),
        eccentricityRange: fields.array(fields.number({ label: "Bound" }), {
          label: "Eccentricity slider range [min, max]",
          itemLabel: (props) => String(props.value ?? ""),
        }),
        massRatioRange: fields.array(fields.number({ label: "Bound" }), {
          label: "Mass ratio slider range [min, max]",
          itemLabel: (props) => String(props.value ?? ""),
        }),
      }),

      "blackbody-spectrum-comparison": fields.object({
        // Every field is optional: the engine fixes the physics and the
        // 100–100,000 nm display window, and these only set the temperature
        // slider (defaults 6000 K, [3000, 12000] K, step 250 K).
        temperatureK: fields.number({
          label: "Initial temperature (K)",
          description: "Defaults to 6000 K in the engine if left unset. Must lie inside the slider range.",
        }),
        temperatureRangeK: fields.array(fields.number({ label: "Bound" }), {
          label: "Temperature slider range [min, max] (K)",
          itemLabel: (props) => String(props.value ?? ""),
        }),
        temperatureStepK: fields.number({
          label: "Temperature slider step (K)",
          description: "Defaults to 250 K in the engine if left unset.",
        }),
      }),

      "relative-period-sandbox": fields.object({
        // Every field is optional: the engine fixes the physics and the slider
        // ranges, and these only choose the opening mode and each slider's
        // starting value (days). Values must lie inside the slider range.
        mode: fields.select({
          label: "Opening mode",
          description: "Defaults to Earth's day in the engine if left unset.",
          options: [
            { label: "Earth's day", value: "earth-day" },
            { label: "Planetary orbits", value: "planetary-orbits" },
          ],
          defaultValue: "earth-day",
        }),
        allowModeSwitch: fields.checkbox({
          label: "Let the reader switch modes",
          description: "On by default. Turn off to lock the page to its opening mode and hide the mode selector.",
          defaultValue: true,
        }),
        siderealRotationDays: fields.number({
          label: "Sidereal rotation period (d)",
          description: "Earth's day mode. 0.5 to 2. Defaults to 0.9972696723.",
        }),
        earthOrbitPeriodDays: fields.number({
          label: "Earth's orbital period (d)",
          description: "Earth's day mode. 10 to 1000. Defaults to 365.2564.",
        }),
        periodADays: fields.number({
          label: "Period of planet A (d)",
          description: "Planetary orbits mode. 50 to 5000. Defaults to 365.2564.",
        }),
        periodBDays: fields.number({
          label: "Period of planet B (d)",
          description: "Planetary orbits mode. 50 to 10000. Defaults to 4330.6.",
        }),
      }),

      // Placeholder branches: neither shape fits a fixed Keystatic field
      // set (see the comment above) — both are authored visually
      // instead, at the same scene builder tool. Opening an EXISTING
      // editorial that already uses one of these two discriminants still
      // fails to load in this form today, same as before this fix; new
      // ones are created at the scene builder, not here.
      "composed-scene": fields.object(
        {},
        {
          description:
            sceneHint ??
            `Build this at /keystatic/scene-builder?subject=${subject}&slug=<slug>. ` +
            `Saving there writes discriminant and value into this exact vizConfig field ` +
            `directly, so there is nothing to set here.`,
        },
      ),
      "programmable-scene": fields.object(
        {},
        {
          description:
            sceneHint ??
            `Build this at /keystatic/scene-builder?subject=${subject}&slug=<slug>. ` +
            `The builder validates and previews the program but does not yet write it ` +
            `back automatically, so copy its compiled output into vizConfig.value by hand ` +
            `for now.`,
        },
      ),
      // A reference to a standalone visualization in content/visualizations/.
      // Resolved to that visualization's real engine + config at read time
      // (lib/viz-library.ts); a slug that matches nothing shows the "visualization
      // missing" notice and fails content-integrity.test.ts. Not a select of the
      // existing slugs: this config also runs in the browser, where it cannot
      // read the content folder, so the library page lists the valid slugs.
      library: fields.object({
        slug: fields.text({
          label: "Visualization slug",
          description:
            "The slug of a visualization in the library, e.g. binary-search-walkthrough. " +
            "Browse them at /keystatic/scene-builder/library.",
          validation: {
            isRequired: true,
            pattern: {
              regex: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
              message: "Lowercase words joined by hyphens.",
            },
          },
        }),
      }),
      // Per-stage presets, one object per stage. Every field is optional on
      // disk (the engine fills defaults, see celestial-sphere-explorer/types.ts),
      // and the engine's type guard is the real validation. Saving from this
      // form writes every stage, so a material that lists only some stages
      // should be edited in the MDX frontmatter instead.
      "celestial-sphere-explorer": fields.object({
        obliquityDeg: fields.number({ label: "Obliquity (deg)", description: "0 to 40. Defaults to 23.44." }),
        stageSwitcher: fields.checkbox({
          label: "Stage switcher for a bare <Interactive />",
          description: "Tabs over all stages when the tag has no stage. Default on.",
          defaultValue: true,
        }),
        defaultStage: fields.select({
          label: "Default stage",
          options: CELESTIAL_STAGES.map((value) => ({ label: value, value })),
          defaultValue: "overview",
        }),
        stages: fields.object(
          Object.fromEntries(CELESTIAL_STAGES.map((id) => [id, celestialStagePreset(id)])) as Record<
            (typeof CELESTIAL_STAGES)[number],
            ReturnType<typeof celestialStagePreset>
          >,
          { description: 'Place <Interactive stage="horizontal" /> in the body to put one stage at one spot.' },
        ),
      }),
      // Flat fields for both presentations; fill in only the ones for the mode
      // chosen. Leave the other mode's year field empty: the engine's guard
      // refuses a config that carries both.
      "earth-precession-sandbox": fields.object({
        mode: fields.select({
          label: "Presentation",
          options: [
            { label: "Editorial (equinox and tropical signs)", value: "editorial" },
            { label: "Material (precession geometry)", value: "material" },
          ],
          defaultValue: "material",
        }),
        epochOffsetYears: fields.number({
          label: "Starting epoch offset (years from 2026)",
          description: "Editorial only: -2000 to 12000. Leave empty for a material.",
        }),
        showTropicalSigns: fields.checkbox({
          label: "Show tropical sign divisions at the start",
          description: "Editorial only. Leave unticked for a material.",
          defaultValue: false,
        }),
        elapsedYears: fields.number({
          label: "Starting elapsed time (years)",
          description: "Material only: 0 to 25920. Leave empty for an editorial.",
        }),
      }),
      none: fields.empty(),
    },
  );
}

// Shared frontmatter fields, identical across all three subject collections
// except for the hardcoded `subject` literal baked into each collection's
// path/slug, as described above.
//
// BUGFIX (found via the round-trip check): every real MDX file has
// a literal `subject: <value>` key, required by velite.config.ts's
// `subject: s.enum(subjects)`. Without `subject` declared here at all,
// Keystatic's reader rejected every existing editorial: "Key on object
// value 'subject' is not allowed". Declaring it as a fields.select() with
// exactly one fixed option per collection lets the schema accept the key
// while still making it structurally uneditable to any other value —
// preserving the goal of separate per-subject collections.
function editorialSchema(subject: "astronomy" | "physics" | "informatics") {
  return {
    subject: fields.select({
      label: "Subject (fixed to match this collection)",
      options: [{ label: subject, value: subject }],
      defaultValue: subject,
    }),
    status: fields.select({
      label: "Status",
      description:
        "Published: visible to everyone. Draft: visible to editors only, and left out of every public list, search and the sitemap.",
      options: [
        { label: "Published", value: "published" },
        { label: "Draft (editors only)", value: "draft" },
      ],
      defaultValue: "published",
    }),
    title: fields.text({
      label: "Title",
      validation: { isRequired: true, length: { max: 120 } },
    }),
    hook: fields.text({
      label: "Hook",
      multiline: true,
      validation: { isRequired: true, length: { max: 280 } },
    }),
    tags: fields.array(fields.text({ label: "Tag" }), {
      label: "Tags",
      itemLabel: (props) => props.value || "Tag",
    }),
    // Free-text on purpose — see item 4 above and the identical
    // comment in velite.config.ts. Do not convert to fields.select.
    principle: fields.text({
      label: "Principle",
      description: "Free text. The taxonomy is not finalized yet (see velite.config.ts).",
      validation: { isRequired: true },
    }),
    errorType: fields.text({
      label: "Error type",
      description: "Free text, optional. See the note on principle.",
    }),
    vizDescription: fields.text({
      label: "Visualization description",
      description:
        "Optional. One plain sentence stating what the visualization shows (its result). Shown as a caption under it, and read by search engines, AI tools and screen readers.",
      multiline: true,
      validation: { length: { max: 400 } },
    }),
    vizConfig: vizConfigConditional(subject),
    publishedAt: fields.date({ label: "Published at", validation: { isRequired: true } }),
    // Optional; mirrors the optional `updatedAt` in velite.config.ts so editorials
    // that carry it can still be opened and saved in Keystatic.
    updatedAt: fields.date({ label: "Updated at" }),
    authors: fields.array(fields.text({ label: "Author name", validation: { isRequired: true } }), {
      label: "Authors",
      description: "Add one or more main authors. The first name appears on editorial cards.",
      itemLabel: (props) => props.value || "Author",
    }),
    coAuthors: fields.array(fields.text({ label: "Co-author name", validation: { isRequired: true } }), {
      label: "Co-authors",
      description: "Optional. Add one or more co-authors.",
      itemLabel: (props) => props.value || "Co-author",
    }),
    // Optional link into the syllabus. Written as "" when unset; velite.config.ts
    // normalises that back to undefined.
    syllabusTopic: fields.select({
      label: "Syllabus topic (optional)",
      description:
        "Which syllabus topic this editorial belongs to. Shows up on the syllabus page and the editorial.",
      options: [{ label: "None", value: "" }, ...topicSelectOptions(subject)],
      defaultValue: "",
    }),
    // External practice problems (e.g. on TLX). Links only; see
    // lib/practice-links.ts. Every link needs a "checked on" date so a moved
    // or dead link is visible on the page instead of silently rotting.
    practiceLinks: fields.array(
      fields.object({
        title: fields.text({ label: "Title", validation: { isRequired: true, length: { max: 120 } } }),
        url: fields.url({
          label: "URL (https only)",
          validation: { isRequired: true },
        }),
        checkedOn: fields.date({
          label: "Checked on",
          description: "The day someone last opened this link and confirmed it still works.",
          validation: { isRequired: true },
        }),
      }),
      {
        label: "Practice links (optional)",
        itemLabel: (props) => props.fields.title.value || "Practice link",
      },
    ),
    // Explicit, author-set slug — see item 3 above. Velite derives its own
    // slug from the filename, so this must match the MDX filename exactly;
    // Keystatic uses it as the collection's itemSlug source below.
    slug: fields.slug({
      name: {
        label: "Slug",
        description:
          "Sets the MDX filename (content/editorials/<subject>/<slug>.mdx). Not derived from the title, so retitling a published piece never changes its URL.",
      },
    }),
    content: fields.mdx({
      label: "Body",
      description: "Full proof + prose. $inline$ and $$display$$ math compile to KaTeX at build time.",
    }),
  };
}

// Materials: unsigned, topic-by-topic syllabus breakdowns. Same per-subject
// collection pattern as editorials (item 2 above) so a folder/frontmatter
// subject mismatch is structurally impossible. `topic` is a <select> built
// from lib/syllabus, so authors can't mistype a topic id — the one way a
// material could silently detach from the syllabus.
function materialSchema(subject: "astronomy" | "physics" | "informatics") {
  const options = topicSelectOptions(subject);
  return {
    subject: fields.select({
      label: "Subject (fixed to match this collection)",
      options: [{ label: subject, value: subject }],
      defaultValue: subject,
    }),
    status: fields.select({
      label: "Status",
      description:
        "Published: visible to everyone. Draft: visible to editors only, and left out of every public list, search and the sitemap.",
      options: [
        { label: "Published", value: "published" },
        { label: "Draft (editors only)", value: "draft" },
      ],
      defaultValue: "published",
    }),
    title: fields.text({
      label: "Title",
      validation: { isRequired: true, length: { max: 120 } },
    }),
    topic: fields.select({
      label: "Syllabus topic",
      description: "The syllabus topic this material explains. There is one material per topic.",
      options,
      defaultValue: options[0]?.value ?? "",
    }),
    summary: fields.text({
      label: "Summary",
      multiline: true,
      validation: { isRequired: true, length: { max: 280 } },
    }),
    // Provenance, all optional (velite.config.ts: "" means not recorded). The
    // MAT-NN id on material cards ranks by publishedAt, undated first.
    publishedAt: fields.text({
      label: "Published at",
      description: "A date like 2026-03-31, or leave empty. Date new materials: the MAT-NN id on the card follows this order.",
      validation: { pattern: { regex: /^(\d{4}-\d{2}-\d{2})?$/, message: "Use YYYY-MM-DD, or leave empty." } },
    }),
    updatedAt: fields.text({
      label: "Updated at",
      description: "A date like 2026-03-31, or leave empty.",
      validation: { pattern: { regex: /^(\d{4}-\d{2}-\d{2})?$/, message: "Use YYYY-MM-DD, or leave empty." } },
    }),
    authors: fields.array(fields.text({ label: "Author name" }), {
      label: "Authors",
      description: "Optional. Blank names are ignored.",
      itemLabel: (props) => props.value || "Author",
    }),
    coAuthors: fields.array(fields.text({ label: "Co-author name" }), {
      label: "Co-authors",
      description: "Optional. Blank names are ignored.",
      itemLabel: (props) => props.value || "Co-author",
    }),
    // Optional visualization. Same shape as an editorial's; "None" is a
    // normal choice here, unlike for editorials. Place <Interactive /> in the
    // body where it belongs; if you forget, it renders above the body.
    vizConfig: vizConfigConditional(subject, "material"),
    slug: fields.slug({
      name: {
        label: "Slug",
        description:
          "Sets the MDX filename (content/materials/<subject>/<slug>.mdx) and the URL.",
      },
    }),
    content: fields.mdx({
      label: "Body",
      description: "Prose and math. $inline$ and $$display$$ math compile to KaTeX at build time.",
    }),
  };
}

// Quiz questions: one YAML file per question in content/quiz/<subject>/, one
// collection per subject (same pattern as editorials and materials). Git is the
// source of truth; `pnpm db:seed` / `pnpm db:seed:quiz` syncs the files into the
// quiz_questions table (lib/quiz-bank/sync.ts has the rules). The file name IS
// the question's stable key — "<subject>.<topic>.<difficulty>.<n>" — which is
// why the slug is a typed "Question ID" validated against that pattern rather
// than something derived from a title. Rules Keystatic cannot express (exactly
// one correct choice, ID prefix agreeing with topic and difficulty, one topic
// per subject) are checked by lib/quiz-bank/load.ts + validateQuizBank, which
// run in `pnpm test` and therefore in CI.
function quizQuestionSchema(subject: "astronomy" | "physics" | "informatics") {
  const options = quizTopicSelectOptions(subject);
  const idPattern = {
    regex: quizKeyPattern(subject),
    message: `Use <subject>.<topic>.<difficulty>.<number>, e.g. ${subject}.some-topic.basic.1`,
  };
  return {
    questionId: fields.slug({
      name: {
        label: "Question ID",
        description:
          `Permanent. Format: ${subject}.<topic>.<difficulty>.<number>, e.g. ${subject}.some-topic.basic.2 ` +
          "(the number just needs to be unused for that topic and difficulty). It must agree with the Topic and Difficulty below. " +
          "Never reuse an ID for a different question and never renumber: student history is attached to it.",
        validation: { isRequired: true, pattern: idPattern },
      },
      slug: {
        label: "File name",
        generate: (name: string) => name.trim().toLowerCase(),
        validation: { pattern: idPattern },
      },
    }),
    topic: fields.select({
      label: "Syllabus topic",
      description: "The planner topic this question tests. Pick the one the ID names.",
      options,
      defaultValue: options[0]?.value ?? "",
    }),
    difficulty: fields.select({
      label: "Difficulty",
      description:
        "Judge by the minimum reasoning the question needs, not by exam stage, length of arithmetic or question type. " +
        "Basic: one central concept or familiar relationship, direct recognition or a straightforward calculation. " +
        "Intermediate: two or three linked steps, or a real choice of equation or model (e.g. read a graph or table, then apply a relationship). " +
        "Advanced: non-routine modelling, derivation or synthesis, several constraints, or nontrivial numerical/statistical reasoning; long arithmetic alone does not qualify. " +
        "Students see this label on the question, and OSN stages draw from different difficulty ranges. " +
        "Full rubric: docs/engineering/osn-stage-calibration.md.",
      options: QUESTION_DIFFICULTIES.map((value) => ({ label: value, value })),
      defaultValue: "basic",
    }),
    status: fields.select({
      label: "Review status",
      description:
        "Draft: not yet checked by someone other than the author. Reviewed: the answer key was recomputed by a second person. Only reviewed questions count toward quiz coverage.",
      options: QUESTION_STATUSES.map((value) => ({ label: value, value })),
      defaultValue: "draft",
    }),
    archived: fields.checkbox({
      label: "Archived",
      description:
        "Hidden from students; history is kept. The sync archives questions marked here but never restores one: to bring an archived question back, use Restore on /keystatic/quiz-bank.",
      defaultValue: false,
    }),
    // FLAT on purpose. Keystatic's fields.conditional stores
    // `{ discriminant, value: {...} }`, which can neither read the legacy files
    // (no `questionType`, top-level `choices`) nor write the flat YAML the
    // authoring contract specifies. So every type's fields are plain top-level
    // keys, and lib/quiz-bank/files.ts + validateQuizBank reject a question
    // that fills in another type's fields. Fill in ONLY the group for the
    // chosen type; leave the others empty.
    questionType: fields.select({
      label: "Question type",
      description:
        "Single choice: one correct option. Multiple select: two or more correct options, all-or-nothing. " +
        "True/false set: 3-5 independent statements, all-or-nothing. Numeric response: one number with a tolerance. " +
        "Fill in only the matching section below. Older questions without a type are single choice.",
      options: [
        { label: "Single choice", value: "single_choice" },
        { label: "Multiple select", value: "multiple_select" },
        { label: "True/false set", value: "true_false_set" },
        { label: "Numeric response", value: "numeric_response" },
      ] satisfies { label: string; value: (typeof QUESTION_TYPES)[number] }[],
      defaultValue: "single_choice",
    }),
    prompt: fields.text({
      label: "Question prompt",
      description: "$inline$ and $$display$$ math render with KaTeX for students. For numeric questions, say which unit the final value is entered in.",
      multiline: true,
      validation: { isRequired: true, length: { max: 20000 } },
    }),
    choices: fields.array(
      fields.object({
        text: fields.text({ label: "Choice", validation: { isRequired: true } }),
        correct: fields.checkbox({
          label: "This is a correct answer",
          description: "Single choice: tick exactly one. Multiple select: tick at least two, and leave at least one unticked.",
          defaultValue: false,
        }),
      }),
      {
        label: "Answer choices (single choice and multiple select only)",
        description:
          "Single choice: at least two, all different, exactly one correct. Multiple select: at least three, all different, at least two correct and at least one incorrect; no \"all/none of the above\". Leave empty for other types.",
        itemLabel: (props) =>
          `${props.fields.correct.value ? "✓ " : ""}${props.fields.text.value || "Choice"}`,
      },
    ),
    statements: fields.array(
      fields.object({
        text: fields.text({ label: "Statement", validation: { isRequired: true } }),
        isTrue: fields.checkbox({
          label: "This statement is true",
          description: "The answer key: tick if the statement itself is factually true.",
          defaultValue: false,
        }),
      }),
      {
        label: `Statements (true/false set only)`,
        description: `Three to ${MAX_STATEMENTS} distinct, self-contained, independently judgeable statements. Leave empty for other types.`,
        itemLabel: (props) =>
          `${props.fields.isTrue.value ? "True: " : "False: "}${props.fields.text.value || "Statement"}`,
      },
    ),
    numericAnswer: fields.object(
      {
        value: fields.number({
          label: "Expected value",
          description: "The correct final value, in the unit below.",
        }),
        tolerance: fields.number({
          label: "Absolute tolerance",
          description:
            "Accepted when |answer - expected value| <= tolerance, in the same unit. 0 or more. Never use a wide tolerance to hide an ambiguous question.",
          validation: { min: 0 },
        }),
        unit: fields.text({
          label: "Unit shown next to the input",
          description: "Students do not type the unit. Example: au",
        }),
      },
      {
        label: "Numeric answer (numeric response only)",
        description: "Leave all three empty for other types.",
      },
    ),
    explanation: fields.text({
      label: "Explanation",
      description: "Shown after the student answers. Say why the right choice is right and, ideally, which mistake each wrong choice reflects.",
      multiline: true,
      validation: { isRequired: true },
    }),
    // Required for every NEW-format question (one with a questionType), but
    // NOT marked isRequired here: Keystatic's reader runs field validation on
    // read, so a required field would make every legacy file (which has no
    // author or source, and must not be given an invented one) unreadable.
    // validateQuizBank enforces the requirement in `pnpm test` / CI instead.
    author: fields.text({
      label: "Author (required for every new question)",
      description: "Who wrote it. A reviewer should be someone else. Legacy questions may leave this empty; never invent an author.",
    }),
    source: fields.text({
      label: "Source (required for every new question)",
      description: "\"original\", or the exact book section and printed pages if adapted. Say so, so nothing is copied in by accident.",
    }),
  };
}

// BUGFIX (production edit surface was unreachable — see chat thread): this
// file is imported by app/keystatic/keystatic.ts, which is a "use client"
// component, so keystatic.config.ts — including whatever branches the
// `storage` field on — is bundled into the BROWSER, not just the server.
//
// The previous check here was `process.env.KEYSTATIC_GITHUB_CLIENT_ID ? ... `.
// That env var is server-only (not NEXT_PUBLIC_-prefixed), so Next.js never
// inlines a value for it into client bundles — in the browser the reference
// is always `undefined`, so the ternary always took the `local` branch,
// no matter what was actually configured server-side. Net effect in
// production: the server's API route correctly ran in `github` mode, but
// the browser's Keystatic app always believed it was in `local` mode —
// never showed a "Sign in with GitHub" screen (local mode needs none),
// and sent local-mode-shaped requests that the github-mode server handler
// couldn't fulfill, surfacing as an instant 404 with a plain-text "Not
// Found" body (collections) or a stuck spinner (the Team singleton).
//
// Fix: branch on a NEXT_PUBLIC_ flag instead, so client and server agree.
// This flag is a plain boolean toggle, not a secret — safe to expose. The
// real KEYSTATIC_GITHUB_CLIENT_ID/SECRET stay server-only; they're read
// again below (still server-side only) to build the actual storage config.
const useGithubStorage = Boolean(process.env.NEXT_PUBLIC_KEYSTATIC_GITHUB_ENABLED);

export default config({
  storage: useGithubStorage
    ? {
        kind: "github",
        // The real repo is
        // project-cherenkov/project-cherenkov-app. The env var still
        // takes precedence (so a fork or a differently-named deploy
        // isn't stuck pointing at this one), but the fallback is now a
        // real value rather than an invented one.
        repo: (process.env.KEYSTATIC_GITHUB_REPO ??
          "project-cherenkov/project-cherenkov-app") as `${string}/${string}`,
        branchPrefix: "keystatic/",
      }
    : { kind: "local" },
  collections: {
    updates: collection({
      label: "Updates",
      slugField: "slug",
      path: "content/updates/*",
      format: { contentField: "content" },
      schema: {
        slug: fields.slug({
          name: {
            label: "Slug",
            description:
              "Sets the MDX filename (content/updates/<slug>.mdx). Must start with the date, e.g. 2026-11-15-my-update.",
          },
        }),
        title: fields.text({
          label: "Title",
          validation: { isRequired: true, length: { max: 120 } },
        }),
        summary: fields.text({
          label: "Summary",
          multiline: true,
          validation: { isRequired: true, length: { max: 280 } },
        }),
        date: fields.date({ label: "Date", validation: { isRequired: true } }),
        type: fields.select({
          label: "Type",
          options: [
            { label: "Syllabus", value: "syllabus" },
            { label: "Content", value: "content" },
            { label: "Feature", value: "feature" },
            { label: "Fix", value: "fix" },
            { label: "Notice", value: "notice" },
          ],
          defaultValue: "notice",
        }),
        language: fields.select({
          label: "Language",
          description: "The language this entry is written in.",
          options: [
            { label: "English", value: "en" },
            { label: "Indonesian", value: "id" },
          ],
          defaultValue: "en",
        }),
        author: fields.text({ label: "Author (optional)" }),
        pinned: fields.checkbox({
          label: "Pinned",
          description:
            "Pinned updates always appear at the top of the /updates page, above date order. Only set this on originals, not on translation files.",
          defaultValue: false,
        }),
        content: fields.mdx({ label: "Body" }),
      },
    }),
    astronomyEditorials: collection({
      label: "Editorials: Astronomy",
      slugField: "slug",
      path: "content/editorials/astronomy/*",
      format: { contentField: "content" },
      schema: editorialSchema("astronomy"),
    }),
    physicsEditorials: collection({
      label: "Editorials: Physics",
      slugField: "slug",
      path: "content/editorials/physics/*",
      format: { contentField: "content" },
      schema: editorialSchema("physics"),
    }),
    informaticsEditorials: collection({
      label: "Editorials: Informatics",
      slugField: "slug",
      path: "content/editorials/informatics/*",
      format: { contentField: "content" },
      schema: editorialSchema("informatics"),
    }),
    astronomyMaterials: collection({
      label: "Materials: Astronomy",
      slugField: "slug",
      path: "content/materials/astronomy/*",
      format: { contentField: "content" },
      schema: materialSchema("astronomy"),
    }),
    physicsMaterials: collection({
      label: "Materials: Physics",
      slugField: "slug",
      path: "content/materials/physics/*",
      format: { contentField: "content" },
      schema: materialSchema("physics"),
    }),
    informaticsMaterials: collection({
      label: "Materials: Informatics",
      slugField: "slug",
      path: "content/materials/informatics/*",
      format: { contentField: "content" },
      schema: materialSchema("informatics"),
    }),
    astronomyQuestions: collection({
      label: "Quiz: Astronomy",
      slugField: "questionId",
      path: "content/quiz/astronomy/*",
      format: { data: "yaml" },
      schema: quizQuestionSchema("astronomy"),
    }),
    physicsQuestions: collection({
      label: "Quiz: Physics",
      slugField: "questionId",
      path: "content/quiz/physics/*",
      format: { data: "yaml" },
      schema: quizQuestionSchema("physics"),
    }),
    informaticsQuestions: collection({
      label: "Quiz: Informatics",
      slugField: "questionId",
      path: "content/quiz/informatics/*",
      format: { data: "yaml" },
      schema: quizQuestionSchema("informatics"),
    }),
  },
  singletons: {
    // The about page today renders team bios as
    // a single static i18n string with no per-person structure — this adds
    // that structure. Photos are NOT stored as a Keystatic image field
    // (which would write into git/local storage): the actual file upload
    // goes through app/api/team-photo/route.ts, which calls Vercel Blob's
    // put() directly and returns a public URL. Keystatic only stores that
    // resulting URL as text. This is a deliberate deviation from "just
    // point an existing field at Blob" — Keystatic's field system has no
    // built-in way to target arbitrary Blob storage without their separate
    // Cloud product, so the upload step is a small bespoke handler instead.
    team: singleton({
      label: "Team",
      path: "content/team/",
      format: { data: "json" },
      schema: {
        professionalContact: fields.object({
          email: fields.text({
            label: "Email",
            description: "Team-wide contact email for general and press inquiries.",
          }),
          label: fields.text({
            label: "Label",
            description: "Optional label, e.g. 'General & press inquiries'.",
          }),
          labelId: fields.text({
            label: "Label (Indonesian)",
            description: "Optional. Shown on the Indonesian site; the English label is used when this is blank.",
          }),
        }),
        members: fields.array(
          fields.object({
            name: fields.text({ label: "Name", validation: { isRequired: true } }),
            role: fields.text({
              label: "Role",
              description: "e.g. Founder, Astronomy",
            }),
            roleId: fields.text({
              label: "Role (Indonesian)",
              description: "Optional. Shown on the Indonesian site; the English role is used when this is blank.",
            }),
            bioEn: fields.text({ label: "Bio (English)", multiline: true }),
            bioId: fields.text({ label: "Bio (Indonesian)", multiline: true }),
            // Populated by pasting the URL returned from the team-photo
            // upload endpoint — see app/keystatic/team-photo/page.tsx.
            photoUrl: fields.url({
              label: "Photo URL",
              description:
                "Upload a photo via /keystatic/team-photo first, then paste the returned Blob URL here.",
            }),
            personalContact: fields.text({
              label: "Primary personal email",
              description: "Primary personal email or secondary contact handle.",
            }),
            personalContacts: fields.array(
              fields.object({
                label: fields.text({ label: "Label", validation: { isRequired: true } }),
                href: fields.text({ label: "URL or mailto link", validation: { isRequired: true } }),
                value: fields.text({ label: "Display text", validation: { isRequired: true } }),
              }),
              {
                label: "Personal contact links",
                description: "Extra links such as Instagram, LinkedIn, or secondary email.",
                itemLabel: (props) => props.fields.label.value || "Contact",
              },
            ),
          }),
          { label: "Team members", itemLabel: (props) => props.fields.name.value || "Member" },
        ),
      },
    }),
  },
});
