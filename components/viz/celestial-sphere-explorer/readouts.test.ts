import { describe, expect, it } from "vitest";

import { derive } from "./derive";
import { activeNotices, buildReadouts, type ReadoutStrings } from "./readouts";
import { STARS } from "./physics-functions";
import en from "../../../messages/en";

const strings: ReadoutStrings = {
  groupEquatorial: "Equatorial", groupHorizontal: "Horizontal", groupEcliptic: "Ecliptic",
  rightAscension: "Right ascension", declination: "Declination", hourAngle: "Hour angle", altitude: "Altitude",
  azimuth: "Azimuth", eclipticLongitude: "Ecliptic longitude", eclipticLatitude: "Ecliptic latitude",
  meridianAltitude: "Meridian altitude", risesAt: "Rises at", setsAt: "Sets at", sun: "Sun",
  eastOfMeridian: "east of meridian", westOfMeridian: "west of meridian", belowHorizon: "Below the horizon",
  neverRises: "Never rises", neverSets: "Never sets", staysOnHorizon: "Stays on the horizon", undefinedValue: "undefined",
  sameForEveryone: "Same for every observer and time", dependsOnObserver: "Depends on latitude and sidereal time",
};

const sirius = (patch: Partial<Parameters<typeof derive>[0]> = {}) =>
  derive({ raDeg: STARS.sirius.raDeg, decDeg: STARS.sirius.decDeg, latDeg: -7, lstMinutes: 180, epsDeg: 23.44, sunLambdaDeg: 45, ...patch });

function rows(stage: Parameters<typeof buildReadouts>[0], d = sirius(), ra = STARS.sirius.raDeg, dec = STARS.sirius.decDeg) {
  const groups = buildReadouts(stage, d, ra, dec, "en", strings);
  return Object.fromEntries(groups.flatMap((g) => g.rows.map((r) => [r.id, r])));
}

describe("readouts for Sirius at latitude -7, sidereal time 3h00m (the worked example)", () => {
  const r = rows("horizontal");
  it("matches the formats printed in the brief", () => {
    expect(r.ra!.value).toBe("06h 45m 09s (101.29°)");
    expect(r.dec!.value).toBe("-16° 42′ 58″ (-16.72°)");
    expect(r.hourAngle!.value).toBe("-3h 45m (-56.29°) east of meridian");
    expect(r.altitude!.value).toBe("34.24°");
    expect(r.azimuth!.value).toBe("105.48° (ESE)");
    expect(r.lambda!.value).toBe("104.08°");
    expect(r.beta!.value).toBe("-39.61°");
    expect(r.meridianAltitude!.value).toBe("80.28°");
    expect(r.rises!.value).toBe("00:37 (A 106.85°)");
    expect(r.sets!.value).toBe("12:54 (A 253.15°)");
  });
});

describe("readouts per stage", () => {
  it("equatorial shows only right ascension and declination", () => {
    expect(Object.keys(rows("equatorial"))).toEqual(["ra", "dec"]);
  });

  it("overview shows the three systems without hour angle, meridian altitude or rise and set", () => {
    const keys = Object.keys(rows("overview"));
    expect(keys).toEqual(expect.arrayContaining(["ra", "dec", "altitude", "azimuth", "lambda", "beta"]));
    expect(keys).not.toContain("hourAngle");
    expect(keys).not.toContain("rises");
  });

  it("ecliptic shows the Sun and no horizontal values", () => {
    const keys = Object.keys(rows("ecliptic"));
    expect(keys).toContain("sun");
    expect(keys).not.toContain("altitude");
    expect(rows("ecliptic").sun!.value).toBe("α 42.54°, δ 16.34°");
  });

  it("compare tags each group", () => {
    const groups = buildReadouts("compare", sirius(), STARS.sirius.raDeg, STARS.sirius.decDeg, "en", strings);
    expect(groups.map((g) => [g.id, g.tag])).toEqual([
      ["equatorial", "Same for every observer and time"],
      ["horizontal", "Depends on latitude and sidereal time"],
      ["ecliptic", "Same for every observer and time"],
    ]);
  });

  it("only the horizontal values change with sidereal time", () => {
    const a = rows("compare", sirius({ lstMinutes: 180 }));
    const b = rows("compare", sirius({ lstMinutes: 600 }));
    for (const key of ["ra", "dec", "lambda", "beta"]) expect(b[key]!.raw).toBe(a[key]!.raw);
    for (const key of ["hourAngle", "altitude", "azimuth"]) expect(b[key]!.raw).not.toBe(a[key]!.raw);
  });
});

