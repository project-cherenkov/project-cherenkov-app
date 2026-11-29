// Turns a state into drawing primitives, in units of the sphere radius with y
// UP. No canvas here: the output is plain data, so the frame orientations, the
// depth handling and the stage rules can be tested without a DOM.

import { derive, type Derived } from "./derive";
import {
  coordinatesIn,
  dot,
  eclipticFrame,
  eclipticToEquatorial,
  equatorialFrame,
  formatFixed,
  formatRaHm,
  greatCircle,
  horizontalFrame,
  pointOnFrame,
  project,
  toWorld,
  type Camera,
  type Frame,
  type Vec3,
  type WorldKind,
} from "./physics-functions";
import type { FrameChoice, FrameId, StageId } from "./types";

// ---- Output types -----------------------------------------------------------

/** Meaning of a colour. The drawing code maps each role to a site theme token. */
export type Role = "horizon" | "equator" | "ecliptic" | "grid" | "ink" | "sun";
/** Line styles differ per frame, so colour is never the only carrier of meaning. */
export type Dash = "solid" | "long" | "dashdot" | "dotted";

export interface Pt {
  x: number;
  y: number;
}

export interface Run {
  pts: Pt[];
  /** Far side of the sphere (depth 0 or more): drawn at 35 percent opacity. */
  far: boolean;
  /** Below the horizon (diurnal circle only): drawn dashed. */
  below: boolean;
}

export interface Stroke {
  id: string;
  role: Role;
  dash: Dash;
  /** CSS pixels. */
  width: number;
  /** Extra opacity on top of the far-side fade (ghost frames use 0.35). */
  alpha: number;
  runs: Run[];
  label?: { text: string; anchors: Pt[] };
}

export type MarkKind = "dot" | "triangle" | "star" | "sun" | "observer" | "text";

export interface Mark {
  id: string;
  kind: MarkKind;
  role: Role;
  x: number;
  y: number;
  far: boolean;
  label?: string;
  /** For `text` marks the label IS the mark. Observer labels show only on hover. */
  hoverOnly?: boolean;
  priority: number;
}

export interface Scene {
  strokes: Stroke[];
  marks: Mark[];
  derived: Derived;
}

export interface SceneStrings {
  north: string;
  east: string;
  south: string;
  west: string;
  zenith: string;
  nadir: string;
  ncp: string;
  scp: string;
  horizon: string;
  celestialEquator: string;
  ecliptic: string;
  vernalEquinox: string;
  autumnalEquinox: string;
  northEclipticPole: string;
  meridian: string;
  diurnalCircle: string;
  sun: string;
  observer: string;
  farSide: string;
  /** Each holds a literal "{value}". */
  arcAlpha: string;
  arcDelta: string;
  arcAzimuth: string;
  arcAltitude: string;
  arcLambda: string;
  arcBeta: string;
}

export interface SceneInput {
  stage: StageId;
  world: WorldKind;
  frame: FrameChoice;
  raDeg: number;
  decDeg: number;
  starName: string;
  latDeg: number;
  lstMinutes: number;
  epsDeg: number;
  sunLambdaDeg: number;
  camera: Camera;
  showGrid: boolean;
  showArcs: boolean;
  showDiurnal: boolean;
  strings: SceneStrings;
  locale: string;
}

// ---- Stage rules ------------------------------------------------------------

export type FrameState = "active" | "ghost" | "off";

export interface Layout {
  frames: Record<FrameId, FrameState>;
  observer: boolean;
  hourCircle: boolean;
  verticalCircle: boolean;
  diurnalAllowed: boolean;
  sun: boolean;
  equatorPoles: boolean;
}

/** What each stage draws (brief section 4.3, "Frame emphasis by stage"). */
export function layoutFor(stage: StageId, frame: FrameChoice): Layout {
  const pick = (active: FrameId): Record<FrameId, FrameState> => ({
    equatorial: active === "equatorial" ? "active" : "ghost",
    horizontal: active === "horizontal" ? "active" : "ghost",
    ecliptic: active === "ecliptic" ? "active" : "ghost",
  });
  const none = { hourCircle: false, verticalCircle: false, diurnalAllowed: false, sun: false };
  switch (stage) {
    case "equatorial":
      return {
        ...none,
        frames: { equatorial: "active", horizontal: "off", ecliptic: "off" },
        observer: false,
        hourCircle: true,
        equatorPoles: true,
      };
    case "horizontal":
      return {
        ...none,
        frames: { equatorial: "ghost", horizontal: "active", ecliptic: "off" },
        observer: true,
        verticalCircle: true,
        diurnalAllowed: true,
        equatorPoles: true,
      };
    case "ecliptic":
      return {
        ...none,
        frames: { equatorial: "ghost", horizontal: "off", ecliptic: "active" },
        observer: false,
        sun: true,
        equatorPoles: false,
      };
    case "compare":
      return {
        ...none,
        frames:
          frame === "all"
            ? { equatorial: "active", horizontal: "active", ecliptic: "active" }
            : pick(frame),
        observer: true,
        hourCircle: true,
        verticalCircle: true,
        diurnalAllowed: true,
        equatorPoles: frame === "all" || frame === "equatorial",
      };
    case "overview":
    default: {
      const active: FrameId = frame === "all" ? "equatorial" : frame;
      return { ...none, frames: pick(active), observer: true, equatorPoles: active === "equatorial" };
    }
  }
}

