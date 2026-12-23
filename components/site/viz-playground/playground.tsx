"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { Editorial } from "#content";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FrameStrip } from "@/components/ui/frame-strip";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { VizEngine } from "@/components/viz/viz-engine";
import { useSession } from "@/lib/auth-client";
import { MAX_CONFIG_BYTES } from "@/lib/viz-playground/limits";
import { getPlaygroundSpec } from "@/lib/viz-playground/specs";
import type { Config, Control, Issue } from "@/lib/viz-playground/types";
import { checkValue, cloneConfig, parseConfigText, validateEdit, validateFull } from "@/lib/viz-playground/validate";
import { ConfigPanel } from "./config-panel";
import { SavedSetups } from "./saved-setups";
import { useSavedSetups } from "./use-saved-setups";

type VizConfig = Editorial["vizConfig"];

/** A published page's setup of the engine, as the server passes it down. Plain data only. */
export interface PlaygroundPreset {
  id: string;
  /** The page's title, in the visitor's language where the page has a translation. */
  name: string;
  titleLang?: string;
  kind: "editorial" | "material";
  config: VizConfig;
  description?: string;
  descriptionLang?: string;
}

const DEFAULT = "default";
const CUSTOM = "custom";
const presetKey = (id: string) => `preset:${id}`;
const savedKey = (id: string) => `saved:${id}`;
const SHARE_TOKEN = /^[A-Za-z0-9_-]{22}$/;

