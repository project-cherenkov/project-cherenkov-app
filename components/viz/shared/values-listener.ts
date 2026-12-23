// How an engine reports what the reader changed with the engine's OWN controls,
// so the playground can show it in its panel and save it. The patch is merged
// into the engine's `vizConfig.value` one top-level key at a time, so a nested
// object (`initial`, `stages`) is sent whole.
//
// Engines call this from event handlers, never on mount, and never for playback
// position or display-only toggles. Published pages pass no listener.
export type ValuesListener = (patch: Record<string, unknown>) => void;
