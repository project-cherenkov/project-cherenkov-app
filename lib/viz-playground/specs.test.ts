import { describe, expect, it, vi } from "vitest";

// lib/viz-bank imports lib/content, which needs Velite's build output.
vi.mock("#content", () => ({
  editorials: [],
  materials: [],
  editorialTranslations: [],
  materialTranslations: [],
  visualizations: [],
}));

import en from "@/messages/en/visualizations.json";
import id from "@/messages/id/visualizations.json";
import { BANK_ENGINES } from "@/lib/viz-bank";
import { PLAYGROUND_SPECS, getPlaygroundSpec } from "./specs";
import type { Config, Control, PlaygroundSpec } from "./types";
import { cloneConfig, validateEdit, validateFull, visibleControls } from "./validate";

const specs = Object.values(PLAYGROUND_SPECS) as PlaygroundSpec[];
const CONTEXT = { challengePrompt: "Land in the target zone.", stepNote: () => "" };

// The problems that mean "this field's value is not allowed by the panel or the engine".
const HARD = ["notNumber", "outOfRange", "notOption", "invalid", "notObject"];

describe("playground specs", () => {
  it("has a spec for every engine whose editor exists, and says which still lack one", () => {
    expect(specs.map((s) => s.engine).sort()).toEqual(
      ["blackbody-spectrum-comparison", "celestial-sphere-explorer", "earth-precession-sandbox", "graph-array-stepper", "orbital-sandbox", "relative-period-sandbox", "trajectory-sandbox"],
    );
    for (const engine of BANK_ENGINES) expect(getPlaygroundSpec(engine)?.engine ?? engine).toBe(engine);
    expect(getPlaygroundSpec("composed-scene")).toBeUndefined();
  });

  for (const spec of specs) {
    describe(spec.engine, () => {
      it("has a default that passes the engine's own guard and the panel's checks", () => {
        expect(spec.guard(spec.defaults)).toBe(true);
        expect(validateFull(spec, spec.defaults)).toEqual([]);
      });

      it("has unique control ids, each with a label in English and Indonesian", () => {
        const ids = spec.controls.map((c) => c.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const [lang, messages] of [["en", en], ["id", id]] as const) {
          const m = (messages.visualizations.playground.engines as Record<string, { controls: Record<string, string>; hints: Record<string, string> }>)[spec.engine]!;
          for (const control of spec.controls) {
            expect(m.controls[control.id], `${lang} label for ${spec.engine}.${control.id}`).toBeTruthy();
            if (control.hint) expect(m.hints[control.id], `${lang} hint for ${spec.engine}.${control.id}`).toBeTruthy();
          }
        }
      });

      it("accepts every control's lowest and highest value, and every option and toggle position", () => {
        for (const control of spec.controls) {
          const base = cloneConfig(spec.defaults);
          // Show the control: a target toggle must be on for its fields to exist.
          const config = prepare(spec, base, control);
          for (const next of valuesToTry(control)) {
            const edited = write(control, config, next);
            const issues = validateEdit(spec, edited, control.id).filter((i) => HARD.includes(i.message));
            expect(issues, `${spec.engine}.${control.id} = ${String(next)}`).toEqual([]);
            // The guard (what the engine itself checks) must agree whenever the panel does.
            if (!validateEdit(spec, edited, control.id).some((i) => !HARD.includes(i.message))) {
              expect(spec.guard(edited), `${spec.engine}.${control.id} = ${String(next)}`).toBe(true);
            }
          }
        }
      });

      it("rejects a number just outside each control's bounds, and non-numbers", () => {
        for (const control of spec.controls) {
          if (control.kind !== "number") continue;
          const config = prepare(spec, cloneConfig(spec.defaults), control);
          for (const bad of [control.min - control.step, control.max + control.step, Number.NaN, Infinity]) {
            const issues = validateEdit(spec, control.write(config, bad), control.id);
            expect(issues.some((i) => i.control === control.id && (i.message === "outOfRange" || i.message === "notNumber")), `${spec.engine}.${control.id} = ${bad}`).toBe(true);
          }
        }
      });

      it("never lets a configuration the engine's guard rejects through", () => {
        for (const control of spec.controls) {
          if (control.kind !== "number") continue;
          const config = prepare(spec, cloneConfig(spec.defaults), control);
          const edited = control.write(config, control.max + 1000);
          expect(validateEdit(spec, edited, control.id).length).toBeGreaterThan(0);
        }
      });
    });
  }
});

