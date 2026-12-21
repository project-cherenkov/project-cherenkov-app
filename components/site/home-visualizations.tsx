"use client";

import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type TouchEvent } from "react";
import { Pause, Play } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Link } from "@/i18n/routing";
import { buttonVariants } from "@/components/ui/button";
import { useSession } from "@/lib/auth-client";
import { VizEngine } from "@/components/viz/viz-engine";
import { VIZ_PLACEHOLDER_DEFAULT, VIZ_PLACEHOLDER_HEIGHT } from "@/components/viz/placeholder-heights";
import { HomeVizChooser } from "@/components/site/home-viz-chooser";
import { useHomeVizPicks } from "@/components/site/use-home-viz-picks";
import type { HomeVizCandidate } from "@/lib/home-viz-candidates";
import { resolveHomeVizPicks } from "@/lib/home-viz-picks";

// The home hero's visualizations: one to three the visitor has chosen, shown
// one at a time. On wide screens the picker and its caption share the top row
// with the hero text, and the stage spans the full row below.
//
// The stage is a frame of fixed height with its own scrolling, so swapping one
// visualization for another (by hand or by the rotation) never changes the
// height of the page: the engines range from about 600 px to 1200 px tall, and
// before the frame existed the whole page jumped by that difference every
// eight seconds. The rotation also follows WCAG 2.2.2 (Pause, Stop, Hide): it
// can be paused, it stops while the pointer or keyboard focus is on the
// picker or the stage, and it never starts for visitors who ask for reduced
// motion.
//
// The picks come from `candidates`, built on the server from published
// editorials and materials (lib/home-viz-candidates.ts), so nothing here keeps
// its own copy of a visualization's configuration.
//
// Every pick is mounted at once and the inactive ones are hidden; the reason
// is in the comment above the stage.

// The three round buttons beside the picker. 44 px square (WCAG 2.5.5); they
// were 40 px.
const STEP_BUTTON =
  "ui-key inline-flex h-11 w-11 items-center justify-center rounded-md border border-border text-foreground hover:bg-muted";

// The stage frame. A fixed height (the smaller of 46 rem and 85% of the
// window, never under 26 rem) with its own scrolling, so the page does not
// change height when the visualization does. The frame is the tab panel and is
// focusable so keyboard users can scroll it; `overflow-clip` on the inner
// wrapper keeps the hidden, already-opened picks from adding to what scrolls.
const STAGE_FRAME =
  "ui-stage mt-3 h-[46rem] max-h-[85vh] min-h-[26rem] min-w-0 overflow-auto rounded-lg border border-border bg-background/70 p-3 [scrollbar-gutter:stable] sm:p-4 lg:col-span-2 lg:col-start-1 lg:row-start-2";

