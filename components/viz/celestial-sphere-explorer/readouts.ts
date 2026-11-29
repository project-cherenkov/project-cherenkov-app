// The numbers beside the canvas, per stage (brief section 8). Pure: the
// component only renders what this returns.

import type { Derived } from "./derive";
import {
  compassOf,
  formatDecDms,
  formatFixed,
  formatHourAngleHm,
  formatRaHms,
  formatSiderealHm,
} from "./physics-functions";
import type { StageId } from "./types";

export interface ReadoutRow {
  id: string;
  label: string;
  value: string;
  /** Raw number behind the value; a change of more than 1e-9 triggers the highlight. */
  raw: number | string;
  /** A short notice shown under the value ("Below the horizon"). */
  notice?: string;
}

export interface ReadoutGroup {
  id: "equatorial" | "horizontal" | "ecliptic" | "sun";
  title: string;
  /** compare stage only: says whether the group depends on the observer. */
  tag?: string;
  rows: ReadoutRow[];
}

export interface ReadoutStrings {
  groupEquatorial: string;
  groupHorizontal: string;
  groupEcliptic: string;
  rightAscension: string;
  declination: string;
  hourAngle: string;
  altitude: string;
  azimuth: string;
  eclipticLongitude: string;
  eclipticLatitude: string;
  meridianAltitude: string;
  risesAt: string;
  setsAt: string;
  sun: string;
  eastOfMeridian: string;
  westOfMeridian: string;
  belowHorizon: string;
  neverRises: string;
  neverSets: string;
  staysOnHorizon: string;
  undefinedValue: string;
  sameForEveryone: string;
  dependsOnObserver: string;
}

const deg = (value: number, locale: string, decimals = 2) => `${formatFixed(value, decimals, locale)}°`;

export function buildReadouts(stage: StageId, d: Derived, raDeg: number, decDeg: number, locale: string, s: ReadoutStrings): ReadoutGroup[] {
  const showObserver = stage === "overview" || stage === "horizontal" || stage === "compare";
  const showEcliptic = stage !== "equatorial";
  const withHourAngle = stage === "horizontal" || stage === "compare";
  const withRiseSet = stage === "horizontal" || stage === "compare";
  const compare = stage === "compare";
  const groups: ReadoutGroup[] = [];

  groups.push({
    id: "equatorial",
    title: s.groupEquatorial,
    tag: compare ? s.sameForEveryone : undefined,
    rows: [
      {
        id: "ra",
        label: s.rightAscension,
        value: d.raDefined ? `${formatRaHms(raDeg)} (${deg(raDeg, locale)})` : s.undefinedValue,
        raw: d.raDefined ? raDeg : "undefined",
      },
      { id: "dec", label: s.declination, value: `${formatDecDms(decDeg)} (${deg(decDeg, locale)})`, raw: decDeg },
    ],
  });

  if (showObserver) {
    const rows: ReadoutRow[] = [];
    if (withHourAngle) {
      const h = d.hourAngleDeg;
      const side = h < 0 ? s.eastOfMeridian : h > 0 ? s.westOfMeridian : "";
      rows.push({
        id: "hourAngle",
        label: s.hourAngle,
        value: `${formatHourAngleHm(h)} (${deg(h, locale)})${side ? ` ${side}` : ""}`,
        raw: h,
      });
    }
    const alt = d.horizontal.altDeg;
    rows.push({
      id: "altitude",
      label: s.altitude,
      value: deg(alt, locale),
      raw: alt,
      notice: alt < 0 ? s.belowHorizon : undefined,
    });
    rows.push({
      id: "azimuth",
      label: s.azimuth,
      value: d.horizontal.azimuthDefined ? `${deg(d.horizontal.azDeg, locale)} (${compassOf(d.horizontal.azDeg)})` : s.undefinedValue,
      raw: d.horizontal.azimuthDefined ? d.horizontal.azDeg : "undefined",
    });
    if (withRiseSet) {
      rows.push({ id: "meridianAltitude", label: s.meridianAltitude, value: deg(d.meridianAltitudeDeg, locale), raw: d.meridianAltitudeDeg });
      const r = d.riseSet;
      if (r.kind === "normal") {
        rows.push({
          id: "rises",
          label: s.risesAt,
          value: `${formatSiderealHm(r.riseHours)} (A ${deg(r.riseAzDeg, locale)})`,
          raw: r.riseHours,
        });
        rows.push({
          id: "sets",
          label: s.setsAt,
          value: `${formatSiderealHm(r.setHours)} (A ${deg(r.setAzDeg, locale)})`,
          raw: r.setHours,
        });
      } else if (r.kind === "never-rises") {
        rows.push({ id: "rises", label: s.risesAt, value: s.neverRises, raw: "never" });
      } else if (r.kind === "never-sets") {
        rows.push({ id: "sets", label: s.setsAt, value: s.neverSets, raw: "never" });
      } else {
        rows.push({ id: "rises", label: s.risesAt, value: s.staysOnHorizon, raw: "horizon" });
      }
    }
    groups.push({ id: "horizontal", title: s.groupHorizontal, tag: compare ? s.dependsOnObserver : undefined, rows });
  }

  if (showEcliptic) {
    groups.push({
      id: "ecliptic",
      title: s.groupEcliptic,
      tag: compare ? s.sameForEveryone : undefined,
      rows: [
        {
          id: "lambda",
          label: s.eclipticLongitude,
          value: d.ecliptic.longitudeDefined ? deg(d.ecliptic.lonDeg, locale) : s.undefinedValue,
          raw: d.ecliptic.longitudeDefined ? d.ecliptic.lonDeg : "undefined",
        },
        { id: "beta", label: s.eclipticLatitude, value: deg(d.ecliptic.latDeg, locale), raw: d.ecliptic.latDeg },
      ],
    });
  }

  if (stage === "ecliptic") {
    groups.push({
      id: "sun",
      title: s.sun,
      rows: [
        {
          id: "sun",
          label: s.sun,
          value: `α ${deg(d.sun.raDeg, locale)}, δ ${deg(d.sun.decDeg, locale)}`,
          raw: `${d.sun.raDeg}/${d.sun.decDeg}`,
        },
      ],
    });
  }
  return groups;
}

/** Notices that explain an undefined or unusual value (brief section 9). */
export type NoticeId = "raUndefined" | "azimuthUndefined" | "longitudeUndefined" | "geographicPole";

export function activeNotices(stage: StageId, d: Derived): NoticeId[] {
  const out: NoticeId[] = [];
  const observer = stage === "overview" || stage === "horizontal" || stage === "compare";
  if (!d.raDefined) out.push("raUndefined");
  if (observer && !d.horizontal.azimuthDefined) out.push("azimuthUndefined");
  if (stage !== "equatorial" && !d.ecliptic.longitudeDefined) out.push("longitudeUndefined");
  if (observer && d.atGeographicPole) out.push("geographicPole");
  return out;
}
