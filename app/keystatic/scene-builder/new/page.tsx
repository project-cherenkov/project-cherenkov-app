import Link from "next/link";
import { NewVisualizationForm } from "@/components/site/scene-builder/new-visualization-form";

// Reached from the "+ New visualization" entry point rendered in
// app/keystatic/layout.tsx (alongside <KeystaticApp/>, not inside it — see
// that file's own comment for why), and directly at this URL. Same "no auth
// of its own at this route" note as /keystatic/scene-builder: this page only
// navigates, and real access control is the save route's job
// (/api/scene-builder/visualizations, enforced server-side per request).
export default function NewVisualizationPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-xl font-bold text-foreground">New visualization</h1>
      <p className="mt-2 text-sm text-foreground/75">
        Name a visualization and open the scene builder. Nothing is created until you save, and
        saving creates only the visualization itself — no editorial. Attach it to an editorial or
        material afterwards by choosing &ldquo;Library visualization&rdquo; as its visualization
        engine. Already have one?{" "}
        <Link href="/keystatic/scene-builder/library" className="underline">
          Browse the library
        </Link>
        .
      </p>
      <div className="mt-6">
        <NewVisualizationForm />
      </div>
    </div>
  );
}
