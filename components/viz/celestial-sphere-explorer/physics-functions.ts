// Spherical-astronomy math for the celestial-sphere-explorer engine. Pure
// functions, degrees at the API, no DOM. Every vector lives in the EQUATORIAL
// frame unless a name says otherwise: x toward the vernal equinox, y toward
// right ascension 6h, z toward the north celestial pole.

import type { StarId } from "./types";

export type Vec3 = readonly [number, number, number];

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

/** Below this distance from a coordinate singularity (degrees) a longitude counts as undefined. */
export const SINGULARITY_TOLERANCE_DEG = 1e-6;

export const STARS: Record<StarId, { raDeg: number; decDeg: number }> = {
  sirius: { raDeg: 101.2871, decDeg: -16.7161 },
  betelgeuse: { raDeg: 88.7929, decDeg: 7.4071 },
  vega: { raDeg: 279.2347, decDeg: 38.7837 },
  polaris: { raDeg: 37.9546, decDeg: 89.2641 },
};

// ---- Vectors and angles -----------------------------------------------------

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);

export function normalize(a: Vec3): Vec3 {
  const n = length(a);
  return n === 0 ? [0, 0, 0] : [a[0] / n, a[1] / n, a[2] / n];
}

/** Degrees to [0, 360). */
export function wrap360(deg: number): number {
  const r = deg % 360;
  const out = r < 0 ? r + 360 : r;
  return out === 360 ? 0 : out;
}

/** Degrees to [-180, 180). */
export function wrapSigned(deg: number): number {
  return wrap360(deg + 180) - 180;
}

const clampUnit = (x: number) => Math.max(-1, Math.min(1, x));

// asin loses about 1e-6 degrees next to ±90, which is exactly where the
// singularity checks look, so latitudes come from atan2 of the "up" component
// and the length of the part lying in the circle's plane.
function latitudeFrom(up: number, inPlane: number): { latDeg: number; longitudeDefined: boolean } {
  return {
    latDeg: Math.atan2(up, inPlane) * RAD,
    longitudeDefined: inPlane > Math.sin(SINGULARITY_TOLERANCE_DEG * DEG),
  };
}

// ---- Equations (1)-(10) of the brief ---------------------------------------

