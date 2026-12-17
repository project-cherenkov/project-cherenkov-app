// The "Particle speed" setting: a multiplier on how fast the faint particle
// tracks drift across the home page hero (console interface style only).
//
// The slider reads 0 to 200%, with 100% as the default, so the label is easy to
// reason about. The pace behind it is PARTICLE_SPEED_BASE times the speeds in
// hero-tracks.tsx, so "100%" is already a brisk drift.
//
// Why these numbers:
//   - A track's own speed is 18 to 78 px/s (average 48), set in
//     components/site/hero-tracks.tsx. Unscaled, a track would cross a 1,200 px
//     hero in about 25 s, which reads as almost still.
//   - The approved mock moves its tracks a fixed distance per animation frame
//     (0.5 to 1.9 px, average 1.2), so its real speed depends on the screen: 72
//     px/s at 60 Hz, 144 px/s at 120 Hz, 173 px/s at 144 Hz. This page is timed
//     on the clock and looks the same on every screen, so PARTICLE_SPEED_BASE is
//     3: at 100% an average track moves 144 px/s (a crossing in about 8 s),
//     matching the mock on a fast screen.
//   - The ceiling is 200%: the fastest track then moves at 468 px/s, a streak like
//     a particle crossing a cloud chamber. It is opt-in; opacity is never tied to
//     speed, so the contrast test on the tracks holds at every setting.
//   - The floor is 0%: tracks hold still. For someone who finds any motion
//     distracting that is the honest "off", short of reduced motion (which already
//     stops the canvas and disables this control).
// The choice lives in the browser (localStorage), like the interface style, and
// the storage layer is an interface so account sync can replace it later.

export const PARTICLE_SPEED_MIN = 0;
export const PARTICLE_SPEED_MAX = 200;
export const PARTICLE_SPEED_STEP = 10;
/** What 100% means: a multiple of the track speeds in hero-tracks.tsx. */
export const PARTICLE_SPEED_BASE = 3;
export const PARTICLE_SPEED_DEFAULT = 100;

export const PARTICLE_SPEED_STORAGE_KEY = "ui-tracks-speed-v1";
export const PARTICLE_SPEED_EVENT = "ui-tracks-speed-changed";

/** A stored percentage, rounded to the step and clamped; null when missing or not a number. */
export function parseParticleSpeed(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  const stepped = Math.round(n / PARTICLE_SPEED_STEP) * PARTICLE_SPEED_STEP;
  return Math.min(PARTICLE_SPEED_MAX, Math.max(PARTICLE_SPEED_MIN, stepped));
}

export interface ParticleSpeedStore {
  /** The visitor's explicit percentage, or null when they have made none. */
  read(): number | null;
  /** null clears the choice. */
  write(percent: number | null): void;
  subscribe(listener: () => void): () => void;
}

export const localStorageParticleSpeedStore: ParticleSpeedStore = {
  read() {
    try {
      return parseParticleSpeed(window.localStorage.getItem(PARTICLE_SPEED_STORAGE_KEY));
    } catch {
      return null;
    }
  },
  write(percent) {
    try {
      if (percent === null) window.localStorage.removeItem(PARTICLE_SPEED_STORAGE_KEY);
      else window.localStorage.setItem(PARTICLE_SPEED_STORAGE_KEY, String(parseParticleSpeed(percent) ?? PARTICLE_SPEED_DEFAULT));
    } catch {
      // Storage can be blocked; the choice then lasts until the page closes.
    }
    window.dispatchEvent(new Event(PARTICLE_SPEED_EVENT));
  },
  subscribe(listener) {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === PARTICLE_SPEED_STORAGE_KEY) listener();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(PARTICLE_SPEED_EVENT, listener);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(PARTICLE_SPEED_EVENT, listener);
    };
  },
};

/** The multiplier to apply to the track speeds in hero-tracks.tsx. */
export function particleSpeedMultiplier(percent: number | null): number {
  return ((percent ?? PARTICLE_SPEED_DEFAULT) / 100) * PARTICLE_SPEED_BASE;
}

