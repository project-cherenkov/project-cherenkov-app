import { describe, expect, it } from "vitest";

import {
  defaultStageOf,
  hasStage,
  isCelestialSphereExplorerConfig,
  resolveStage,
  stageSwitcherOf,
  stagesOf,
} from "./types";

// The suggested config of the brief (section 3.2).
const full = {
  obliquityDeg: 23.44,
  stageSwitcher: true,
  defaultStage: "overview",
  stages: {
    overview: { world: "ground", star: "sirius", latitudeDeg: -7, lstMinutes: 180, frame: "equatorial", camera: { yawDeg: -35, pitchDeg: 25 } },
    equatorial: { world: "sky", star: "sirius", frame: "equatorial", camera: { yawDeg: -30, pitchDeg: 20 } },
    horizontal: { world: "ground", star: "sirius", latitudeDeg: -7, lstMinutes: 180, frame: "horizontal", camera: { yawDeg: -35, pitchDeg: 25 } },
    ecliptic: { world: "sky", star: "sirius", frame: "ecliptic", sunLambdaDeg: 45, camera: { yawDeg: -30, pitchDeg: 20 } },
    compare: { world: "ground", star: "sirius", latitudeDeg: -7, lstMinutes: 180, frame: "all", camera: { yawDeg: -35, pitchDeg: 25 } },
  },
};

const withStage = (stage: string, preset: unknown) => ({ stages: { [stage]: preset } });

describe("isCelestialSphereExplorerConfig", () => {
  it("accepts the brief's suggested config and an empty one", () => {
    expect(isCelestialSphereExplorerConfig(full)).toBe(true);
    expect(isCelestialSphereExplorerConfig({})).toBe(true);
  });

  it("accepts a stage written with no body (all defaults)", () => {
    expect(isCelestialSphereExplorerConfig({ stages: { overview: null, horizontal: {} } })).toBe(true);
  });

  it("rejects what is not an object, and unknown top-level keys", () => {
    for (const bad of [null, undefined, 3, "x", [], { extra: 1 }]) expect(isCelestialSphereExplorerConfig(bad)).toBe(false);
  });

  it("rejects an unknown stage id", () => {
    expect(isCelestialSphereExplorerConfig(withStage("nightly", {}))).toBe(false);
    expect(isCelestialSphereExplorerConfig({ defaultStage: "nightly" })).toBe(false);
  });

  it("rejects an unknown star id and an unknown world", () => {
    expect(isCelestialSphereExplorerConfig(withStage("overview", { star: "antares" }))).toBe(false);
    expect(isCelestialSphereExplorerConfig(withStage("overview", { world: "space" }))).toBe(false);
  });

  it.each([
    ["latitudeDeg", -90.1],
    ["latitudeDeg", 90.1],
    ["lstMinutes", -1],
    ["lstMinutes", 1440],
    ["lstMinutes", 12.5],
    ["sunLambdaDeg", 361],
    ["sunLambdaDeg", -1],
  ])("rejects %s = %s", (key, value) => {
    expect(isCelestialSphereExplorerConfig(withStage("horizontal", { [key]: value }))).toBe(false);
  });

  it.each([
    ["latitudeDeg", -90],
    ["latitudeDeg", 90],
    ["lstMinutes", 0],
    ["lstMinutes", 1439],
    ["sunLambdaDeg", 0],
    ["sunLambdaDeg", 360],
  ])("accepts the boundary %s = %s", (key, value) => {
    expect(isCelestialSphereExplorerConfig(withStage("horizontal", { [key]: value }))).toBe(true);
  });

  it("rejects non-finite numbers", () => {
    expect(isCelestialSphereExplorerConfig({ obliquityDeg: Number.NaN })).toBe(false);
    expect(isCelestialSphereExplorerConfig(withStage("horizontal", { latitudeDeg: Infinity }))).toBe(false);
  });

  it("rejects an obliquity outside 0 to 40", () => {
    expect(isCelestialSphereExplorerConfig({ obliquityDeg: -0.1 })).toBe(false);
    expect(isCelestialSphereExplorerConfig({ obliquityDeg: 40.1 })).toBe(false);
    expect(isCelestialSphereExplorerConfig({ obliquityDeg: 0 })).toBe(true);
    expect(isCelestialSphereExplorerConfig({ obliquityDeg: 40 })).toBe(true);
  });

  it("rejects camera values out of range and malformed cameras", () => {
    const cam = (yawDeg: number, pitchDeg: number) => withStage("overview", { camera: { yawDeg, pitchDeg } });
    expect(isCelestialSphereExplorerConfig(cam(-181, 0))).toBe(false);
    expect(isCelestialSphereExplorerConfig(cam(181, 0))).toBe(false);
    expect(isCelestialSphereExplorerConfig(cam(0, -85.5))).toBe(false);
    expect(isCelestialSphereExplorerConfig(cam(0, 86))).toBe(false);
    expect(isCelestialSphereExplorerConfig(cam(-180, 85))).toBe(true);
    expect(isCelestialSphereExplorerConfig(withStage("overview", { camera: { yawDeg: 0 } }))).toBe(false);
    expect(isCelestialSphereExplorerConfig(withStage("overview", { camera: 5 }))).toBe(false);
  });

  it("accepts frame 'all' in the compare stage only", () => {
    expect(isCelestialSphereExplorerConfig(withStage("compare", { frame: "all" }))).toBe(true);
    expect(isCelestialSphereExplorerConfig(withStage("overview", { frame: "all" }))).toBe(false);
    expect(isCelestialSphereExplorerConfig(withStage("compare", { frame: "none" }))).toBe(false);
  });

  it("rejects unknown preset keys, a wrong stageSwitcher type, and an unlisted default stage", () => {
    expect(isCelestialSphereExplorerConfig(withStage("overview", { zoom: 2 }))).toBe(false);
    expect(isCelestialSphereExplorerConfig({ stageSwitcher: "yes" })).toBe(false);
    expect(isCelestialSphereExplorerConfig({ defaultStage: "compare", stages: { overview: {} } })).toBe(false);
    expect(isCelestialSphereExplorerConfig({ stages: {} })).toBe(false);
  });
});

