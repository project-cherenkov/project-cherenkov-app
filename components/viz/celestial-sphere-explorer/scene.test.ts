import { describe, expect, it } from "vitest";

import { buildScene, layoutFor, splitRuns, type SceneInput, type SceneStrings } from "./scene";
import { STARS, coordinatesIn, horizontalFrame, observerBasis, starVector } from "./physics-functions";
import { resolveStage, STAGE_IDS, type StageId } from "./types";

const strings: SceneStrings = {
  north: "N", east: "E", south: "S", west: "W", zenith: "Zenith", nadir: "Nadir", ncp: "NCP", scp: "SCP",
  horizon: "Horizon", celestialEquator: "Celestial equator", ecliptic: "Ecliptic", vernalEquinox: "γ (vernal equinox)",
  autumnalEquinox: "Autumnal equinox", northEclipticPole: "North ecliptic pole", meridian: "Meridian",
  diurnalCircle: "Diurnal circle", sun: "Sun", observer: "Observer", farSide: "(far side)",
  arcAlpha: "α = {value}", arcDelta: "δ = {value}", arcAzimuth: "A = {value}", arcAltitude: "a = {value}",
  arcLambda: "λ = {value}", arcBeta: "β = {value}",
};

function input(stage: StageId, patch: Partial<SceneInput> = {}): SceneInput {
  const world = stage === "equatorial" || stage === "ecliptic" ? "sky" : "ground";
  return {
    stage,
    world,
    frame: stage === "compare" ? "all" : stage === "horizontal" ? "horizontal" : stage === "ecliptic" ? "ecliptic" : "equatorial",
    raDeg: STARS.sirius.raDeg,
    decDeg: STARS.sirius.decDeg,
    starName: "Sirius",
    latDeg: -7,
    lstMinutes: 180,
    epsDeg: 23.44,
    sunLambdaDeg: 45,
    camera: { yawDeg: -35, pitchDeg: 25 },
    showGrid: true,
    showArcs: true,
    showDiurnal: true,
    strings,
    locale: "en",
    ...patch,
  };
}

const ids = (stage: StageId, patch?: Partial<SceneInput>) => buildScene(input(stage, patch)).strokes.map((s) => s.id);
const markIds = (stage: StageId, patch?: Partial<SceneInput>) => buildScene(input(stage, patch)).marks.map((m) => m.id);

describe("splitRuns", () => {
  const s = (x: number, d: number, u = 1) => ({ x, y: 0, d, u });

  it("cuts exactly where depth changes sign, so the two runs share the crossing point", () => {
    const runs = splitRuns([s(0, -1), s(1, 1)]);
    expect(runs).toHaveLength(2);
    expect(runs[0]).toMatchObject({ far: false });
    expect(runs[1]).toMatchObject({ far: true });
    expect(runs[0]!.pts.at(-1)!.x).toBeCloseTo(0.5);
    expect(runs[1]!.pts[0]!.x).toBeCloseTo(0.5);
  });

  it("treats depth 0 as the far side and separates below-horizon runs", () => {
    expect(splitRuns([s(0, 0), s(1, 0.2)])[0]!.far).toBe(true);
    const runs = splitRuns([s(0, -1, 1), s(1, -1, -1), s(2, -1, -1)]);
    expect(runs.map((r) => r.below)).toEqual([false, true]);
  });

  it("returns nothing for fewer than two samples", () => {
    expect(splitRuns([])).toEqual([]);
    expect(splitRuns([s(0, 1)])).toEqual([]);
  });
});

