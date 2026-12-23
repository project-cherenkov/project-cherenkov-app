import { describe, expect, it, vi } from "vitest";

vi.mock("#content", () => ({ editorials: [], materials: [], editorialTranslations: [], materialTranslations: [], visualizations: [] }));

import { isGraphArrayStepperConfig } from "@/components/viz/graph-array-stepper/types";

import { editorials, materials } from "../../../.velite";
import { graphArrayStepperSpec as spec, parseList } from "../specs/graph-array-stepper";
import { jsonByteLength, MAX_CONFIG_BYTES } from "../limits";
import { validateFull } from "../validate";
import { arrayProblem, binarySearchSteps } from "./binary-search";

// Every non-decreasing array over a small alphabet, up to length 7.
function sortedArrays(values: number[], max = 7): number[][] {
  const out: number[][] = [];
  const grow = (array: number[], from: number) => {
    if (array.length >= 2) out.push(array);
    if (array.length < max) for (let i = from; i < values.length; i++) grow([...array, values[i]!], i);
  };
  grow([], 0);
  return out;
}

describe("generated binary search steps", () => {
  it("end at the brute-force answer and stay drawable", () => {
    const cases = [
      ...sortedArrays([1, 3, 5]).flatMap((a) => [0, 1, 2, 3, 4, 5, 6].map((t) => ["lower-bound", a, t] as const)),
      ...sortedArrays([0, 1]).map((a) => ["first-true", a, 1] as const),
    ];
    for (const [id, array, target] of cases) {
      const steps = binarySearchSteps(id, array, target);
      const index = array.findIndex((v) => v >= target);
      expect(isGraphArrayStepperConfig({ array, steps })).toBe(true);
      expect(steps.at(-1)!.highlight, `${id} ${array} ${target}`).toEqual(index === -1 ? [] : [index]);
    }
  });

  it("reproduce the pointers of the two published walk-throughs", () => {
    const pages = [...materials, ...editorials].filter((p) => p.vizConfig.discriminant === "graph-array-stepper" && p.slug.includes("binary-search"));
    expect(pages).toHaveLength(2);
    for (const page of pages) {
      const { array, steps } = page.vizConfig.value as { array: number[]; steps: { pointers: object }[] };
      const id = arrayProblem("first-true", array) === null ? "first-true" : "lower-bound";
      expect(binarySearchSteps(id, array, 10).map((s) => s.pointers)).toEqual(steps.map((s) => s.pointers));
    }
  });

  it("refuses arrays it cannot search", () => {
    expect(arrayProblem("lower-bound", [3, 1])).toBe("notSorted");
    expect(arrayProblem("first-true", [0, 2])).toBe("notBinary");
    for (const bad of [[1], Array(17).fill(1), parseList("1, 2.5"), parseList("1, x"), [1, 1000]]) {
      expect(arrayProblem("lower-bound", bad)).toBe("listFormat");
    }
  });
});

describe("the stepper's playground spec", () => {
  const note = (key: string) => key;

  it("turns the array into the predicate when the algorithm changes", () => {
    const algorithm = spec.controls[0]!;
    if (algorithm.kind !== "select") throw new Error("expected the algorithm select");
    expect(algorithm.write(spec.defaults, "first-true")).toMatchObject({ array: [0, 0, 0, 0, 1, 1, 1, 1], generator: { id: "first-true" } });
  });

  it("writes notes for generated steps only", () => {
    const made = spec.localize!(spec.defaults, { challengePrompt: "", stepNote: note });
    expect((made.steps as { note: string }[])[0]!.note).toBe("lowerBoundLeft");
    const handWritten = { array: [1, 2], steps: [{ pointers: { i: 0 }, note: "mine" }] };
    expect(spec.localize!(handWritten, { challengePrompt: "", stepNote: note })).toBe(handWritten);
    const edited = { ...spec.defaults, steps: handWritten.steps };
    expect(spec.localize!(edited, { challengePrompt: "", stepNote: note })).toBe(edited);
  });

  it("stays valid and far below the size limit at the largest array", () => {
    const array = Array.from({ length: 16 }, (_, i) => 900 + i);
    const config = spec.localize!(
      { array, steps: binarySearchSteps("lower-bound", array, 999), generator: { id: "lower-bound", target: 999 } },
      { challengePrompt: "", stepNote: () => "x".repeat(250) },
    );
    expect(validateFull(spec, config)).toEqual([]);
    expect(jsonByteLength(JSON.stringify(config))).toBeLessThan(MAX_CONFIG_BYTES / 2);
  });
});
