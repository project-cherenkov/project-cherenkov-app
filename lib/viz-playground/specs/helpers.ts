import type { Config } from "../types";
import { cloneConfig, isPlainObject } from "../validate";

// Safe readers and immutable writers for the spec controls. A configuration
// the student pasted is untrusted, so a reader never throws on a missing or
// wrong-typed field: it returns NaN (or the fallback when the field is simply
// absent), and the control's check turns NaN into "not a number".

export function getAt(config: Config, path: readonly string[]): unknown {
  let node: unknown = config;
  for (const key of path) {
    if (!isPlainObject(node)) return undefined;
    node = node[key];
  }
  return node;
}

export function readNumber(config: Config, path: readonly string[], fallback: number): number {
  const value = getAt(config, path);
  if (value === undefined) return fallback;
  return typeof value === "number" ? value : Number.NaN;
}

export function readBoolean(config: Config, path: readonly string[], fallback: boolean): boolean {
  const value = getAt(config, path);
  return typeof value === "boolean" ? value : fallback;
}

export function readString(config: Config, path: readonly string[], fallback: string): string {
  const value = getAt(config, path);
  return typeof value === "string" ? value : fallback;
}

/** `config` with `value` at `path`, copying only what it must. The input is never changed. */
export function writeAt(config: Config, path: readonly string[], value: unknown): Config {
  const [head, ...rest] = path;
  if (head === undefined) return config;
  const next = cloneConfig(config);
  if (rest.length === 0) {
    next[head] = value;
    return next;
  }
  const child = isPlainObject(next[head]) ? (next[head] as Config) : {};
  next[head] = writeAt(child, rest, value);
  return next;
}

/** A [min, max] pair's one end, or NaN when the field is not a pair of numbers. */
export function readPairEnd(config: Config, key: string, end: 0 | 1, fallback: readonly [number, number]): number {
  const value = config[key];
  if (value === undefined) return fallback[end];
  if (!Array.isArray(value) || value.length !== 2) return Number.NaN;
  const part = value[end];
  return typeof part === "number" ? part : Number.NaN;
}

/** `config` with one end of the [min, max] pair `key` replaced; the other end is kept (or taken from `fallback`). */
export function writePairEnd(
  config: Config,
  key: string,
  end: 0 | 1,
  value: number,
  fallback: readonly [number, number],
): Config {
  const pair: [number, number] = [
    readPairEnd(config, key, 0, fallback),
    readPairEnd(config, key, 1, fallback),
  ];
  pair[end] = value;
  const next = cloneConfig(config);
  next[key] = pair;
  return next;
}