describe("stage layouts (brief section 4.3)", () => {
  it("equatorial: the equator only, no ghost frames", () => {
    expect(layoutFor("equatorial", "equatorial").frames).toEqual({ equatorial: "active", horizontal: "off", ecliptic: "off" });
  });

  it("horizontal: horizon active, equator ghosted, ecliptic not drawn", () => {
    expect(layoutFor("horizontal", "horizontal").frames).toEqual({ equatorial: "ghost", horizontal: "active", ecliptic: "off" });
  });

  it("ecliptic: ecliptic active, equator ghosted, horizon not drawn", () => {
    expect(layoutFor("ecliptic", "ecliptic").frames).toEqual({ equatorial: "ghost", horizontal: "off", ecliptic: "active" });
  });

  it("overview follows the frame selector and ghosts the others", () => {
    expect(layoutFor("overview", "ecliptic").frames).toEqual({ equatorial: "ghost", horizontal: "ghost", ecliptic: "active" });
  });

  it("compare 'all' draws the three frames at full strength", () => {
    expect(Object.values(layoutFor("compare", "all").frames)).toEqual(["active", "active", "active"]);
    expect(layoutFor("compare", "horizontal").frames.equatorial).toBe("ghost");
  });
});

describe("what each stage draws", () => {
  it("horizontal: diurnal circle, meridian, vertical circle, grid; no hour circle, no ecliptic", () => {
    const got = ids("horizontal");
    expect(got).toEqual(expect.arrayContaining(["diurnal", "meridian", "vertical-circle", "ref-horizontal", "ref-equatorial"]));
    expect(got).not.toContain("hour-circle");
    expect(got).not.toContain("ref-ecliptic");
    expect(got.some((i) => i.startsWith("grid-"))).toBe(true);
  });

  it("equatorial: hour circle and the right ascension and declination arcs, nothing about the observer", () => {
    const got = ids("equatorial");
    expect(got).toEqual(expect.arrayContaining(["hour-circle", "arc-lon-equatorial", "arc-lat-equatorial"]));
    expect(got).not.toContain("diurnal");
    expect(got).not.toContain("ref-horizontal");
    expect(markIds("equatorial")).not.toContain("observer");
  });

  it("ecliptic: the Sun is on the ecliptic and no horizon is drawn", () => {
    expect(markIds("ecliptic")).toContain("sun");
    expect(ids("ecliptic")).not.toContain("ref-horizontal");
    expect(markIds("compare")).not.toContain("sun");
  });

  it("compare 'all': six arcs, no grid, all three reference circles", () => {
    const got = ids("compare");
    expect(got.filter((i) => i.startsWith("arc-"))).toHaveLength(6);
    expect(got.some((i) => i.startsWith("grid-"))).toBe(false);
    expect(got).toEqual(expect.arrayContaining(["ref-equatorial", "ref-horizontal", "ref-ecliptic", "hour-circle", "vertical-circle"]));
  });

  it("the toggles hide the grid, the arcs, and the diurnal circle with the meridian", () => {
    expect(ids("horizontal", { showGrid: false }).some((i) => i.startsWith("grid-"))).toBe(false);
    expect(ids("horizontal", { showArcs: false }).some((i) => i.startsWith("arc-"))).toBe(false);
    const off = ids("horizontal", { showDiurnal: false });
    expect(off).not.toContain("diurnal");
    expect(off).not.toContain("meridian");
  });

  it("the grid has 30 degree spacing: 6 longitude circles and 4 latitude circles", () => {
    const grid = ids("equatorial").filter((i) => i.startsWith("grid-"));
    expect(grid.filter((i) => i.startsWith("grid-lon"))).toHaveLength(6);
    expect(grid.filter((i) => i.startsWith("grid-lat"))).toHaveLength(4);
  });

  it("ghost frames are 1 px at 35 percent, active frames 2 px; frames differ in line style", () => {
    const scene = buildScene(input("horizontal"));
    const ghost = scene.strokes.find((s) => s.id === "ref-equatorial")!;
    const active = scene.strokes.find((s) => s.id === "ref-horizontal")!;
    expect([ghost.width, ghost.alpha]).toEqual([1, 0.35]);
    expect([active.width, active.alpha]).toEqual([2, 1]);
    const compare = buildScene(input("compare"));
    const dash = (id: string) => compare.strokes.find((s) => s.id === id)!.dash;
    expect(new Set([dash("ref-equatorial"), dash("ref-horizontal"), dash("ref-ecliptic")]).size).toBe(3);
  });
});

