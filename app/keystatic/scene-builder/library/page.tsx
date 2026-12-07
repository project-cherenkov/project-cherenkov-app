import Link from "next/link";
import { getAllEditorials, getAllMaterials } from "@/lib/content";
import { getAllVisualizations, libraryRefSlug } from "@/lib/viz-library";

// The visualization library: every standalone visualization, with the pages
// that use it and a link to open it in the scene builder. Same "no auth of
// its own at this route" note as the builder page — this is read-only and sits
// under the /keystatic admin-surface gate in middleware.ts; saving is what the
// per-request check in /api/scene-builder/visualizations protects.
export default function VisualizationLibraryPage() {
  const visualizations = getAllVisualizations();
  // Drafts included: a draft page that uses a visualization still counts as a
  // user of it, and deleting the file would break that page when it publishes.
  const pages = [
    ...getAllEditorials({ includeDrafts: true }).map((e) => ({
      label: `Editorial: ${e.subject}/${e.slug}`,
      viz: libraryRefSlug(e.vizConfig),
    })),
    ...getAllMaterials({ includeDrafts: true }).map((m) => ({
      label: `Material: ${m.subject}/${m.slug}`,
      viz: libraryRefSlug(m.vizConfig),
    })),
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-xl font-bold text-foreground">Visualization library</h1>
      <p className="mt-2 text-sm text-foreground/75">
        Standalone visualizations, each saved as its own file. To show one on a page, set that
        editorial&apos;s or material&apos;s visualization engine to &ldquo;Library
        visualization&rdquo; and enter its slug.{" "}
        <Link href="/keystatic/scene-builder/new" className="underline">
          New visualization
        </Link>
      </p>

      {visualizations.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">No library visualizations yet.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {visualizations.map((v) => {
            const usedBy = pages.filter((p) => p.viz === v.slug).map((p) => p.label);
            return (
              <li key={v.slug} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium text-foreground">{v.title}</p>
                  <Link
                    href={`/keystatic/scene-builder?target=library&slug=${encodeURIComponent(v.slug)}`}
                    className="underline"
                  >
                    Open in the scene builder
                  </Link>
                </div>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {v.slug} · {v.engine}
                  {v.subject ? ` · ${v.subject}` : ""}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {usedBy.length === 0 ? "Not used by any page yet." : `Used by ${usedBy.join(", ")}`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
