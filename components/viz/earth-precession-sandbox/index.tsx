"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Pause, Play, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { setupCanvasForDpr } from "@/components/viz/shared/canvas-dpr";
import type { ValuesListener } from "@/components/viz/shared/values-listener";
import { readSceneColors } from "./colors";
import { PANEL_HEIGHT, PANEL_WIDTH, drawEarthPanel, drawSkyPanel, type PanelOptions, type SceneStrings } from "./draw";
import { CYCLE_YEARS, OBLIQUITY_DEG, precessionState } from "./physics-functions";
import {
  ELAPSED_RANGE,
  EPOCH_OFFSET_RANGE,
  FALLBACK_CONFIG,
  isEarthPrecessionSandboxConfig,
  type EarthPrecessionSandboxConfig,
} from "./types";

// Two panels side by side need room; below this container width they stack,
// sky first. Measured on the instrument, not the viewport.
const WIDE_MIN_WIDTH = 600;
const STACKED_CANVAS_MAX = 460;
// Screen readers hear the values once the slider settles, not on every step.
const ANNOUNCE_DELAY_MS = 500;
// The editorial slider is two laps long, so it plays twice as fast.
const PLAY_YEARS_PER_SECOND = { editorial: 2000, material: 1000 };
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia?.(REDUCED_MOTION);
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}
const readReducedMotion = () => window.matchMedia?.(REDUCED_MOTION).matches ?? false;