/** (1) Unit vector of a star at right ascension α and declination δ. */
export function starVector(raDeg: number, decDeg: number): Vec3 {
  const a = raDeg * DEG;
  const d = decDeg * DEG;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

/** (2) Hour angle H = θ − α, wrapped to [-180, 180). */
export function hourAngleDeg(thetaDeg: number, raDeg: number): number {
  return wrapSigned(thetaDeg - raDeg);
}

export interface ObserverBasis {
  zenith: Vec3;
  north: Vec3;
  east: Vec3;
}

/**
 * (3) Zenith, north point and east point of an observer at latitude φ whose
 * local sidereal time is θ, in the equatorial frame. (N, E, Z) is
 * LEFT-handed (N × E = −Z); (E, N, Z) is right-handed.
 */
export function observerBasis(latDeg: number, thetaDeg: number): ObserverBasis {
  const p = latDeg * DEG;
  const t = thetaDeg * DEG;
  return {
    zenith: [Math.cos(p) * Math.cos(t), Math.cos(p) * Math.sin(t), Math.sin(p)],
    north: [-Math.sin(p) * Math.cos(t), -Math.sin(p) * Math.sin(t), Math.cos(p)],
    east: [-Math.sin(t), Math.cos(t), 0],
  };
}

export interface Horizontal {
  altDeg: number;
  /** From north through east, [0, 360). Meaningless when `azimuthDefined` is false. */
  azDeg: number;
  azimuthDefined: boolean;
}

/** (4) Altitude and azimuth of a unit vector for an observer basis. */
export function horizontalOf(s: Vec3, basis: ObserverBasis): Horizontal {
  const n = dot(s, basis.north);
  const e = dot(s, basis.east);
  const u = dot(s, basis.zenith);
  const { latDeg: altDeg, longitudeDefined: azimuthDefined } = latitudeFrom(u, Math.hypot(n, e));
  return { altDeg, azDeg: azimuthDefined ? wrap360(Math.atan2(e, n) * RAD) : 0, azimuthDefined };
}

/** Equatorial vector to the ecliptic frame, as (x, y, z) along (γ, ecliptic 90°, north ecliptic pole). */
export function toEclipticVector(s: Vec3, epsDeg: number): Vec3 {
  const e = epsDeg * DEG;
  return [s[0], s[1] * Math.cos(e) + s[2] * Math.sin(e), -s[1] * Math.sin(e) + s[2] * Math.cos(e)];
}

export interface Ecliptic {
  lonDeg: number;
  latDeg: number;
  longitudeDefined: boolean;
}

/** (5) Ecliptic longitude and latitude. */
export function eclipticOf(s: Vec3, epsDeg: number): Ecliptic {
  const v = toEclipticVector(s, epsDeg);
  const { latDeg, longitudeDefined } = latitudeFrom(v[2], Math.hypot(v[0], v[1]));
  return { lonDeg: longitudeDefined ? wrap360(Math.atan2(v[1], v[0]) * RAD) : 0, latDeg, longitudeDefined };
}

/** (6) Equatorial unit vector of the point at ecliptic longitude λ and latitude β. */
export function eclipticToEquatorial(lonDeg: number, latDeg: number, epsDeg: number): Vec3 {
  const l = lonDeg * DEG;
  const b = latDeg * DEG;
  const e = epsDeg * DEG;
  return [
    Math.cos(b) * Math.cos(l),
    Math.cos(b) * Math.sin(l) * Math.cos(e) - Math.sin(b) * Math.sin(e),
    Math.cos(b) * Math.sin(l) * Math.sin(e) + Math.sin(b) * Math.cos(e),
  ];
}

/** (7) The Sun at ecliptic longitude λs (β = 0). */
export function sunPosition(lambdaDeg: number, epsDeg: number): { raDeg: number; decDeg: number } {
  const l = lambdaDeg * DEG;
  const e = epsDeg * DEG;
  return {
    raDeg: wrap360(Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) * RAD),
    decDeg: Math.asin(clampUnit(Math.sin(e) * Math.sin(l))) * RAD,
  };
}

/** (8) Altitude when the star crosses the meridian. */
export function meridianAltitudeDeg(latDeg: number, decDeg: number): number {
  return 90 - Math.abs(latDeg - decDeg);
}

export type RiseSetKind = "normal" | "never-rises" | "never-sets" | "on-horizon";

export interface RiseSet {
  kind: RiseSetKind;
  /** Half the arc above the horizon, degrees (normal only). */
  h0Deg: number;
  /** Local sidereal time of rising and setting, hours in [0, 24) (normal only). */
  riseHours: number;
  setHours: number;
  /** Azimuths, degrees from north through east (normal only). */
  riseAzDeg: number;
  setAzDeg: number;
}

const NO_CROSSING = { h0Deg: 0, riseHours: 0, setHours: 0, riseAzDeg: 0, setAzDeg: 0 };

/** (9) Rise and set from cos H0 = −tan φ tan δ. */
export function riseSetOf(latDeg: number, decDeg: number, raDeg: number): RiseSet {
  const sinP = Math.sin(latDeg * DEG);
  const cosP = Math.cos(latDeg * DEG);
  const sinD = Math.sin(decDeg * DEG);
  const cosD = Math.cos(decDeg * DEG);
  const denominator = cosP * cosD;
  const numerator = -sinP * sinD;

  if (Math.abs(denominator) < 1e-12) {
    // At a geographic pole or at a celestial pole, every diurnal circle is
    // parallel to the horizon: the star never crosses it.
    if (Math.abs(numerator) < 1e-12) return { kind: "on-horizon", ...NO_CROSSING };
    return { kind: numerator < 0 ? "never-sets" : "never-rises", ...NO_CROSSING };
  }
  const c = numerator / denominator;
  if (c > 1) return { kind: "never-rises", ...NO_CROSSING };
  if (c < -1) return { kind: "never-sets", ...NO_CROSSING };

  const h0Deg = Math.acos(c) * RAD;
  const riseAzDeg = Math.acos(clampUnit(sinD / cosP)) * RAD;
  return {
    kind: "normal",
    h0Deg,
    riseHours: wrap360(raDeg - h0Deg) / 15,
    setHours: wrap360(raDeg + h0Deg) / 15,
    riseAzDeg,
    setAzDeg: 360 - riseAzDeg,
  };
}

