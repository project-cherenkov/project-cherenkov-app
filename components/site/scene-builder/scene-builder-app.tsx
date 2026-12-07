"use client";

import { Button } from "@/components/ui/button";
import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ComposedScene } from "@/components/viz/composed-scene";
import { isComposedSceneConfig } from "@/components/viz/composed-scene/types";
import { ProgrammableScene } from "@/components/viz/programmable-scene";
import { isProgrammableSceneConfig } from "@/components/viz/programmable-scene/types";
import type { ProgramNode } from "@/components/viz/programmable-scene/types";
import { isKnownSubject, SUBJECTS } from "@/lib/subjects";
import { isValidVizSlug, isValidVizTitle } from "@/lib/viz-library-slug";
import { buildGithubAuthorizeUrl, isGithubAuthRequiredError } from "@/lib/scene-builder-oauth-client";
import {
  addControl,
  addElement,
  addStep,
  clearStepOverrideElement,
  createEmptyDraft,
  draftFromConfig,
  isAtElementCap,
  isAtStepCap,
  moveStep,
  removeControl,
  removeElement,
  removeStep,
  setStepOverrideParam,
  toPublishableConfig,
  updateElementLabel,
  updateElementParam,
  updateStepNote,
  type SceneBuilderDraft,
} from "./draft-state";
import { SceneInspector } from "./inspector";
import { ScenePalette } from "./palette";
import { TimelineEditor } from "./timeline-editor";
import { BlockEditor } from "./block-editor";

type SaveStatus = "idle" | "saving" | "done" | "error";

// A programmable-scene program's own default canvas — matches
// content/editorials/informatics/programmable-scene-fixture.mdx's own
// canvas size (PROG-004), so a program built here previews at the same
// size it'll actually render at once copied into that kind of file.
const PROGRAMMABLE_SCENE_CANVAS = { widthPx: 320, heightPx: 200 };

// Shared by both engines' branches below — pulled out (PROG-004/005) so
// adding the second engine didn't mean duplicating this markup; the
// composed-scene branch's rendered output is unchanged by this extraction
// (same JSX, same classes, same text), which is what keeps
// scene-builder-app.test.tsx's existing assertions passing unmodified.
function TargetEditorialFields({
  subject,
  slug,
  onSubjectChange,
  onSlugChange,
}: {
  subject: string;
  slug: string;
  onSubjectChange: (value: string) => void;
  onSlugChange: (value: string) => void;
}) {
  return (
    <div className="rounded-md border border-dashed border-border-strong p-3 text-sm">
      <p className="label-code mb-2 text-foreground/75">Target editorial</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Subject</span>
          <select
            className="rounded-md border border-border-strong bg-transparent px-2 py-1"
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
          >
            <option value="" disabled>
              Choose a subject…
            </option>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Slug</span>
          <input
            type="text"
            placeholder="binary-search-on-answer"
            className="rounded-md border border-border-strong bg-transparent px-2 py-1"
            value={slug}
            onChange={(e) => onSlugChange(e.target.value)}
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Saving writes this scene into that editorial&apos;s <code className="font-mono">vizConfig</code>{" "}
        frontmatter — the editorial must already exist as a draft or published file. Starting a{" "}
        <Link href="/keystatic/scene-builder/new" className="underline">
          new visualization
        </Link>{" "}
        creates that stub for you and brings you straight back here.
      </p>
    </div>
  );
}

// BUG FIX (shared by both engine branches' save-error display below):
// renders the plain error message, and — only when it's specifically the
// "needs GitHub authorization" 401 — a real link to go get it, with
// `returnTo` pointing back at this exact page (subject/slug/engine query
// params included) so the callback lands the contributor back here rather
// than its own default. Note this is a full-page redirect through GitHub;
// in-progress draft edits are not preserved across it, same as a manual
// page reload would lose them.
function SaveError({ error, needsGithubAuth }: { error: string; needsGithubAuth: boolean }) {
  return (
    <div className="text-sm text-danger">
      <p>{error}</p>
      {needsGithubAuth && (
        <a
          className="font-medium underline underline-offset-2 hover:no-underline"
          href={buildGithubAuthorizeUrl(
            typeof window !== "undefined"
              ? window.location.pathname + window.location.search
              : "/keystatic/scene-builder",
          )}
        >
          Authorize with GitHub, then come back and save again
        </a>
      )}
    </div>
  );
}

