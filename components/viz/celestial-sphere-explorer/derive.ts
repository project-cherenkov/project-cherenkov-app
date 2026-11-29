// Every number the readouts, the aria-label and the drawing share, computed
// once per state so the text and the geometry cannot disagree.

import {
  coordinatesIn,
  eclipticOf,
  equatorialFrame,
  horizontalOf,
  hourAngleDeg,
  meridianAltitudeDeg,
  observerBasis,
  riseSetOf,
  starVector,
  sunPosition,
  type Ecliptic,
  type Horizontal,
  type ObserverBasis,
  type RiseSet,
  type Vec3,
} from "./physics-functions";

export interface DeriveInput {
  raDeg: number;
  decDeg: number;
  latDeg: number;
  /** Local sidereal time in minutes (may be fractional while Play runs). */
  lstMinutes: number;
  epsDeg: number;
  sunLambdaDeg: number;
}

export interface Derived {
  star: Vec3;
  thetaDeg: number;
  basis: ObserverBasis;
  horizontal: Horizontal;
  hourAngleDeg: number;
  ecliptic: Ecliptic;
  raDefined: boolean;
  sun: { raDeg: number; decDeg: number };
  meridianAltitudeDeg: number;
  riseSet: RiseSet;
  /** At a geographic pole the north point has no physical meaning. */
  atGeographicPole: boolean;
}

export function derive(input: DeriveInput): Derived {
  const thetaDeg = input.lstMinutes / 4;
  const star = starVector(input.raDeg, input.decDeg);
  const basis = observerBasis(input.latDeg, thetaDeg);
  return {
    star,
    thetaDeg,
    basis,
    horizontal: horizontalOf(star, basis),
    hourAngleDeg: hourAngleDeg(thetaDeg, input.raDeg),
    ecliptic: eclipticOf(star, input.epsDeg),
    raDefined: coordinatesIn(equatorialFrame(), star).longitudeDefined,
    sun: sunPosition(input.sunLambdaDeg, input.epsDeg),
    meridianAltitudeDeg: meridianAltitudeDeg(input.latDeg, input.decDeg),
    riseSet: riseSetOf(input.latDeg, input.decDeg, input.raDeg),
    atGeographicPole: Math.abs(Math.abs(input.latDeg) - 90) < 1e-6,
  };
}
