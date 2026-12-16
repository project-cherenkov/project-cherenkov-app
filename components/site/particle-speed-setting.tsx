"use client";

import { useId, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";

import { Slider } from "@/components/ui/slider";
import { useParticleSpeed, useRippleRate } from "@/components/site/use-particle-speed";
import {
  PARTICLE_SPEED_DEFAULT,
  PARTICLE_SPEED_MAX,
  PARTICLE_SPEED_MIN,
  PARTICLE_SPEED_STEP,
  RIPPLE_RATE_DEFAULT,
  RIPPLE_RATE_MAX,
  RIPPLE_RATE_MIN,
  RIPPLE_RATE_STEP,
} from "@/lib/hero-motion";

function subscribeReducedMotion(listener: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}
const reducedMotionNow = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One labelled slider with a value readout, a reset button and end labels. */
function MotionSlider({
  label,
  reset,
  low,
  high,
  help,
  readout,
  valueText,
  value,
  min,
  max,
  step,
  isDefault,
  disabled,
  onChange,
  onReset,
  className = "",
}: {
  label: string;
  reset: string;
  low: string;
  high: string;
  help: string;
  readout: string;
  valueText: string;
  value: number;
  min: number;
  max: number;
  step: number;
  isDefault: boolean;
  disabled: boolean;
  onChange: (value: number) => void;
  onReset: () => void;
  className?: string;
}) {
  const labelId = useId();
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={labelId} className="text-sm font-semibold text-foreground">
          {label}
        </span>
        <span className="flex items-center gap-2">
          <output className="text-sm tabular-nums text-muted-foreground">{readout}</output>
          <button
            type="button"
            onClick={onReset}
            disabled={isDefault}
            aria-label={`${reset} ${label}`}
            className="min-h-8 rounded-md px-2 text-xs text-cherenkov-blue-700 underline underline-offset-2 disabled:cursor-default disabled:text-muted-foreground disabled:no-underline dark:text-cherenkov-blue-pastel"
          >
            {reset}
          </button>
        </span>
      </div>
      <Slider
        aria-labelledby={labelId}
        value={[value]}
        min={min}
        max={max}
        step={step}
        valueText={valueText}
        disabled={disabled}
        onValueChange={(values) => {
          if (values[0] !== undefined) onChange(values[0]);
        }}
      />
      <div className="flex justify-between text-xs text-muted-foreground" aria-hidden="true">
        <span>{low}</span>
        <span>{high}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{help}</p>
    </div>
  );
}

/**
 * "Particle speed" and "Ripple frequency": the pace of the faint tracks across
 * the home page hero, and how often a ripple spreads from one. Shown only while
 * the console style is in effect (the caller decides). Under reduced motion the
 * hero draws one still frame, so both sliders are disabled and say why, rather
 * than silently doing nothing.
 */
export function ParticleSpeedSetting({ className = "" }: { className?: string }) {
  const t = useTranslations("displaySettings.particleSpeed");
  const tr = useTranslations("displaySettings.ripples");
  const { percent, stored, setPercent } = useParticleSpeed();
  const { rate, stored: storedRate, setRate } = useRippleRate();
  const reduced = useSyncExternalStore(subscribeReducedMotion, reducedMotionNow, () => false);

  return (
    <div className={className}>
      <MotionSlider
        label={t("label")}
        reset={t("reset")}
        low={t("still")}
        high={t("fast")}
        help={reduced ? t("reducedMotion") : t("help")}
        readout={`${percent}%`}
        valueText={`${percent}%`}
        value={percent}
        min={PARTICLE_SPEED_MIN}
        max={PARTICLE_SPEED_MAX}
        step={PARTICLE_SPEED_STEP}
        isDefault={stored === null || percent === PARTICLE_SPEED_DEFAULT}
        disabled={reduced}
        onChange={setPercent}
        onReset={() => setPercent(null)}
      />
      <MotionSlider
        className="mt-5"
        label={tr("label")}
        reset={tr("reset")}
        low={tr("none")}
        high={tr("often")}
        help={reduced ? tr("reducedMotion") : tr("help")}
        readout={tr("readout", { rate })}
        valueText={tr("readout", { rate })}
        value={rate}
        min={RIPPLE_RATE_MIN}
        max={RIPPLE_RATE_MAX}
        step={RIPPLE_RATE_STEP}
        isDefault={storedRate === null || rate === RIPPLE_RATE_DEFAULT}
        disabled={reduced}
        onChange={setRate}
        onReset={() => setRate(null)}
      />
    </div>
  );
}
