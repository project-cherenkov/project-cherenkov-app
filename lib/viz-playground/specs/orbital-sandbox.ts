import { isOrbitalSandboxConfig } from "@/components/viz/orbital-sandbox/types";
import type { Config, Issue, NumberControl, PlaygroundSpec } from "../types";
import { readNumber, readPairEnd, writeAt, writePairEnd } from "./helpers";

// The orbital sandbox is schematic. Its own comment on the mass ratio says the
// star's wobble is a small-mass-ratio approximation that is only trustworthy up
// to the slider's default top of 0.2, so the playground stops there rather than
// letting a student read quantitative wobble out of a cartoon.
export const ECCENTRICITY_LIMITS = { min: 0, max: 0.95, step: 0.01 } as const;
export const MASS_RATIO_LIMITS = { min: 0, max: 0.2, step: 0.01 } as const;
export const TRANSIT_DEPTH_LIMITS = { min: 0.001, max: 0.1, step: 0.001 } as const;
export const PERIOD_SECONDS_LIMITS = { min: 2, max: 30, step: 1 } as const;
export const SEMI_MAJOR_AXIS_LIMITS = { min: 40, max: 300, step: 5 } as const;

// The slider ranges the engine uses when the configuration gives none (index.tsx).
export const DEFAULT_ECCENTRICITY_RANGE: readonly [number, number] = [0, 0.85];
export const DEFAULT_MASS_RATIO_RANGE: readonly [number, number] = [0, 0.2];
export const DEFAULT_MASS_RATIO = 0.05;
export const DEFAULT_TRANSIT_DEPTH = 0.01;

export const defaults = {
  eccentricity: 0.3,
  semiMajorAxisPx: 130,
  periodSeconds: 6,
  massRatio: DEFAULT_MASS_RATIO,
  transitDepth: DEFAULT_TRANSIT_DEPTH,
  eccentricityRange: [...DEFAULT_ECCENTRICITY_RANGE],
  massRatioRange: [...DEFAULT_MASS_RATIO_RANGE],
};

const field = (
  id: string,
  key: string,
  limits: { min: number; max: number; step: number },
  fallback: number,
  extra: Partial<NumberControl> = {},
): NumberControl => ({
  kind: "number",
  id,
  ...limits,
  read: (config) => readNumber(config, [key], fallback),
  write: (config, value) => writeAt(config, [key], value),
  ...extra,
});

const pairEnd = (
  id: string,
  key: string,
  end: 0 | 1,
  limits: { min: number; max: number; step: number },
  fallback: readonly [number, number],
): NumberControl => ({
  kind: "number",
  id,
  ...limits,
  read: (config) => readPairEnd(config, key, end, fallback),
  write: (config, value) => writePairEnd(config, key, end, value, fallback),
});

export const orbitalSpec: PlaygroundSpec = {
  engine: "orbital-sandbox",
  defaults: defaults as unknown as Config,
  controls: [
    field("eccentricity", "eccentricity", ECCENTRICITY_LIMITS, defaults.eccentricity, { hint: true }),
    pairEnd("eccentricityMin", "eccentricityRange", 0, ECCENTRICITY_LIMITS, DEFAULT_ECCENTRICITY_RANGE),
    pairEnd("eccentricityMax", "eccentricityRange", 1, ECCENTRICITY_LIMITS, DEFAULT_ECCENTRICITY_RANGE),
    field("massRatio", "massRatio", MASS_RATIO_LIMITS, DEFAULT_MASS_RATIO, { hint: true }),
    pairEnd("massRatioMin", "massRatioRange", 0, MASS_RATIO_LIMITS, DEFAULT_MASS_RATIO_RANGE),
    pairEnd("massRatioMax", "massRatioRange", 1, MASS_RATIO_LIMITS, DEFAULT_MASS_RATIO_RANGE),
    field("transitDepth", "transitDepth", TRANSIT_DEPTH_LIMITS, DEFAULT_TRANSIT_DEPTH, { hint: true }),
    field("periodSeconds", "periodSeconds", PERIOD_SECONDS_LIMITS, defaults.periodSeconds, { unit: "s", hint: true }),
    field("semiMajorAxisPx", "semiMajorAxisPx", SEMI_MAJOR_AXIS_LIMITS, defaults.semiMajorAxisPx, { unit: "px", hint: true }),
  ],
  rules: (config): Issue[] => {
    const issues: Issue[] = [];
    const e = readNumber(config, ["eccentricity"], NaN);
    const q = readNumber(config, ["massRatio"], DEFAULT_MASS_RATIO);
    const eLo = readPairEnd(config, "eccentricityRange", 0, DEFAULT_ECCENTRICITY_RANGE);
    const eHi = readPairEnd(config, "eccentricityRange", 1, DEFAULT_ECCENTRICITY_RANGE);
    const qLo = readPairEnd(config, "massRatioRange", 0, DEFAULT_MASS_RATIO_RANGE);
    const qHi = readPairEnd(config, "massRatioRange", 1, DEFAULT_MASS_RATIO_RANGE);
    if (eLo >= eHi) issues.push({ control: "eccentricityMax", message: "rangeOrder" });
    if (qLo >= qHi) issues.push({ control: "massRatioMax", message: "rangeOrder" });
    if (e < eLo || e > eHi) {
      issues.push({ control: "eccentricity", message: "outsideSliderRange", values: { min: eLo, max: eHi } });
    }
    if (q < qLo || q > qHi) {
      issues.push({ control: "massRatio", message: "outsideSliderRange", values: { min: qLo, max: qHi } });
    }
    return issues;
  },
  guard: isOrbitalSandboxConfig,
};
