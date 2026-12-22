import {
  ANGLE_STEP,
  DEFAULT_ANGLE_RANGE,
  DEFAULT_SPEED_RANGE,
  isTrajectorySandboxConfig,
  landingRange,
  SPEED_STEP,
  angleRangeOf,
  speedRangeOf,
  type TrajectorySandboxConfig,
} from "@/components/viz/trajectory-sandbox/types";
import type { Config, Issue, NumberControl, PlaygroundSpec, ToggleControl } from "../types";
import { cloneConfig, isPlainObject } from "../validate";
import { getAt, readNumber, readPairEnd, writeAt, writePairEnd } from "./helpers";

// Ideal projectile: constant gravity, no air, flat ground. These bounds keep
// the picture readable; the physics stays exact for any value in them. The
// engine's guard only needs gravity > 0, so every bound here is the
// playground's own and is stricter than the guard, never looser.
export const GRAVITY_LIMITS = { min: 0.5, max: 30, step: 0.01 } as const;
export const SPEED_LIMITS = { min: 1, max: 100 } as const;
export const ANGLE_LIMITS = { min: 0, max: 90 } as const;
export const TARGET_RANGE_LIMITS = { min: 1, max: 2000, step: 1 } as const;
export const TARGET_TOLERANCE_LIMITS = { min: 0.5, max: 100, step: 0.5 } as const;

// What the page presets use (the editorial writes 9.8).
export const DEFAULT_GRAVITY = 9.8;

export const defaults: TrajectorySandboxConfig = {
  physicsType: "projectile",
  gravity: DEFAULT_GRAVITY,
  initial: { speed: 20, angleDeg: 30 },
  speedRange: [...DEFAULT_SPEED_RANGE],
  angleRange: [...DEFAULT_ANGLE_RANGE],
};

const asConfig = (config: Config) => config as unknown as TrajectorySandboxConfig;
const challengeOf = (config: Config): Record<string, unknown> | undefined => {
  const value = getAt(config, ["challenge"]);
  return isPlainObject(value) ? value : undefined;
};

// A target the current sliders can certainly reach: where the starting launch
// lands, snapped to the slider grid. The engine's guard still has the last word.
function defaultTarget(config: Config): { rangeM: number; toleranceM: number } {
  const c = asConfig(config);
  const [speedMin] = speedRangeOf(c);
  const [angleMin] = angleRangeOf(c);
  const snap = (value: number, min: number, step: number) => min + Math.round((value - min) / step) * step;
  const speed = snap(c.initial.speed, speedMin, SPEED_STEP);
  const angleDeg = snap(c.initial.angleDeg, angleMin, ANGLE_STEP);
  const rangeM = Math.max(TARGET_RANGE_LIMITS.min, Math.round(landingRange(c.physicsType, { speed, angleDeg }, c.gravity)));
  return { rangeM, toleranceM: Math.max(TARGET_TOLERANCE_LIMITS.min, Math.round(rangeM * 0.05 * 2) / 2) };
}

const number = (
  id: string,
  path: readonly string[],
  limits: { min: number; max: number; step: number },
  fallback: number,
  extra: Partial<NumberControl> = {},
): NumberControl => ({
  kind: "number",
  id,
  ...limits,
  read: (config) => readNumber(config, path, fallback),
  write: (config, value) => writeAt(config, path, value),
  ...extra,
});

const pairEnd = (
  id: string,
  key: string,
  end: 0 | 1,
  limits: { min: number; max: number; step: number },
  fallback: readonly [number, number],
  unit: string,
): NumberControl => ({
  kind: "number",
  id,
  unit,
  ...limits,
  read: (config) => readPairEnd(config, key, end, fallback),
  write: (config, value) => writePairEnd(config, key, end, value, fallback),
});

const hasTarget = (config: Config) => challengeOf(config) !== undefined;

