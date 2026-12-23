import type { StepperStep } from "@/components/viz/graph-array-stepper/types";

// The stepper draws steps it is given. These functions write those steps for an
// array the student typed, with the same conventions as the published pieces:
// half-open window [lo, hi), mid = lo + floor((hi - lo) / 2), and no pointer
// for a position one past the last cell (the engine cannot draw it).

export const ALGORITHM_IDS = ["lower-bound", "first-true"] as const;
export type AlgorithmId = (typeof ALGORITHM_IDS)[number];

export const ARRAY_LENGTH = { min: 2, max: 16 } as const;
export const ARRAY_VALUE = { min: -999, max: 999 } as const;

export type NoteKey =
  | "lowerBoundLeft"
  | "lowerBoundRight"
  | "lowerBoundFound"
  | "lowerBoundNone"
  | "firstTrueLeft"
  | "firstTrueRight"
  | "firstTrueFound"
  | "firstTrueNone";
export type NoteFor = (key: NoteKey, values: Record<string, number>) => string;

/** Why this array cannot be searched by this algorithm, or null. */
export function arrayProblem(id: AlgorithmId, array: readonly number[]): "listFormat" | "notSorted" | "notBinary" | null {
  const inRange = (v: number) => Number.isInteger(v) && v >= ARRAY_VALUE.min && v <= ARRAY_VALUE.max;
  if (array.length < ARRAY_LENGTH.min || array.length > ARRAY_LENGTH.max || !array.every(inRange)) return "listFormat";
  if (id === "first-true" && !array.every((v) => v === 0 || v === 1)) return "notBinary";
  return array.every((v, i) => i === 0 || array[i - 1]! <= v) ? null : "notSorted";
}

/** The walk-through of a binary search for the first index with a[i] >= target (or a[i] = 1). */
export function binarySearchSteps(
  id: AlgorithmId,
  array: readonly number[],
  target: number,
  noteFor: NoteFor = () => "",
): StepperStep[] {
  const predicate = id === "first-true";
  const wanted = predicate ? 1 : target;
  const n = array.length;
  const steps: StepperStep[] = [];
  const pointers = (lo: number, hi: number, mid?: number) => ({
    ...(lo < n ? { lo } : {}),
    ...(hi < n ? { hi } : {}),
    ...(mid === undefined ? {} : { mid }),
  });

  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    const value = array[mid]!;
    const left = value >= wanted;
    const values = { lo, hi, mid, value, target: wanted, next: left ? mid : mid + 1 };
    const key: NoteKey = predicate
      ? left ? "firstTrueLeft" : "firstTrueRight"
      : left ? "lowerBoundLeft" : "lowerBoundRight";
    steps.push({ pointers: pointers(lo, hi, mid), highlight: [mid], note: noteFor(key, values) });
    if (left) hi = mid;
    else lo = mid + 1;
  }

  const found = lo < n;
  const key: NoteKey = predicate
    ? found ? "firstTrueFound" : "firstTrueNone"
    : found ? "lowerBoundFound" : "lowerBoundNone";
  steps.push({
    pointers: pointers(lo, hi),
    highlight: found ? [lo] : [],
    note: noteFor(key, { lo, value: found ? array[lo]! : 0, target: wanted }),
  });
  return steps;
}
