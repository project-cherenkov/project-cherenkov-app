"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlaybackControls } from "@/components/viz/playback-controls";
import { setupCanvasForDpr } from "@/components/viz/shared/canvas-dpr";
import { readSceneColors } from "./colors";
import { derive } from "./derive";
import { DESIGN_SIZE, SPHERE_RADIUS, drawScene } from "./draw";
import {
  STARS,
  formatDecDms,
  formatFixed,
  formatLstMinutes,
  formatRaHms,
  wrapSigned,
  type Camera,
} from "./physics-functions";
import { activeNotices, buildReadouts, type NoticeId, type ReadoutGroup, type ReadoutStrings } from "./readouts";
import { buildScene, layoutFor, type SceneStrings } from "./scene";
import {
  LATITUDE_RANGE,
  OBLIQUITY_RANGE,
  PITCH_RANGE,
  STAR_IDS,
  STAGE_IDS,
  SUN_LAMBDA_RANGE,
  defaultStageOf,
  hasStage,
  obliquityOf,
  resolveStage,
  stageSwitcherOf,
  stagesOf,
  type CelestialSphereExplorerConfig,
  type FrameChoice,
  type StageId,
  type StagePreset,
  type StarId,
} from "./types";
import type { ValuesListener } from "@/components/viz/shared/values-listener";

// Two columns need room; below this container width everything stacks in the
// order canvas, controls, readouts. Measured on the instrument itself because
// the article column is narrower than the screen: on a desktop the material's
// column is about 650 px, so the brief's 720 px would never switch to two
// columns on the only page that uses this engine.
const WIDE_MIN_WIDTH = 600;
const PHONE_CANVAS_MAX = 480;
const DRAG_DEG_PER_PX = 0.4;
const KEY_STEP_DEG = 5;
const PLAY_MINUTES_PER_SECOND = 60;
const MINUTES_PER_DAY = 1440;
const HIGHLIGHT_MS = 600;
const LIVE_THROTTLE_MS = 250;
const OBSERVER_HOVER_PX = 12;

interface State {
  stage: StageId;
  starId: StarId;
  /** A point set by the right ascension and declination sliders; only in the equatorial stage. */
  custom: { raDeg: number; decDeg: number } | null;
  latDeg: number;
  /** Fractional while Play runs; the slider shows it rounded. */
  lstMinutes: number;
  frame: FrameChoice;
  sunLambdaDeg: number;
  epsDeg: number;
  camera: Camera;
  grid: boolean;
  arcs: boolean;
  diurnal: boolean;
  playing: boolean;
}

function initialState(config: CelestialSphereExplorerConfig, stage: StageId): State {
  const r = resolveStage(config, stage);
  return {
    stage,
    starId: r.star,
    custom: null,
    latDeg: r.latitudeDeg,
    lstMinutes: r.lstMinutes,
    frame: r.frame,
    sunLambdaDeg: r.sunLambdaDeg,
    epsDeg: obliquityOf(config),
    camera: r.camera,
    grid: true,
    arcs: true,
    diurnal: true,
    playing: false,
  };
}