// The live engine in its usual frame, with a settings panel beside it on wide
// screens and below it on narrow ones.
//
// What the student sees is always a configuration that passed the engine's own
// guard: an edit that fails is refused and the last valid setup keeps running.
// The engines read their configuration only as starting values, so a change
// remounts the engine (a new `key`) rather than hoping it notices.
//
// Nothing here is saved or sent anywhere.
export function Playground({
  engine,
  presets,
  locale,
}: {
  engine: string;
  presets: readonly PlaygroundPreset[];
  locale: string;
}) {
  const t = useTranslations("visualizations.playground");
  const tv = useTranslations("visualizations");
  const spec = getPlaygroundSpec(engine);

  const [selection, setSelection] = useState<string>(spec ? DEFAULT : presets[0] ? presetKey(presets[0].id) : DEFAULT);
  const [custom, setCustom] = useState<Config | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  // Remount the engine on every change of the setup ...
  const [engineEpoch, setEngineEpoch] = useState(0);
  // ... but the panel's fields only when the setup was replaced from outside, or they would lose focus while typing.
  const [panelEpoch, setPanelEpoch] = useState(0);
  // The engine's own controls changed a value: number fields re-read it, but nothing else remounts.
  const [engineSync, setEngineSync] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  // The saved setup the custom values came from, so "Save changes" knows what to replace.
  const [baseId, setBaseId] = useState<string | null>(null);
  const [sharedNotice, setSharedNotice] = useState<"opened" | "missing" | null>(null);
  const [sharedName, setSharedName] = useState("");

  const { data: session } = useSession();
  const signedIn = Boolean(session) && spec !== undefined;
  const saved = useSavedSetups(engine, signedIn);
  const savedList = saved.state.status === "ready" ? saved.state.setups : [];

  const preset = presets.find((p) => presetKey(p.id) === selection);
  const selectedSaved = savedList.find((setup) => savedKey(setup.id) === selection);
  // A saved setup was valid when it was saved; the engine or its limits may have changed since.
  const broken = spec && selectedSaved && validateFull(spec, selectedSaved.config).length > 0 ? selectedSaved : null;
  const source: Config | null = useMemo(() => {
    if (selection === CUSTOM) return custom;
    if (preset) return preset.config.value as Config;
    const savedSetup = savedList.find((setup) => savedKey(setup.id) === selection);
    if (savedSetup && !(spec && validateFull(spec, savedSetup.config).length > 0)) return savedSetup.config;
    return spec ? spec.defaults : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- savedList is derived from saved.state
  }, [selection, custom, preset, spec, saved.state]);

  const writeContext = useMemo(
    () => ({
      challengePrompt: t("challengePrompt"),
      stepNote: (key: string, values: Record<string, number>) => t(`stepNotes.${key}` as never, values as never),
    }),
    [t],
  );
  const config = useMemo(
    () => (source && spec?.localize ? spec.localize(source, writeContext) : source),
    [source, spec, writeContext],
  );

  const replaceSetup = useCallback((nextSelection: string, nextCustom: Config | null, message: string) => {
    setSelection(nextSelection);
    if (nextCustom) setCustom(nextCustom);
    setIssues([]);
    setEngineEpoch((n) => n + 1);
    setPanelEpoch((n) => n + 1);
    setAnnouncement(message);
  }, []);

  function choose(next: string) {
    if (next === CUSTOM) {
      // Custom starts from whatever is showing, so it is never empty.
      const start = custom ?? (config ? cloneConfig(config) : spec ? cloneConfig(spec.defaults) : null);
      if (!start) return;
      replaceSetup(CUSTOM, start, t("setupChanged", { name: t("setupCustom") }));
      return;
    }
    const savedSetup = savedList.find((setup) => savedKey(setup.id) === next);
    const name =
      next === DEFAULT ? t("setupDefault") : savedSetup?.name ?? presets.find((p) => presetKey(p.id) === next)?.name ?? "";
    setBaseId(savedSetup ? savedSetup.id : null);
    replaceSetup(next, null, t("setupChanged", { name }));
  }

  function reset() {
    if (!spec) return;
    setBaseId(null);
    replaceSetup(DEFAULT, cloneConfig(spec.defaults), t("resetDone"));
  }

  function edit(control: Control, value: number | boolean | string): boolean {
    if (!spec || !config) return false;
    // A part of a larger stored value (the minutes of a time) must be checked as typed:
    // once written, 75 minutes would already have become the next hour.
    const typed = control.kind === "number" && control.integer ? checkValue(control, value as number) : null;
    const refused = typed ?? (control.kind === "list" ? control.checkInput(config, value as string) : null);
    if (refused) {
      setIssues([refused]);
      return false;
    }
    let next: Config;
    if (control.kind === "number") next = control.write(config, value as number);
    else if (control.kind === "toggle") next = control.write(config, value as boolean, writeContext);
    else next = control.write(config, value as string);
    const found = validateEdit(spec, next, control.id);
    if (found.length > 0) {
      setIssues(found);
      return false;
    }
    setIssues([]);
    setCustom(next);
    // Editing a saved setup leaves the saved copy alone until the student saves the changes.
    if (selection.startsWith("saved:")) setBaseId(selection.slice("saved:".length));
    setSelection(CUSTOM);
    setEngineEpoch((n) => n + 1);
    return true;
  }

  // What the engine's own controls changed. It is already on screen, so the
  // engine keeps running (no new key); the panel and the JSON follow it.
  function capture(patch: Record<string, unknown>) {
    if (!spec || !config) return;
    const next: Config = { ...cloneConfig(config), ...cloneConfig(patch) };
    if (JSON.stringify(next) === JSON.stringify(config)) return;
    if (!spec.guard(next)) return;
    setIssues([]);
    setCustom(next);
    if (selection.startsWith("saved:")) setBaseId(selection.slice("saved:".length));
    setSelection(CUSTOM);
    setEngineSync((n) => n + 1);
  }

  const options = [
    ...(spec ? [{ value: DEFAULT, label: t("setupDefault"), lang: undefined as string | undefined }] : []),
    ...presets.map((p) => ({
      value: presetKey(p.id),
      label: t("setupPage", { title: p.name, kind: tv(p.kind) }),
      lang: p.titleLang && p.titleLang !== locale ? p.titleLang : undefined,
    })),
    ...savedList.map((setup) => ({ value: savedKey(setup.id), label: t("setupSaved", { name: setup.name }), lang: undefined })),
    ...(spec ? [{ value: CUSTOM, label: t("setupCustom"), lang: undefined }] : []),
  ];

  // A link ?setup=<token> opens someone's shared setup. It is read after load (the page stays static),
  // fetched without sign-in, and checked like pasted JSON before the engine sees it.
  useEffect(() => {
    if (!spec) return;
    const token = new URLSearchParams(window.location.search).get("setup");
    if (!token || !SHARE_TOKEN.test(token)) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/viz-setups/shared/${token}`);
        const data = (await response.json()) as { engine?: unknown; name?: unknown; config?: unknown };
        if (cancelled) return;
        const parsed = response.ok && data.engine === engine ? parseConfigText(spec, JSON.stringify(data.config)) : null;
        if (!parsed?.ok) {
          setSharedNotice("missing");
          return;
        }
        setSharedName(typeof data.name === "string" ? data.name.slice(0, 60) : "");
        setSharedNotice("opened");
        setBaseId(null);
        replaceSetup(CUSTOM, parsed.config, "");
      } catch {
        if (!cancelled) setSharedNotice("missing");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [engine, spec, replaceSetup]);

  // A broken setup is never the target of "Save changes"; the notice below offers to delete it.
  const base = baseId && baseId !== broken?.id ? savedList.find((setup) => setup.id === baseId) ?? null : null;
  const edited = selection === CUSTOM && base !== null;
  const result = (r: { ok: boolean; error?: string }) => (r.ok ? null : (r as { error: string }).error);

  if (!config) return <Notice>{tv("noExample")}</Notice>;

  const shown: VizConfig = { discriminant: engine, value: config } as VizConfig;
  const caption = preset?.description;
  const captionLang = preset?.descriptionLang && preset.descriptionLang !== locale ? preset.descriptionLang : undefined;

  return (
    <section aria-labelledby="viz-playground" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="min-w-0">
        <h2 id="viz-playground" className="heading-section mb-3">
          {t("heading")}
        </h2>
        {/* The caption is rendered here, not by VizEngine: VizEngine wraps the engine only
            when there is a caption, so losing it (preset to Custom) would remount the engine. */}
        <figure className="m-0">
          <VizEngine
            key={engineEpoch}
            editorial={{ vizConfig: shown }}
            contentLang={captionLang}
            onValuesChange={spec ? capture : undefined}
          />
          {caption ? <figcaption className="mt-2 text-sm leading-snug text-foreground/80">{caption}</figcaption> : null}
        </figure>
      </div>

      <div className="ui-frame ui-unit lg:mt-11">
        <FrameStrip label={t("settings")} />
        <div className="ui-frame-body">
          <div className="ui-flat space-y-4 rounded-lg border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">{spec ? t("intro") : t("presetsOnly")}</p>
            <Field label={t("setup")}>
              {(props) => (
                <Select {...props} value={selection} onChange={(event) => choose(event.target.value)}>
                  {options.map((option) => (
                    <option key={option.value} value={option.value} lang={option.lang}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {spec ? (
              <>
                <ConfigPanel
                  key={`panel-${panelEpoch}`}
                  spec={spec}
                  config={config}
                  issues={issues}
                  onEdit={edit}
                  syncKey={engineSync}
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={reset} className="min-h-11">
                    {t("reset")}
                  </Button>
                </div>
                <JsonBox
                  key={`json-${panelEpoch}`}
                  config={config}
                  onApply={(text) => {
                    const result = parseConfigText(spec, text);
                    if (!result.ok) return result.issues;
                    replaceSetup(CUSTOM, result.config, t("json.applied"));
                    return [];
                  }}
                  onAnnounce={setAnnouncement}
                />
              </>
            ) : null}
            {broken ? (
              <div className="space-y-2">
                <Notice tone="danger">{t("setups.broken", { name: broken.name })}</Notice>
                <Button
                  type="button"
                  variant="destructive"
                  className="min-h-11"
                  onClick={() =>
                    void saved.remove(broken.id).then((r) => {
                      if (!r.ok) return setAnnouncement(t("setups.errors.unavailable"));
                      setBaseId(null);
                      replaceSetup(DEFAULT, null, t("setups.deleted", { name: broken.name }));
                    })
                  }
                >
                  {t("setups.brokenDelete")}
                </Button>
              </div>
            ) : null}
            {sharedNotice === "opened" ? <Notice>{t("setups.sharedOpened", { name: sharedName })}</Notice> : null}
            {sharedNotice === "missing" ? <Notice tone="danger">{t("setups.sharedMissing")}</Notice> : null}
            {spec ? (
              <SavedSetups
                signedIn={signedIn}
                loadFailed={saved.state.status === "error"}
                usage={saved.state.status === "ready" ? saved.state.usage : null}
                base={base}
                edited={edited}
                announce={setAnnouncement}
                onSaveNew={async (name) => {
                  const r = await saved.save(name, config);
                  if (r.ok) {
                    setBaseId(r.setup.id);
                    setSelection(savedKey(r.setup.id));
                  }
                  return result(r);
                }}
                onSaveChanges={async () => {
                  if (!base) return "not_found";
                  const r = await saved.update(base.id, { config });
                  if (r.ok) setSelection(savedKey(base.id));
                  return result(r);
                }}
                onRename={async (name) => {
                  if (!base) return "not_found";
                  return result(await saved.update(base.id, { name }));
                }}
                onDelete={async () => {
                  if (!base) return "not_found";
                  const r = await saved.remove(base.id);
                  if (r.ok) {
                    // The student keeps what is on screen; only the saved copy is gone.
                    setCustom(cloneConfig(config));
                    setSelection(CUSTOM);
                    setBaseId(null);
                  }
                  return result(r);
                }}
                onShare={async (shared) => {
                  if (!base) return "not_found";
                  return result(await saved.update(base.id, { shared }));
                }}
              />
            ) : null}
            {/* One polite message per action, never one per slider movement. */}
            <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
              {announcement}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

// The setup as JSON: copy it to keep or share, paste one to use it. The text is
// parsed, never evaluated or rendered as markup, and it goes through the same
// checks as the controls before the engine sees it.
function JsonBox({
  config,
  onApply,
  onAnnounce,
}: {
  config: Config;
  onApply: (text: string) => Issue[];
  onAnnounce: (message: string) => void;
}) {
  const t = useTranslations("visualizations.playground");
  const te = (issue: Issue) => t(`errors.${issue.message}` as never, { ...issue.values, kb: MAX_CONFIG_BYTES / 1024, example: "{ … }" } as never);
  const current = useMemo(() => JSON.stringify(config, null, 2), [config]);
  const [text, setText] = useState(current);
  const [dirty, setDirty] = useState(false);
  const [problems, setProblems] = useState<Issue[]>([]);
  const area = useRef<HTMLTextAreaElement>(null);

  // Follow the setup while the student has not started editing the text.
  useEffect(() => {
    if (!dirty) setText(current);
  }, [current, dirty]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(current);
      onAnnounce(t("json.copied"));
    } catch {
      area.current?.focus();
      area.current?.select();
      onAnnounce(t("json.copyFailed"));
    }
  }

  function apply() {
    const found = onApply(text);
    setProblems(found);
    if (found.length === 0) setDirty(false);
  }

  return (
    <div className="space-y-2">
      <Field label={t("json.label")} hint={t("json.hint")} error={problems.length > 0 ? problems.map(te).join(" ") : undefined}>
        {(props) => (
          <Textarea
            {...props}
            ref={area}
            rows={8}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setDirty(true);
              setProblems([]);
            }}
            className="font-mono text-xs"
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void copy()} className="min-h-11">
          {t("json.copy")}
        </Button>
        <Button type="button" variant="outline" onClick={apply} disabled={!dirty} className="min-h-11">
          {t("json.apply")}
        </Button>
      </div>
    </div>
  );
}
