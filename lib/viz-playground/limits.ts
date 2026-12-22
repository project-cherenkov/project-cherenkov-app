// Limits that apply to every configuration a student sets up, whichever engine
// it is for. Defined once here: the panel's paste box uses it today, and the
// saved-setups feature will use the same number, so what can be pasted is
// exactly what can be kept.

/** The largest configuration, as JSON text (UTF-8 bytes), that the playground accepts. */
export const MAX_CONFIG_BYTES = 8 * 1024;

export function jsonByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