export function HomeVisualizations({ candidates }: { candidates: HomeVizCandidate[] }) {
  const t = useTranslations("home.visualizations");
  const locale = useLocale();
  const { data: session } = useSession();
  const { saved, ready, save } = useHomeVizPicks(Boolean(session));
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [interactionVersion, setInteractionVersion] = useState(0);
  // The rotation. `paused` is the visitor's own choice; `hovering` and
  // `focusWithin` hold it still while they are looking at or using the picker
  // or the stage; `reducedMotion` keeps it off altogether.
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  // Read out only after something the visitor did, never for the rotation:
  // a live region that spoke every eight seconds would talk over a screen
  // reader's own reading.
  const [status, setStatus] = useState("");
  // Picks the visitor has opened. Only these are mounted: an engine nobody has
  // looked at is not downloaded or run. Once opened a pick stays mounted (and
  // hidden when inactive) so it keeps its slider state.
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());

  const byKey = new Map(candidates.map((candidate) => [candidate.key, candidate]));
  const pickKeys = resolveHomeVizPicks(saved, [...byKey.keys()]);
  const picks = pickKeys.map((key) => byKey.get(key)!);
  const activeIndex = Math.max(0, pickKeys.indexOf(activeKey ?? ""));
  const active = picks[activeIndex];
  const pickSignature = pickKeys.join("|");
  const nextKey = pickKeys.length > 1 ? pickKeys[(activeIndex + 1) % pickKeys.length] : undefined;

  const activeKeyNow = active?.key;
  useEffect(() => {
    if (!activeKeyNow) return;
    setVisited((previous) => (previous.has(activeKeyNow) ? previous : new Set(previous).add(activeKeyNow)));
  }, [activeKeyNow]);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const onChange = () => setReducedMotion(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const rotating = ready && Boolean(nextKey) && !paused && !hovering && !focusWithin && !reducedMotion;

  useEffect(() => {
    if (!rotating || !nextKey) return;
    const timeout = window.setTimeout(() => {
      setActiveKey(nextKey);
    }, 8000);
    return () => window.clearTimeout(timeout);
  }, [interactionVersion, nextKey, pickSignature, rotating]);

  if (!active) return null;

  const subjectLabel = (subject: HomeVizCandidate["subject"]) => t(subject);
  const tabId = (key: string) => `${baseId}-tab-${key.replace("/", "-")}`;
  const panelId = `${baseId}-panel`;

  // Every change the visitor makes goes through here, so it is the one place
  // that announces it.
  function select(index: number) {
    const position = (index + picks.length) % picks.length;
    const next = picks[position];
    if (!next) return;
    setActiveKey(next.key);
    setStatus(`${next.title}: ${position + 1} ${t("of")} ${picks.length}`);
  }

  function togglePaused() {
    const next = !paused;
    setPaused(next);
    setStatus(t(next ? "rotationPaused" : "rotationResumed"));
  }

  // Held still while the pointer is over, or focus is inside, the picker or the
  // stage. Blur only counts when focus really leaves (relatedTarget is outside).
  const hold = {
    onPointerEnter: () => setHovering(true),
    onPointerLeave: () => setHovering(false),
    // Only keyboard focus holds the rotation. A mouse click also focuses a
    // button, and the hover rule already covers the pointer.
    onFocus: (event: FocusEvent<HTMLElement>) => {
      let keyboard = true;
      try {
        keyboard = (event.target as HTMLElement).matches(":focus-visible");
      } catch {
        // An older browser without :focus-visible: treat all focus as keyboard focus.
      }
      if (keyboard) setFocusWithin(true);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusWithin(false);
    },
  };

  // Arrow keys move focus between the tabs; Enter or Space (a button's own
  // behaviour) selects. Switching mounts an engine, so it is not done on focus.
  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const current = tabRefs.current.findIndex((el) => el === document.activeElement);
    if (current < 0) return;
    event.preventDefault();
    let target = current;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") target = current + 1;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") target = current - 1;
    if (event.key === "Home") target = 0;
    if (event.key === "End") target = picks.length - 1;
    tabRefs.current[(target + picks.length) % picks.length]?.focus();
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    setInteractionVersion((version) => version + 1);
    setTouchStart(event.changedTouches[0]?.clientX ?? null);
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (touchStart === null) return;
    const touchX = event.changedTouches[0]?.clientX;
    if (touchX === undefined) return;
    const distance = touchX - touchStart;
    if (Math.abs(distance) >= 40) select(activeIndex + (distance > 0 ? -1 : 1));
    setTouchStart(null);
  }

  const titleLang = (candidate: HomeVizCandidate) =>
    candidate.titleLang === locale ? undefined : candidate.titleLang;
  const descLang = (candidate: HomeVizCandidate) =>
    candidate.descriptionLang === locale ? undefined : candidate.descriptionLang;

  return (
    <div className="contents">
      <section
        aria-labelledby={`${baseId}-picks-heading`}
        className="ui-picker ui-unit min-w-0 lg:col-start-2 lg:row-start-1"
        {...hold}
      >
        <div className="ui-picker-head flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 id={`${baseId}-picks-heading`} className="label-code">
              {t("picks.title")}
            </h2>
            {candidates.length > 1 ? (
              <HomeVizChooser
                candidates={candidates}
                picks={pickKeys}
                hasSavedChoice={saved !== null}
                subjectLabel={subjectLabel}
                onSave={save}
                onUseDefaults={() => {
                  save(null);
                  setActiveKey(null);
                }}
              />
            ) : null}
          </div>
          {picks.length > 1 && (
            <div className="flex items-center gap-2">
              {/* Console only. Decorative: the live status line already
                  announces the position to assistive technology. */}
              <span aria-hidden="true" className="ui-caps ui-count hidden ui-show-inline text-xs text-muted-foreground">
                {activeIndex + 1} {t("of")} {picks.length}
              </span>
              {/* WCAG 2.2.2: anything that moves by itself for more than five
                  seconds needs a way to stop it. The label says what the
                  button will do, so it needs no pressed state. */}
              <button
                type="button"
                onClick={togglePaused}
                disabled={reducedMotion}
                className={`${STEP_BUTTON} disabled:cursor-not-allowed disabled:opacity-50`}
                aria-label={t(paused ? "resume" : "pause")}
                title={reducedMotion ? t("reducedMotionNote") : t(paused ? "resume" : "pause")}
              >
                {paused || reducedMotion ? (
                  <Play className="h-4 w-4" aria-hidden />
                ) : (
                  <Pause className="h-4 w-4" aria-hidden />
                )}
              </button>
              <button
                type="button"
                onClick={() => select(activeIndex - 1)}
                className={`${STEP_BUTTON} text-lg`}
                aria-label={t("previous")}
              >
                <span aria-hidden="true">←</span>
              </button>
              <button
                type="button"
                onClick={() => select(activeIndex + 1)}
                className={`${STEP_BUTTON} text-lg`}
                aria-label={t("next")}
              >
                <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </div>

        {/* One scrolling row on a phone; on wider screens the tabs share the
            width. Attached to the stage below, so choosing and viewing are one
            gesture. */}
        <div
          role="tablist"
          aria-label={t("picks.tablistLabel")}
          onKeyDown={handleTabKeyDown}
          className="ui-pad ui-tablist mt-2 flex gap-2 overflow-x-auto pb-1 lg:overflow-visible lg:pb-0"
        >
          {picks.map((candidate, index) => {
            const selected = index === activeIndex;
            return (
              <button
                key={candidate.key}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={tabId(candidate.key)}
                aria-selected={selected}
                aria-controls={panelId}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(index)}
                className={[
                  "ui-tab min-h-11 w-44 shrink-0 rounded-md border px-3 py-2 text-left transition-colors lg:w-0 lg:flex-1",
                  selected
                    ? "border-brand bg-card shadow-sm"
                    : "border-border hover:bg-muted",
                ].join(" ")}
              >
                <span
                  lang={titleLang(candidate)}
                  className={`line-clamp-2 block text-sm leading-snug ${selected ? "font-semibold" : "font-medium"}`}
                >
                  {candidate.title}
                </span>
                <span className="label-mono block">{subjectLabel(candidate.subject)}</span>
              </button>
            );
          })}
        </div>

        {/* The caption stays with the picker on wide screens, before the
            full-width stage. It reserves room for the longest caption (four
            lines) and a row of two buttons that may wrap on a phone, so a
            longer or shorter description does not move the stage or the page
            below it. */}
        <div className="ui-pad mt-3 min-h-[13.5rem] text-sm lg:min-h-[10.75rem]">
          {active.description && (
            <p lang={descLang(active)} className="max-w-prose leading-snug text-foreground/80">
              {active.description}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <Link
              href={`/${active.kind === "material" ? "materials" : "archive"}/${active.subject}/${active.slug}`}
              className={`${buttonVariants({ size: "sm" })} min-h-11`}
            >
              {t(active.kind === "material" ? "picks.openMaterial" : "picks.openEditorial")}
              <span className="sr-only">: </span>
              <span lang={titleLang(active)} className="sr-only">
                {active.title}
              </span>
            </Link>
            {/* The bank lists every page that uses this visualization, so a
                visualization shared by an editorial and a material reaches
                both from here. */}
            {active.bankId ? (
              <Link
                href={`/visualizations/${active.bankId}`}
                className={`${buttonVariants({ variant: "outline", size: "sm" })} min-h-11`}
              >
                {(active.usedInCount ?? 1) > 1
                  ? t("picks.openBankShared", { count: active.usedInCount ?? 1 })
                  : t("picks.openBank")}
                <span className="sr-only">: </span>
                <span lang={titleLang(active)} className="sr-only">
                  {active.title}
                </span>
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={tabId(active.key)}
        aria-busy={!ready}
        // Focusable on purpose: a scrollable region with nothing focusable at
        // its top could not be scrolled from the keyboard otherwise.
        tabIndex={0}
        className={STAGE_FRAME}
        {...hold}
        onPointerDown={() => setInteractionVersion((version) => version + 1)}
        onKeyDown={() => setInteractionVersion((version) => version + 1)}
        onWheel={() => setInteractionVersion((version) => version + 1)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Only the picks the visitor has opened are mounted. The active one
            is in the normal flow, so the stage is as tall as THAT pick rather
            than as tall as the tallest of all of them (the sidereal-day engine
            is 1190 px against 596 px for projectile range). That height is
            inside the fixed-height frame above, so a taller pick scrolls in
            the frame instead of pushing the page. Any pick opened earlier
            stays mounted but out of the flow (absolute, invisible, inert,
            clipped by this wrapper), so it keeps its slider state and is
            still measurable by its ResizeObserver. Each engine's placeholder
            holds that engine's measured loaded height, so the frame's
            content does not jump when the engine arrives. */}
        <div className="relative min-w-0 overflow-clip">
          {picks.map((candidate, index) => {
            const isActive = index === activeIndex;
            if (!isActive && !visited.has(candidate.key)) return null;
            return (
              <div
                key={candidate.key}
                inert={!isActive}
                aria-hidden={isActive ? undefined : true}
                className={`flex min-w-0 flex-col [&>div:last-child]:grow ${
                  isActive ? "" : "pointer-events-none invisible absolute inset-x-0 top-0"
                }`}
              >
                <h3 lang={titleLang(candidate)} className="text-lg font-semibold text-foreground">
                  {candidate.title}
                </h3>
                <p className="mb-3 text-sm text-muted-foreground">{subjectLabel(candidate.subject)}</p>
                {ready ? (
                  <VizEngine
                    editorial={{ vizConfig: candidate.vizConfig }}
                    contentLang={descLang(candidate)}
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className={`animate-pulse motion-reduce:animate-none rounded-lg border border-border bg-card ${
                      VIZ_PLACEHOLDER_HEIGHT[candidate.vizConfig.discriminant] ?? VIZ_PLACEHOLDER_DEFAULT
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        <p role="status" className="sr-only">
          {status}
        </p>
      </div>
    </div>
  );
}
