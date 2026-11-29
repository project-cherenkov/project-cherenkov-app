// Config for the `celestial-sphere-explorer` engine: one star on one sphere,
// read in three coordinate systems (equatorial, horizontal, ecliptic).
//
// One config holds up to five STAGE presets. A material can place the same
// engine several times, each placement choosing a stage with
// `<Interactive stage="horizontal" />`, or place a bare `<Interactive />` to
// get all stages behind tabs (stage-switcher mode). Everything the reader can
// move is bounded by the ranges below; the type guard at the bottom is the
// only validation, because `vizConfig.value` is an open record in
// velite.config.ts and a bad config would otherwise fail on the reader's
// screen.

export const STAGE_IDS = ["overview", "equatorial", "horizontal", "ecliptic", "compare"] as const;
export type StageId = (typeof STAGE_IDS)[number];

export const STAR_IDS = ["sirius", "betelgeuse", "vega", "polaris"] as const;
export type StarId = (typeof STAR_IDS)[number];

export const WORLDS = ["ground", "sky"] as const;
export type WorldId = (typeof WORLDS)[number];

export const FRAME_IDS = ["equatorial", "horizontal", "ecliptic"] as const;
export type FrameId = (typeof FRAME_IDS)[number];
// `all` draws the three frames together. Only the compare stage accepts it.
export type FrameChoice = FrameId | "all";

export interface CameraPreset {
  yawDeg: number;
  pitchDeg: number;
}

export interface StagePreset {
  world?: WorldId;
  star?: StarId;
  latitudeDeg?: number;
  lstMinutes?: number;
  frame?: FrameChoice;
  sunLambdaDeg?: number;
  camera?: CameraPreset;
}

export interface CelestialSphereExplorerConfig {
  obliquityDeg?: number;
  // Bare <Interactive />: show every stage behind tabs. Default true.
  stageSwitcher?: boolean;
  defaultStage?: StageId;
  // Omitted: all five stages exist with the defaults below. Present: only the
  // listed stages exist, and a placement naming another stage is an error.
  stages?: Partial<Record<StageId, StagePreset>>;
}

// ---- Ranges ---------------------------------------------------------------

export const LATITUDE_RANGE = { min: -90, max: 90 } as const;
export const LST_MINUTES_RANGE = { min: 0, max: 1439 } as const;
export const OBLIQUITY_RANGE = { min: 0, max: 40 } as const;
export const SUN_LAMBDA_RANGE = { min: 0, max: 360 } as const;
export const YAW_RANGE = { min: -180, max: 180 } as const;
export const PITCH_RANGE = { min: -85, max: 85 } as const;

// ---- Defaults -------------------------------------------------------------

export const DEFAULT_OBLIQUITY_DEG = 23.44;
export const DEFAULT_STAR: StarId = "sirius";
export const DEFAULT_LATITUDE_DEG = -7;
export const DEFAULT_LST_MINUTES = 180;
export const DEFAULT_SUN_LAMBDA_DEG = 45;
export const DEFAULT_DEFAULT_STAGE: StageId = "overview";

// The brief's yaw values (-35 and -30) put Sirius on the far side of the
// sphere in every stage's opening view, where it shows only as a ring behind
// the grid (ground world: depth +0.01; sky world: +0.69). These yaws put the
// star, the vernal equinox and the Sun on the near side at the preset
// latitude and sidereal time (depths -0.67 and -0.46 for Sirius).
const GROUND_CAMERA: CameraPreset = { yawDeg: 20, pitchDeg: 25 };
const SKY_CAMERA: CameraPreset = { yawDeg: 50, pitchDeg: 20 };

// The preset a stage has when the config does not list it (or lists it empty).
// Equatorial and ecliptic stages have no observer, so they use the sky world.
export const STAGE_DEFAULTS: Record<StageId, Required<Pick<StagePreset, "world" | "frame" | "camera">>> = {
  overview: { world: "ground", frame: "equatorial", camera: GROUND_CAMERA },
  equatorial: { world: "sky", frame: "equatorial", camera: SKY_CAMERA },
  horizontal: { world: "ground", frame: "horizontal", camera: GROUND_CAMERA },
  ecliptic: { world: "sky", frame: "ecliptic", camera: SKY_CAMERA },
  compare: { world: "ground", frame: "all", camera: GROUND_CAMERA },
};

export interface ResolvedStage {
  world: WorldId;
  star: StarId;
  latitudeDeg: number;
  lstMinutes: number;
  frame: FrameChoice;
  sunLambdaDeg: number;
  camera: CameraPreset;
}

export function isStageId(value: unknown): value is StageId {
  return typeof value === "string" && (STAGE_IDS as readonly string[]).includes(value);
}

