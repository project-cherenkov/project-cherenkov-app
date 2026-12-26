// Canvas 2D drawing for the two panels. Each has a 500 x 600 design size
// (1 : 1.2) scaled to its container. Line widths, dashes, markers and text are
// in CSS pixels, so a narrow canvas stays legible. Line style and marker shape
// carry the meaning; colour only repeats it.
import type { SceneColors } from "./colors";
import {
  ECLIPTIC_POLE,
  OBLIQUITY_DEG,
  VIRGO_LINES,
  VIRGO_SPICA,
  VIRGO_STARS,
  add,
  axisVector,
  direction,
  fixedStars,
  normalize,
  planeBasis,
  project,
  scale,
  sectorBoundaries,
  spheroidOutline,
  toRadians,
  vernalEquinoxDirection,
  type PrecessionState,
  type Vec3,
} from "./physics-functions";
import type { PrecessionMode } from "./types";

export const PANEL_WIDTH = 500;
export const PANEL_HEIGHT = 600;

export const DASH = {
  ecliptic: [],
  equator: [9, 4],
  path: [3, 4],
  sector: [10, 3, 2, 3],
} as const;

export interface SceneStrings {
  eclipticPole: string;
  northCelestialPole: string;
  vernalEquinox: string;
  earth: string;
  rotationAxis: string;
  equatorialBulge: string;
  torque: string;
  virgo: string;
  virgoSign: string;
}

export interface PanelOptions {
  /** Canvas CSS width in pixels. */
  width: number;
  colors: SceneColors;
  fontFamily: string;
  strings: SceneStrings;
  mode: PrecessionMode;
  showTropicalSigns: boolean;
  state: PrecessionState;
}

type Point = [number, number];
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const STARS_ALL = fixedStars(90);
const STARS_BAND = fixedStars(70, 35);

class Panel {
  private readonly labels: { text: string; at: Point; color: string; prefer: Point }[] = [];
  private readonly px: number;

  constructor(
    readonly ctx: CanvasRenderingContext2D,
    private readonly options: PanelOptions,
    /** Screen position of the origin, in design units, and design units per model unit. */
    private readonly origin: Point,
    private readonly unit: number,
  ) {
    this.px = PANEL_WIDTH / options.width;
  }

  at(point: Vec3): Point {
    const p = project(point);
    return [this.origin[0] + this.unit * p.x, this.origin[1] - this.unit * p.y];
  }

  /** A polyline through 3D points; segments behind the centre are drawn faint. */
  curve(points: Vec3[], color: string, dash: readonly number[], width = 1.75, fadeFar = true) {
    const { ctx, px } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * px;
    for (const far of [true, false]) {
      ctx.globalAlpha = far && fadeFar ? 0.35 : 1;
      ctx.setLineDash(dash.map((n) => n * px));
      ctx.beginPath();
      let drawing = false;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1]!;
        const b = points[i]!;
        if (project(a).depth + project(b).depth < 0 !== far) {
          drawing = false;
          continue;
        }
        if (!drawing) ctx.moveTo(...this.at(a));
        ctx.lineTo(...this.at(b));
        drawing = true;
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
  }

  /** Circle of `radius` in the plane through `centre` perpendicular to `normal`. */
  circle(centre: Vec3, normal: Vec3, radius: number): Vec3[] {
    const [u, v] = planeBasis(normal);
    return Array.from({ length: 121 }, (_, i) => {
      const a = toRadians(i * 3);
      return add(centre, add(scale(u, radius * Math.cos(a)), scale(v, radius * Math.sin(a))));
    });
  }

