import {
  DEFAULT_DEFAULT_STAGE,
  defaultStageOf,
  FRAME_IDS,
  isCelestialSphereExplorerConfig,
  LATITUDE_RANGE,
  LST_MINUTES_RANGE,
  OBLIQUITY_RANGE,
  obliquityOf,
  PITCH_RANGE,
  resolveStage,
  STAGE_IDS,
  stagesOf,
  STAR_IDS,
  SUN_LAMBDA_RANGE,
  YAW_RANGE,
  type CelestialSphereExplorerConfig,
  type ResolvedStage,
  type StageId,
  type StagePreset,
} from "@/components/viz/celestial-sphere-explorer/types";
import type { Config, NumberControl, PlaygroundSpec, SelectControl } from "../types";
import { cloneConfig, isPlainObject } from "../validate";
import { getAt, writeAt } from "./helpers";

// The panel edits one stage at a time: `defaultStage`, so the engine opens on
// what is being changed. A field is shown only where it affects that stage.

const asConfig = (config: Config) => config as CelestialSphereExplorerConfig;
const stageOf = (config: Config): StageId => defaultStageOf(asConfig(config));
const resolved = (config: Config): ResolvedStage => resolveStage(asConfig(config), stageOf(config));

// Latitude and sidereal time matter where there is an observer, or where the
// drawing is turned to the observer's horizon (the "ground" world).
const hasObserver = (config: Config) =>
  ["overview", "horizontal", "compare"].includes(stageOf(config)) || resolved(config).world === "ground";

/** `config` with `changes` in the edited stage's preset, keeping every stage it offers. */
function writeStage(config: Config, changes: StagePreset): Config {
  const next = cloneConfig(config);
  const stage = stageOf(config);
  // With no `stages`, all five exist. Writing only one would remove the rest.
  const stages = isPlainObject(next.stages) ? next.stages : Object.fromEntries(STAGE_IDS.map((id) => [id, {}]));
  stages[stage] = { ...(isPlainObject(stages[stage]) ? stages[stage] : {}), ...changes };
  next.stages = stages;
  return next;
}

// A wrong-typed value in pasted text must reach the check, not be replaced by the default.
const raw = (config: Config, key: string, fallback: unknown): unknown =>
  getAt(config, ["stages", stageOf(config), key]) ?? fallback;
const asNumber = (value: unknown) => (typeof value === "number" ? value : Number.NaN);

const stageNumber = (
  id: string,
  key: "latitudeDeg" | "sunLambdaDeg",
  range: { min: number; max: number },
  step: number,
  when: (config: Config) => boolean,
): NumberControl => ({
  kind: "number",
  id,
  unit: "°",
  min: range.min,
  max: range.max,
  step,
  when,
  read: (config) => asNumber(raw(config, key, resolved(config)[key])),
  write: (config, value) => writeStage(config, { [key]: value }),
});

const camera = (id: "yaw" | "pitch", key: "yawDeg" | "pitchDeg", range: { min: number; max: number }): NumberControl => ({
  kind: "number",
  id,
  unit: "°",
  min: range.min,
  max: range.max,
  step: 0.1,
  read: (config) => asNumber(getAt(config, ["stages", stageOf(config), "camera", key]) ?? resolved(config).camera[key]),
  write: (config, value) => writeStage(config, { camera: { ...resolved(config).camera, [key]: value } }),
});

// Sidereal time is stored in minutes and typed as hours and minutes.
const minutesOfDay = (config: Config) => asNumber(raw(config, "lstMinutes", resolved(config).lstMinutes));
const timeParts = (config: Config) => {
  const total = minutesOfDay(config);
  const safe = Number.isFinite(total) ? total : 0;
  return { hours: Math.floor(safe / 60), minutes: safe % 60 };
};
const time = (id: "lstHours" | "lstMinutes", max: number): NumberControl => ({
  kind: "number",
  id,
  min: LST_MINUTES_RANGE.min,
  max,
  step: 1,
  integer: true,
  when: hasObserver,
  read: (config) =>
    Number.isFinite(minutesOfDay(config)) ? timeParts(config)[id === "lstHours" ? "hours" : "minutes"] : Number.NaN,
  write: (config, value) => {
    // An impossible part must not carry over into the other one.
    if (!Number.isInteger(value) || value < 0 || value > max) return writeStage(config, { lstMinutes: Number.NaN });
    const { hours, minutes } = timeParts(config);
    return writeStage(config, { lstMinutes: id === "lstHours" ? value * 60 + minutes : hours * 60 + value });
  },
});

const stageSelect: SelectControl = {
  kind: "select",
  id: "stage",
  hint: true,
  options: STAGE_IDS,
  optionsFor: (config) => stagesOf(asConfig(config)),
  read: (config) => String(config.defaultStage ?? (config.stages ? stageOf(config) : DEFAULT_DEFAULT_STAGE)),
  write: (config, value) => writeAt(config, ["defaultStage"], value),
};

export const celestialSphereSpec: PlaygroundSpec = {
  engine: "celestial-sphere-explorer",
  // An empty configuration is the engine's own starting point: all five stages.
  defaults: {},
  scopeOf: stageOf,
  controls: [
    stageSelect,
    {
      kind: "select",
      id: "star",
      hint: true,
      options: STAR_IDS,
      read: (config) => String(raw(config, "star", resolved(config).star)),
      write: (config, value) => writeStage(config, { star: value as ResolvedStage["star"] }),
    },
    {
      kind: "select",
      id: "frame",
      options: [...FRAME_IDS, "all"],
      optionsFor: (config) => (stageOf(config) === "compare" ? [...FRAME_IDS, "all"] : FRAME_IDS),
      when: (config) => stageOf(config) === "overview" || stageOf(config) === "compare",
      read: (config) => String(raw(config, "frame", resolved(config).frame)),
      write: (config, value) => writeStage(config, { frame: value as ResolvedStage["frame"] }),
    },
    stageNumber("latitude", "latitudeDeg", LATITUDE_RANGE, 1, hasObserver),
    time("lstHours", Math.floor(LST_MINUTES_RANGE.max / 60)),
    time("lstMinutes", 59),
    stageNumber("sunLongitude", "sunLambdaDeg", SUN_LAMBDA_RANGE, 1, (config) => stageOf(config) === "ecliptic"),
    {
      // One value for the whole setup. The equatorial stage draws nothing that depends on it.
      kind: "number",
      id: "obliquity",
      unit: "°",
      ...OBLIQUITY_RANGE,
      step: 0.01,
      hint: true,
      when: (config) => stageOf(config) !== "equatorial",
      read: (config) => asNumber(config.obliquityDeg ?? obliquityOf({})),
      write: (config, value) => writeAt(config, ["obliquityDeg"], value),
    },
    camera("yaw", "yawDeg", YAW_RANGE),
    camera("pitch", "pitchDeg", PITCH_RANGE),
  ],
  guard: isCelestialSphereExplorerConfig,
};