// ---- Polylines with depth handling -------------------------------------------

interface Sample {
  x: number;
  y: number;
  d: number;
  u: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpSample = (a: Sample, b: Sample, t: number): Sample => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  d: lerp(a.d, b.d, t),
  u: lerp(a.u, b.u, t),
});

/**
 * Splits a polyline into runs by the sign of depth (far side or near side) and
 * of u (above or below the horizon). Segments are cut exactly where a sign
 * changes, so a circle crossing the sphere's outline has no gap.
 */
export function splitRuns(samples: Sample[]): Run[] {
  const runs: Run[] = [];
  let current: Run | null = null;
  for (let i = 0; i + 1 < samples.length; i++) {
    const a = samples[i]!;
    const b = samples[i + 1]!;
    const cuts = [0, 1];
    if (a.d < 0 !== b.d < 0) cuts.push(a.d / (a.d - b.d));
    if (a.u < 0 !== b.u < 0) cuts.push(a.u / (a.u - b.u));
    cuts.sort((p, q) => p - q);
    for (let k = 0; k + 1 < cuts.length; k++) {
      const p = lerpSample(a, b, cuts[k]!);
      const q = lerpSample(a, b, cuts[k + 1]!);
      if (cuts[k + 1]! - cuts[k]! < 1e-12) continue;
      const far = (p.d + q.d) / 2 >= 0;
      const below = (p.u + q.u) / 2 < 0;
      if (!current || current.far !== far || current.below !== below) {
        current = { pts: [{ x: p.x, y: p.y }], far, below };
        runs.push(current);
      }
      current.pts.push({ x: q.x, y: q.y });
    }
  }
  return runs;
}

/** Candidate spots for a label on a polyline: its right-most, left-most and top-most near-side points. */
function anchorsOf(runs: Run[]): Pt[] {
  const near = runs.filter((r) => !r.far).flatMap((r) => r.pts);
  const pool = near.length > 0 ? near : runs.flatMap((r) => r.pts);
  if (pool.length === 0) return [];
  const best = (score: (p: Pt) => number) => pool.reduce((m, p) => (score(p) > score(m) ? p : m), pool[0]!);
  return [best((p) => p.x), best((p) => -p.x), best((p) => p.y), best((p) => -p.y)];
}

// ---- Builder ----------------------------------------------------------------

const GRID_STEP_DEG = 30;
const ARC_STEP_DEG = 2;
const EPS_UNDEFINED = 1e-9;