// ---------------------------------------------------------------------------
// Ripples: now and then a track "hits" the detector and a ring spreads from its
// head, as in the approved mock. "Ripple frequency" is how often, in ripples per
// minute.
//
// Why these numbers:
//   - The mock fires one every 5 to 9 s (mean 7 s, about 8.6 a minute). That
//     pace is the floor of "alive", and on screen it read as too rare, so the
//     default is now 24 a minute (one every 2.5 s on average).
//   - The ceiling is 60 a minute (one a second on average). A ripple lives 1.1 s,
//     so about one ring is on screen at any moment: busy, like a detector under a
//     heavy beam, but never a pattern that hides the text.
//   - The floor is 0: no ripples at all (the tracks are unaffected).
//   - The mock draws a ring at 60% opacity. That is too strong behind text, so the
//     ring is held to the track ceiling (TRACK_ALPHA_MAX, 30%), for which the
//     4.5:1 text-contrast test already exists (components/site/hero-tracks.test.ts).
// Independent of Particle speed: a ripple is timed on the clock, not on the tracks.

export const RIPPLE_RATE_MIN = 0;
export const RIPPLE_RATE_MAX = 60;
export const RIPPLE_RATE_STEP = 2;
export const RIPPLE_RATE_DEFAULT = 24;

export const RIPPLE_LIFETIME_MS = 1100;
export const RIPPLE_RADIUS_START = 6;
export const RIPPLE_RADIUS_END = 76;

export const RIPPLE_STORAGE_KEY = "ui-ripples-v1";
export const RIPPLE_EVENT = "ui-ripples-changed";

/** A stored rate (ripples per minute), rounded to the step and clamped; null when missing or not a number. */
export function parseRippleRate(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  const stepped = Math.round(n / RIPPLE_RATE_STEP) * RIPPLE_RATE_STEP;
  return Math.min(RIPPLE_RATE_MAX, Math.max(RIPPLE_RATE_MIN, stepped));
}

/**
 * Milliseconds until the next ripple, or null when the rate is 0. Jittered
 * between 70% and 130% of the mean interval, like the mock's 5 to 9 s around 7 s.
 * `random` is injectable so the maths can be tested.
 */
export function nextRippleDelayMs(perMinute: number, random: () => number = Math.random): number | null {
  if (!(perMinute > 0)) return null;
  const mean = 60000 / perMinute;
  return mean * (0.7 + 0.6 * random());
}

/** Radius (px) and opacity (0 to maxAlpha) of a ripple `ageMs` after it started; null once it is over. */
export function rippleFrame(ageMs: number, maxAlpha: number): { radius: number; alpha: number } | null {
  if (ageMs < 0 || ageMs >= RIPPLE_LIFETIME_MS) return null;
  const p = ageMs / RIPPLE_LIFETIME_MS;
  return {
    radius: RIPPLE_RADIUS_START + p * (RIPPLE_RADIUS_END - RIPPLE_RADIUS_START),
    alpha: maxAlpha * (1 - p),
  };
}

export const localStorageRippleRateStore: ParticleSpeedStore = {
  read() {
    try {
      return parseRippleRate(window.localStorage.getItem(RIPPLE_STORAGE_KEY));
    } catch {
      return null;
    }
  },
  write(rate) {
    try {
      if (rate === null) window.localStorage.removeItem(RIPPLE_STORAGE_KEY);
      else window.localStorage.setItem(RIPPLE_STORAGE_KEY, String(parseRippleRate(rate) ?? RIPPLE_RATE_DEFAULT));
    } catch {
      // Storage can be blocked; the choice then lasts until the page closes.
    }
    window.dispatchEvent(new Event(RIPPLE_EVENT));
  },
  subscribe(listener) {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === RIPPLE_STORAGE_KEY) listener();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(RIPPLE_EVENT, listener);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(RIPPLE_EVENT, listener);
    };
  },
};
