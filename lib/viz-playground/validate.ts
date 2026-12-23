import { jsonByteLength, MAX_CONFIG_BYTES } from "./limits";
import type { Config, Control, Issue, NumberControl, PlaygroundSpec, SelectControl } from "./types";

export function isPlainObject(value: unknown): value is Config {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A deep copy that cannot share state with a preset or with the page's own config. */
export function cloneConfig<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function visibleControls(spec: PlaygroundSpec, config: Config): Control[] {
  return spec.controls.filter((control) => !control.when || control.when(config));
}

export function optionsOf(control: SelectControl, config: Config): readonly string[] {
  return control.optionsFor?.(config) ?? control.options;
}

/** The problem with one number for one field, before or after it is written into a configuration. */
export function checkValue(control: NumberControl, value: number): Issue | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return { control: control.id, message: "notNumber" };
  if (value < control.min || value > control.max) {
    return { control: control.id, message: "outOfRange", values: { min: control.min, max: control.max } };
  }
  if (control.integer && !Number.isInteger(value)) return { control: control.id, message: "notInteger" };
  return null;
}

function checkControl(control: Control, config: Config): Issue | null {
  if (control.kind === "number") return checkValue(control, control.read(config));
  // A list is checked as typed (`checkInput`). A hand-written setup may hold any array the engine draws.
  if (control.kind === "list") return null;
  if (control.kind === "select") {
    return optionsOf(control, config).includes(control.read(config)) ? null : { control: control.id, message: "notOption" };
  }
  return null;
}

/**
 * The problems with a configuration after the student changed ONE control.
 * Only that control's bounds are checked, plus the relations between fields
 * and the engine's own guard. A page's own setup may sit outside the panel's
 * bounds on a field the student has not touched, and that must not block an
 * unrelated edit.
 */
export function validateEdit(spec: PlaygroundSpec, config: Config, edited: string): Issue[] {
  const issues: Issue[] = [];
  const control = spec.controls.find((c) => c.id === edited);
  const own = control ? checkControl(control, config) : null;
  if (own) issues.push(own);
  issues.push(...(spec.rules?.(config) ?? []));
  if (issues.length === 0 && !spec.guard(config)) issues.push({ message: "invalid" });
  return issues;
}

/** The problems with a whole configuration, for text the student pasted. Untrusted input. */
export function validateFull(spec: PlaygroundSpec, input: unknown): Issue[] {
  if (!isPlainObject(input)) return [{ message: "notObject" }];
  if (jsonByteLength(JSON.stringify(input)) > MAX_CONFIG_BYTES) return [{ message: "tooLarge" }];
  const issues: Issue[] = [];
  for (const control of visibleControls(spec, input)) {
    const issue = checkControl(control, input);
    if (issue) issues.push(issue);
  }
  issues.push(...(spec.rules?.(input) ?? []));
  if (issues.length === 0 && !spec.guard(input)) issues.push({ message: "invalid" });
  return issues;
}

export type ParseResult = { ok: true; config: Config } | { ok: false; issues: Issue[] };

/** JSON text -> a configuration the spec accepts, or the reasons it does not. */
export function parseConfigText(spec: PlaygroundSpec, text: string): ParseResult {
  if (jsonByteLength(text) > MAX_CONFIG_BYTES) return { ok: false, issues: [{ message: "tooLarge" }] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, issues: [{ message: "notJson" }] };
  }
  const issues = validateFull(spec, parsed);
  return issues.length === 0 ? { ok: true, config: parsed as Config } : { ok: false, issues };
}
