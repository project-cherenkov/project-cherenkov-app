// Config for the `earth-precession-sandbox` engine: one precession model, two
// presentations chosen by the page (never by the reader).
//
//   editorial  the vernal equinox against the fixed stars, with the twelve
//              equal tropical sectors that follow it.
//   material   the geometry of precession itself: cone, celestial pole path,
//              equator and a qualitative torque cue. No zodiac.
//
// The model, the slider ranges and the drawing are fixed by the engine. The
// config only picks the presentation and its starting values.
export type PrecessionMode = "editorial" | "material";

export interface EditorialPrecessionConfig {
  mode: "editorial";
  /** Years from 2026; negative is the past. */
  epochOffsetYears: number;
  showTropicalSigns: boolean;
}

export interface MaterialPrecessionConfig {
  mode: "material";
  /** Years elapsed from the notional reference orientation. */
  elapsedYears: number;
  /** Only `false` is accepted here: Keystatic writes every checkbox it has. */
  showTropicalSigns?: false;
}

export type EarthPrecessionSandboxConfig = EditorialPrecessionConfig | MaterialPrecessionConfig;

export interface YearRange {
  min: number;
  max: number;
  step: number;
}

export const EPOCH_OFFSET_RANGE: YearRange = { min: -2000, max: 12000, step: 10 };
export const ELAPSED_RANGE: YearRange = { min: 0, max: 25920, step: 10 };

/** What the engine shows if it is ever handed something the guard refuses. */
export const FALLBACK_CONFIG: MaterialPrecessionConfig = { mode: "material", elapsedYears: 0 };

const EDITORIAL_KEYS = ["mode", "epochOffsetYears", "showTropicalSigns"];
const MATERIAL_KEYS = ["mode", "elapsedYears", "showTropicalSigns"];

function inRange(value: unknown, range: YearRange): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= range.min && value <= range.max;
}

export function isEarthPrecessionSandboxConfig(config: unknown): config is EarthPrecessionSandboxConfig {
  if (!config || typeof config !== "object" || Array.isArray(config)) return false;
  const c = config as Record<string, unknown>;
  const onlyKeys = (allowed: string[]) => Object.keys(c).every((key) => allowed.includes(key));

  if (c.mode === "editorial") {
    return onlyKeys(EDITORIAL_KEYS) && inRange(c.epochOffsetYears, EPOCH_OFFSET_RANGE) && typeof c.showTropicalSigns === "boolean";
  }
  if (c.mode === "material") {
    return (
      onlyKeys(MATERIAL_KEYS) &&
      inRange(c.elapsedYears, ELAPSED_RANGE) &&
      (c.showTropicalSigns === undefined || c.showTropicalSigns === false)
    );
  }
  return false;
}