export function buildScene(input: SceneInput): Scene {
  const { stage, world, camera, strings, locale } = input;
  const layout = layoutFor(stage, input.frame);
  const derived = derive(input);
  const { basis, star } = derived;
  const eqFrame = equatorialFrame();
  const eclFrame = eclipticFrame(input.epsDeg);
  const horFrame = horizontalFrame(basis);
  const frames: Record<FrameId, Frame> = { equatorial: eqFrame, horizontal: horFrame, ecliptic: eclFrame };

  const strokes: Stroke[] = [];
  const marks: Mark[] = [];

  const at = (v: Vec3) => project(toWorld(v, world, basis), camera);
  const sampleOf = (v: Vec3, withAltitude: boolean): Sample => {
    const p = at(v);
    return { x: p.x, y: p.y, d: p.depth, u: withAltitude ? dot(v, basis.zenith) : 1 };
  };
  const runsOf = (vs: Vec3[], withAltitude = false) => splitRuns(vs.map((v) => sampleOf(v, withAltitude)));
  const addMark = (m: Omit<Mark, "x" | "y" | "far">, v: Vec3) => {
    const p = at(v);
    marks.push({ ...m, x: p.x, y: p.y, far: p.depth >= 0 });
  };

  const roleOf: Record<FrameId, Role> = { equatorial: "equator", horizontal: "horizon", ecliptic: "ecliptic" };
  const dashOf: Record<FrameId, Dash> = { equatorial: "long", horizontal: "solid", ecliptic: "dashdot" };
  const nameOf: Record<FrameId, string> = {
    equatorial: strings.celestialEquator,
    horizontal: strings.horizon,
    ecliptic: strings.ecliptic,
  };

  const frameCircle = (f: Frame, lonOrLat: "lat0" | { lon: number }, count = 180): Vec3[] => {
    const out: Vec3[] = [];
    for (let i = 0; i <= count; i++) {
      const t = (360 * i) / count;
      out.push(lonOrLat === "lat0" ? pointOnFrame(f, t, 0) : pointOnFrame(f, lonOrLat.lon, t));
    }
    return out;
  };
  const smallCircle = (f: Frame, latDeg: number, count = 120): Vec3[] =>
    Array.from({ length: count + 1 }, (_, i) => pointOnFrame(f, (360 * i) / count, latDeg));

  const activeFrames = (Object.keys(layout.frames) as FrameId[]).filter((id) => layout.frames[id] === "active");
  const ghostFrames = (Object.keys(layout.frames) as FrameId[]).filter((id) => layout.frames[id] === "ghost");
  const singleActive = activeFrames.length === 1 ? activeFrames[0]! : null;

  // 1. Reference circles: active at 2 px, ghosts at 1 px and 35 percent.
  for (const id of [...ghostFrames, ...activeFrames]) {
    const active = layout.frames[id] === "active";
    const runs = runsOf(frameCircle(frames[id], "lat0"));
    strokes.push({
      id: `ref-${id}`,
      role: roleOf[id],
      dash: dashOf[id],
      width: active ? 2 : 1,
      alpha: active ? 1 : 0.35,
      runs,
      label: { text: nameOf[id], anchors: anchorsOf(runs) },
    });
  }

  // 2. Grid of the single active frame: great circles through its poles every
  //    30 degrees of longitude, small circles every 30 degrees of latitude.
  if (input.showGrid && singleActive) {
    const f = frames[singleActive];
    for (let lon = 0; lon < 180; lon += GRID_STEP_DEG) {
      strokes.push({ id: `grid-lon-${lon}`, role: "grid", dash: "solid", width: 1, alpha: 1, runs: runsOf(frameCircle(f, { lon })) });
    }
    for (let lat = -90 + GRID_STEP_DEG; lat < 90; lat += GRID_STEP_DEG) {
      if (lat === 0) continue;
      strokes.push({ id: `grid-lat-${lat}`, role: "grid", dash: "solid", width: 1, alpha: 1, runs: runsOf(smallCircle(f, lat)) });
    }
  }

  // 3. Meridian and diurnal circle (the toggle controls both).
  if (layout.diurnalAllowed && input.showDiurnal) {
    const meridianRuns = runsOf(greatCircle(basis.east));
    strokes.push({
      id: "meridian",
      role: "ink",
      dash: "dotted",
      width: 1,
      alpha: 1,
      runs: meridianRuns,
      label: { text: strings.meridian, anchors: anchorsOf(meridianRuns) },
    });
    const diurnal: Vec3[] = [];
    for (let a = 0; a <= 360 + 1e-9; a += 1.5) diurnal.push(starAt(a, input.decDeg));
    const runs = runsOf(diurnal, true);
    strokes.push({
      id: "diurnal",
      role: "ink",
      dash: "solid",
      width: 1.5,
      alpha: 1,
      runs,
      label: { text: strings.diurnalCircle, anchors: anchorsOf(runs) },
    });
  }

  // 4. Hour circle (constant right ascension) and vertical circle (constant azimuth).
  const eqCoords = coordinatesIn(eqFrame, star);
  const horCoords = coordinatesIn(horFrame, star);
  const eclCoords = coordinatesIn(eclFrame, star);
  if (layout.hourCircle && eqCoords.longitudeDefined) {
    strokes.push({ id: "hour-circle", role: "equator", dash: "solid", width: 1, alpha: 1, runs: runsOf(frameCircle(eqFrame, { lon: eqCoords.lonDeg })) });
  }
  if (layout.verticalCircle && horCoords.longitudeDefined) {
    strokes.push({ id: "vertical-circle", role: "horizon", dash: "solid", width: 1, alpha: 1, runs: runsOf(frameCircle(horFrame, { lon: horCoords.lonDeg })) });
  }

  // 5. Measured arcs: along the reference circle from the zero point to the
  //    foot of the star's circle, then up that circle to the star.
  if (input.showArcs) {
    const arcFor = (id: FrameId) => {
      const f = frames[id];
      const c = id === "equatorial" ? eqCoords : id === "horizontal" ? horCoords : eclCoords;
      if (!c.longitudeDefined) return; // at a pole of the frame the longitude arc has no meaning
      const fmt = (value: number) => `${formatFixed(value, 2, locale)}°`;
      const text =
        id === "equatorial"
          ? [strings.arcAlpha.replace("{value}", formatRaHm(c.lonDeg)), strings.arcDelta.replace("{value}", fmt(c.latDeg))]
          : id === "horizontal"
            ? [strings.arcAzimuth.replace("{value}", fmt(c.lonDeg)), strings.arcAltitude.replace("{value}", fmt(c.latDeg))]
            : [strings.arcLambda.replace("{value}", fmt(c.lonDeg)), strings.arcBeta.replace("{value}", fmt(c.latDeg))];
      const role = roleOf[id];
      if (c.lonDeg > EPS_UNDEFINED) {
        const n = Math.max(2, Math.ceil(c.lonDeg / ARC_STEP_DEG));
        const vs = Array.from({ length: n + 1 }, (_, i) => pointOnFrame(f, (c.lonDeg * i) / n, 0));
        const runs = runsOf(vs);
        strokes.push({ id: `arc-lon-${id}`, role, dash: "solid", width: 3, alpha: 1, runs, label: { text: text[0]!, anchors: [midpoint(runs)] } });
      }
      if (Math.abs(c.latDeg) > EPS_UNDEFINED) {
        const n = Math.max(2, Math.ceil(Math.abs(c.latDeg) / ARC_STEP_DEG));
        const vs = Array.from({ length: n + 1 }, (_, i) => pointOnFrame(f, c.lonDeg, (c.latDeg * i) / n));
        const runs = runsOf(vs);
        strokes.push({ id: `arc-lat-${id}`, role, dash: "solid", width: 3, alpha: 1, runs, label: { text: text[1]!, anchors: [midpoint(runs)] } });
      }
    };
    for (const id of activeFrames) arcFor(id);
  }

  // 6. Frame furniture: poles, zero points, cardinal points.
  const equinoxes = layout.frames.equatorial === "active" || layout.frames.ecliptic === "active";
  if (equinoxes) {
    addMark({ id: "vernal", kind: "dot", role: "ink", label: strings.vernalEquinox, priority: 40 }, [1, 0, 0]);
    addMark({ id: "autumnal", kind: "dot", role: "ink", label: strings.autumnalEquinox, priority: 30 }, [-1, 0, 0]);
  }
  if (layout.equatorPoles) {
    addMark({ id: "ncp", kind: "dot", role: "equator", label: strings.ncp, priority: 50 }, [0, 0, 1]);
    addMark({ id: "scp", kind: "dot", role: "equator", label: strings.scp, priority: 45 }, [0, 0, -1]);
  }
  if (layout.frames.ecliptic === "active") {
    addMark({ id: "necp", kind: "dot", role: "ecliptic", label: strings.northEclipticPole, priority: 35 }, eclFrame.pole);
    addMark({ id: "secp", kind: "dot", role: "ecliptic", priority: 0 }, [-eclFrame.pole[0], -eclFrame.pole[1], -eclFrame.pole[2]]);
  }
  if (layout.frames.horizontal === "active") {
    addMark({ id: "zenith", kind: "triangle", role: "horizon", label: strings.zenith, priority: 55 }, basis.zenith);
    addMark({ id: "nadir", kind: "triangle", role: "horizon", label: strings.nadir, priority: 25 }, [-basis.zenith[0], -basis.zenith[1], -basis.zenith[2]]);
    const cardinal: [string, number, string][] = [["N", 0, strings.north], ["E", 90, strings.east], ["S", 180, strings.south], ["W", 270, strings.west]];
    for (const [id, lon, text] of cardinal) {
      addMark({ id: `card-${id}`, kind: "text", role: "horizon", label: text, priority: 60 }, pointOnFrame(horFrame, lon, 0));
    }
  }
  if (layout.observer) {
    marks.push({ id: "observer", kind: "observer", role: "ink", x: 0, y: 0, far: false, label: strings.observer, hoverOnly: true, priority: 10 });
  }

  // 7. The Sun, on the ecliptic.
  if (layout.sun) {
    addMark({ id: "sun", kind: "sun", role: "sun", label: strings.sun, priority: 70 }, eclipticToEquatorial(input.sunLambdaDeg, 0, input.epsDeg));
  }

  // 8. The star, last so it sits on top.
  {
    const p = at(star);
    const far = p.depth >= 0;
    marks.push({
      id: "star",
      kind: "star",
      role: "ink",
      x: p.x,
      y: p.y,
      far,
      label: far ? `${input.starName} ${strings.farSide}` : input.starName,
      priority: 100,
    });
  }

  return { strokes, marks, derived };

  function starAt(raDeg: number, decDeg: number): Vec3 {
    const a = (raDeg * Math.PI) / 180;
    const d = (decDeg * Math.PI) / 180;
    return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
  }
}

function midpoint(runs: Run[]): Pt {
  const pts = runs.flatMap((r) => r.pts);
  return pts[Math.floor(pts.length / 2)] ?? { x: 0, y: 0 };
}
