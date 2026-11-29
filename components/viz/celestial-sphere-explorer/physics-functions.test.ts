import { describe, expect, it } from "vitest";

import {
  STARS,
  circleBasis,
  coordinatesIn,
  compassOf,
  cross,
  dot,
  eclipticFrame,
  eclipticOf,
  eclipticToEquatorial,
  equatorialFrame,
  formatDecDms,
  formatHourAngleHm,
  formatRaHm,
  formatRaHms,
  formatSiderealHm,
  greatCircle,
  horizontalFrame,
  horizontalOf,
  hourAngleDeg,
  length,
  meridianAltitudeDeg,
  observerBasis,
  pointOnFrame,
  project,
  riseSetOf,
  starVector,
  sunPosition,
  toWorld,
  wrap360,
  wrapSigned,
  type Vec3,
} from "./physics-functions";

const EPS = 23.44;
const near = (actual: number, expected: number, tolerance = 1e-3) =>
  expect(Math.abs(actual - expected), `${actual} vs ${expected}`).toBeLessThan(tolerance);

function horizontalFor(star: keyof typeof STARS, latDeg: number, lstMinutes: number) {
  const { raDeg, decDeg } = STARS[star];
  const thetaDeg = lstMinutes / 4;
  const h = horizontalOf(starVector(raDeg, decDeg), observerBasis(latDeg, thetaDeg));
  return { ...h, hourAngle: hourAngleDeg(thetaDeg, raDeg) };
}

// Expected values: the brief's Section 11, recomputed independently with NumPy
// (closed-form equations (1)-(9), double precision) before being written here.
describe("coordinate conversions (brief section 11)", () => {
  it("#1 Sirius at latitude -7, sidereal time 3h00m", () => {
    const h = horizontalFor("sirius", -7, 180);
    near(h.azDeg, 105.4843);
    near(h.altDeg, 34.2405);
    near(h.hourAngle, -56.2871);
    const e = eclipticOf(starVector(STARS.sirius.raDeg, STARS.sirius.decDeg), EPS);
    near(e.lonDeg, 104.0817);
    near(e.latDeg, -39.6059);
  });

  it("#2 Sirius at latitude 30, sidereal time 0 is below the horizon", () => {
    const h = horizontalFor("sirius", 30, 0);
    near(h.azDeg, 99.3929);
    near(h.altDeg, -17.8277);
    near(h.hourAngle, -101.2871);
  });

  it("#3 Sirius on the meridian: altitude equals the meridian altitude, due south", () => {
    const h = horizontalFor("sirius", -7, 405);
    near(h.azDeg, 179.7895);
    near(h.altDeg, 80.2838);
    near(h.hourAngle, -0.0371);
    near(meridianAltitudeDeg(-7, STARS.sirius.decDeg), 80.2838);
  });

  it("#4 Sirius rise and set at latitude -7", () => {
    const r = riseSetOf(-7, STARS.sirius.decDeg, STARS.sirius.raDeg);
    expect(r.kind).toBe("normal");
    near(r.h0Deg, 92.1132);
    near(r.riseHours, 0.6116, 1e-3);
    near(r.setHours, 12.8934, 1e-3);
    near(r.riseAzDeg, 106.8454);
    near(r.setAzDeg, 253.1546);
    // The editorial's "12.28 sidereal hours above the horizon".
    near((2 * r.h0Deg) / 15, 12.28, 5e-3);
  });

  it("#5 the Sun at the four marked longitudes and at 45 degrees", () => {
    for (const [lambda, ra, dec] of [
      [0, 0, 0],
      [45, 42.5357, 16.3366],
      [90, 90, 23.44],
      [180, 180, 0],
      [270, 270, -23.44],
    ] as const) {
      const sun = sunPosition(lambda, EPS);
      near(sun.raDeg, ra, 1e-3);
      near(sun.decDeg, dec, 1e-3);
    }
  });

  it("#6 with zero obliquity the ecliptic coordinates equal the equatorial ones", () => {
    const e = eclipticOf(starVector(STARS.sirius.raDeg, STARS.sirius.decDeg), 0);
    near(e.lonDeg, 101.2871);
    near(e.latDeg, -16.7161);
  });

  it("#7 ecliptic coordinates of Betelgeuse, Vega and Polaris", () => {
    for (const [star, lon, lat] of [
      ["betelgeuse", 88.7546, -16.0277],
      ["vega", 285.3167, 61.7336],
      ["polaris", 88.5676, 66.1007],
    ] as const) {
      const e = eclipticOf(starVector(STARS[star].raDeg, STARS[star].decDeg), EPS);
      near(e.lonDeg, lon);
      near(e.latDeg, lat);
    }
  });

  it("#8 Betelgeuse at latitude 0, sidereal time 0", () => {
    const h = horizontalFor("betelgeuse", 0, 0);
    near(h.azDeg, 82.5913);
    near(h.altDeg, 1.197);
    near(h.hourAngle, -88.7929);
  });

  it("#9 Vega near transit at latitude 30", () => {
    const h = horizontalFor("vega", 30, 1118);
    near(h.azDeg, 358.646);
    near(h.altDeg, 81.2136);
    near(h.hourAngle, 0.2653);
    near(meridianAltitudeDeg(30, STARS.vega.decDeg), 81.2163);
  });

  it("#10 Polaris never rises at latitude -7", () => {
    const expected = [-6.42, -6.271, -6.318, -6.547, -6.898, -7.276, -7.58, -7.729, -7.682, -7.452, -7.101, -6.723];
    expected.forEach((alt, i) => near(horizontalFor("polaris", -7, i * 120).altDeg, alt, 1e-3));
    expect(riseSetOf(-7, STARS.polaris.decDeg, STARS.polaris.raDeg).kind).toBe("never-rises");
  });

  it("#13 round trip: Vega's ecliptic position maps back to its equatorial one", () => {
    const e = eclipticOf(starVector(STARS.vega.raDeg, STARS.vega.decDeg), EPS);
    const back = eclipticToEquatorial(e.lonDeg, e.latDeg, EPS);
    const { raDeg, decDeg } = STARS.vega;
    const original = starVector(raDeg, decDeg);
    expect(dot(back, original)).toBeGreaterThan(1 - 1e-12);
  });
});

