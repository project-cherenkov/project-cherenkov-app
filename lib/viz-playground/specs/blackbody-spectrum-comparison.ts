import {
  DEFAULT_TEMPERATURE_K,
  DEFAULT_TEMPERATURE_RANGE_K,
  DEFAULT_TEMPERATURE_STEP_K,
  isBlackbodySpectrumComparisonConfig,
} from "@/components/viz/blackbody-spectrum-comparison/types";
import type { Config, Issue, NumberControl, PlaygroundSpec } from "../types";
import { readNumber, readPairEnd, writeAt, writePairEnd } from "./helpers";

// The Planck and Rayleigh–Jeans curves are exact at any temperature above zero,
// so these only keep the slider and the 100 nm – 100 000 nm window useful.
export const TEMPERATURE_LIMITS = { min: 500, max: 50000, step: 1 } as const;
export const TEMPERATURE_STEP_LIMITS = { min: 1, max: 5000, step: 1 } as const;

export const defaults = {
  temperatureK: DEFAULT_TEMPERATURE_K,
  temperatureRangeK: [...DEFAULT_TEMPERATURE_RANGE_K],
  temperatureStepK: DEFAULT_TEMPERATURE_STEP_K,
};

const pairEnd = (id: string, end: 0 | 1): NumberControl => ({
  kind: "number",
  id,
  unit: "K",
  ...TEMPERATURE_LIMITS,
  read: (config) => readPairEnd(config, "temperatureRangeK", end, DEFAULT_TEMPERATURE_RANGE_K),
  write: (config, value) => writePairEnd(config, "temperatureRangeK", end, value, DEFAULT_TEMPERATURE_RANGE_K),
});

export const blackbodySpec: PlaygroundSpec = {
  engine: "blackbody-spectrum-comparison",
  defaults: defaults as unknown as Config,
  controls: [
    {
      kind: "number",
      id: "temperature",
      unit: "K",
      ...TEMPERATURE_LIMITS,
      read: (config) => readNumber(config, ["temperatureK"], DEFAULT_TEMPERATURE_K),
      write: (config, value) => writeAt(config, ["temperatureK"], value),
      quick: [
        { id: "sun", value: 5772 },
        { id: "sirius", value: 9940 },
        { id: "betelgeuse", value: 3500 },
      ],
    },
    pairEnd("temperatureMin", 0),
    pairEnd("temperatureMax", 1),
    {
      kind: "number",
      id: "temperatureStep",
      unit: "K",
      ...TEMPERATURE_STEP_LIMITS,
      read: (config) => readNumber(config, ["temperatureStepK"], DEFAULT_TEMPERATURE_STEP_K),
      write: (config, value) => writeAt(config, ["temperatureStepK"], value),
    },
  ],
  rules: (config): Issue[] => {
    const issues: Issue[] = [];
    const t = readNumber(config, ["temperatureK"], DEFAULT_TEMPERATURE_K);
    const lo = readPairEnd(config, "temperatureRangeK", 0, DEFAULT_TEMPERATURE_RANGE_K);
    const hi = readPairEnd(config, "temperatureRangeK", 1, DEFAULT_TEMPERATURE_RANGE_K);
    const step = readNumber(config, ["temperatureStepK"], DEFAULT_TEMPERATURE_STEP_K);
    if (lo >= hi) issues.push({ control: "temperatureMax", message: "rangeOrder" });
    if (t < lo || t > hi) {
      issues.push({ control: "temperature", message: "outsideSliderRange", values: { min: lo, max: hi } });
    }
    if (step > hi - lo) issues.push({ control: "temperatureStep", message: "stepTooWide", values: { span: hi - lo } });
    return issues;
  },
  guard: isBlackbodySpectrumComparisonConfig,
};
