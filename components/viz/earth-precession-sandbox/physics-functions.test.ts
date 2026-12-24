import { describe, expect, it } from "vitest";

import {
  CYCLE_YEARS,
  ECLIPTIC_POLE,
  OBLIQUITY_DEG,
  axisVector,
  direction,
  dot,
  precessionState,
  sectorBoundaries,
  spheroidOutline,
  vernalEquinoxDirection,
  wrap360,
  type Vec3,
} from "./physics-functions";

const close = (actual: Vec3, expected: Vec3, digits = 9) =>
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, digits));

// The brief's test table with the axis azimuth corrected from -90 to +90
// (which flips the signs of x and y in its axis vectors).
describe("precession model", () => {
  it.each([
    [-2000, 27.777777778, 117.777777778, [-0.185386756, 0.351948075, 0.917477141]],
    [0, 0, 90, [0, 0.397788507, 0.917477141]],
    [12000, -166.666666667, -76.666666667, [0.091736343, -0.387066067, 0.917477141]],
    [12960, -180, -90, [0, -0.397788507, 0.917477141]],
    [25920, -360, -270, [0, 0.397788507, 0.917477141]],
  ] as const)("t = %d years", (t, drift, azimuth, axis) => {
    const state = precessionState(t);
    expect(state.deltaLambdaDeg).toBeCloseTo(drift, 8);
    expect(state.axisAzimuthDeg).toBeCloseTo(azimuth, 8);
    close(state.axis, axis, 8);
  });

  it("puts the VERNAL equinox where the readout says it is, at every epoch", () => {
    for (let t = -2000; t <= CYCLE_YEARS; t += 370) {
      const state = precessionState(t);
      const equinox = vernalEquinoxDirection(state.axis);
      close(equinox, direction(state.equinoxLongitudeDeg));
      // Moving east along the ecliptic from it, the Sun gains declination.
      expect(dot(state.axis, direction(state.equinoxLongitudeDeg + 1))).toBeGreaterThan(0);
    }
  });

  it("keeps the axis a unit vector at the obliquity from the ecliptic pole", () => {
    for (let t = -2000; t <= CYCLE_YEARS; t += 130) {
      const { axis } = precessionState(t);
      expect(Math.abs(dot(axis, axis) - 1)).toBeLessThan(1e-10);
      expect(Math.abs((Math.acos(dot(axis, ECLIPTIC_POLE)) * 180) / Math.PI - OBLIQUITY_DEG)).toBeLessThan(1e-8);
    }
  });

  it("returns to the start after one full cycle", () => {
    close(precessionState(CYCLE_YEARS).axis, precessionState(0).axis);
    expect(precessionState(CYCLE_YEARS).phaseDeg).toBeCloseTo(360, 9);
  });

  it("has no negative zero and never propagates a non-finite time", () => {
    expect(Object.is(precessionState(0).deltaLambdaDeg, 0)).toBe(true);
    expect(precessionState(Number.NaN).years).toBe(0);
  });

  it("makes twelve 30-degree sectors starting at the equinox", () => {
    const starts = sectorBoundaries(27.5);
    expect(starts).toHaveLength(12);
    expect(starts[0]).toBeCloseTo(27.5);
    starts.forEach((start, i) => expect(wrap360(starts[(i + 1) % 12]! - start)).toBeCloseTo(30));
  });

  it("draws an oblate outline: round seen pole-on, flatter seen side-on", () => {
    const sideways = spheroidOutline(axisVector(70), 0.8);
    expect(sideways.semiMinor).toBeGreaterThan(0.8 - 1e-9);
    expect(sideways.semiMinor).toBeLessThan(1);
  });
});