function prepare(spec: PlaygroundSpec, config: Config, control: Control): Config {
  // The celestial panel edits one stage at a time: pick a stage that shows this control.
  if (spec.engine === "celestial-sphere-explorer") {
    const stage = { frame: "compare", sunLongitude: "ecliptic" }[control.id];
    return stage ? { ...config, defaultStage: stage } : config;
  }
  // Each precession presentation has its own fields: pick the one that shows this control.
  if (spec.engine === "earth-precession-sandbox" && control.id !== "elapsed") {
    return { mode: "editorial", epochOffsetYears: 0, showTropicalSigns: true };
  }
  if (control.when && !control.when(config)) {
    const toggle = spec.controls.find((c) => c.kind === "toggle" && c.id === "target");
    if (toggle && toggle.kind === "toggle") return toggle.write(config, true, CONTEXT);
  }
  return config;
}

function valuesToTry(control: Control): (number | boolean | string)[] {
  if (control.kind === "number") return [control.min, control.max];
  if (control.kind === "toggle") return [true, false];
  if (control.kind === "list") return ["0, 1", "0, 0, 0, 1, 1, 1"].filter((text) => control.checkInput({ array: [0, 1], steps: [] }, text) === null);
  return [...control.options];
}

function write(control: Control, config: Config, value: number | boolean | string): Config {
  if (control.kind === "number") return control.write(config, value as number);
  if (control.kind === "toggle") return control.write(config, value as boolean, CONTEXT);
  return control.write(config, value as string);
}

describe("controls hide and show with the configuration", () => {
  it("shows a trajectory target's fields only once a target exists", () => {
    const spec = getPlaygroundSpec("trajectory-sandbox")!;
    const ids = (config: Config) => visibleControls(spec, config).map((c) => c.id);
    expect(ids(spec.defaults)).not.toContain("targetRange");
    const toggle = spec.controls.find((c) => c.id === "target")!;
    if (toggle.kind !== "toggle") throw new Error("not a toggle");
    const withTarget = toggle.write(spec.defaults, true, CONTEXT);
    expect(ids(withTarget)).toEqual(expect.arrayContaining(["targetRange", "targetTolerance"]));
    expect(spec.guard(withTarget)).toBe(true);
  });

  it("shows only the reachable mode's periods when the mode is locked", () => {
    const spec = getPlaygroundSpec("relative-period-sandbox")!;
    const ids = (config: Config) => visibleControls(spec, config).map((c) => c.id);
    expect(ids({ ...spec.defaults, allowModeSwitch: false, mode: "earth-day" })).not.toContain("periodA");
    expect(ids({ ...spec.defaults, allowModeSwitch: false, mode: "planetary-orbits" })).not.toContain("siderealRotation");
    expect(ids({ ...spec.defaults, allowModeSwitch: true })).toEqual(expect.arrayContaining(["periodA", "siderealRotation"]));
  });
});

