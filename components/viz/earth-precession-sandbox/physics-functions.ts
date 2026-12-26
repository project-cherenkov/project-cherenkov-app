// The precession model, as plain functions.
//
// Frame: ecliptic coordinates. The ecliptic is the x-y plane, its north pole is
// +z, and +x is the vernal equinox of the reference orientation. Angles are in
// degrees here and converted to radians only for trigonometry.
//
// A constant rate of 50 arcseconds per year and a fixed obliquity: an
// explanatory model, not an ephemeris.

export const RATE_DEG_PER_YEAR = 50 / 3600;
export const OBLIQUITY_DEG = 23.44;
/** 360 x 3600 / 50 */
export const CYCLE_YEARS = 25920;

// Ecliptic longitude of the north rotation axis in the reference orientation.
// The equinox direction is n x k, so putting the vernal equinox at longitude 0
// needs n at longitude +90 (the real north celestial pole is at λ = 90°).
// The visualization brief says -90, which would put the SEPTEMBER equinox at 0.
export const REFERENCE_AXIS_AZIMUTH_DEG = 90;

export type Vec3 = readonly [number, number, number];

export const ECLIPTIC_POLE: Vec3 = [0, 0, 1];

export const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** [0, 360). */
export function wrap360(degrees: number): number {
  const wrapped = ((degrees % 360) + 360) % 360;
  // A tiny negative input rounds up to exactly 360.
  return wrapped >= 360 ? 0 : wrapped;
}

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function normalize(a: Vec3): Vec3 {
  const length = Math.hypot(a[0], a[1], a[2]);
  return scale(a, 1 / length);
}

/** Unit vector at an ecliptic longitude and latitude. */
export function direction(longitudeDeg: number, latitudeDeg = 0): Vec3 {
  const l = toRadians(longitudeDeg);
  const b = toRadians(latitudeDeg);
  return [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
}

export function axisVector(azimuthDeg: number): Vec3 {
  return direction(azimuthDeg, 90 - OBLIQUITY_DEG);
}

/** Where the equator of this axis meets the ecliptic with the Sun going north. */
export function vernalEquinoxDirection(axis: Vec3): Vec3 {
  return normalize(cross(axis, ECLIPTIC_POLE));
}

/** Two unit vectors spanning the plane perpendicular to `normal`. */
export function planeBasis(normal: Vec3): [Vec3, Vec3] {
  const helper: Vec3 = Math.abs(normal[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = normalize(cross(helper, normal));
  return [u, cross(normal, u)];
}

export interface PrecessionState {
  years: number;
  /** Signed, unwrapped: positive is east of the reference (the past). */
  deltaLambdaDeg: number;
  /** Unwrapped phase, positive forward in time. */
  phaseDeg: number;
  axisAzimuthDeg: number;
  /** [0, 360), for placing markers. */
  equinoxLongitudeDeg: number;
  axis: Vec3;
}

export function precessionState(years: number): PrecessionState {
  const t = Number.isFinite(years) ? years : 0;
  const phaseDeg = RATE_DEG_PER_YEAR * t;
  const deltaLambdaDeg = 0 - phaseDeg; // not -phaseDeg, which gives -0 at t = 0
  const axisAzimuthDeg = REFERENCE_AXIS_AZIMUTH_DEG + deltaLambdaDeg;
  return {
    years: t,
    deltaLambdaDeg,
    phaseDeg,
    axisAzimuthDeg,
    equinoxLongitudeDeg: wrap360(deltaLambdaDeg),
    axis: axisVector(axisAzimuthDeg),
  };
}

/** The twelve tropical boundaries, the first one at the vernal equinox. */
export function sectorBoundaries(equinoxLongitudeDeg: number): number[] {
  return Array.from({ length: 12 }, (_, i) => wrap360(equinoxLongitudeDeg + 30 * i));
}

// ---- Orthographic camera, shared by both panels so they stay linked.

const CAMERA_AZIMUTH_DEG = -20;
const CAMERA_ELEVATION_DEG = 25;

const view = direction(CAMERA_AZIMUTH_DEG, CAMERA_ELEVATION_DEG);
const right: Vec3 = [-Math.sin(toRadians(CAMERA_AZIMUTH_DEG)), Math.cos(toRadians(CAMERA_AZIMUTH_DEG)), 0];
const up = cross(view, right);

export interface Projected {
  /** Screen right. */
  x: number;
  /** Screen up. */
  y: number;
  /** Positive is nearer to the viewer than the centre. */
  depth: number;
}

export function project(point: Vec3): Projected {
  return { x: dot(point, right), y: dot(point, up), depth: dot(point, view) };
}

/** Outline of a unit-radius oblate spheroid with polar radius `polar`, as screen ellipse. */
export function spheroidOutline(axis: Vec3, polar: number): { angle: number; semiMajor: number; semiMinor: number } {
  const n = project(axis);
  const cosTheta = n.depth; // axis to line of sight
  const sin2 = Math.max(0, 1 - cosTheta * cosTheta);
  return {
    // Screen direction of the MAJOR axis: perpendicular to the projected pole.
    angle: Math.atan2(n.y, n.x) - Math.PI / 2,
    semiMajor: 1,
    semiMinor: Math.sqrt(cosTheta * cosTheta + polar * polar * sin2),
  };
}

// ---- Virgo: the brighter stars at their real places, as ecliptic (longitude,
// latitude) for the 2026 equinox. The lines are a common stick figure, not the
// IAU boundary.

const VIRGO = {
  beta: direction(177.53, 0.69),
  eta: direction(185.19, 1.36),
  gamma: direction(190.5, 2.79),
  delta: direction(191.82, 8.61),
  epsilon: direction(190.3, 16.21),
  theta: direction(198.6, 1.74),
  alpha: direction(204.2, -2.05),
  zeta: direction(202.5, 8.64),
  iota: direction(214.16, 7.2),
  mu: direction(220.49, 9.67),
};

export const VIRGO_STARS: Vec3[] = Object.values(VIRGO);
export const VIRGO_SPICA: Vec3 = VIRGO.alpha;
export const VIRGO_LINES: Vec3[][] = [
  [VIRGO.beta, VIRGO.eta, VIRGO.gamma, VIRGO.theta, VIRGO.alpha],
  [VIRGO.gamma, VIRGO.delta, VIRGO.epsilon],
  [VIRGO.delta, VIRGO.zeta, VIRGO.alpha],
  [VIRGO.alpha, VIRGO.iota, VIRGO.mu],
];

// ---- Fixed stars: an even spread, the same on every load. Not a catalogue.

export function fixedStars(count: number, maxLatitudeDeg = 90): Vec3[] {
  const golden = 180 * (3 - Math.sqrt(5));
  const limit = Math.sin(toRadians(maxLatitudeDeg));
  return Array.from({ length: count }, (_, i) => {
    const z = limit * (1 - (2 * (i + 0.5)) / count);
    return direction(i * golden, (Math.asin(z) * 180) / Math.PI);
  });
}
