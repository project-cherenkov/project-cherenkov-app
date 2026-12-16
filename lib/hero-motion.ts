// The "Particle speed" setting: a multiplier on how fast the faint particle
// tracks drift across the home page hero (console interface style only).
//
// Why these numbers (docs/design/console-ui.md, "Particle speed"):
//   - A track's own speed is 18 to 78 px/s (average 48), set in
//     components/site/hero-tracks.tsx. At 100% a track crosses a 1,200 px hero
//     in about 25 s: slow enough to stay background, and the approved mock's pace.
//   - The ceiling is 200%: the fastest track then moves at 156 px/s, a visible
//     drift but still not a streak. Higher gains nothing and costs battery.
//   - The floor is 0%: tracks hold still. For someone who finds any motion
//     distracting that is the honest "off", short of reduced motion (which already
//     stops the canvas and disables this control).
//   - The default is 100%. Opacity is never tied to speed, so the contrast
//     test on the tracks stays valid at every setting.
// The choice lives in the browser (localStorage), like the interface style, and
// the storage layer is an interface so account sync can replace it later.

export const PARTICLE_SPEED_MIN = 0;
export const PARTICLE_SPEED_MAX = 200;
export const PARTICLE_SPEED_STEP = 10;
export const PARTICLE_SPEED_DEFAULT = 150;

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

/** The multiplier to apply to track speeds (1 = as designed). */
export function particleSpeedMultiplier(percent: number | null): number {
  return (percent ?? PARTICLE_SPEED_DEFAULT) / 100;
}

// ---------------------------------------------------------------------------
// Ripples: now and then a track "hits" the detector and a ring spreads from its
// head, as in the approved mock. "Ripple frequency" is how often, in ripples per
// minute.
//
// Why these numbers:
//   - The mock fires one every 5 to 9 s (mean 7 s, about 8.6 a minute). The
//     default is 8 a minute, the same pace.
//   - A ripple lives 1.1 s, so even at the ceiling of 24 a minute (one every
//     2.5 s on average) there is at most about one ring on screen: it stays an
//     occasional event, never a pattern that grabs the eye.
//   - The floor is 0: no ripples at all (the tracks are unaffected).
//   - The mock draws a ring at 60% opacity. That is too strong behind text, so the
//     ring is held to the track ceiling (TRACK_ALPHA_MAX, 30%), for which the
//     4.5:1 text-contrast test already exists (components/site/hero-tracks.test.ts).
// Independent of Particle speed: a ripple is timed on the clock, not on the tracks.

export const RIPPLE_RATE_MIN = 0;
export const RIPPLE_RATE_MAX = 24;
export const RIPPLE_RATE_STEP = 2;
export const RIPPLE_RATE_DEFAULT = 12;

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
