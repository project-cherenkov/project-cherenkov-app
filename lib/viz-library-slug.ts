// Slug and title rules for library visualizations, in their own file with NO
// imports so both the server (lib/scene-builder-viz-write.ts, which touches
// node:fs) and client components (the scene builder, the New visualization
// form) can share one definition. The server stays the authority; the client
// only uses these to enable/disable buttons and prefill a slug.

// Kebab-case only, identical to the editorial slug rule in
// lib/scene-builder-write.ts. Rejecting anything else is what keeps a slug
// safe to interpolate into a file path (no ".", "/" or "\" can pass).
export const VIZ_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Mirrors the Velite schema's `title` limit (velite.config.ts).
export const MAX_VIZ_TITLE_LENGTH = 120;

export function isValidVizSlug(value: string): boolean {
  return VIZ_SLUG_PATTERN.test(value);
}

export function isValidVizTitle(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_VIZ_TITLE_LENGTH;
}

/** "Binary search, step by step!" -> "binary-search-step-by-step" */
export function slugifyTitle(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