  fill(points: Vec3[], color: string, alpha: number) {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(...this.at(p)) : ctx.lineTo(...this.at(p))));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  arrow(from: Vec3, to: Vec3, color: string, width = 2.5) {
    const { ctx, px } = this;
    const a = this.at(from);
    const b = this.at(to);
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const head = 10 * px;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width * px;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(b[0], b[1]);
    ctx.lineTo(b[0] - head * Math.cos(angle - 0.45), b[1] - head * Math.sin(angle - 0.45));
    ctx.lineTo(b[0] - head * Math.cos(angle + 0.45), b[1] - head * Math.sin(angle + 0.45));
    ctx.closePath();
    ctx.fill();
  }

  marker(point: Vec3, shape: "dot" | "diamond" | "square", color: string, size = 6) {
    const { ctx, px } = this;
    const [x, y] = this.at(point);
    const r = size * px;
    ctx.beginPath();
    if (shape === "dot") ctx.arc(x, y, r, 0, Math.PI * 2);
    else if (shape === "square") ctx.rect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5);
    else {
      ctx.moveTo(x, y - r * 1.3);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r * 1.3);
      ctx.lineTo(x - r, y);
      ctx.closePath();
    }
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = this.options.colors.surface;
    ctx.lineWidth = 1.5 * px;
    ctx.stroke();
  }

  stars(stars: Vec3[]) {
    const { ctx, px } = this;
    ctx.fillStyle = this.options.colors.text;
    for (const [i, star] of stars.entries()) {
      ctx.globalAlpha = project(star).depth < 0 ? 0.25 : 0.7;
      ctx.beginPath();
      ctx.arc(...this.at(star), (i % 5 === 0 ? 2.4 : 1.5) * px, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Stick figure at full strength, so it stays readable on the far side. */
  virgo() {
    const { ctx, px } = this;
    const color = this.options.colors.text;
    for (const line of VIRGO_LINES) this.curve(line, color, [], 1.25, false);
    ctx.fillStyle = color;
    for (const star of VIRGO_STARS) {
      ctx.beginPath();
      ctx.arc(...this.at(star), (star === VIRGO_SPICA ? 4.5 : 2.75) * px, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Queued; `prefer` is the side (screen x, y) to try first. */
  label(text: string, at: Vec3, color: string, prefer: Point = [1, -1]) {
    this.labels.push({ text, at: this.at(at), color, prefer });
  }

  /** Places queued labels inside the panel without overlapping each other. */
  drawLabels() {
    const { ctx, px } = this;
    ctx.font = `${12 * px}px ${this.options.fontFamily}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const taken: Box[] = [];
    const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    const h = 16 * px;
    const gap = 9 * px;
    for (const { text, at, color, prefer } of this.labels) {
      const w = ctx.measureText(text).width;
      const sides: Point[] = [prefer, [-prefer[0], prefer[1]], [prefer[0], -prefer[1]], [-prefer[0], -prefer[1]], [0, -2], [0, 2]];
      let chosen: Box | undefined;
      for (const reach of [1, 2.2, 3.4]) {
        for (const [dx, dy] of sides) {
          const rawX = dx > 0 ? at[0] + gap * reach : dx < 0 ? at[0] - gap * reach - w : at[0] - w / 2;
          const x = Math.max(2 * px, Math.min(PANEL_WIDTH - w - 2 * px, rawX));
          const y = Math.max(h / 2, Math.min(PANEL_HEIGHT - h / 2, at[1] + dy * gap * reach));
          const box = { x0: x, y0: y - h / 2, x1: x + w, y1: y + h / 2 };
          if (taken.every((other) => !overlaps(box, other))) {
            chosen = box;
            break;
          }
        }
        if (chosen) break;
      }
      if (!chosen) continue; // the legend under the panel names it
      taken.push(chosen);
      const y = (chosen.y0 + chosen.y1) / 2;
      ctx.lineWidth = 3.5 * px;
      ctx.strokeStyle = this.options.colors.surface;
      ctx.strokeText(text, chosen.x0, y);
      ctx.fillStyle = color;
      ctx.fillText(text, chosen.x0, y);
    }
  }
}

function begin(ctx: CanvasRenderingContext2D, options: PanelOptions) {
  ctx.save();
  ctx.scale(options.width / PANEL_WIDTH, options.width / PANEL_WIDTH);
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
}

export function drawSkyPanel(ctx: CanvasRenderingContext2D, options: PanelOptions): void {
  const { colors, strings, mode, state } = options;
  begin(ctx, options);
  const radius = 205;
  const panel = new Panel(ctx, options, [PANEL_WIDTH / 2, PANEL_HEIGHT / 2], radius);
  const px = PANEL_WIDTH / options.width;
  const origin: Vec3 = [0, 0, 0];

  ctx.strokeStyle = colors.grid;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = px;
  ctx.beginPath();
  ctx.arc(PANEL_WIDTH / 2, PANEL_HEIGHT / 2, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (mode === "editorial" && options.showTropicalSigns) {
    const boundaries = sectorBoundaries(state.equinoxLongitudeDeg);
    boundaries.forEach((start, i) => {
      const arc = Array.from({ length: 11 }, (_, k) => direction(start + 3 * k));
      // Virgo is the sixth sign from the equinox: 150 to 180 degrees.
      const isVirgo = i === 5;
      panel.fill([origin, ...arc], isVirgo ? colors.primary : colors.secondary, isVirgo ? 0.35 : i % 2 === 0 ? 0.16 : 0.06);
      if (isVirgo) {
        panel.curve([origin, ...arc, origin], colors.primary, [], 2, false);
        panel.label(strings.virgoSign, direction(start + 15), colors.primary, [-1, -1]);
      }
      // The first boundary (at the equinox) is heavier.
      panel.curve([origin, direction(start)], colors.secondary, DASH.sector, i === 0 ? 2.5 : 1.25, false);
    });
  }

  panel.stars(mode === "editorial" ? STARS_BAND : STARS_ALL);
  panel.curve(panel.circle(origin, ECLIPTIC_POLE, 1), colors.grid, DASH.ecliptic, 2);
  panel.curve(panel.circle(origin, state.axis, 1), colors.secondary, DASH.equator, 2);

  if (mode === "editorial") {
    panel.virgo();
    panel.label(strings.virgo, VIRGO_SPICA, colors.text, [-1, 1]);
  }

  if (mode === "material") {
    const centre = scale(ECLIPTIC_POLE, Math.cos(toRadians(OBLIQUITY_DEG)));
    panel.curve(panel.circle(centre, ECLIPTIC_POLE, Math.sin(toRadians(OBLIQUITY_DEG))), colors.muted, DASH.path, 1.75, false);
    panel.marker(ECLIPTIC_POLE, "square", colors.text);
    panel.marker(state.axis, "dot", colors.primary, 7);
    panel.label(strings.northCelestialPole, state.axis, colors.primary, [1, -1]);
    panel.label(strings.eclipticPole, ECLIPTIC_POLE, colors.text, [-1, 1]);
  } else {
    const equinox = direction(state.equinoxLongitudeDeg);
    panel.curve([origin, equinox], colors.primary, [], 2, false);
    panel.marker(equinox, "diamond", colors.primary, 8);
    panel.label(strings.vernalEquinox, equinox, colors.primary, [1, 1]);
  }

  panel.drawLabels();
  ctx.restore();
}

export function drawEarthPanel(ctx: CanvasRenderingContext2D, options: PanelOptions): void {
  const { colors, strings, mode, state } = options;
  begin(ctx, options);
  const px = PANEL_WIDTH / options.width;
  const unit = 195;
  const centre: Point = [PANEL_WIDTH / 2, PANEL_HEIGHT * 0.6];
  const panel = new Panel(ctx, options, centre, unit);
  const origin: Vec3 = [0, 0, 0];
  const earthRadius = 0.42;
  const polar = 0.78; // exaggerated on purpose
  const coneLength = 1.25;
  const n = state.axis;

  const ecliptic = panel.circle(origin, ECLIPTIC_POLE, 1.15);
  panel.fill(ecliptic, colors.grid, 0.12);
  panel.curve(ecliptic, colors.grid, DASH.ecliptic, 1.5);

  // Cone: the path of the axis tip, with a few generators.
  const coneCentre = scale(ECLIPTIC_POLE, coneLength * Math.cos(toRadians(OBLIQUITY_DEG)));
  for (let azimuth = 0; azimuth < 360; azimuth += 45) {
    panel.curve([origin, scale(axisVector(azimuth), coneLength)], colors.grid, [], 0.75);
  }
  panel.curve(panel.circle(coneCentre, ECLIPTIC_POLE, coneLength * Math.sin(toRadians(OBLIQUITY_DEG))), colors.muted, DASH.path, 1.75, false);
  panel.curve([origin, scale(ECLIPTIC_POLE, 1.55)], colors.text, [2, 4], 1.25, false);
  panel.marker(scale(ECLIPTIC_POLE, 1.55), "square", colors.text);

  const equatorPlane = panel.circle(origin, n, 0.82);
  panel.fill(equatorPlane, colors.secondary, 0.1);
  panel.curve(equatorPlane, colors.secondary, DASH.equator, 1.5);

  // Southern half of the axis goes behind Earth.
  panel.curve([scale(n, -0.75), origin], colors.primary, [], 2.5, false);

  const outline = spheroidOutline(n, polar);
  ctx.beginPath();
  ctx.ellipse(
    centre[0],
    centre[1],
    outline.semiMajor * earthRadius * unit,
    outline.semiMinor * earthRadius * unit,
    -outline.angle, // canvas y points down
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = colors.surface;
  ctx.fill();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = colors.text;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = colors.text;
  ctx.lineWidth = 1.75 * px;
  ctx.stroke();

  // Equator on the surface: near half only.
  const equator = panel.circle(origin, n, earthRadius);
  ctx.strokeStyle = colors.secondary;
  ctx.lineWidth = 3 * px;
  ctx.beginPath();
  for (let i = 1; i < equator.length; i++) {
    if (project(equator[i]!).depth < 0) continue;
    ctx.moveTo(...panel.at(equator[i - 1]!));
    ctx.lineTo(...panel.at(equator[i]!));
  }
  ctx.stroke();

  const tip = scale(n, coneLength);
  panel.arrow(scale(n, earthRadius * polar), tip, colors.primary, 3);
  panel.marker(tip, "dot", colors.primary, 5);

  // The point of the bulge highest above the ecliptic, and its opposite.
  const high = normalize(add(ECLIPTIC_POLE, scale(n, -n[2])));
  if (mode === "material") {
    // The Sun and Moon pull the bulge towards the ecliptic plane.
    for (const side of [1, -1]) {
      const from = scale(high, side * (earthRadius + 0.03));
      const to = add(from, [0, 0, -side * 0.3]);
      panel.arrow(from, to, colors.secondary, 2.5);
    }
    const tail = add(scale(high, earthRadius), [0, 0, -0.3]);
    // Label away from the Earth, on whichever side that arrow is.
    panel.label(strings.torque, tail, colors.secondary, [panel.at(tail)[0] < centre[0] ? -1 : 1, 1]);
  }

  const bulge = panel
    .circle(origin, n, earthRadius)
    .reduce((best, p) => (panel.at(p)[0] > panel.at(best)[0] ? p : best));
  panel.label(strings.equatorialBulge, bulge, colors.text, [1, 1]);
  panel.label(strings.rotationAxis, tip, colors.primary, [1, -1]);
  panel.label(strings.eclipticPole, scale(ECLIPTIC_POLE, 1.55), colors.text, [-1, -1]);
  panel.label(strings.earth, [0, 0, 0], colors.text, [0, 0]);

  // Keep the equinox direction visible here too, so the two panels read as one.
  if (mode === "editorial") {
    const equinox = scale(vernalEquinoxDirection(n), 1.15);
    panel.curve([origin, equinox], colors.primary, [], 1.25);
    panel.marker(equinox, "diamond", colors.primary, 6);
    panel.label(strings.vernalEquinox, equinox, colors.primary, [1, 1]);
  }

  panel.drawLabels();
  ctx.restore();
}