describe("edge cases", () => {
  it("#11 declination 90: right ascension is undefined in the equatorial frame", () => {
    const c = coordinatesIn(equatorialFrame(), starVector(123, 90));
    expect(c.longitudeDefined).toBe(false);
    expect(coordinatesIn(equatorialFrame(), starVector(123, 89)).longitudeDefined).toBe(true);
  });

  it("azimuth is undefined at the zenith and the nadir", () => {
    const basis = observerBasis(-7, 45);
    expect(horizontalOf(basis.zenith, basis).azimuthDefined).toBe(false);
    const nadir: Vec3 = [-basis.zenith[0], -basis.zenith[1], -basis.zenith[2]];
    expect(horizontalOf(nadir, basis).azimuthDefined).toBe(false);
    expect(horizontalOf(basis.north, basis).azimuthDefined).toBe(true);
  });

  it("ecliptic longitude is undefined at the ecliptic poles", () => {
    const pole = eclipticFrame(EPS).pole;
    expect(eclipticOf(pole, EPS).longitudeDefined).toBe(false);
    expect(coordinatesIn(eclipticFrame(EPS), pole).longitudeDefined).toBe(false);
  });

  it("a star at a celestial pole never rises or never sets for a non-polar observer, and sits on the horizon at a geographic pole's equator", () => {
    expect(riseSetOf(30, 89, 0).kind).toBe("never-sets");
    expect(riseSetOf(-30, 89, 0).kind).toBe("never-rises");
    expect(riseSetOf(90, 40, 0).kind).toBe("never-sets");
    expect(riseSetOf(90, 0, 0).kind).toBe("on-horizon");
    expect(riseSetOf(0, 90, 0).kind).toBe("on-horizon");
  });

  it("#12 at latitude 90 the formulas still evaluate to finite numbers", () => {
    const h = horizontalFor("sirius", 90, 180);
    expect(Number.isFinite(h.altDeg)).toBe(true);
    expect(Number.isFinite(h.azDeg)).toBe(true);
  });

  it("wraps angles into their ranges", () => {
    expect(wrap360(-1)).toBeCloseTo(359);
    expect(wrap360(360)).toBe(0);
    expect(wrapSigned(190)).toBeCloseTo(-170);
    expect(wrapSigned(-190)).toBeCloseTo(170);
    expect(wrapSigned(180)).toBeCloseTo(-180);
  });
});

