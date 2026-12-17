// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  PARTICLE_SPEED_BASE,
  PARTICLE_SPEED_DEFAULT,
  PARTICLE_SPEED_MAX,
  PARTICLE_SPEED_MIN,
  PARTICLE_SPEED_STEP,
  PARTICLE_SPEED_STORAGE_KEY,
  localStorageParticleSpeedStore,
  parseParticleSpeed,
  particleSpeedMultiplier,
} from "./hero-motion";

describe("particle speed setting", () => {
  beforeEach(() => window.localStorage.clear());

  it("has a range that includes still (0%) and the default inside it", () => {
    expect(PARTICLE_SPEED_MIN).toBe(0);
    expect(PARTICLE_SPEED_DEFAULT).toBeGreaterThanOrEqual(PARTICLE_SPEED_MIN);
    expect(PARTICLE_SPEED_DEFAULT).toBeLessThanOrEqual(PARTICLE_SPEED_MAX);
    expect(PARTICLE_SPEED_DEFAULT % PARTICLE_SPEED_STEP).toBe(0);
  });

  it("labels 100% as the default and 200% as the ceiling, and caps the fastest track under 500 px/s", () => {
    expect(PARTICLE_SPEED_DEFAULT).toBe(100);
    expect(PARTICLE_SPEED_MAX).toBe(200);
    expect((78 * particleSpeedMultiplier(PARTICLE_SPEED_MAX))).toBeLessThan(500);
  });

  it("parses, rounds to the step and clamps", () => {
    expect(parseParticleSpeed("100")).toBe(100);
    expect(parseParticleSpeed("104")).toBe(100);
    expect(parseParticleSpeed("-30")).toBe(0);
    expect(parseParticleSpeed("999")).toBe(PARTICLE_SPEED_MAX);
    expect(parseParticleSpeed("0")).toBe(0);
  });

  it("treats missing or non-numeric values as no choice", () => {
    for (const v of [null, undefined, "", "fast", "NaN", Number.NaN]) expect(parseParticleSpeed(v)).toBeNull();
  });

  it("maps a percentage (or none) to a multiplier", () => {
    expect(particleSpeedMultiplier(null)).toBe(PARTICLE_SPEED_BASE);
    expect(particleSpeedMultiplier(0)).toBe(0);
    expect(particleSpeedMultiplier(150)).toBe(4.5);
  });

  it("stores, reads, clears and notifies", () => {
    const listener = vi.fn();
    const off = localStorageParticleSpeedStore.subscribe(listener);
    localStorageParticleSpeedStore.write(60);
    expect(window.localStorage.getItem(PARTICLE_SPEED_STORAGE_KEY)).toBe("60");
    expect(localStorageParticleSpeedStore.read()).toBe(60);
    localStorageParticleSpeedStore.write(null);
    expect(localStorageParticleSpeedStore.read()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    localStorageParticleSpeedStore.write(10);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

import {
  RIPPLE_LIFETIME_MS,
  RIPPLE_RADIUS_END,
  RIPPLE_RADIUS_START,
  RIPPLE_RATE_DEFAULT,
  RIPPLE_RATE_MAX,
  RIPPLE_RATE_MIN,
  RIPPLE_RATE_STEP,
  RIPPLE_STORAGE_KEY,
  localStorageRippleRateStore,
  nextRippleDelayMs,
  parseRippleRate,
  rippleFrame,
} from "./hero-motion";

describe("ripple frequency setting", () => {
  beforeEach(() => window.localStorage.clear());

  it("has off at the floor and a default inside the range that is livelier than the mock's pace", () => {
    expect(RIPPLE_RATE_MIN).toBe(0);
    expect(RIPPLE_RATE_DEFAULT).toBeGreaterThan(0);
    expect(RIPPLE_RATE_DEFAULT).toBeLessThanOrEqual(RIPPLE_RATE_MAX);
    expect(RIPPLE_RATE_DEFAULT % RIPPLE_RATE_STEP).toBe(0);
    // the mock fires every 5 to 9 s (mean 7 s); the default is faster than that
    expect(60 / RIPPLE_RATE_DEFAULT).toBeLessThan(7);
  });

  it("stays legible at the ceiling: at most about one ring alive at a time on average", () => {
    const averageAlive = (RIPPLE_RATE_MAX / 60) * (RIPPLE_LIFETIME_MS / 1000);
    expect(averageAlive).toBeLessThanOrEqual(1.2);
  });

  it("parses, rounds to the step and clamps; junk is no choice", () => {
    expect(parseRippleRate("8")).toBe(8);
    expect(parseRippleRate("9")).toBe(10);
    expect(parseRippleRate("-4")).toBe(0);
    expect(parseRippleRate("99")).toBe(RIPPLE_RATE_MAX);
    for (const v of [null, undefined, "", "often", Number.NaN]) expect(parseRippleRate(v)).toBeNull();
  });

  it("times the next ripple within 70% to 130% of the mean, and never when the rate is 0", () => {
    expect(nextRippleDelayMs(0)).toBeNull();
    const mean = 60000 / 8;
    expect(nextRippleDelayMs(8, () => 0)).toBeCloseTo(mean * 0.7);
    expect(nextRippleDelayMs(8, () => 1)).toBeCloseTo(mean * 1.3);
  });

  it("expands from the start radius to the end radius while fading, then ends", () => {
    const first = rippleFrame(0, 0.3)!;
    expect(first.radius).toBe(RIPPLE_RADIUS_START);
    expect(first.alpha).toBeCloseTo(0.3);
    const mid = rippleFrame(RIPPLE_LIFETIME_MS / 2, 0.3)!;
    expect(mid.radius).toBeGreaterThan(RIPPLE_RADIUS_START);
    expect(mid.radius).toBeLessThan(RIPPLE_RADIUS_END);
    expect(mid.alpha).toBeCloseTo(0.15);
    expect(rippleFrame(RIPPLE_LIFETIME_MS, 0.3)).toBeNull();
    expect(rippleFrame(-1, 0.3)).toBeNull();
  });

  it("stores, reads, clears and notifies", () => {
    const listener = vi.fn();
    const off = localStorageRippleRateStore.subscribe(listener);
    localStorageRippleRateStore.write(12);
    expect(window.localStorage.getItem(RIPPLE_STORAGE_KEY)).toBe("12");
    expect(localStorageRippleRateStore.read()).toBe(12);
    localStorageRippleRateStore.write(null);
    expect(localStorageRippleRateStore.read()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    off();
  });
});
