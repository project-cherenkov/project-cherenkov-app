import {
  ELAPSED_RANGE,
  EPOCH_OFFSET_RANGE,
  FALLBACK_CONFIG,
  isEarthPrecessionSandboxConfig,
  type YearRange,
} from "@/components/viz/earth-precession-sandbox/types";
import type { Config, NumberControl, PlaygroundSpec } from "../types";
import { readBoolean, readNumber, writeAt } from "./helpers";

// No mode control, on purpose: the page picks the presentation, not the reader.
// Each mode shows its own fields.
const isEditorial = (config: Config) => config.mode === "editorial";

const years = (id: string, key: string, range: YearRange, when: (config: Config) => boolean): NumberControl => ({
  kind: "number",
  id,
  unit: "yr",
  min: range.min,
  max: range.max,
  step: range.step,
  integer: true,
  when,
  read: (config) => readNumber(config, [key], 0),
  write: (config, value) => writeAt(config, [key], value),
});

export const earthPrecessionSpec: PlaygroundSpec = {
  engine: "earth-precession-sandbox",
  defaults: { ...FALLBACK_CONFIG },
  controls: [
    years("epochOffset", "epochOffsetYears", EPOCH_OFFSET_RANGE, isEditorial),
    {
      kind: "toggle",
      id: "showTropicalSigns",
      when: isEditorial,
      read: (config) => readBoolean(config, ["showTropicalSigns"], true),
      write: (config, value) => writeAt(config, ["showTropicalSigns"], value),
    },
    years("elapsed", "elapsedYears", ELAPSED_RANGE, (config) => !isEditorial(config)),
  ],
  guard: isEarthPrecessionSandboxConfig,
};