describe("frame orientation", () => {
  const basis = observerBasis(-7, 45);

  it("(N, E, Z) is left-handed and (E, N, Z) right-handed", () => {
    expect(dot(cross(basis.north, basis.east), basis.zenith)).toBeCloseTo(-1, 12);
    expect(dot(cross(basis.east, basis.north), basis.zenith)).toBeCloseTo(1, 12);
  });

  it("the ecliptic frame is right-handed with its pole at alpha 18h, delta 90 - epsilon", () => {
    const f = eclipticFrame(EPS);
    expect(dot(cross(f.zero, f.increasing), f.pole)).toBeCloseTo(1, 12);
    const expected = starVector(270, 90 - EPS);
    expect(dot(f.pole, expected)).toBeCloseTo(1, 12);
  });

  it("the equatorial frame is right-handed", () => {
    const f = equatorialFrame();
    expect(dot(cross(f.zero, f.increasing), f.pole)).toBeCloseTo(1, 12);
  });

  it("points built on a frame read back the same coordinates", () => {
    for (const frame of [equatorialFrame(), eclipticFrame(EPS), horizontalFrame(basis)]) {
      const c = coordinatesIn(frame, pointOnFrame(frame, 123.4, -37.5));
      near(c.lonDeg, 123.4, 1e-9);
      near(c.latDeg, -37.5, 1e-9);
    }
  });

  it("the horizontal frame agrees with equation (4): same azimuth and altitude", () => {
    const s = starVector(STARS.sirius.raDeg, STARS.sirius.decDeg);
    const h = horizontalOf(s, basis);
    const c = coordinatesIn(horizontalFrame(basis), s);
    near(c.lonDeg, h.azDeg, 1e-9);
    near(c.latDeg, h.altDeg, 1e-9);
  });

  it("the ecliptic frame agrees with equation (5)", () => {
    const s = starVector(STARS.vega.raDeg, STARS.vega.decDeg);
    const e = eclipticOf(s, EPS);
    const c = coordinatesIn(eclipticFrame(EPS), s);
    near(c.lonDeg, e.lonDeg, 1e-9);
    near(c.latDeg, e.latDeg, 1e-9);
  });

  it("the celestial pole stands at altitude equal to the latitude", () => {
    for (const lat of [-7, 0, 30, 89]) {
      const b = observerBasis(lat, 123);
      near(horizontalOf([0, 0, 1], b).altDeg, lat, 1e-9);
    }
  });

  it("a star's altitude along its diurnal circle stays between phi + delta - 90 and the meridian altitude", () => {
    const { raDeg, decDeg } = STARS.sirius;
    const s = starVector(raDeg, decDeg);
    let max = -90;
    for (let m = 0; m < 1440; m += 5) max = Math.max(max, horizontalOf(s, observerBasis(-7, m / 4)).altDeg);
    near(max, meridianAltitudeDeg(-7, decDeg), 0.05);
  });
});