// ---- Reference frames -------------------------------------------------------

/**
 * A coordinate frame as (pole p, zero point z0, direction of increasing
 * longitude q), all equatorial vectors. A point at (lon, lat) is
 * cos(lat)(cos(lon) z0 + sin(lon) q) + sin(lat) p.
 */
export interface Frame {
  pole: Vec3;
  zero: Vec3;
  increasing: Vec3;
}

export function equatorialFrame(): Frame {
  return { pole: [0, 0, 1], zero: [1, 0, 0], increasing: [0, 1, 0] };
}

export function eclipticFrame(epsDeg: number): Frame {
  const e = epsDeg * DEG;
  return { pole: [0, -Math.sin(e), Math.cos(e)], zero: [1, 0, 0], increasing: [0, Math.cos(e), Math.sin(e)] };
}

/** Horizontal frame: p = Z, z0 = N, q = E, given explicitly because (N, E, Z) is left-handed. */
export function horizontalFrame(basis: ObserverBasis): Frame {
  return { pole: basis.zenith, zero: basis.north, increasing: basis.east };
}

export function pointOnFrame(frame: Frame, lonDeg: number, latDeg: number): Vec3 {
  const l = lonDeg * DEG;
  const b = latDeg * DEG;
  const c = Math.cos(b);
  const s = Math.sin(b);
  const cl = Math.cos(l);
  const sl = Math.sin(l);
  return [
    c * (cl * frame.zero[0] + sl * frame.increasing[0]) + s * frame.pole[0],
    c * (cl * frame.zero[1] + sl * frame.increasing[1]) + s * frame.pole[1],
    c * (cl * frame.zero[2] + sl * frame.increasing[2]) + s * frame.pole[2],
  ];
}

/** Longitude and latitude of a unit vector in a frame. */
export function coordinatesIn(frame: Frame, s: Vec3): { lonDeg: number; latDeg: number; longitudeDefined: boolean } {
  const x = dot(s, frame.zero);
  const y = dot(s, frame.increasing);
  const { latDeg, longitudeDefined } = latitudeFrom(dot(s, frame.pole), Math.hypot(x, y));
  return {
    lonDeg: longitudeDefined ? wrap360(Math.atan2(y, x) * RAD) : 0,
    latDeg,
    longitudeDefined,
  };
}

// ---- Camera -----------------------------------------------------------------

export interface Camera {
  yawDeg: number;
  pitchDeg: number;
}

export interface Projected {
  /** Screen x in units of the sphere radius, to the right. */
  x: number;
  /** Screen y in units of the sphere radius, UP. */
  y: number;
  /** Negative: near side of the sphere. Zero or more: far side. */
  depth: number;
}

/** Orthographic projection of a world vector (X right at zero yaw, Y away from the viewer, Zw up). */
export function project(world: Vec3, camera: Camera): Projected {
  const psi = camera.yawDeg * DEG;
  const rho = camera.pitchDeg * DEG;
  const x1 = world[0] * Math.cos(psi) + world[1] * Math.sin(psi);
  const y1 = -world[0] * Math.sin(psi) + world[1] * Math.cos(psi);
  return {
    x: x1,
    y: y1 * Math.sin(rho) + world[2] * Math.cos(rho),
    depth: y1 * Math.cos(rho) - world[2] * Math.sin(rho),
  };
}

export type WorldKind = "ground" | "sky";

/**
 * Equatorial vector to drawing axes (X, Y, Zw).
 *  sky:    (y, −x, z): at zero yaw the vernal equinox faces the viewer, north is up.
 *  ground: (v·E, v·N, v·Z): zenith up, east right, north away. A proper rotation.
 */