describe("arcs follow the star and agree with the readouts", () => {
  it("labels carry the formatted coordinates", () => {
    const scene = buildScene(input("compare"));
    const label = (id: string) => scene.strokes.find((s) => s.id === id)!.label!.text;
    expect(label("arc-lon-equatorial")).toBe("α = 6h 45m");
    expect(label("arc-lat-equatorial")).toBe("δ = -16.72°");
    expect(label("arc-lon-horizontal")).toBe("A = 105.48°");
    expect(label("arc-lat-horizontal")).toBe("a = 34.24°");
    expect(label("arc-lon-ecliptic")).toBe("λ = 104.08°");
    expect(label("arc-lat-ecliptic")).toBe("β = -39.61°");
  });

  it("the right ascension arc may sweep more than 180 degrees", () => {
    const scene = buildScene(input("equatorial", { raDeg: 279.2347, decDeg: 38.7837 }));
    const arc = scene.strokes.find((s) => s.id === "arc-lon-equatorial")!;
    expect(arc.runs.flatMap((r) => r.pts).length).toBeGreaterThan(90);
  });

  it("a negative altitude sweeps below the horizon", () => {
    // Sirius at latitude 30, sidereal time 0 is at altitude -17.8 degrees.
    const scene = buildScene(input("horizontal", { latDeg: 30, lstMinutes: 0 }));
    expect(scene.derived.horizontal.altDeg).toBeLessThan(0);
    expect(scene.strokes.find((s) => s.id === "arc-lat-horizontal")!.label!.text).toBe("a = -17.83°");
  });

  it("the star mark sits at the projection of the same vector the readouts use", () => {
    // With yaw 0, pitch 0 in the ground world the star's screen x is its east component.
    const scene = buildScene(input("horizontal", { camera: { yawDeg: 0, pitchDeg: 0 } }));
    const star = scene.marks.find((m) => m.id === "star")!;
    const basis = observerBasis(-7, 45);
    const s = starVector(STARS.sirius.raDeg, STARS.sirius.decDeg);
    expect(star.x).toBeCloseTo(s[0] * basis.east[0] + s[1] * basis.east[1] + s[2] * basis.east[2], 12);
    expect(star.y).toBeCloseTo(s[0] * basis.zenith[0] + s[1] * basis.zenith[1] + s[2] * basis.zenith[2], 12);
    // Sirius is south of due east-west line, so it is on the near side (depth < 0) looking from the south.
    expect(star.far).toBe(coordinatesIn(horizontalFrame(basis), s).lonDeg < 90 || coordinatesIn(horizontalFrame(basis), s).lonDeg > 270);
  });

  it("the horizon's cardinal points sit where azimuth says: N away, E right, S near, W left", () => {
    const scene = buildScene(input("horizontal", { camera: { yawDeg: 0, pitchDeg: 0 } }));
    const at = (id: string) => scene.marks.find((m) => m.id === id)!;
    expect(at("card-E").x).toBeCloseTo(1);
    expect(at("card-W").x).toBeCloseTo(-1);
    expect(at("card-N").far).toBe(true);
    expect(at("card-S").far).toBe(false);
  });

  it("in the sky world the vernal equinox faces the viewer and right ascension grows to the right", () => {
    const scene = buildScene(input("equatorial", { camera: { yawDeg: 0, pitchDeg: 0 } }));
    expect(scene.marks.find((m) => m.id === "vernal")!.far).toBe(false);
    expect(scene.marks.find((m) => m.id === "autumnal")!.far).toBe(true);
    expect(scene.marks.find((m) => m.id === "ncp")!.y).toBeCloseTo(1);
  });

  it("the celestial pole's altitude equals the latitude (southern observer: below the horizon)", () => {
    const scene = buildScene(input("horizontal", { camera: { yawDeg: 0, pitchDeg: 0 } }));
    const ncp = scene.marks.find((m) => m.id === "ncp")!;
    // Ground world at zero pitch: screen y is the zenith component, sin(altitude) = sin(-7 deg).
    expect(ncp.y).toBeCloseTo(Math.sin((-7 * Math.PI) / 180), 12);
  });
});

