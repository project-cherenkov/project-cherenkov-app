import Link from "next/link";
import { SceneBuilderApp } from "@/components/site/scene-builder/scene-builder-app";
import { getVisualization } from "@/lib/viz-library";
import { isValidVizSlug } from "@/lib/viz-library-slug";

interface SceneBuilderSearchParams {
  subject?: string;
  slug?: string;
  engine?: string;
  // "editorial" saves into an existing editorial's vizConfig (the original
  // behavior); anything else saves to the visualization library.
  target?: string;
  title?: string;
}

// Deliberately placed under /keystatic (excluded from the locale-prefix
// middleware, see middleware.ts) alongside team-photo — same "no auth of
// its own at this route" note applies here (real access control is
// /api/scene-builder's job, enforced server-side per request; see that
// route and lib/admin-guard.ts). Reached from a specific editorial's
// vizConfig field description (SCENE-009) with ?subject=&slug= already
// filled in; the fields inside SceneBuilderApp are the fallback for
// reaching this page directly.
//
// PROG-005: ?engine= forwards which engine that editorial already uses
// (composed-scene or programmable-scene) so the builder opens directly in
// the right mode, the same "carry context from the specific editorial"
// idea A-1 already established for subject/slug — SceneBuilderApp still
// defaults to composed-scene when this is absent or unrecognized.
export default async function SceneBuilderPage({
  searchParams,
}: {
  searchParams: Promise<SceneBuilderSearchParams>;
}) {
  const params = await searchParams;
  const initialEngine = params.engine === "programmable-scene" ? "programmable-scene" : undefined;

  // Links that already carry ?subject=&slug= (every "build this at ..." hint
  // in keystatic.config.ts) predate the library and mean "save into that
  // editorial", so they keep that target. A bare visit, or anything that says
  // target=library, saves to the library, which needs no editorial.
  const wantsEditorial = params.target === "editorial" || (params.target === undefined && Boolean(params.subject));
  const initialTarget = wantsEditorial ? "editorial" : "library";

  // Opening a saved library visualization for editing: the slug names it and
  // its file is read here, on the server, from the built content.
  const saved =
    initialTarget === "library" && params.slug && isValidVizSlug(params.slug)
      ? getVisualization(params.slug)
      : undefined;
  const initialSaved =
    saved && (saved.engine === "composed-scene" || saved.engine === "programmable-scene")
      ? { engine: saved.engine, config: saved.config }
      : undefined;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-xl font-bold text-foreground">Scene builder</h1>
      <p className="mt-2 text-sm text-foreground/75">
        Compose a <code className="font-mono">composed-scene</code> visualization from reusable
        element templates, or a <code className="font-mono">programmable-scene</code> program from
        blocks, preview it live, and save it to the visualization library (no editorial needed) or
        into an existing editorial&apos;s <code className="font-mono">vizConfig</code> from{" "}
        <Link href="/keystatic" className="underline">
          /keystatic
        </Link>
        .
      </p>
      <div className="mt-6">
        <SceneBuilderApp
          // Keyed on the target so opening a different saved visualization
          // (or switching from a bare visit) remounts with fresh state
          // instead of reusing the previous draft.
          key={`${initialTarget}:${params.slug ?? ""}`}
          initialSubject={params.subject ?? saved?.subject}
          initialSlug={params.slug}
          initialEngine={initialEngine}
          initialTarget={initialTarget}
          initialTitle={saved?.title ?? params.title}
          initialSaved={initialSaved}
        />
      </div>
    </div>
  );
}