describe("stage helpers", () => {
  it("offers all five stages when none are listed, and only the listed ones otherwise", () => {
    expect(stagesOf({})).toEqual(["overview", "equatorial", "horizontal", "ecliptic", "compare"]);
    expect(stagesOf({ stages: { compare: {}, overview: null as never } })).toEqual(["overview", "compare"]);
  });

  it("knows which stages exist", () => {
    const config = { stages: { overview: {}, horizontal: {} } };
    expect(hasStage(config, "horizontal")).toBe(true);
    expect(hasStage(config, "ecliptic")).toBe(false);
    expect(hasStage(config, "nightly")).toBe(false);
  });

  it("falls back to the first offered stage when the default is not listed", () => {
    expect(defaultStageOf({})).toBe("overview");
    expect(defaultStageOf({ defaultStage: "compare" })).toBe("compare");
    expect(defaultStageOf({ stages: { horizontal: {} } })).toBe("horizontal");
  });

  it("is a stage switcher unless the config turns it off", () => {
    expect(stageSwitcherOf({})).toBe(true);
    expect(stageSwitcherOf({ stageSwitcher: false })).toBe(false);
  });

  it("fills the brief's section 7 presets and per-stage defaults", () => {
    const horizontal = resolveStage(full as never, "horizontal");
    expect(horizontal).toMatchObject({ world: "ground", star: "sirius", latitudeDeg: -7, lstMinutes: 180, frame: "horizontal", camera: { yawDeg: -35, pitchDeg: 25 } });
    const ecliptic = resolveStage(full as never, "ecliptic");
    expect(ecliptic).toMatchObject({ world: "sky", frame: "ecliptic", sunLambdaDeg: 45 });
    const bare = resolveStage({}, "equatorial");
    expect(bare).toMatchObject({ world: "sky", frame: "equatorial", star: "sirius", camera: { yawDeg: 50, pitchDeg: 20 } });
    expect(resolveStage({}, "compare").frame).toBe("all");
  });
});
