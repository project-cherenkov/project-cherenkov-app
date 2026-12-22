// Saved playground setups: the limits, and the pure checks the API routes use,
// kept apart from the routes so they can be tested without a database.
//
import { randomBytes } from "node:crypto";

import { isBankEngine } from "@/lib/viz-bank";
import { jsonByteLength, MAX_CONFIG_BYTES } from "@/lib/viz-playground/limits";
import { getPlaygroundSpec } from "@/lib/viz-playground/specs";
import { isPlainObject, validateFull } from "@/lib/viz-playground/validate";
import type { Config } from "@/lib/viz-playground/types";

import { VIZ_SETUP_MAX_COUNT, VIZ_SETUP_MAX_TOTAL_BYTES, VIZ_SETUP_NAME_MAX } from "@/lib/viz-setups-limits";

export type SetupError =
  | "bad_engine"
  | "bad_name"
  | "bad_config"
  | "config_too_large"
  | "setup_limit"
  | "storage_limit"
  | "not_found";

/** A name, collapsed to one line and trimmed; null when empty or too long. */
export function cleanSetupName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length >= 1 && flat.length <= VIZ_SETUP_NAME_MAX ? flat : null;
}

/** An engine the playground can save a setup for: listed in the bank AND with an editor. */
export function isSavableEngine(value: unknown): value is string {
  return typeof value === "string" && isBankEngine(value) && getPlaygroundSpec(value) !== undefined;
}

export type ConfigCheck = { ok: true; config: Config; sizeBytes: number } | { ok: false; error: SetupError };

/** The same checks a pasted configuration gets, on the server, whatever the client claims. */
export function checkSetupConfig(engine: string, input: unknown): ConfigCheck {
  const spec = getPlaygroundSpec(engine);
  if (!spec) return { ok: false, error: "bad_engine" };
  if (!isPlainObject(input)) return { ok: false, error: "bad_config" };
  const text = JSON.stringify(input);
  const sizeBytes = jsonByteLength(text);
  if (sizeBytes > MAX_CONFIG_BYTES) return { ok: false, error: "config_too_large" };
  if (validateFull(spec, input).length > 0) return { ok: false, error: "bad_config" };
  return { ok: true, config: JSON.parse(text) as Config, sizeBytes };
}

/**
 * Whether a new or enlarged setup fits. `current` is what the account holds now;
 * `replacedBytes` is the size of the setup being replaced (0 for a new one).
 */
export function checkSetupRoom(options: {
  count: number;
  totalBytes: number;
  newBytes: number;
  replacedBytes?: number;
  isNew: boolean;
}): SetupError | null {
  if (options.isNew && options.count >= VIZ_SETUP_MAX_COUNT) return "setup_limit";
  if (options.totalBytes - (options.replacedBytes ?? 0) + options.newBytes > VIZ_SETUP_MAX_TOTAL_BYTES) {
    return "storage_limit";
  }
  return null;
}

const TOKEN = /^[A-Za-z0-9_-]{22}$/;
export const isShareToken = (value: unknown): value is string => typeof value === "string" && TOKEN.test(value);

/** 128 random bits, url-safe: 22 characters. Unguessable, so the link is the only way in. */
export function newShareToken(): string {
  return randomBytes(16).toString("base64url");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isSetupId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
