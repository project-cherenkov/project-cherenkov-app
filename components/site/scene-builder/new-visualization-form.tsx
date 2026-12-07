"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SUBJECTS } from "@/lib/subjects";
import { isValidVizSlug, isValidVizTitle, slugifyTitle } from "@/lib/viz-library-slug";

type SceneEngine = "composed-scene" | "programmable-scene";

// "New visualization": names a standalone library visualization and opens the
// scene builder for it. Unlike the previous version of this form it writes
// NOTHING: no placeholder editorial, no branch, no pull request. The file
// (content/visualizations/<slug>.json) is only created when the author presses
// "Save to library" in the builder, so abandoning the form leaves no trace.
//
// An editorial is attached later and separately: set its visualization engine
// to "Library visualization" and enter the slug. Slug validity is checked here
// only to enable the button; the server (lib/scene-builder-viz-write.ts) stays
// the authority, and refuses to overwrite a slug that already exists.
export function NewVisualizationForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [subject, setSubject] = useState("");
  const [engine, setEngine] = useState<SceneEngine>("composed-scene");

  const effectiveSlug = slugTouched ? slug : slugifyTitle(title);
  const slugOk = isValidVizSlug(effectiveSlug);
  const canSubmit = isValidVizTitle(title) && slugOk;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    const query = new URLSearchParams({
      target: "library",
      slug: effectiveSlug,
      title: title.trim(),
      engine,
    });
    if (subject) query.set("subject", subject);
    router.push(`/keystatic/scene-builder?${query.toString()}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-md flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Title</span>
        <input
          type="text"
          placeholder="A short, descriptive title"
          className="rounded-md border border-border-strong bg-transparent px-2 py-1"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Slug</span>
        <input
          type="text"
          placeholder="binary-search-walkthrough"
          className="rounded-md border border-border-strong bg-transparent px-2 py-1"
          value={effectiveSlug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
        />
      </label>
      <p className="-mt-2 text-xs text-muted-foreground">
        Filled in from the title until you edit it directly. Lowercase words joined by hyphens.
        {effectiveSlug.length > 0 && !slugOk && (
          <span className="text-danger"> That is not a valid slug yet.</span>
        )}
      </p>

      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Subject (optional)</span>
        <select
          className="rounded-md border border-border-strong bg-transparent px-2 py-1"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        >
          <option value="">None</option>
          {SUBJECTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-4 text-sm">
        <span className="label-code text-foreground/75">Engine</span>
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            name="new-visualization-engine"
            value="composed-scene"
            checked={engine === "composed-scene"}
            onChange={() => setEngine("composed-scene")}
          />
          Composed scene
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            name="new-visualization-engine"
            value="programmable-scene"
            checked={engine === "programmable-scene"}
            onChange={() => setEngine("programmable-scene")}
          />
          Programmable scene
        </label>
      </div>

      <Button type="submit" disabled={!canSubmit}>
        Open the scene builder
      </Button>
    </form>
  );
}