describe("world axes and projection", () => {
  const cam = (yawDeg: number, pitchDeg: number) => ({ yawDeg, pitchDeg });
  const basis = observerBasis(-7, 45);
  const check = (p: { x: number; y: number; depth: number }, x: number, y: number, depth: number) => {
    expect(p.x).toBeCloseTo(x, 12);
    expect(p.y).toBeCloseTo(y, 12);
    expect(p.depth).toBeCloseTo(depth, 12);
  };

  // Brief section 11, projection table (ground world: X east, Y north, Zw up).
  it.each([
    [0, 0, [1, 0, 0], 1, 0, 0],
    [0, 0, [0, 1, 0], 0, 0, 1],
    [0, 0, [0, 0, 1], 0, 1, 0],
    [90, 0, [0, 1, 0], 1, 0, 0],
    [90, 0, [1, 0, 0], 0, 0, -1],
    [0, 90, [0, 0, 1], 0, 0, -1],
    [0, 90, [0, 1, 0], 0, 1, 0],
  ] as const)("yaw %i pitch %i, world vector %j", (yaw, pitch, v, x, y, depth) => {
    check(project(v as unknown as Vec3, cam(yaw, pitch)), x, y, depth);
  });

  it("ground world: zenith up, east right, north away", () => {
    check(project(toWorld(basis.zenith, "ground", basis), cam(0, 0)), 0, 1, 0);
    check(project(toWorld(basis.east, "ground", basis), cam(0, 0)), 1, 0, 0);
    check(project(toWorld(basis.north, "ground", basis), cam(0, 0)), 0, 0, 1);
  });

  it("sky world: at zero yaw the vernal equinox faces the viewer, north is up, RA grows to the right", () => {
    check(project(toWorld([1, 0, 0], "sky", basis), cam(0, 0)), 0, 0, -1);
    check(project(toWorld([0, 0, 1], "sky", basis), cam(0, 0)), 0, 1, 0);
    check(project(toWorld([0, 1, 0], "sky", basis), cam(0, 0)), 1, 0, 0);
  });

  it("both world maps are proper rotations (they preserve handedness)", () => {
    const e: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (const world of ["sky", "ground"] as const) {
      const [a, b, c] = e.map((v) => toWorld(v, world, basis)) as [Vec3, Vec3, Vec3];
      expect(dot(cross(a, b), c)).toBeCloseTo(1, 12);
    }
  });
});

describe("great circles", () => {
  it("lie in the plane of their pole and close up", () => {
    const pole: Vec3 = [0.3, -0.5, 0.8];
    const n = length(pole);
    const unit: Vec3 = [pole[0] / n, pole[1] / n, pole[2] / n];
    const pts = greatCircle(unit, 180);
    expect(pts).toHaveLength(181);
    for (const p of pts) {
      expect(dot(p, unit)).toBeCloseTo(0, 12);
      expect(length(p)).toBeCloseTo(1, 12);
    }
    expect(pts[0]![0]).toBeCloseTo(pts[180]![0], 12);
    const [u1, u2] = circleBasis(unit);
    expect(dot(u1, u2)).toBeCloseTo(0, 12);
  });
});

describe("formatting", () => {
  it("formats right ascension, declination and hour angle like the brief", () => {
    expect(formatRaHms(101.2871)).toBe("06h 45m 09s");
    expect(formatDecDms(-16.7161)).toBe("-16° 42′ 58″");
    expect(formatDecDms(7.4071)).toBe("+07° 24′ 26″");
    expect(formatHourAngleHm(-56.2871)).toBe("-3h 45m");
    expect(formatRaHm(101.2871)).toBe("6h 45m");
  });

  it("carries rounding instead of printing 60 seconds or 24 hours", () => {
    expect(formatRaHms(359.99999)).toBe("00h 00m 00s");
    expect(formatDecDms(-0.99999)).toBe("-01° 00′ 00″");
    expect(formatSiderealHm(23.9999)).toBe("00:00");
  });

  it("formats rise and set times as hh:mm", () => {
    expect(formatSiderealHm(0.6116)).toBe("00:37");
    expect(formatSiderealHm(12.8934)).toBe("12:54");
  });

  it("names the compass point on a 16-point card (105.48 degrees is ESE)", () => {
    expect(compassOf(105.4843)).toBe("ESE");
    expect(compassOf(0)).toBe("N");
    expect(compassOf(359)).toBe("N");
    expect(compassOf(179.79)).toBe("S");
    expect(compassOf(253.15)).toBe("WSW");
  });
});