describe("edge cases", () => {
  it("declination 90 hides the right ascension arcs and the hour circle", () => {
    const got = ids("equatorial", { decDeg: 90 });
    expect(got).not.toContain("arc-lon-equatorial");
    expect(got).not.toContain("hour-circle");
  });

  it("a star at the zenith hides the azimuth arc and the vertical circle", () => {
    const basis = observerBasis(-7, 45);
    // Right ascension 45 degrees at declination -7 is the zenith for latitude -7, sidereal time 3h.
    const scene = buildScene(input("horizontal", { raDeg: 45, decDeg: -7 }));
    expect(scene.derived.horizontal.azimuthDefined).toBe(false);
    expect(scene.strokes.map((s) => s.id)).not.toContain("arc-lon-horizontal");
    expect(scene.strokes.map((s) => s.id)).not.toContain("vertical-circle");
    void basis;
  });

  it("a star at the north ecliptic pole hides the longitude arc", () => {
    const scene = buildScene(input("ecliptic", { raDeg: 270, decDeg: 90 - 23.44 }));
    expect(scene.derived.ecliptic.longitudeDefined).toBe(false);
    expect(scene.strokes.map((s) => s.id)).not.toContain("arc-lon-ecliptic");
  });

  it("at latitude 90 the scene still builds with finite coordinates", () => {
    const scene = buildScene(input("horizontal", { latDeg: 90 }));
    for (const m of scene.marks) {
      expect(Number.isFinite(m.x)).toBe(true);
      expect(Number.isFinite(m.y)).toBe(true);
    }
  });

  it("a far-side star keeps its label and adds '(far side)'", () => {
    const scene = buildScene(input("equatorial", { raDeg: 180, decDeg: 0, camera: { yawDeg: 0, pitchDeg: 0 } }));
    const star = scene.marks.find((m) => m.id === "star")!;
    expect(star.far).toBe(true);
    expect(star.label).toBe("Sirius (far side)");
  });

  it("the diurnal circle's below-horizon part is marked so it can be dashed", () => {
    const scene = buildScene(input("horizontal"));
    const diurnal = scene.strokes.find((s) => s.id === "diurnal")!;
    expect(diurnal.runs.some((r) => r.below)).toBe(true);
    expect(diurnal.runs.some((r) => !r.below)).toBe(true);
  });

  it("changing the obliquity moves the ecliptic and, at zero, the ecliptic and equator coincide", () => {
    const flat = buildScene(input("ecliptic", { epsDeg: 0, camera: { yawDeg: 0, pitchDeg: 0 } }));
    const a = flat.strokes.find((s) => s.id === "ref-ecliptic")!.runs.flatMap((r) => r.pts);
    const b = flat.strokes.find((s) => s.id === "ref-equatorial")!.runs.flatMap((r) => r.pts);
    expect(a).toHaveLength(b.length);
    a.forEach((p, i) => {
      expect(p.x).toBeCloseTo(b[i]!.x, 9);
      expect(p.y).toBeCloseTo(b[i]!.y, 9);
    });
  });
});

describe("default cameras", () => {
  it.each(STAGE_IDS)("the %s stage opens with Sirius and the vernal equinox on the near side", (stage) => {
    const r = resolveStage({}, stage);
    const scene = buildScene(input(stage, { world: r.world, camera: r.camera, frame: r.frame }));
    expect(scene.marks.find((m) => m.id === "star")!.far).toBe(false);
    const gamma = scene.marks.find((m) => m.id === "vernal");
    if (gamma && (stage === "equatorial" || stage === "ecliptic")) expect(gamma.far).toBe(false);
  });
});
