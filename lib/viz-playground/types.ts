import type { BankEngine } from "@/lib/viz-bank";

// The playground is driven by one "spec" per engine. A spec says what the
// student may change (the controls), the engine's own starting configuration,
// and how to check a configuration. The panel is generic: it renders whatever
// the spec lists, so adding an engine means adding a spec, not a panel.
//
// A configuration is the engine's own `vizConfig.value`, as plain JSON. The
// engine's type guard (`is*Config`) stays the final judge: nothing that fails
// it ever reaches the engine.

export type Config = Record<string, unknown>;

/** Text the panel supplies when an edit has to invent a piece of prose. */
export interface WriteContext {
  /** The prompt of a landing-target challenge, in the visitor's language. */
  challengePrompt: string;
  /** A note for a generated walk-through step, in the visitor's language. */
  stepNote: (key: string, values: Record<string, number>) => string;
}

interface ControlBase {
  /** Unique within the engine; also the message key (`playground.<engine>.<id>`). */
  id: string;
  /** Hidden (and not validated as a field) when this says so. */
  when?: (config: Config) => boolean;
  /** A message key under `playground.<engine>.hints` when the label alone is not enough. */
  hint?: boolean;
}

export interface NumberControl extends ControlBase {
  kind: "number";
  unit?: string;
  /** The playground's bounds for this field. The engine's guard may be looser, never stricter. */
  min: number;
  max: number;
  step: number;
  /** Only whole numbers (the engine's guard refuses fractions). */
  integer?: boolean;
  /** What the engine uses when the configuration leaves the field out. */
  read: (config: Config) => number;
  write: (config: Config, value: number) => Config;
  /** One-tap values (planet gravities, the Earth–Jupiter pair, ...). Labels are messages. */
  quick?: readonly { id: string; value: number }[];
}

export interface ToggleControl extends ControlBase {
  kind: "toggle";
  read: (config: Config) => boolean;
  write: (config: Config, value: boolean, context: WriteContext) => Config;
}

export interface SelectControl extends ControlBase {
  kind: "select";
  /** Every value the control can ever offer (each needs a label). */
  options: readonly string[];
  /** The ones that make sense for this configuration, when that is fewer. */
  optionsFor?: (config: Config) => readonly string[];
  read: (config: Config) => string;
  write: (config: Config, value: string) => Config;
}

/** Several numbers typed as one line, for example an array. */
export interface ListControl extends ControlBase {
  kind: "list";
  read: (config: Config) => string;
  /** Why this text cannot be written, or null. Checked before `write`. */
  checkInput: (config: Config, text: string) => Issue | null;
  write: (config: Config, text: string) => Config;
}

export type Control = NumberControl | ToggleControl | SelectControl | ListControl;

export interface Issue {
  /** The control the problem belongs to; absent for a problem with the configuration as a whole. */
  control?: string;
  /** A key under `visualizations.playground.errors`. */
  message: string;
  values?: Record<string, string | number>;
}

export interface PlaygroundSpec {
  engine: BankEngine;
  /** The engine's own starting configuration (what an empty field means, written out). */
  defaults: Config;
  controls: readonly Control[];
  /** Fills in generated prose in the visitor's language. Must leave hand-written text alone. */
  localize?: (config: Config, context: WriteContext) => Config;
  /** Names the part of the configuration the fields edit, when they edit one part at a time. */
  scopeOf?: (config: Config) => string;
  /** Relations between fields that the engine's guard does not state, for example "the start lies inside the slider's range". */
  rules?: (config: Config) => Issue[];
  /** The engine's type guard. */
  guard: (config: unknown) => boolean;
}
