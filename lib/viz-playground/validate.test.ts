import { describe, expect, it } from "vitest";

import { MAX_CONFIG_BYTES } from "./limits";
import { PLAYGROUND_SPECS } from "./specs";
import { getAt, writeAt } from "./specs/helpers";
import { cloneConfig, parseConfigText, validateFull } from "./validate";

const trajectory = PLAYGROUND_SPECS["trajectory-sandbox"]!;
const blackbody = PLAYGROUND_SPECS["blackbody-spectrum-comparison"]!;

describe("parseConfigText (pasted JSON is untrusted)", () => {
  it("accepts a valid configuration", () => {
    const result = parseConfigText(blackbody, JSON.stringify({ temperatureK: 5000 }));
    expect(result).toEqual({ ok: true, config: { temperatureK: 5000 } });
  });

  it("reports text that is not JSON", () => {
    expect(parseConfigText(blackbody, "{ nope")).toEqual({ ok: false, issues: [{ message: "notJson" }] });
  });

  it("reports JSON that is not an object", () => {
    for (const text of ["[]", "7", '"x"', "null"]) {
      expect(parseConfigText(blackbody, text)).toEqual({ ok: false, issues: [{ message: "notObject" }] });
    }
  });

  it("refuses text above the size limit before parsing it", () => {
    const big = JSON.stringify({ temperatureK: 5000, padding: "x".repeat(MAX_CONFIG_BYTES) });
    expect(parseConfigText(blackbody, big)).toEqual({ ok: false, issues: [{ message: "tooLarge" }] });
  });

  it("names the field that is out of bounds", () => {
    const result = parseConfigText(trajectory, JSON.stringify({ ...trajectory.defaults, gravity: 400 }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues).toContainEqual(expect.objectContaining({ control: "gravity", message: "outOfRange" }));
  });

  it("rejects wrong-typed fields without throwing", () => {
    for (const bad of [
      { ...trajectory.defaults, gravity: "9.8" },
      { ...trajectory.defaults, initial: null },
      { ...trajectory.defaults, initial: [] },
      { ...trajectory.defaults, speedRange: "5-40" },
      { ...trajectory.defaults, challenge: 3 },
    ]) {
      expect(() => validateFull(trajectory, bad)).not.toThrow();
      expect(validateFull(trajectory, bad).length).toBeGreaterThan(0);
    }
  });

  it("does not let a __proto__ key change what later edits do", () => {
    const result = parseConfigText(blackbody, '{"__proto__": {"polluted": true}, "temperatureK": 5000}');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    if (result.ok) expect(Object.prototype.hasOwnProperty.call(result.config, "polluted")).toBe(false);
  });
});

describe("helpers", () => {
  it("writeAt copies and never changes its input", () => {
    const input = { initial: { speed: 20, angleDeg: 30 }, gravity: 9.8 };
    const output = writeAt(input, ["initial", "speed"], 25);
    expect(getAt(output, ["initial", "speed"])).toBe(25);
    expect(input.initial.speed).toBe(20);
    expect(output.initial).not.toBe(input.initial);
  });

  it("cloneConfig shares nothing with the original", () => {
    const input = { a: { b: [1, 2] } };
    const copy = cloneConfig(input);
    (copy.a.b as number[]).push(3);
    expect(input.a.b).toEqual([1, 2]);
  });
});