const targetToggle: ToggleControl = {
  kind: "toggle",
  id: "target",
  hint: true,
  read: (config) => hasTarget(config),
  write: (config, on, context) => {
    const next = cloneConfig(config);
    if (!on) {
      delete next.challenge;
      return next;
    }
    // Switched on, so there was no challenge: write a plain prompt in the visitor's language.
    next.challenge = { prompt: context.challengePrompt, target: defaultTarget(config) };
    return next;
  },
};

export const trajectorySpec: PlaygroundSpec = {
  engine: "trajectory-sandbox",
  defaults: defaults as unknown as Config,
  controls: [
    number("gravity", ["gravity"], GRAVITY_LIMITS, DEFAULT_GRAVITY, {
      unit: "m/s²",
      hint: true,
      quick: [
        { id: "moon", value: 1.62 },
        { id: "mars", value: 3.71 },
        { id: "earth", value: DEFAULT_GRAVITY },
        { id: "jupiter", value: 24.79 },
      ],
    }),
    number("speed", ["initial", "speed"], { ...SPEED_LIMITS, step: SPEED_STEP }, defaults.initial.speed, { unit: "m/s" }),
    number("angle", ["initial", "angleDeg"], { ...ANGLE_LIMITS, step: ANGLE_STEP }, defaults.initial.angleDeg, { unit: "°" }),
    pairEnd("speedMin", "speedRange", 0, { ...SPEED_LIMITS, step: SPEED_STEP }, DEFAULT_SPEED_RANGE, "m/s"),
    pairEnd("speedMax", "speedRange", 1, { ...SPEED_LIMITS, step: SPEED_STEP }, DEFAULT_SPEED_RANGE, "m/s"),
    pairEnd("angleMin", "angleRange", 0, { ...ANGLE_LIMITS, step: ANGLE_STEP }, DEFAULT_ANGLE_RANGE, "°"),
    pairEnd("angleMax", "angleRange", 1, { ...ANGLE_LIMITS, step: ANGLE_STEP }, DEFAULT_ANGLE_RANGE, "°"),
    targetToggle,
    number("targetRange", ["challenge", "target", "rangeM"], TARGET_RANGE_LIMITS, 50, { unit: "m", when: hasTarget }),
    number("targetTolerance", ["challenge", "target", "toleranceM"], TARGET_TOLERANCE_LIMITS, 2, {
      unit: "m",
      when: hasTarget,
      hint: true,
    }),
  ],
  rules: (config): Issue[] => {
    const issues: Issue[] = [];
    const speed = readNumber(config, ["initial", "speed"], NaN);
    const angle = readNumber(config, ["initial", "angleDeg"], NaN);
    const speedLo = readPairEnd(config, "speedRange", 0, DEFAULT_SPEED_RANGE);
    const speedHi = readPairEnd(config, "speedRange", 1, DEFAULT_SPEED_RANGE);
    const angleLo = readPairEnd(config, "angleRange", 0, DEFAULT_ANGLE_RANGE);
    const angleHi = readPairEnd(config, "angleRange", 1, DEFAULT_ANGLE_RANGE);
    if (speedLo >= speedHi) issues.push({ control: "speedMax", message: "rangeOrder" });
    if (angleLo >= angleHi) issues.push({ control: "angleMax", message: "rangeOrder" });
    if (speed < speedLo || speed > speedHi) {
      issues.push({ control: "speed", message: "outsideSliderRange", values: { min: speedLo, max: speedHi } });
    }
    if (angle < angleLo || angle > angleHi) {
      issues.push({ control: "angle", message: "outsideSliderRange", values: { min: angleLo, max: angleHi } });
    }
    // The engine's guard also proves a target can be reached with the sliders. When the
    // configuration is fine without its challenge but not with it, the target is the problem.
    if (issues.length === 0 && hasTarget(config)) {
      const { challenge: _challenge, ...withoutChallenge } = config;
      void _challenge;
      if (isTrajectorySandboxConfig(withoutChallenge) && !isTrajectorySandboxConfig(config)) {
        issues.push({ control: "targetRange", message: "unreachableTarget" });
      }
    }
    return issues;
  },
  guard: isTrajectorySandboxConfig,
};