// Switching tabs loads the new stage's preset values and stops Play. The star,
// the obliquity and the toggles are the reader's choices and stay.
function loadStage(config: CelestialSphereExplorerConfig, prev: State, stage: StageId): State {
  const r = resolveStage(config, stage);
  return {
    ...prev,
    stage,
    custom: null,
    latDeg: r.latitudeDeg,
    lstMinutes: r.lstMinutes,
    frame: r.frame,
    sunLambdaDeg: r.sunLambdaDeg,
    camera: r.camera,
    playing: false,
  };
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return;
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function CelestialSphereExplorer({
  config,
  stage,
  onValuesChange,
}: {
  config: CelestialSphereExplorerConfig;
  onValuesChange?: ValuesListener;
  /** A placement's stage. Omitted: a bare tag, which shows every stage behind tabs when the config allows. */
  stage?: StageId;
}) {
  const t = useTranslations("viz");
  const locale = useLocale();
  const ids = useId();
  const reducedMotion = usePrefersReducedMotion();

  const fixedStage = stage !== undefined && hasStage(config, stage) ? stage : undefined;
  const switcher = fixedStage === undefined && stageSwitcherOf(config);
  const offered = useMemo(() => stagesOf(config), [config]);
  const [state, setState] = useState<State>(() => initialState(config, fixedStage ?? defaultStageOf(config)));
  const [rootWidth, setRootWidth] = useState(320);
  const [canvasBoxWidth, setCanvasBoxWidth] = useState(320);
  const [themeVersion, setThemeVersion] = useState(0);
  const [hoverObserver, setHoverObserver] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasBoxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const previousReadouts = useRef(new Map<string, number | string>());
  // What "Reset view" and "Reset time" go back to. In the playground the config
  // follows the reader's own changes, so resetting to the live one would do nothing.
  const [mountConfig] = useState(config);
  const cameraMoved = useRef(false);

  const resolved = useMemo(() => resolveStage(config, state.stage), [config, state.stage]);
  const atMount = resolveStage(mountConfig, state.stage);
  const layout = layoutFor(state.stage, state.frame);
  const observerStage = layout.observer;
  const wide = rootWidth >= WIDE_MIN_WIDTH;
  const isEquatorialStage = state.stage === "equatorial";

  const star = state.custom ?? STARS[state.starId];
  const raDeg = star.raDeg;
  const decDeg = star.decDeg;

  // ---- Measuring and theme

  useEffect(() => {
    const root = rootRef.current;
    const box = canvasBoxRef.current;
    if (!root || !box) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === root) setRootWidth(entry.contentRect.width);
        if (entry.target === box) setCanvasBoxWidth(entry.contentRect.width);
      }
    });
    observer.observe(root);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // The canvas holds resolved colours, so a light/dark switch needs a redraw.
  useEffect(() => {
    const observer = new MutationObserver(() => setThemeVersion((v) => v + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
    return () => observer.disconnect();
  }, []);

  // ---- Play: the only animation. Redraws happen on input otherwise.

  useEffect(() => {
    if (!state.playing) return;
    let last: number | undefined;
    let raf = 0;
    function frame(now: number) {
      if (last === undefined) last = now;
      const elapsed = (now - last) / 1000;
      last = now;
      setState((s) => ({ ...s, lstMinutes: (s.lstMinutes + elapsed * PLAY_MINUTES_PER_SECOND) % MINUTES_PER_DAY }));
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [state.playing]);

  useEffect(() => {
    if (reducedMotion && state.playing) setState((s) => ({ ...s, playing: false }));
  }, [reducedMotion, state.playing]);

  // ---- Strings

  const sceneStrings: SceneStrings = useMemo(
    () => ({
      north: t("celestialNorthLetter"),
      east: t("celestialEastLetter"),
      south: t("celestialSouthLetter"),
      west: t("celestialWestLetter"),
      zenith: t("celestialZenith"),
      nadir: t("celestialNadir"),
      ncp: t("celestialNcp"),
      scp: t("celestialScp"),
      horizon: t("celestialHorizon"),
      celestialEquator: t("celestialEquator"),
      ecliptic: t("celestialEcliptic"),
      vernalEquinox: t("celestialVernalEquinox"),
      autumnalEquinox: t("celestialAutumnalEquinox"),
      northEclipticPole: t("celestialNorthEclipticPole"),
      meridian: t("celestialMeridian"),
      diurnalCircle: t("celestialDiurnalCircle"),
      sun: t("celestialSun"),
      observer: t("celestialObserver"),
      farSide: t("celestialFarSide"),
      arcAlpha: t("celestialArcAlpha", { value: "{value}" }),
      arcDelta: t("celestialArcDelta", { value: "{value}" }),
      arcAzimuth: t("celestialArcAzimuth", { value: "{value}" }),
      arcAltitude: t("celestialArcAltitude", { value: "{value}" }),
      arcLambda: t("celestialArcLambda", { value: "{value}" }),
      arcBeta: t("celestialArcBeta", { value: "{value}" }),
    }),
    [t],
  );

  const readoutStrings: ReadoutStrings = useMemo(
    () => ({
      groupEquatorial: t("celestialGroupEquatorial"),
      groupHorizontal: t("celestialGroupHorizontal"),
      groupEcliptic: t("celestialGroupEcliptic"),
      rightAscension: t("celestialRightAscension"),
      declination: t("celestialDeclination"),
      hourAngle: t("celestialHourAngle"),
      altitude: t("celestialAltitude"),
      azimuth: t("celestialAzimuth"),
      eclipticLongitude: t("celestialEclipticLongitude"),
      eclipticLatitude: t("celestialEclipticLatitude"),
      meridianAltitude: t("celestialMeridianAltitude"),
      risesAt: t("celestialRisesAt"),
      setsAt: t("celestialSetsAt"),
      sun: t("celestialSun"),
      eastOfMeridian: t("celestialEastOfMeridian"),
      westOfMeridian: t("celestialWestOfMeridian"),
      belowHorizon: t("celestialBelowHorizon"),
      neverRises: t("celestialNeverRises"),
      neverSets: t("celestialNeverSets"),
      staysOnHorizon: t("celestialStaysOnHorizon"),
      undefinedValue: t("celestialUndefined"),
      sameForEveryone: t("celestialTagSame"),
      dependsOnObserver: t("celestialTagDepends"),
    }),
    [t],
  );

  const starName = state.custom ? t("celestialCustomPoint") : starLabel(t, state.starId);

  // ---- Model

  const derived = useMemo(
    () => derive({ raDeg, decDeg, latDeg: state.latDeg, lstMinutes: state.lstMinutes, epsDeg: state.epsDeg, sunLambdaDeg: state.sunLambdaDeg }),
    [raDeg, decDeg, state.latDeg, state.lstMinutes, state.epsDeg, state.sunLambdaDeg],
  );

  const groups = useMemo(
    () => buildReadouts(state.stage, derived, raDeg, decDeg, locale, readoutStrings),
    [state.stage, derived, raDeg, decDeg, locale, readoutStrings],
  );
  const notices = activeNotices(state.stage, derived);

  const scene = useMemo(
    () =>
      buildScene({
        stage: state.stage,
        world: resolved.world,
        frame: state.frame,
        raDeg,
        decDeg,
        starName,
        latDeg: state.latDeg,
        lstMinutes: state.lstMinutes,
        epsDeg: state.epsDeg,
        sunLambdaDeg: state.sunLambdaDeg,
        camera: state.camera,
        showGrid: state.grid,
        showArcs: state.arcs,
        showDiurnal: state.diurnal,
        strings: sceneStrings,
        locale,
      }),
    [state.stage, resolved.world, state.frame, raDeg, decDeg, starName, state.latDeg, state.lstMinutes, state.epsDeg, state.sunLambdaDeg, state.camera, state.grid, state.arcs, state.diurnal, sceneStrings, locale],
  );

  // ---- Drawing

  const canvasPx = Math.max(160, Math.floor(wide ? canvasBoxWidth : Math.min(canvasBoxWidth, PHONE_CANVAS_MAX)));
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = setupCanvasForDpr(canvas, canvasPx, canvasPx);
    if (!ctx) return;
    drawScene(ctx, scene, readSceneColors(canvas), {
      scale: canvasPx / DESIGN_SIZE,
      fontFamily: getComputedStyle(canvas).fontFamily || "sans-serif",
      hoverObserver,
    });
  }, [scene, canvasPx, hoverObserver, themeVersion]);

  // ---- Readout highlight (skipped under reduced motion and while Play runs)
  //
  // Done on the DOM, not in React state: a state update from this effect made
  // every keypress on a slider render twice in a row, and enough of those in
  // quick succession tripped React's nested-update guard.

  useEffect(() => {
    const changed: string[] = [];
    for (const group of groups) {
      for (const row of group.rows) {
        const key = `${group.id}.${row.id}`;
        const before = previousReadouts.current.get(key);
        const differs =
          before !== undefined &&
          (typeof row.raw === "number" && typeof before === "number" ? Math.abs(row.raw - before) > 1e-9 : row.raw !== before);
        if (differs) changed.push(key);
        previousReadouts.current.set(key, row.raw);
      }
    }
    if (changed.length === 0 || reducedMotion || state.playing) return;
    const nodes = changed
      .map((key) => rootRef.current?.querySelector<HTMLElement>(`[data-readout="${key}"]`))
      .filter((node): node is HTMLElement => !!node);
    for (const node of nodes) node.setAttribute("data-flash", "true");
    const timer = setTimeout(() => nodes.forEach((node) => node.removeAttribute("data-flash")), HIGHLIGHT_MS);
    return () => {
      clearTimeout(timer);
      nodes.forEach((node) => node.removeAttribute("data-flash"));
    };
  }, [groups, reducedMotion, state.playing]);

  // ---- Text alternative

  const lstText = formatLstMinutes(Math.round(state.lstMinutes) % MINUTES_PER_DAY);
  const altText = useMemo(() => {
    const common = { star: starName, ra: formatRaHms(raDeg), dec: formatDecDms(decDeg) };
    const lon = derived.ecliptic.longitudeDefined ? `${formatFixed(derived.ecliptic.lonDeg, 2, locale)}°` : t("celestialUndefined");
    const lat = `${formatFixed(derived.ecliptic.latDeg, 2, locale)}°`;
    if (state.stage === "equatorial") return t("celestialAltEquatorial", common);
    if (!observerStage) return t("celestialAltNoObserver", { ...common, lon, lat });
    return t("celestialAlt", {
      ...common,
      az: derived.horizontal.azimuthDefined ? `${formatFixed(derived.horizontal.azDeg, 2, locale)}°` : t("celestialUndefined"),
      alt: `${formatFixed(derived.horizontal.altDeg, 2, locale)}°`,
      lon,
      lat,
      phi: `${formatFixed(state.latDeg, 0, locale)}°`,
      lst: lstText,
    });
  }, [t, starName, raDeg, decDeg, derived, locale, state.stage, state.latDeg, observerStage, lstText]);

  // The polite live region repeats the readouts after a change, at most every
  // 250 ms, and stays quiet while Play runs.
  const liveSource = useMemo(
    () => groups.flatMap((g) => g.rows.map((r) => `${r.label}: ${r.value}${r.notice ? `, ${r.notice}` : ""}`)).join(". "),
    [groups],
  );
  const [liveText, setLiveText] = useState(liveSource);
  useEffect(() => {
    if (state.playing) return;
    const timer = setTimeout(() => setLiveText(liveSource), LIVE_THROTTLE_MS);
    return () => clearTimeout(timer);
  }, [liveSource, state.playing]);

  // ---- Reporting the reader's changes
  //
  // The changed values go into the preset of the stage on screen, and that
  // stage becomes the default, so reopening the setup shows the same thing.
  // The star follows the reader across tabs, so it is written with them.
  function report(changes: StagePreset, options: { stage?: StageId; starId?: StarId; obliquityDeg?: number } = {}) {
    if (!onValuesChange) return;
    const target = options.stage ?? state.stage;
    // With no `stages`, all five exist. Writing only one would remove the rest.
    const stages: Partial<Record<StageId, StagePreset>> =
      config.stages ?? Object.fromEntries(STAGE_IDS.map((id) => [id, {}]));
    const preset: StagePreset = { ...stages[target], ...changes };
    const starId = options.starId ?? state.starId;
    if (starId !== resolveStage(config, target).star) preset.star = starId;
    onValuesChange({
      defaultStage: target,
      stages: { ...stages, [target]: preset },
      ...(options.obliquityDeg === undefined ? {} : { obliquityDeg: options.obliquityDeg }),
    });
  }

  // The camera is changed by many small functional updates (drag, arrow keys),
  // so it is reported once React has applied them, and only after a user action.
  useEffect(() => {
    if (!cameraMoved.current) return;
    cameraMoved.current = false;
    const round = (deg: number) => Math.round(deg * 10) / 10;
    report({ camera: { yawDeg: round(state.camera.yawDeg), pitchDeg: round(state.camera.pitchDeg) } });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a camera change is a reason to report
  }, [state.camera]);

  // ---- Interaction

  const update = useCallback((patch: Partial<State>) => setState((s) => ({ ...s, ...patch })), []);
  const rotate = useCallback((dYaw: number, dPitch: number) => {
    cameraMoved.current = true;
    setState((s) => ({
      ...s,
      camera: {
        yawDeg: wrapSigned(s.camera.yawDeg + dYaw),
        pitchDeg: clamp(s.camera.pitchDeg + dPitch, PITCH_RANGE.min, PITCH_RANGE.max),
      },
    }));
  }, []);

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return;
    dragRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (drag) {
      // The near surface follows the pointer, like a globe.
      rotate(-(event.clientX - drag.x) * DRAG_DEG_PER_PX, (event.clientY - drag.y) * DRAG_DEG_PER_PX);
      dragRef.current = { x: event.clientX, y: event.clientY };
      return;
    }
    if (!observerStage) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    setHoverObserver(Math.hypot(dx, dy) <= OBSERVER_HOVER_PX);
  }
  function endDrag(event: PointerEvent<HTMLCanvasElement>) {
    dragRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }
  function onKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    const step = KEY_STEP_DEG;
    // The key moves the near surface in the arrow's direction, matching the drag.
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    rotate(move[0], move[1]);
  }

  function changeStar(value: string) {
    if (value === "custom") return;
    setState((s) => ({ ...s, starId: value as StarId, custom: null }));
    report({}, { starId: value as StarId });
  }

  // A time the reader chose (not one Play is passing through).
  function setTime(minutes: number) {
    const lstMinutes = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    update({ lstMinutes, playing: false });
    report({ lstMinutes });
  }

  function nudgeLst(direction: -1 | 1) {
    setTime(Math.round(state.lstMinutes) + direction * 60);
  }

  const frameOptions: { id: FrameChoice; label: string }[] = [
    { id: "horizontal", label: t("celestialFrameHorizon") },
    { id: "equatorial", label: t("celestialFrameEquator") },
    { id: "ecliptic", label: t("celestialFrameEcliptic") },
    ...(state.stage === "compare" ? [{ id: "all" as const, label: t("celestialFrameAll") }] : []),
  ];

  // ---- Controls (brief section 5: which stage shows which)

  const showFrameChoice = state.stage === "overview" || state.stage === "compare";
  const showLatitude = state.stage === "horizontal" || state.stage === "compare";
  const showTime = state.stage === "horizontal" || state.stage === "compare";
  const showDiurnalToggle = layout.diurnalAllowed;

  const controls = (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={`${ids}-star`} className="label-mono">
          {t("celestialStar")}
        </label>
        <Select id={`${ids}-star`} value={state.custom ? "custom" : state.starId} onChange={(e) => changeStar(e.target.value)}>
          {STAR_IDS.map((id) => (
            <option key={id} value={id}>
              {starLabel(t, id)}
            </option>
          ))}
          {isEquatorialStage && state.custom && <option value="custom">{t("celestialCustomPoint")}</option>}
        </Select>
      </div>

      {showFrameChoice && (
        <fieldset className="flex flex-col gap-1">
          <legend className="label-mono mb-1">{t("celestialFrame")}</legend>
          <div className="flex flex-wrap gap-2">
            {frameOptions.map((option) => (
              <label
                key={option.id}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-md border border-border-strong bg-background px-3 text-sm font-medium text-foreground transition-colors has-[:checked]:border-brand has-[:checked]:bg-brand has-[:checked]:text-background has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
              >
                <input
                  type="radio"
                  name={`${ids}-frame`}
                  value={option.id}
                  checked={state.frame === option.id}
                  onChange={() => {
                    update({ frame: option.id });
                    report({ frame: option.id });
                  }}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {isEquatorialStage && (
        <>
          <LabeledSlider
            id={`${ids}-ra`}
            label={t("celestialRightAscension")}
            symbol="α"
            text={formatRaHms(raDeg)}
            min={0}
            max={24}
            step={0.01}
            value={raDeg / 15}
            onChange={(hours) => update({ custom: { raDeg: hours * 15, decDeg } })}
          />
          <LabeledSlider
            id={`${ids}-dec`}
            label={t("celestialDeclination")}
            symbol="δ"
            text={`${formatFixed(decDeg, 1, locale)}°`}
            min={-90}
            max={90}
            step={0.1}
            value={decDeg}
            onChange={(value) => update({ custom: { raDeg, decDeg: value } })}
          />
        </>
      )}

      {showLatitude && (
        <LabeledSlider
          id={`${ids}-lat`}
          label={t("celestialLatitude")}
          symbol="φ"
          text={`${formatFixed(state.latDeg, 0, locale)}°`}
          min={LATITUDE_RANGE.min}
          max={LATITUDE_RANGE.max}
          step={1}
          value={state.latDeg}
          onChange={(value) => {
            update({ latDeg: value });
            report({ latitudeDeg: value });
          }}
        />
      )}

      {state.stage === "ecliptic" && (
        <>
          <LabeledSlider
            id={`${ids}-sun`}
            label={t("celestialSunLambda")}
            symbol="λ"
            text={`${formatFixed(state.sunLambdaDeg, 0, locale)}°`}
            min={SUN_LAMBDA_RANGE.min}
            max={SUN_LAMBDA_RANGE.max}
            step={1}
            value={state.sunLambdaDeg}
            onChange={(value) => {
              update({ sunLambdaDeg: value });
              report({ sunLambdaDeg: value });
            }}
          />
          <LabeledSlider
            id={`${ids}-eps`}
            label={t("celestialObliquity")}
            symbol="ε"
            text={`${formatFixed(state.epsDeg, 2, locale)}°`}
            min={OBLIQUITY_RANGE.min}
            max={OBLIQUITY_RANGE.max}
            step={0.1}
            value={state.epsDeg}
            onChange={(value) => {
              update({ epsDeg: value });
              report({}, { obliquityDeg: value });
            }}
          />
        </>
      )}

      <div className="flex flex-col gap-2">
        <Toggle id={`${ids}-grid`} label={t("celestialShowGrid")} checked={state.grid} onChange={(v) => update({ grid: v })} />
        <Toggle id={`${ids}-arcs`} label={t("celestialShowArcs")} checked={state.arcs} onChange={(v) => update({ arcs: v })} />
        {showDiurnalToggle && (
          <Toggle id={`${ids}-diurnal`} label={t("celestialShowDiurnal")} checked={state.diurnal} onChange={(v) => update({ diurnal: v })} />
        )}
      </div>

      {showTime && (
        <PlaybackControls
          current={Math.round(state.lstMinutes) % MINUTES_PER_DAY}
          total={MINUTES_PER_DAY - 1}
          isPlaying={state.playing}
          onPlayPause={() => {
            if (reducedMotion) return;
            if (state.playing) setTime(state.lstMinutes);
            else update({ playing: true });
          }}
          onStep={nudgeLst}
          onScrub={setTime}
          onReset={() => setTime(atMount.lstMinutes)}
          label={`${t("celestialLst")} (θ): ${lstText}`}
          scrubLabel={t("celestialLst")}
          stepBackLabel={t("celestialStepBack")}
          stepForwardLabel={t("celestialStepForward")}
          resetLabel={t("celestialResetTime")}
          playDisabled={reducedMotion}
          playDisabledReason={t("celestialPlayDisabled")}
        />
      )}
    </div>
  );

  const readouts = (
    <div className="flex min-w-0 flex-col gap-3">
      {groups.map((group) => (
        <ReadoutBlock key={group.id} group={group} />
      ))}
      {notices.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm font-medium text-foreground" role="status">
          {notices.map((id) => (
            <li key={id}>{noticeText(t, id)}</li>
          ))}
        </ul>
      )}
    </div>
  );

  const canvasBlock = (
    <div className="flex min-w-0 flex-col gap-2">
      <div ref={canvasBoxRef} className="min-w-0">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={altText}
          aria-describedby={`${ids}-hint`}
          tabIndex={0}
          className="mx-auto block cursor-grab touch-pan-y rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:cursor-grabbing"
          style={{ maxWidth: "100%" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => setHoverObserver(false)}
          onKeyDown={onKeyDown}
          data-sphere-radius={SPHERE_RADIUS}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => {
            cameraMoved.current = true;
            update({ camera: { ...atMount.camera } });
          }}>
          {t("celestialResetView")}
        </Button>
      </div>
      <div id={`${ids}-hint`} className="flex flex-col gap-1 text-xs text-muted-foreground">
        <p>{t("celestialRotateHint")}</p>
        <p>{t("celestialMirrorNotice")}</p>
        <p>{t("celestialEpochNotice")}</p>
      </div>
    </div>
  );

  const columns = wide ? "grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "grid-cols-1";
  const body = (
    <div className={`grid items-start gap-4 ${columns}`}>
      <div className={wide ? "col-start-1 row-span-2 row-start-1" : ""}>{canvasBlock}</div>
      <div className={wide ? "col-start-2 row-start-2" : ""}>{controls}</div>
      <div className={wide ? "col-start-2 row-start-1" : ""}>{readouts}</div>
    </div>
  );

  return (
    <div ref={rootRef} className="flex flex-col gap-3" role="group" aria-label={t("celestialTitle")}>
      {switcher ? (
        <Tabs value={state.stage} onValueChange={(next) => {
            setState((s) => loadStage(config, s, next as StageId));
            report({}, { stage: next as StageId });
          }}>
          <TabsList aria-label={t("celestialStages")} className="h-auto flex-wrap justify-start">
            {offered.map((id) => (
              <TabsTrigger key={id} value={id}>
                {stageLabel(t, id)}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={state.stage} forceMount className="mt-3">
            {body}
          </TabsContent>
        </Tabs>
      ) : (
        body
      )}
      <div className="sr-only" aria-live="polite" role="status">
        {liveText}
      </div>
    </div>
  );
}

// ---- Small pieces ---------------------------------------------------------------

type T = ReturnType<typeof useTranslations<"viz">>;

function starLabel(t: T, id: StarId): string {
  switch (id) {
    case "sirius":
      return t("celestialStarSirius");
    case "betelgeuse":
      return t("celestialStarBetelgeuse");
    case "vega":
      return t("celestialStarVega");
    case "polaris":
      return t("celestialStarPolaris");
  }
}

function stageLabel(t: T, id: StageId): string {
  switch (id) {
    case "overview":
      return t("celestialStageOverview");
    case "equatorial":
      return t("celestialStageEquatorial");
    case "horizontal":
      return t("celestialStageHorizontal");
    case "ecliptic":
      return t("celestialStageEcliptic");
    case "compare":
      return t("celestialStageCompare");
  }
}

function noticeText(t: T, id: NoticeId): string {
  switch (id) {
    case "raUndefined":
      return t("celestialNoticeRa");
    case "azimuthUndefined":
      return t("celestialNoticeAzimuth");
    case "longitudeUndefined":
      return t("celestialNoticeLongitude");
    case "geographicPole":
      return t("celestialNoticePole");
  }
}

function LabeledSlider({
  id,
  label,
  symbol,
  text,
  min,
  max,
  step,
  value,
  onChange,
}: {
  id: string;
  label: string;
  symbol: string;
  text: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}): ReactNode {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="label-mono">
        {label} ({symbol}): {text}
      </label>
      <Slider
        id={id}
        aria-label={label}
        valueText={text}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([v]) => onChange(v ?? value)}
      />
    </div>
  );
}

function Toggle({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-foreground">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-cherenkov-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      {label}
    </label>
  );
}

function ReadoutBlock({ group }: { group: ReadoutGroup }) {
  return (
    <section className="flex flex-col gap-1 border-t border-border pt-2 first:border-t-0 first:pt-0">
      <h4 className="label-code text-brand">{group.title}</h4>
      {group.tag && <p className="text-xs text-muted-foreground">{group.tag}</p>}
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5">
        {group.rows.map((row) => (
          <div
            key={row.id}
            data-readout={`${group.id}.${row.id}`}
            className="flex flex-col gap-0.5 rounded-sm px-1 transition-colors data-[flash=true]:bg-highlight/50 motion-reduce:transition-none"
          >
            <dt className="label-mono">{row.label}</dt>
            <dd className="font-mono text-sm text-foreground">
              {row.value}
              {row.notice && <span className="ml-2 font-sans text-xs font-medium text-warning">{row.notice}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