export function EarthPrecessionSandbox({
  config,
  onValuesChange,
}: {
  config: EarthPrecessionSandboxConfig;
  onValuesChange?: ValuesListener;
}) {
  const t = useTranslations("viz");
  const locale = useLocale();
  const ids = useId();
  // The config sets the starting state only; Reset goes back to it.
  const [start] = useState<EarthPrecessionSandboxConfig>(() =>
    isEarthPrecessionSandboxConfig(config) ? config : FALLBACK_CONFIG,
  );
  const editorial = start.mode === "editorial";
  const initialYears = start.mode === "editorial" ? start.epochOffsetYears : start.elapsedYears;
  const initialSigns = start.mode === "editorial" && start.showTropicalSigns;
  const range = editorial ? EPOCH_OFFSET_RANGE : ELAPSED_RANGE;
  const yearsKey = editorial ? "epochOffsetYears" : "elapsedYears";

  const [years, setYears] = useState(initialYears);
  const [showSigns, setShowSigns] = useState(initialSigns);
  const [rootWidth, setRootWidth] = useState(320);
  const [themeVersion, setThemeVersion] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const changed = useRef(false);
  const [playRequested, setPlaying] = useState(false);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, readReducedMotion, () => false);
  const isPlaying = playRequested && !reducedMotion;
  // Unrounded position, so slow frames are not lost to the slider step.
  const playhead = useRef(initialYears);

  const rootRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);
  const earthRef = useRef<HTMLCanvasElement>(null);

  const state = useMemo(() => precessionState(years), [years]);
  const wide = rootWidth >= WIDE_MIN_WIDTH;
  const canvasWidth = Math.floor(wide ? (rootWidth - 16) / 2 : Math.min(rootWidth, STACKED_CANVAS_MAX));

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setRootWidth(entry.contentRect.width);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Playback moves forward in time and stops at the end of the slider. It is
  // not reported through onValuesChange, which excludes playback position.
  useEffect(() => {
    if (!isPlaying) return;
    let last: number | undefined;
    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = last === undefined ? 0 : (now - last) / 1000;
      last = now;
      playhead.current = Math.min(range.max, playhead.current + elapsed * PLAY_YEARS_PER_SECOND[start.mode]);
      setYears(Math.round(playhead.current / range.step) * range.step);
      if (playhead.current >= range.max) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, range, start.mode]);

  // The canvases hold resolved colours, so a light/dark switch needs a redraw.
  useEffect(() => {
    const observer = new MutationObserver(() => setThemeVersion((v) => v + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (canvasWidth <= 0) return;
    const strings: SceneStrings = {
      eclipticPole: t("precessionEclipticPole"),
      northCelestialPole: t("precessionNorthCelestialPole"),
      vernalEquinox: t("precessionVernalEquinox"),
      earth: t("precessionEarth"),
      rotationAxis: t("precessionRotationAxis"),
      equatorialBulge: t("precessionEquatorialBulge"),
      torque: t("precessionTorque"),
      virgo: t("precessionVirgoConstellation"),
      virgoSign: t("precessionVirgoSign"),
    };
    for (const [canvas, draw] of [
      [skyRef.current, drawSkyPanel],
      [earthRef.current, drawEarthPanel],
    ] as const) {
      if (!canvas) continue;
      const ctx = setupCanvasForDpr(canvas, canvasWidth, (canvasWidth * PANEL_HEIGHT) / PANEL_WIDTH);
      if (!ctx) continue;
      const options: PanelOptions = {
        width: canvasWidth,
        colors: readSceneColors(canvas),
        fontFamily: getComputedStyle(canvas).fontFamily || "sans-serif",
        strings,
        mode: start.mode,
        showTropicalSigns: showSigns,
        state,
      };
      draw(ctx, options);
    }
    // The locale drives `t`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasWidth, state, showSigns, themeVersion, locale, start.mode]);

  // ---- Text

  const number = (value: number, decimals: number, signed = false) =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      signDisplay: signed ? "exceptZero" : "auto",
    }).format(value);

  const yearsText = number(years, 0, editorial);
  const phaseText = `${number(state.phaseDeg, 2)}°`;
  const driftText = `${number(state.deltaLambdaDeg, 2, true)}°`;
  const tiltText = `${number(OBLIQUITY_DEG, 2)}°`;
  const cycleText = t("precessionCycleValue", { years: number(CYCLE_YEARS, 0), rounded: number(26000, 0) });
  const yearsLabel = editorial ? t("precessionYearsFrom2026") : t("precessionElapsed");

  const altText = editorial
    ? t("precessionAltEditorial", {
        years: yearsText,
        drift: driftText,
        tilt: tiltText,
        signs: showSigns ? t("precessionAltSignsShown") : t("precessionAltSignsHidden"),
      })
    : t("precessionAltMaterial", { years: yearsText, phase: phaseText, tilt: tiltText });

  const spoken = editorial
    ? `${t("precessionEpochOffset")}: ${yearsText}. ${t("precessionEquinoxDrift")}: ${driftText}.`
    : `${t("precessionElapsed")}: ${yearsText}. ${t("precessionPhase")}: ${phaseText}.`;

  useEffect(() => {
    if (!changed.current || isPlaying) return;
    const timer = setTimeout(() => setAnnouncement(spoken), ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [spoken, isPlaying]);

  // ---- Interaction: the only places that report a change.

  function changeYears(next: number) {
    changed.current = true;
    setPlaying(false);
    setYears(next);
    onValuesChange?.({ [yearsKey]: next });
  }

  function changeSigns(next: boolean) {
    setShowSigns(next);
    onValuesChange?.({ showTropicalSigns: next });
  }

  function reset() {
    changed.current = true;
    setPlaying(false);
    setYears(initialYears);
    setShowSigns(initialSigns);
    onValuesChange?.(editorial ? { [yearsKey]: initialYears, showTropicalSigns: initialSigns } : { [yearsKey]: initialYears });
  }

  function togglePlay() {
    changed.current = true;
    if (!isPlaying) {
      // From the end, Play starts over.
      playhead.current = years >= range.max ? range.min : years;
      setYears(playhead.current);
    }
    setPlaying(!isPlaying);
  }

  const skyLegend: LegendItem[] = [
    { label: t("precessionFixedStars"), mark: "star" },
    { label: t("precessionEcliptic"), mark: "ecliptic" },
    { label: t("precessionCelestialEquator"), mark: "equator" },
    ...(editorial
      ? [
          { label: t("precessionVirgoConstellation"), mark: "constellation" } as LegendItem,
          { label: t("precessionVernalEquinox"), mark: "diamond" } as LegendItem,
          ...(showSigns
            ? [
                { label: t("precessionTropicalSigns"), mark: "sector" } as LegendItem,
                { label: t("precessionVirgoSign"), mark: "virgoSign" } as LegendItem,
              ]
            : []),
        ]
      : [
          { label: t("precessionEclipticPole"), mark: "square" } as LegendItem,
          { label: t("precessionNorthCelestialPole"), mark: "dot" } as LegendItem,
          { label: t("precessionPath"), mark: "path" } as LegendItem,
        ]),
  ];
  const earthLegend: LegendItem[] = [
    { label: t("precessionRotationAxis"), mark: "axis" },
    { label: t("precessionEquatorialPlane"), mark: "equator" },
    { label: t("precessionEclipticPlane"), mark: "ecliptic" },
    { label: t("precessionPath"), mark: "path" },
    ...(editorial ? [] : [{ label: t("precessionTorque"), mark: "torque" } as LegendItem]),
  ];

  return (
    <div ref={rootRef} className="flex flex-col gap-4" role="group" aria-label={t("precessionTitle")}>
      <div role="img" aria-label={altText} className={`grid gap-4 ${wide ? "grid-cols-2" : "grid-cols-1"}`}>
        <Panel
          title={editorial ? t("precessionSkyEditorial") : t("precessionSkyMaterial")}
          canvasRef={skyRef}
          legend={skyLegend}
        />
        <Panel
          title={editorial ? t("precessionEarthEditorial") : t("precessionEarthMaterial")}
          canvasRef={earthRef}
          legend={earthLegend}
        />
      </div>

      <div className="flex flex-col gap-3 border-t border-border pt-3">
        <div className="flex flex-col gap-1 print:hidden">
          <label htmlFor={`${ids}-years`} className="label-mono">
            {yearsLabel}: {yearsText}
          </label>
          <Slider
            id={`${ids}-years`}
            aria-label={yearsLabel}
            valueText={t("precessionYearsValue", { years: yearsText })}
            min={range.min}
            max={range.max}
            step={range.step}
            value={[years]}
            onValueChange={([v]) => changeYears(v ?? years)}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          {editorial ? (
            <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="h-5 w-5 accent-current"
                checked={showSigns}
                onChange={(e) => changeSigns(e.target.checked)}
              />
              {t("precessionShowSigns")}
            </label>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={togglePlay}
              disabled={reducedMotion}
              aria-describedby={reducedMotion ? `${ids}-motion` : undefined}
            >
              {isPlaying ? (
                <Pause className="mr-1 h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="mr-1 h-4 w-4" aria-hidden="true" />
              )}
              {isPlaying ? t("pause") : t("play")}
            </Button>
            <Button variant="ghost" size="sm" onClick={reset}>
              <RotateCcw className="mr-1 h-4 w-4" aria-hidden="true" />
              {t("reset")}
            </Button>
          </div>
        </div>

        {reducedMotion ? (
          <p id={`${ids}-motion`} className="text-xs text-muted-foreground print:hidden">
            {t("precessionPlayDisabled")}
          </p>
        ) : null}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
          {editorial ? (
            <>
              <Readout label={t("precessionEpochOffset")} value={t("precessionEpochValue", { years: yearsText })} />
              <Readout label={t("precessionEquinoxDrift")} value={driftText} />
            </>
          ) : (
            <>
              <Readout label={t("precessionElapsed")} value={t("precessionYearsValue", { years: yearsText })} />
              <Readout label={t("precessionPhase")} value={phaseText} />
            </>
          )}
          <Readout label={t("precessionAxisTilt")} value={tiltText} />
          <Readout label={t("precessionCycle")} value={cycleText} />
        </dl>
      </div>

      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
        <p>{t("precessionNoteStars")}</p>
        {editorial ? <p>{t("precessionNoteVirgo")}</p> : null}
        <p>{editorial ? t("precessionNoteBulge") : t("precessionNoteBulgeTorque")}</p>
        <p>{t("precessionNoteRate")}</p>
      </div>

      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
    </div>
  );
}

type Mark = "star" | "ecliptic" | "equator" | "path" | "sector" | "diamond" | "dot" | "square" | "axis" | "torque" | "constellation" | "virgoSign";

interface LegendItem {
  label: string;
  mark: Mark;
}

function Panel({
  title,
  canvasRef,
  legend,
}: {
  title: string;
  canvasRef: React.Ref<HTMLCanvasElement>;
  legend: LegendItem[];
}) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2">
      <p className="label-mono self-start">{title}</p>
      <canvas ref={canvasRef} className="rounded-md" aria-hidden="true" />
      <ul className="flex flex-wrap gap-x-3 gap-y-1 self-start text-xs text-muted-foreground">
        {legend.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <Swatch mark={item.mark} />
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Same shapes and dash patterns as the canvas, in the same theme tokens.
function Swatch({ mark }: { mark: Mark }) {
  const primary = "hsl(var(--brand))";
  const secondary = "hsl(var(--viz-secondary))";
  const ink = "hsl(var(--foreground))";
  const line = (color: string, dash?: string) => (
    <line x1="0" y1="6" x2="18" y2="6" stroke={color} strokeWidth="2" strokeDasharray={dash} />
  );
  const shapes: Record<Mark, ReactNode> = {
    star: <circle cx="9" cy="6" r="2" fill={ink} />,
    ecliptic: line("hsl(var(--border-strong))"),
    equator: line(secondary, "6 3"),
    path: line("hsl(var(--muted-foreground))", "3 3"),
    sector: line(secondary, "7 2 2 2"),
    diamond: <path d="M9 0 L14 6 L9 12 L4 6 Z" fill={primary} />,
    dot: <circle cx="9" cy="6" r="4.5" fill={primary} />,
    square: <rect x="5" y="2" width="8" height="8" fill={ink} />,
    axis: (
      <>
        {line(primary)}
        <path d="M18 6 L11 2 L11 10 Z" fill={primary} />
      </>
    ),
    virgoSign: <rect x="2" y="1" width="14" height="10" fill={primary} fillOpacity="0.35" stroke={primary} />,
    constellation: (
      <>
        <path d="M2 9 L8 3 L16 7" fill="none" stroke={ink} />
        <path d="M2 9h0M8 3h0M16 7h0" stroke={ink} strokeWidth="4" strokeLinecap="round" />
      </>
    ),
    torque: <path d="M9 0 V8 M5 6 L9 11 L13 6" fill="none" stroke={secondary} strokeWidth="2" />,
  };
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true" className="shrink-0">
      {shapes[mark]}
    </svg>
  );
}

function Readout({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="label-mono">{label}</dt>
      <dd className="font-mono text-sm text-foreground">{value}</dd>
    </div>
  );
}
