import { isGraphArrayStepperConfig, type StepperStep } from "@/components/viz/graph-array-stepper/types";

import {
  ALGORITHM_IDS,
  arrayProblem,
  ARRAY_VALUE,
  binarySearchSteps,
  type AlgorithmId,
} from "../algorithms/binary-search";
import type { Config, PlaygroundSpec, WriteContext } from "../types";
import { getAt } from "./helpers";

// The steps are generated from an array and an algorithm, never edited by hand.
// `generator` records what made them, so a saved setup can be edited again; the
// engine ignores it. A published setup has hand-written steps and no generator:
// it is shown as written until the student changes a field.

const DEFAULT_ARRAY = [2, 4, 6, 8, 10, 12, 14, 16];
const DEFAULT_PREDICATE = [0, 0, 0, 0, 1, 1, 1, 1];

const arrayOf = (config: Config): number[] =>
  Array.isArray(config.array) ? config.array.filter((v): v is number => typeof v === "number") : [];

function algorithmOf(config: Config): AlgorithmId {
  const id = getAt(config, ["generator", "id"]);
  if (id === "lower-bound" || id === "first-true") return id;
  return arrayProblem("first-true", arrayOf(config)) === null ? "first-true" : "lower-bound";
}

/** The stored target, or else the middle of the array (what a hand-written preset usually looks for). */
function targetOf(config: Config): number {
  const stored = getAt(config, ["generator", "target"]);
  if (typeof stored === "number") return stored;
  const array = arrayOf(config);
  const middle = Math.round(array[Math.floor(array.length / 2)] ?? 0);
  return Math.min(Math.max(middle, ARRAY_VALUE.min), ARRAY_VALUE.max);
}

function generated(id: AlgorithmId, array: number[], target: number): Config {
  return {
    array,
    steps: binarySearchSteps(id, array, target),
    generator: id === "lower-bound" ? { id, target } : { id },
  };
}

const usable = (id: AlgorithmId, array: number[]) =>
  arrayProblem(id, array) === null ? array : id === "first-true" ? DEFAULT_PREDICATE : DEFAULT_ARRAY;

export function parseList(text: string): number[] {
  const parts = text.split(/[,\s]+/).filter(Boolean);
  return parts.map((part) => (/^-?\d+$/.test(part) ? Number(part) : Number.NaN));
}

const shape = (steps: StepperStep[]) => JSON.stringify(steps.map((s) => [s.pointers, s.highlight]));

/** Writes the notes in the reader's language, only where the steps are still the generated ones. */
function localize(config: Config, context: WriteContext): Config {
  if (!config.generator || !isGraphArrayStepperConfig(config)) return config;
  const steps = binarySearchSteps(algorithmOf(config), config.array, targetOf(config), context.stepNote);
  return shape(steps) === shape(config.steps) ? { ...(config as unknown as Config), steps } : config;
}

export const graphArrayStepperSpec: PlaygroundSpec = {
  engine: "graph-array-stepper",
  defaults: generated("lower-bound", DEFAULT_ARRAY, 10),
  localize,
  controls: [
    {
      kind: "select",
      id: "algorithm",
      hint: true,
      options: ALGORITHM_IDS,
      read: algorithmOf,
      write: (config, value) => {
        const id = value as AlgorithmId;
        const array = arrayOf(config);
        // Turning an array into "is a[i] >= target?" is the idea of searching on a predicate.
        if (id === "first-true" && algorithmOf(config) === "lower-bound") {
          const target = targetOf(config);
          return generated(id, usable(id, array.map((v) => (v >= target ? 1 : 0))), 1);
        }
        return generated(id, usable(id, array), 1);
      },
    },
    {
      kind: "list",
      id: "array",
      hint: true,
      read: (config) => arrayOf(config).join(", "),
      checkInput: (config, text) => {
        const problem = arrayProblem(algorithmOf(config), parseList(text));
        return problem ? { control: "array", message: problem } : null;
      },
      write: (config, text) => generated(algorithmOf(config), parseList(text), targetOf(config)),
    },
    {
      kind: "number",
      id: "target",
      min: ARRAY_VALUE.min,
      max: ARRAY_VALUE.max,
      step: 1,
      integer: true,
      when: (config) => algorithmOf(config) === "lower-bound",
      read: targetOf,
      write: (config, value) => generated("lower-bound", usable("lower-bound", arrayOf(config)), value),
    },
  ],
  guard: isGraphArrayStepperConfig,
};