export function toWorld(v: Vec3, world: WorldKind, basis: ObserverBasis): Vec3 {
  return world === "sky" ? [v[1], -v[0], v[2]] : [dot(v, basis.east), dot(v, basis.north), dot(v, basis.zenith)];
}

// ---- Great circles ----------------------------------------------------------

/** Two orthonormal vectors perpendicular to a pole. */
export function circleBasis(pole: Vec3): [Vec3, Vec3] {
  const p = normalize(pole);
  const helper: Vec3 = Math.abs(p[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u1 = normalize(cross(p, helper));
  const u2 = cross(p, u1);
  return [u1, u2];
}

/** `count` points (closed: the last repeats the first) of the great circle with the given pole. */
export function greatCircle(pole: Vec3, count = 180): Vec3[] {
  const [u1, u2] = circleBasis(pole);
  const out: Vec3[] = [];
  for (let i = 0; i <= count; i++) {
    const t = (2 * Math.PI * i) / count;
    const c = Math.cos(t);
    const s = Math.sin(t);
    out.push([c * u1[0] + s * u2[0], c * u1[1] + s * u2[1], c * u1[2] + s * u2[2]]);
  }
  return out;
}

// ---- Formatting -------------------------------------------------------------


export const COMPASS_16 = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
] as const;

/**
 * Compass abbreviation of an azimuth. Sixteen points, not eight: the brief
 * prints "105.48° (ESE)" for Sirius, and ESE only exists on a 16-point card.
 */
export function compassOf(azDeg: number): string {
  return COMPASS_16[Math.floor((wrap360(azDeg) + 11.25) / 22.5) % 16]!;
}

export function formatFixed(value: number, decimals: number, locale = "en"): string {
  const rounded = Math.abs(value) < 0.5 * 10 ** -decimals ? 0 : value;
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  }).format(rounded);
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Splits a non-negative total into (units, minutes, seconds), rounding once and carrying. */
function splitSexagesimal(total: number, secondsPerUnit: number): [number, number, number] {
  const seconds = Math.round(total * secondsPerUnit);
  const units = Math.floor(seconds / (60 * 60));
  const minutes = Math.floor((seconds - units * 3600) / 60);
  return [units, minutes, seconds - units * 3600 - minutes * 60];
}

/** Right ascension as `06h 45m 09s`. Hours wrap at 24. */
export function formatRaHms(raDeg: number): string {
  const [h, m, s] = splitSexagesimal(wrap360(raDeg) / 15, 3600);
  return `${pad2(h % 24)}h ${pad2(m)}m ${pad2(s)}s`;
}

/** Right ascension as `6h 45m`, for a canvas label (rounded to the minute). */
export function formatRaHm(raDeg: number): string {
  const minutes = Math.round((wrap360(raDeg) / 15) * 60);
  return `${Math.floor(minutes / 60) % 24}h ${pad2(minutes % 60)}m`;
}

/** Declination as `-16° 42′ 58″`, sign always shown. */
export function formatDecDms(decDeg: number): string {
  const sign = decDeg < 0 ? "-" : "+";
  const [d, m, s] = splitSexagesimal(Math.abs(decDeg), 3600);
  return `${sign}${pad2(d)}° ${pad2(m)}′ ${pad2(s)}″`;
}

/** Hour angle as `-3h 45m` (rounded to the minute, sign kept). */
export function formatHourAngleHm(hDeg: number): string {
  const minutes = Math.round((Math.abs(hDeg) / 15) * 60);
  const sign = hDeg < 0 && minutes > 0 ? "-" : "";
  return `${sign}${Math.floor(minutes / 60)}h ${pad2(minutes % 60)}m`;
}

/** Sidereal hours (0 to 24) as `hh:mm`, rounded to the minute, 23:59.6 carries to 00:00. */
export function formatSiderealHm(hours: number): string {
  const minutes = Math.round(hours * 60) % 1440;
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

/** Sidereal-time slider minutes as `hh:mm`. */
export function formatLstMinutes(minutes: number): string {
  return formatSiderealHm(minutes / 60);
}
