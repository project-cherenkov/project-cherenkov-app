import {
  allowModeSwitchOf,
  DEFAULT_EARTH_ORBIT_PERIOD_DAYS,
  DEFAULT_MODE,
  DEFAULT_PERIOD_A_DAYS,
  DEFAULT_PERIOD_B_DAYS,
  DEFAULT_SIDEREAL_ROTATION_DAYS,
  EARTH_ORBIT_PERIOD_RANGE,
  isRelativePeriodSandboxConfig,
  modeOf,
  PERIOD_A_RANGE,
  PERIOD_B_RANGE,
  RELATIVE_PERIOD_MODES,
  SIDEREAL_ROTATION_RANGE,
  type PeriodRange,
  type RelativePeriodSandboxConfig,
} from "@/components/viz/relative-period-sandbox/types";
import type { Config, NumberControl, PlaygroundSpec } from "../types";
import { readBoolean, readNumber, readString, writeAt } from "./helpers";

// The period bounds ARE the engine's slider bounds (PeriodRange constants in
// the engine's types.ts), not copies of them. They are what keeps the maths
// valid: the largest sidereal rotation (2 d) is below the smallest orbital
// period (10 d), so the mean-solar-day denominator never reaches zero.

export const defaults: RelativePeriodSandboxConfig = {
  mode: DEFAULT_MODE,
  allowModeSwitch: true,
  siderealRotationDays: DEFAULT_SIDEREAL_ROTATION_DAYS,
  earthOrbitPeriodDays: DEFAULT_EARTH_ORBIT_PERIOD_DAYS,
  periodADays: DEFAULT_PERIOD_A_DAYS,
  periodBDays: DEFAULT_PERIOD_B_DAYS,
};

const asConfig = (config: Config) => config as RelativePeriodSandboxConfig;

// A mode's fields are shown when the reader can reach that mode.
const showsEarthDay = (config: Config) => allowModeSwitchOf(asConfig(config)) || modeOf(asConfig(config)) === "earth-day";
const showsOrbits = (config: Config) => allowModeSwitchOf(asConfig(config)) || modeOf(asConfig(config)) === "planetary-orbits";

const period = (
  id: string,
  key: keyof RelativePeriodSandboxConfig,
  range: PeriodRange,
  fallback: number,
  when: (config: Config) => boolean,
  quick?: NumberControl["quick"],
): NumberControl => ({
  kind: "number",
  id,
  unit: "d",
  min: range.min,
  max: range.max,
  step: range.step,
  when,
  quick,
  read: (config) => readNumber(config, [key], fallback),
  write: (config, value) => writeAt(config, [key], value),
});

export const relativePeriodSpec: PlaygroundSpec = {
  engine: "relative-period-sandbox",
  defaults: defaults as unknown as Config,
  controls: [
    {
      kind: "select",
      id: "mode",
      options: RELATIVE_PERIOD_MODES,
      read: (config) => readString(config, ["mode"], DEFAULT_MODE),
      write: (config, value) => writeAt(config, ["mode"], value),
    },
    {
      kind: "toggle",
      id: "allowModeSwitch",
      hint: true,
      read: (config) => readBoolean(config, ["allowModeSwitch"], true),
      write: (config, value) => writeAt(config, ["allowModeSwitch"], value),
    },
    period("siderealRotation", "siderealRotationDays", SIDEREAL_ROTATION_RANGE, DEFAULT_SIDEREAL_ROTATION_DAYS, showsEarthDay),
    period("earthOrbitPeriod", "earthOrbitPeriodDays", EARTH_ORBIT_PERIOD_RANGE, DEFAULT_EARTH_ORBIT_PERIOD_DAYS, showsEarthDay),
    period("periodA", "periodADays", PERIOD_A_RANGE, DEFAULT_PERIOD_A_DAYS, showsOrbits),
    period("periodB", "periodBDays", PERIOD_B_RANGE, DEFAULT_PERIOD_B_DAYS, showsOrbits, [
      { id: "venus", value: 224.7 },
      { id: "mars", value: 687 },
      { id: "jupiter", value: DEFAULT_PERIOD_B_DAYS },
    ]),
  ],
  guard: isRelativePeriodSandboxConfig,
};