// PROG-005: the engine-select step this repository didn't yet have (see
// this feature's implementation report — the architect's spec assumed one
// already existed here, routing to palette/inspector/timeline; this file
// was actually hardcoded to composed-scene, so this toggle — and the
// conditional branch below it — is new, not a modification of an existing
// routing point).
function EngineSelect({
  engine,
  onChange,
}: {
  engine: "composed-scene" | "programmable-scene";
  onChange: (engine: "composed-scene" | "programmable-scene") => void;
}) {
  return (
    <div className="mb-4 flex items-center gap-4 text-sm">
      <span className="label-code text-foreground/75">Engine</span>
      <label className="flex items-center gap-1.5">
        <input
          type="radio"
          name="scene-builder-engine"
          value="composed-scene"
          checked={engine === "composed-scene"}
          onChange={() => onChange("composed-scene")}
        />
        Composed scene
      </label>
      <label className="flex items-center gap-1.5">
        <input
          type="radio"
          name="scene-builder-engine"
          value="programmable-scene"
          checked={engine === "programmable-scene"}
          onChange={() => onChange("programmable-scene")}
        />
        Programmable scene
      </label>
    </div>
  );
}

type SaveTarget = "library" | "editorial";

// Where "Save" writes. "library" (the default for a bare visit) saves a
// standalone content/visualizations/<slug>.json and involves no editorial at
// all; "editorial" is the original behavior (write into an existing
// editorial's vizConfig frontmatter), kept so links that already carry
// ?subject=&slug= keep working.
function SaveTargetSelect({
  target,
  onChange,
}: {
  target: SaveTarget;
  onChange: (target: SaveTarget) => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-4 text-sm">
      <span className="label-code text-foreground/75">Save to</span>
      <label className="flex items-center gap-1.5">
        <input
          type="radio"
          name="scene-builder-target"
          value="library"
          checked={target === "library"}
          onChange={() => onChange("library")}
        />
        Visualization library
      </label>
      <label className="flex items-center gap-1.5">
        <input
          type="radio"
          name="scene-builder-target"
          value="editorial"
          checked={target === "editorial"}
          onChange={() => onChange("editorial")}
        />
        An existing editorial
      </label>
    </div>
  );
}