describe("trajectory sandbox rules (physics stays exact)", () => {
  const spec = getPlaygroundSpec("trajectory-sandbox")!;
  const control = (id: string) => spec.controls.find((c) => c.id === id) as Extract<Control, { kind: "number" }>;

  it("rejects a starting speed outside the slider's range, naming the range", () => {
    const issues = validateEdit(spec, control("speed").write(spec.defaults, 80), "speed");
    expect(issues).toContainEqual(expect.objectContaining({ control: "speed", message: "outsideSliderRange", values: { min: 5, max: 40 } }));
  });

  it("accepts the same speed once the range is widened", () => {
    let config = control("speedMax").write(spec.defaults, 100);
    expect(validateEdit(spec, config, "speedMax")).toEqual([]);
    config = control("speed").write(config, 80);
    expect(validateEdit(spec, config, "speed")).toEqual([]);
  });

  it("rejects a range whose ends are in the wrong order", () => {
    const config = control("speedMin").write(spec.defaults, 50);
    expect(validateEdit(spec, config, "speedMin")).toContainEqual(expect.objectContaining({ message: "rangeOrder" }));
  });

  it("rejects a landing target no allowed speed and angle can reach, and keeps the guard's promise otherwise", () => {
    const toggle = spec.controls.find((c) => c.id === "target")!;
    if (toggle.kind !== "toggle") throw new Error("not a toggle");
    const withTarget = toggle.write(spec.defaults, true, CONTEXT);
    // 20 m/s at 9.8 m/s² can never carry 1900 m (the sliders top out at 40 m/s: about 163 m).
    const far = control("targetRange").write(withTarget, 1900);
    const issues = validateEdit(spec, far, "targetRange");
    expect(issues).toContainEqual(expect.objectContaining({ message: "unreachableTarget" }));
    expect(spec.guard(far)).toBe(false);
    // A target the sliders can reach is accepted.
    expect(validateEdit(spec, control("targetRange").write(withTarget, 100), "targetRange")).toEqual([]);
  });

  it("keeps a target reachable when gravity changes under it, or says it is not", () => {
    const toggle = spec.controls.find((c) => c.id === "target")!;
    if (toggle.kind !== "toggle") throw new Error("not a toggle");
    const withTarget = toggle.write(spec.defaults, true, CONTEXT);
    const moon = control("gravity").write(withTarget, 1.62); // far longer flights: a 35 m target is still reachable
    expect(spec.guard(moon)).toBe(true);
    const jupiter = control("gravity").write(control("targetRange").write(withTarget, 150), 24.79);
    // On Jupiter 40 m/s lands at most about 65 m, so 150 m must be refused rather than shown as unwinnable.
    expect(validateEdit(spec, jupiter, "gravity").length).toBeGreaterThan(0);
  });
});

describe("orbital sandbox rules", () => {
  const spec = getPlaygroundSpec("orbital-sandbox")!;
  const control = (id: string) => spec.controls.find((c) => c.id === id) as Extract<Control, { kind: "number" }>;

  it("never reaches e = 1, where the orbit equation divides by zero", () => {
    expect(control("eccentricity").max).toBeLessThan(1);
    const edited = control("eccentricity").write(spec.defaults, 1);
    expect(validateEdit(spec, edited, "eccentricity").length).toBeGreaterThan(0);
    expect(spec.guard(edited)).toBe(false);
  });

  it("asks for a wider slider range when the start lies outside it", () => {
    const edited = control("eccentricity").write(spec.defaults, 0.9);
    expect(validateEdit(spec, edited, "eccentricity")).toContainEqual(expect.objectContaining({ message: "outsideSliderRange" }));
  });

  it("stops the mass ratio where the engine's small-mass approximation stops", () => {
    expect(control("massRatio").max).toBe(0.2);
    expect(control("massRatioMax").max).toBe(0.2);
  });
});

describe("blackbody and relative-period bounds come from the engine", () => {
  it("uses the engine's own period bounds for the relative-period sliders", async () => {
    const types = await import("@/components/viz/relative-period-sandbox/types");
    const spec = getPlaygroundSpec("relative-period-sandbox")!;
    const get = (id: string) => spec.controls.find((c) => c.id === id) as Extract<Control, { kind: "number" }>;
    expect([get("siderealRotation").min, get("siderealRotation").max]).toEqual([types.SIDEREAL_ROTATION_RANGE.min, types.SIDEREAL_ROTATION_RANGE.max]);
    expect([get("earthOrbitPeriod").min, get("earthOrbitPeriod").max]).toEqual([types.EARTH_ORBIT_PERIOD_RANGE.min, types.EARTH_ORBIT_PERIOD_RANGE.max]);
    expect([get("periodA").min, get("periodA").max]).toEqual([types.PERIOD_A_RANGE.min, types.PERIOD_A_RANGE.max]);
    expect([get("periodB").min, get("periodB").max]).toEqual([types.PERIOD_B_RANGE.min, types.PERIOD_B_RANGE.max]);
    // The relation that keeps the mean solar day finite.
    expect(types.SIDEREAL_ROTATION_RANGE.max).toBeLessThan(types.EARTH_ORBIT_PERIOD_RANGE.min);
  });

  it("refuses a temperature step wider than the range", () => {
    const spec = getPlaygroundSpec("blackbody-spectrum-comparison")!;
    const step = spec.controls.find((c) => c.id === "temperatureStep") as Extract<Control, { kind: "number" }>;
    const narrow = { ...spec.defaults, temperatureRangeK: [3000, 3500] };
    const issues = validateEdit(spec, step.write(narrow, 1000), "temperatureStep");
    expect(issues).toContainEqual(expect.objectContaining({ message: "stepTooWide" }));
  });
});