describe("notices and edge cases", () => {
  it("flags a negative altitude", () => {
    const r = rows("horizontal", sirius({ latDeg: 30, lstMinutes: 0 }));
    expect(r.altitude!.notice).toBe("Below the horizon");
    expect(r.azimuth!.value).toBe("99.39° (E)");
  });

  it("Polaris at latitude -7 never rises and has no set time row", () => {
    const d = derive({ raDeg: STARS.polaris.raDeg, decDeg: STARS.polaris.decDeg, latDeg: -7, lstMinutes: 0, epsDeg: 23.44, sunLambdaDeg: 45 });
    const r = rows("horizontal", d, STARS.polaris.raDeg, STARS.polaris.decDeg);
    expect(r.rises!.value).toBe("Never rises");
    expect(r.sets).toBeUndefined();
  });

  it("a circumpolar star never sets", () => {
    const d = derive({ raDeg: STARS.polaris.raDeg, decDeg: STARS.polaris.decDeg, latDeg: 40, lstMinutes: 0, epsDeg: 23.44, sunLambdaDeg: 45 });
    expect(rows("horizontal", d, STARS.polaris.raDeg, STARS.polaris.decDeg).sets!.value).toBe("Never sets");
  });

  it("declination 90: right ascension reads undefined and the notice appears", () => {
    const d = derive({ raDeg: 10, decDeg: 90, latDeg: -7, lstMinutes: 180, epsDeg: 23.44, sunLambdaDeg: 45 });
    expect(rows("equatorial", d, 10, 90).ra!.value).toBe("undefined");
    expect(activeNotices("equatorial", d)).toContain("raUndefined");
  });

  it("zenith: azimuth undefined; ecliptic pole: longitude undefined; latitude 90: the pole notice", () => {
    const zenith = derive({ raDeg: 45, decDeg: -7, latDeg: -7, lstMinutes: 180, epsDeg: 23.44, sunLambdaDeg: 45 });
    expect(activeNotices("horizontal", zenith)).toContain("azimuthUndefined");
    const pole = derive({ raDeg: 270, decDeg: 90 - 23.44, latDeg: -7, lstMinutes: 180, epsDeg: 23.44, sunLambdaDeg: 45 });
    expect(activeNotices("overview", pole)).toContain("longitudeUndefined");
    expect(activeNotices("equatorial", pole)).not.toContain("longitudeUndefined");
    expect(activeNotices("horizontal", sirius({ latDeg: 90 }))).toContain("geographicPole");
    expect(activeNotices("equatorial", sirius({ latDeg: 90 }))).not.toContain("geographicPole");
  });

  it("every string this engine uses exists in the English catalogue", () => {
    const viz = (en as { viz: Record<string, string> }).viz;
    const keys = [
      "celestialRightAscension", "celestialDeclination", "celestialHourAngle", "celestialAltitude", "celestialAzimuth",
      "celestialEclipticLongitude", "celestialEclipticLatitude", "celestialMeridianAltitude", "celestialRisesAt",
      "celestialSetsAt", "celestialNeverRises", "celestialNeverSets", "celestialBelowHorizon", "celestialTagSame", "celestialTagDepends",
    ];
    for (const key of keys) expect(viz[key], key).toBeTruthy();
    expect(viz.celestialNeverRises).toBe(strings.neverRises);
    expect(viz.celestialTagDepends).toBe(strings.dependsOnObserver);
  });
});