function TargetLibraryFields({
  title,
  slug,
  subject,
  existing,
  onTitleChange,
  onSlugChange,
  onSubjectChange,
}: {
  title: string;
  slug: string;
  subject: string;
  /** True when this opened a saved visualization: the slug is its identity and cannot change. */
  existing: boolean;
  onTitleChange: (value: string) => void;
  onSlugChange: (value: string) => void;
  onSubjectChange: (value: string) => void;
}) {
  return (
    <div className="rounded-md border border-dashed border-border-strong p-3 text-sm">
      <p className="label-code mb-2 text-foreground/75">Library visualization</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Title</span>
          <input
            type="text"
            placeholder="A short, descriptive title"
            className="rounded-md border border-border-strong bg-transparent px-2 py-1"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Slug</span>
          <input
            type="text"
            placeholder="binary-search-walkthrough"
            disabled={existing}
            className="rounded-md border border-border-strong bg-transparent px-2 py-1 disabled:opacity-60"
            value={slug}
            onChange={(e) => onSlugChange(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Subject (optional)</span>
          <select
            className="rounded-md border border-border-strong bg-transparent px-2 py-1"
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
          >
            <option value="">None</option>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {existing
          ? "Editing a saved visualization — saving replaces it. "
          : "Saved as its own file; no editorial is created. "}
        To show it on a page, set that editorial&apos;s or material&apos;s visualization engine to
        &ldquo;Library visualization&rdquo; and enter this slug.{" "}
        <Link href="/keystatic/scene-builder/library" className="underline">
          Browse the library
        </Link>
        .
      </p>
    </div>
  );
}

// The scene builder is reached from a specific editorial's Keystatic entry
// (A-1: it "carries subject+slug as context"), so subject/slug arrive as
// query params when available; the inline fields below are the fallback
// for reaching the tool directly, and let an author retarget a scene
// they're iterating on without leaving the page.
export function SceneBuilderApp({
  initialSubject,
  initialSlug,
  initialEngine,
  initialTarget = "editorial",
  initialTitle,
  initialSaved,
}: {
  initialSubject?: string;
  initialSlug?: string;
  initialEngine?: "composed-scene" | "programmable-scene";
  // Defaults to "editorial" so the component behaves exactly as before for any
  // caller that does not pass it; the page passes "library" for a bare visit.
  initialTarget?: SaveTarget;
  initialTitle?: string;
  /** An already-saved library visualization to open for editing. */
  initialSaved?: { engine: "composed-scene" | "programmable-scene"; config: unknown };
}) {
  const [subject, setSubject] = useState(
    initialSubject && isKnownSubject(initialSubject) ? initialSubject : "",
  );
  const [slug, setSlug] = useState(initialSlug ?? "");
  const savedEngine = initialSaved?.engine;
  const [engine, setEngine] = useState<"composed-scene" | "programmable-scene">(
    savedEngine ?? initialEngine ?? "composed-scene",
  );
  // Opening a saved visualization pre-fills the draft from it. A saved config
  // that no longer passes its guard (hand-edited, or from an older schema)
  // falls back to an empty draft rather than crashing the page.
  const [draft, setDraft] = useState<SceneBuilderDraft>(() =>
    savedEngine === "composed-scene" && isComposedSceneConfig(initialSaved?.config)
      ? draftFromConfig(initialSaved.config)
      : createEmptyDraft(),
  );
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedStepIndex, setSelectedStepIndex] = useState<number | null>(null);
  const [program, setProgram] = useState<ProgramNode>(() =>
    savedEngine === "programmable-scene" && isProgrammableSceneConfig(initialSaved?.config)
      ? initialSaved.config.program
      : { kind: "sequence", body: [] },
  );
  const [target, setTarget] = useState<SaveTarget>(initialTarget);
  const [vizTitle, setVizTitle] = useState(initialTitle ?? "");
  // The block editor cannot load a saved program into its workspace yet, so
  // for a saved programmable scene the preview shows the saved program while
  // the (empty) workspace is separate; building any block replaces it.
  const savedProgramNotLoadable = savedEngine === "programmable-scene";
  // BlockEditor reports an EMPTY program the moment it mounts (like any
  // controlled input reporting its initial value). For a saved program that
  // would silently overwrite it in state before the author did anything, so
  // that first empty report is ignored until the author has actually built
  // something. Stable identity (useCallback) because BlockEditor only ever
  // registers the onChange it was first given.
  const programEditedRef = useRef(false);
  const handleProgramChange = useCallback(
    (next: ProgramNode) => {
      const isEmpty = next.kind === "sequence" && next.body.length === 0;
      if (savedProgramNotLoadable && !programEditedRef.current && isEmpty) return;
      programEditedRef.current = true;
      setProgram(next);
    },
    [savedProgramNotLoadable],
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  // BUG FIX: see new-visualization-form.tsx's identical addition — this
  // route (app/api/scene-builder/route.ts) returns the same 401 "GitHub
  // authorization required" body as /new when the contributor hasn't done
  // the scene-builder OAuth handshake yet, and this component used to just
  // print that text with no way to act on it.
  const [needsGithubAuth, setNeedsGithubAuth] = useState(false);

  const publishable = useMemo(() => toPublishableConfig(draft), [draft]);
  // Re-runs the exact same guard the write-back route and the reader page
  // use (NFR-1) — what's valid to save here is defined by one function,
  // not reimplemented as separate "can I save" UI logic.
  const isValidConfig = isComposedSceneConfig(publishable);
  const targetReady =
    target === "library"
      ? isValidVizTitle(vizTitle) && isValidVizSlug(slug.trim())
      : isKnownSubject(subject) && slug.trim().length > 0;

  const programmableConfig = useMemo(
    () => ({ canvas: PROGRAMMABLE_SCENE_CANVAS, program }),
    [program],
  );
  const isProgramValid = isProgrammableSceneConfig(programmableConfig);

  function selectNewestElement(next: SceneBuilderDraft, previous: SceneBuilderDraft) {
    if (next === previous) return; // no-op add (cap reached / unknown template)
    const newest = next.elements[next.elements.length - 1];
    if (newest) setSelectedElementId(newest.id);
  }

  // Generalized (PROG-005 follow-up) to cover both engines: previously
  // this always sent `publishable` (composed-scene only) and the
  // programmable-scene branch below never called it at all — its "Save to
  // editorial" button was hard-disabled instead. isValidForSave/configToSave
  // pick the right guard and payload for whichever engine is selected, so
  // this one function (and the one POST /api/scene-builder call it makes)
  // now serves both, matching how writeSceneConfig itself branches on
  // `engine` (lib/scene-builder-write.ts) rather than assuming composed-scene.
  const isValidForSave = engine === "composed-scene" ? isValidConfig : isProgramValid;
  const configToSave = engine === "composed-scene" ? publishable : programmableConfig;

  async function handleSave() {
    if (!targetReady || !isValidForSave) return;
    setSaveStatus("saving");
    setSaveError(null);
    setSaveMessage(null);
    setNeedsGithubAuth(false);
    try {
      const res =
        target === "library"
          ? await fetch("/api/scene-builder/visualizations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                slug: slug.trim(),
                title: vizTitle.trim(),
                engine,
                config: configToSave,
                ...(isKnownSubject(subject) ? { subject } : {}),
                // Replace only when the builder opened a saved visualization;
                // otherwise the server refuses to overwrite an existing slug.
                overwrite: initialSaved !== undefined,
              }),
            })
          : await fetch("/api/scene-builder", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ subject, slug: slug.trim(), vizConfig: configToSave, engine }),
            });
      const data = await res.json();
      if (!res.ok) {
        setSaveStatus("error");
        setSaveError(data.error ?? "Save failed.");
        setNeedsGithubAuth(isGithubAuthRequiredError(data.error));
        return;
      }
      setSaveStatus("done");
      setSaveMessage(
        data.mode === "github"
          ? `Committed to a new branch: ${data.branch}. Open a pull request on GitHub to publish it.`
          : target === "library"
            ? `Saved to content/visualizations/${slug.trim()}.json.`
            : "Saved to the local content file.",
      );
    } catch {
      setSaveStatus("error");
      setSaveError("Save failed — network error.");
    }
  }

  const saveLabel = target === "library" ? "Save to library" : "Save to editorial";
  const targetHint =
    target === "library"
      ? "Give it a title and a valid slug (lowercase words joined by hyphens) above to enable saving."
      : "Choose a subject and slug above to enable saving.";
  const targetFields =
    target === "library" ? (
      <TargetLibraryFields
        title={vizTitle}
        slug={slug}
        subject={subject}
        existing={initialSaved !== undefined}
        onTitleChange={setVizTitle}
        onSlugChange={setSlug}
        onSubjectChange={setSubject}
      />
    ) : (
      <TargetEditorialFields
        subject={subject}
        slug={slug}
        onSubjectChange={setSubject}
        onSlugChange={setSlug}
      />
    );
  const targetSelect = <SaveTargetSelect target={target} onChange={setTarget} />;

  if (engine === "programmable-scene") {
    return (
      <div>
        {targetSelect}
        <EngineSelect engine={engine} onChange={setEngine} />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <div className="flex flex-col gap-4">
            {targetFields}

            {savedProgramNotLoadable && (
              <p className="rounded-md border border-dashed border-border-strong p-3 text-xs text-muted-foreground">
                This saved program can&apos;t be loaded into the block editor yet, so the workspace
                below starts empty. The preview shows the saved program, and saving without
                touching the blocks keeps it unchanged; adding blocks replaces it.
              </p>
            )}

            <div className="rounded-md border border-border p-3">
              <p className="label-code mb-2 text-foreground/75">Program</p>
              <BlockEditor controls={[]} onChange={handleProgramChange} />
            </div>

            <div className="rounded-md border border-border p-3">
              <p className="label-code mb-2 text-foreground/75">Preview</p>
              {isProgramValid ? (
                <ProgrammableScene config={programmableConfig} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  This program isn&apos;t valid yet — check for an unset variable or an unrecognized
                  element.
                </p>
              )}
            </div>

            <div className="flex items-center gap-3">
              <Button
                type="button"
                disabled={!targetReady || !isProgramValid || saveStatus === "saving"}
                onClick={() => void handleSave()}
              >
                {saveStatus === "saving" ? "Saving…" : saveLabel}
              </Button>
              {!targetReady && (
                <p className="text-xs text-muted-foreground">{targetHint}</p>
              )}
              {targetReady && !isProgramValid && (
                <p className="text-xs text-muted-foreground">
                  This program isn&apos;t valid yet — check for an unset variable or an unrecognized
                  element.
                </p>
              )}
            </div>
            {saveStatus === "error" && saveError && (
              <SaveError error={saveError} needsGithubAuth={needsGithubAuth} />
            )}
            {saveStatus === "done" && saveMessage && (
              <p className="text-sm text-success">{saveMessage}</p>
            )}

            {isProgramValid && (
              <details className="rounded-md border border-border p-3 text-xs">
                <summary className="label-code cursor-pointer text-foreground/75">
                  Compiled program (for reference — the Save button above writes this for you)
                </summary>
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap font-mono">
                  {JSON.stringify(program, null, 2)}
                </pre>
              </details>
            )}
          </div>
          <aside className="text-sm text-muted-foreground">
            <p>
              Drag blocks from the toolbox at left of the workspace above. Reader-facing controls
              aren&apos;t authorable here yet — add a <code className="font-mono">controls</code> array
              to the frontmatter by hand if a program needs one.
            </p>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div>
      {targetSelect}
      <EngineSelect engine={engine} onChange={setEngine} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr_320px]">
        <aside className="flex flex-col gap-6">
          <ScenePalette
            onAdd={(templateId) =>
              setDraft((d) => {
                const next = addElement(d, templateId);
                selectNewestElement(next, d);
                return next;
              })
            }
            disabled={isAtElementCap(draft)}
          />
        </aside>

        <div className="flex flex-col gap-4">
          {targetFields}

          <div className="rounded-md border border-border p-3">
            <p className="label-code mb-2 text-foreground/75">Preview</p>
            {isValidConfig ? (
              <ComposedScene config={publishable} />
            ) : (
              <p className="text-sm text-muted-foreground">
                Add at least one element to see a preview.
              </p>
            )}
          </div>

          <TimelineEditor
            steps={draft.steps}
            selectedStepIndex={selectedStepIndex}
            onSelectStep={setSelectedStepIndex}
            onAddStep={() =>
              setDraft((d) => {
                const next = addStep(d);
                if (next !== d) setSelectedStepIndex(next.steps.length - 1);
                return next;
              })
            }
            onRemoveStep={(index) => {
              setDraft((d) => removeStep(d, index));
              setSelectedStepIndex((current) => {
                if (current === null) return null;
                if (current === index) return null;
                return current > index ? current - 1 : current;
              });
            }}
            onMoveStep={(index, direction) => setDraft((d) => moveStep(d, index, direction))}
            onUpdateNote={(index, note) => setDraft((d) => updateStepNote(d, index, note))}
            disabledAdd={isAtStepCap(draft)}
          />

          <div className="flex items-center gap-3">
            <Button
              type="button"
              disabled={!targetReady || !isValidConfig || saveStatus === "saving"}
              onClick={() => void handleSave()}
            >
              {saveStatus === "saving" ? "Saving…" : saveLabel}
            </Button>
            {!targetReady && (
              <p className="text-xs text-muted-foreground">{targetHint}</p>
            )}
            {targetReady && !isValidConfig && (
              <p className="text-xs text-muted-foreground">
                Add at least one element to enable saving.
              </p>
            )}
          </div>
          {saveStatus === "error" && saveError && (
            <SaveError error={saveError} needsGithubAuth={needsGithubAuth} />
          )}
          {saveStatus === "done" && saveMessage && (
            <p className="text-sm text-success">{saveMessage}</p>
          )}
        </div>

        <aside>
          <SceneInspector
            draft={draft}
            selectedElementId={selectedElementId}
            onSelectElement={setSelectedElementId}
            onRemoveElement={(elementId) => {
              setDraft((d) => removeElement(d, elementId));
              setSelectedElementId((current) => (current === elementId ? null : current));
            }}
            onUpdateLabel={(elementId, label) => setDraft((d) => updateElementLabel(d, elementId, label))}
            stepIndex={selectedStepIndex}
            onUpdateBaseParam={(elementId, key, value) =>
              setDraft((d) => updateElementParam(d, elementId, key, value))
            }
            onUpdateStepOverride={(stepIndex, elementId, key, value) =>
              setDraft((d) => setStepOverrideParam(d, stepIndex, elementId, key, value))
            }
            onClearStepOverrideElement={(stepIndex, elementId) =>
              setDraft((d) => clearStepOverrideElement(d, stepIndex, elementId))
            }
            onAddControl={(elementId, paramKey, label) =>
              setDraft((d) => addControl(d, elementId, paramKey, label))
            }
            onRemoveControl={(controlId) => setDraft((d) => removeControl(d, controlId))}
          />
        </aside>
      </div>
    </div>
  );
}
