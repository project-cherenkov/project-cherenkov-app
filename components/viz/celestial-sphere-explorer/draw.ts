// Canvas 2D drawing for the celestial-sphere-explorer. The design size is
// 640 by 640 units with the sphere at radius 260, scaled to the container.
// Line widths, dashes, dot radii and font sizes are in CSS pixels (divided by
// the scale here), so a small phone canvas keeps legible text and 2 px lines.

import type { SceneColors } from "./colors";
import type { Dash, Mark, Pt, Run, Scene, Stroke } from "./scene";

export const DESIGN_SIZE = 640;
export const SPHERE_RADIUS = 260;
const FAR_ALPHA = 0.35;
const FONT_PX = 12;

const DASHES: Record<Dash, number[]> = {
  solid: [],
  long: [8, 5],
  dashdot: [10, 4, 2, 4],
  dotted: [1.5, 3.5],
};
const BELOW_HORIZON_DASH = [4, 4];

export interface DrawOptions {
  /** Canvas CSS pixels per design unit. */
  scale: number;
  fontFamily: string;
  hoverObserver: boolean;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

const sx = (x: number) => DESIGN_SIZE / 2 + SPHERE_RADIUS * x;
const sy = (y: number) => DESIGN_SIZE / 2 - SPHERE_RADIUS * y;

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, colors: SceneColors, options: DrawOptions): void {
  const px = 1 / options.scale; // one CSS pixel in design units
  ctx.save();
  ctx.scale(options.scale, options.scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Sphere outline.
  ctx.strokeStyle = colors.roles.grid;
  ctx.lineWidth = px;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(DESIGN_SIZE / 2, DESIGN_SIZE / 2, SPHERE_RADIUS, 0, Math.PI * 2);
  ctx.stroke();

  // Far runs first (faint), then near runs at full strength.
  for (const far of [true, false]) {
    for (const stroke of scene.strokes) drawStroke(ctx, stroke, far, colors, px);
    for (const mark of scene.marks) {
      if (mark.kind === "text" || mark.far !== far) continue;
      drawMarkShape(ctx, mark, colors, px);
    }
  }

  drawLabels(ctx, scene, colors, px, options);
  ctx.restore();
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, far: boolean, colors: SceneColors, px: number) {
  ctx.strokeStyle = colors.roles[stroke.role];
  ctx.lineWidth = Math.max(stroke.width, 1) * px;
  for (const run of stroke.runs) {
    if (run.far !== far || run.pts.length < 2) continue;
    ctx.globalAlpha = (far ? FAR_ALPHA : 1) * stroke.alpha;
    const pattern = run.below ? BELOW_HORIZON_DASH : DASHES[stroke.dash];
    ctx.setLineDash(pattern.map((n) => n * px));
    tracePath(ctx, run);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

function tracePath(ctx: CanvasRenderingContext2D, run: Run) {
  ctx.beginPath();
  run.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(sx(p.x), sy(p.y)) : ctx.lineTo(sx(p.x), sy(p.y))));
}

function drawMarkShape(ctx: CanvasRenderingContext2D, mark: Mark, colors: SceneColors, px: number) {
  const x = sx(mark.x);
  const y = sy(mark.y);
  const color = colors.roles[mark.role];
  ctx.globalAlpha = mark.far && mark.kind !== "star" ? FAR_ALPHA : 1;
  ctx.setLineDash([]);
  switch (mark.kind) {
    case "dot":
      fillCircle(ctx, x, y, 3 * px, color);
      break;
    case "observer":
      fillCircle(ctx, x, y, 3 * px, color);
      break;
    case "triangle": {
      const r = 5 * px;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y + r * 0.8);
      ctx.lineTo(x - r, y + r * 0.8);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "sun":
      fillCircle(ctx, x, y, 6 * px, color);
      ringCircle(ctx, x, y, 6 * px, colors.text, 2 * px);
      break;
    case "star":
      // Far side: ring only, so the reader can tell the star is behind the sphere.
      if (!mark.far) fillCircle(ctx, x, y, 3.5 * px, colors.text);
      ctx.globalAlpha = mark.far ? 0.7 : 1;
      ringCircle(ctx, x, y, 7 * px, colors.text, 2 * px);
      break;
    default:
      break;
  }
  ctx.globalAlpha = 1;
}

function fillCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ringCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

interface LabelRequest {
  text: string;
  color: string;
  priority: number;
  faded: boolean;
  /** Candidate anchor points in canvas units. */
  anchors: Pt[];
  /** Offset away from the anchor in CSS pixels; text marks are centred on it. */
  centred: boolean;
  gap: number;
}

function drawLabels(ctx: CanvasRenderingContext2D, scene: Scene, colors: SceneColors, px: number, options: DrawOptions) {
  const requests: LabelRequest[] = [];
  for (const mark of scene.marks) {
    if (!mark.label) continue;
    if (mark.hoverOnly && !options.hoverObserver) continue;
    requests.push({
      text: mark.label,
      color: mark.kind === "star" ? colors.text : colors.roles[mark.role],
      priority: mark.priority,
      faded: mark.far && mark.kind !== "star",
      anchors: [{ x: sx(mark.x), y: sy(mark.y) }],
      centred: mark.kind === "text",
      gap: mark.kind === "star" ? 10 : 6,
    });
  }
  for (const stroke of scene.strokes) {
    if (!stroke.label || stroke.label.anchors.length === 0) continue;
    const isArc = stroke.id.startsWith("arc-");
    requests.push({
      text: stroke.label.text,
      color: colors.roles[stroke.role],
      priority: isArc ? 90 : stroke.alpha < 1 ? 20 : 65,
      faded: false,
      anchors: stroke.label.anchors.map((p) => ({ x: sx(p.x), y: sy(p.y) })),
      centred: false,
      gap: isArc ? 4 : 6,
    });
  }
  requests.sort((a, b) => b.priority - a.priority);

  const fontSize = FONT_PX * px;
  ctx.font = `${fontSize}px ${options.fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const placed: Box[] = [];
  const pad = 2 * px;

  for (const request of requests) {
    const width = ctx.measureText(request.text).width;
    const height = fontSize * 1.15;
    const spots: { x: number; y: number; align: CanvasTextAlign }[] = [];
    for (const a of request.anchors) {
      if (request.centred) {
        spots.push({ x: a.x, y: a.y, align: "center" });
        continue;
      }
      const g = request.gap * px;
      spots.push(
        { x: a.x + g, y: a.y - g, align: "left" },
        { x: a.x - g, y: a.y - g, align: "right" },
        { x: a.x + g, y: a.y + g, align: "left" },
        { x: a.x - g, y: a.y + g, align: "right" },
      );
    }
    for (const spot of spots) {
      const left = spot.align === "left" ? spot.x : spot.align === "right" ? spot.x - width : spot.x - width / 2;
      const box: Box = { x0: left - pad, y0: spot.y - height / 2 - pad, x1: left + width + pad, y1: spot.y + height / 2 + pad };
      if (box.x0 < 0 || box.y0 < 0 || box.x1 > DESIGN_SIZE || box.y1 > DESIGN_SIZE) continue;
      if (placed.some((b) => overlaps(b, box))) continue;
      placed.push(box);
      ctx.globalAlpha = request.faded ? 0.6 : 1;
      ctx.textAlign = spot.align;
      // A halo in the card colour keeps text legible where it crosses lines.
      ctx.strokeStyle = colors.surface;
      ctx.lineWidth = 3 * px;
      ctx.strokeText(request.text, spot.x, spot.y);
      ctx.fillStyle = request.color;
      ctx.fillText(request.text, spot.x, spot.y);
      break;
    }
  }
  ctx.globalAlpha = 1;
}