export function isStarId(value: unknown): value is StarId {
  return typeof value === "string" && (STAR_IDS as readonly string[]).includes(value);
}

// The stages a config offers, in canonical order.
export function stagesOf(config: CelestialSphereExplorerConfig): StageId[] {
  if (!config.stages) return [...STAGE_IDS];
  return STAGE_IDS.filter((id) => config.stages![id] !== undefined);
}

export function hasStage(config: CelestialSphereExplorerConfig, stage: string): stage is StageId {
  return isStageId(stage) && stagesOf(config).includes(stage);
}

export function defaultStageOf(config: CelestialSphereExplorerConfig): StageId {
  const wanted = config.defaultStage ?? DEFAULT_DEFAULT_STAGE;
  const offered = stagesOf(config);
  return offered.includes(wanted) ? wanted : (offered[0] ?? DEFAULT_DEFAULT_STAGE);
}

export function stageSwitcherOf(config: CelestialSphereExplorerConfig): boolean {
  return config.stageSwitcher ?? true;
}

export function obliquityOf(config: CelestialSphereExplorerConfig): number {
  return config.obliquityDeg ?? DEFAULT_OBLIQUITY_DEG;
}

export function resolveStage(config: CelestialSphereExplorerConfig, stage: StageId): ResolvedStage {
  const preset = config.stages?.[stage] ?? {};
  const defaults = STAGE_DEFAULTS[stage];
  return {
    world: preset.world ?? defaults.world,
    star: preset.star ?? DEFAULT_STAR,
    latitudeDeg: preset.latitudeDeg ?? DEFAULT_LATITUDE_DEG,
    lstMinutes: preset.lstMinutes ?? DEFAULT_LST_MINUTES,
    frame: preset.frame ?? defaults.frame,
    sunLambdaDeg: preset.sunLambdaDeg ?? DEFAULT_SUN_LAMBDA_DEG,
    camera: preset.camera ?? defaults.camera,
  };
}

// ---- Type guard -----------------------------------------------------------

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function inRange(value: unknown, range: { min: number; max: number }): value is number {
  return isFiniteNumber(value) && value >= range.min && value <= range.max;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

const PRESET_KEYS = ["world", "star", "latitudeDeg", "lstMinutes", "frame", "sunLambdaDeg", "camera"];

function isStagePreset(stage: StageId, value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (Object.keys(value).some((key) => !PRESET_KEYS.includes(key))) return false;
  if (value.world !== undefined && !(WORLDS as readonly string[]).includes(value.world as string)) return false;
  if (value.star !== undefined && !isStarId(value.star)) return false;
  if (value.latitudeDeg !== undefined && !inRange(value.latitudeDeg, LATITUDE_RANGE)) return false;
  if (value.lstMinutes !== undefined) {
    if (!inRange(value.lstMinutes, LST_MINUTES_RANGE) || !Number.isInteger(value.lstMinutes)) return false;
  }
  if (value.frame !== undefined) {
    const ok = (FRAME_IDS as readonly string[]).includes(value.frame as string) || (value.frame === "all" && stage === "compare");
    if (!ok) return false;
  }
  if (value.sunLambdaDeg !== undefined && !inRange(value.sunLambdaDeg, SUN_LAMBDA_RANGE)) return false;
  if (value.camera !== undefined) {
    if (!isRecord(value.camera)) return false;
    if (!inRange(value.camera.yawDeg, YAW_RANGE) || !inRange(value.camera.pitchDeg, PITCH_RANGE)) return false;
  }
  return true;
}

export function isCelestialSphereExplorerConfig(config: unknown): config is CelestialSphereExplorerConfig {
  if (!isRecord(config)) return false;
  const allowed = ["obliquityDeg", "stageSwitcher", "defaultStage", "stages"];
  if (Object.keys(config).some((key) => !allowed.includes(key))) return false;

  if (config.obliquityDeg !== undefined && !inRange(config.obliquityDeg, OBLIQUITY_RANGE)) return false;
  if (config.stageSwitcher !== undefined && typeof config.stageSwitcher !== "boolean") return false;
  if (config.defaultStage !== undefined && !isStageId(config.defaultStage)) return false;

  if (config.stages !== undefined) {
    if (!isRecord(config.stages)) return false;
    for (const [id, preset] of Object.entries(config.stages)) {
      if (!isStageId(id)) return false; // unknown stage id
      if (preset === null || preset === undefined) continue; // an empty YAML entry means "all defaults"
      if (!isStagePreset(id, preset)) return false;
    }
    // A stage written with no body (`horizontal:`) parses as null; it still counts as listed.
    if (Object.keys(config.stages).length === 0) return false;
    if (config.defaultStage !== undefined && !(config.defaultStage in config.stages)) return false;
  }
  return true;
}
