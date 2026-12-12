// Shared devicePixelRatio + canvas-buffer-size setup, used by every canvas
// engine (composed-scene, programmable-scene, trajectory-sandbox,
// orbital-sandbox).
//
// History: extracted for composed-scene. trajectory-sandbox and
// orbital-sandbox originally inlined the same few lines, so that their
// existing config shapes, type guards and rendering stayed untouched. The
// visualization improvements in docs/design/visualization-interactions.md
// then retrofitted this helper into both engines. The
// retrofit is behaviour-preserving: it sets the same buffer and CSS sizes,
// scales by the same ratio and clears the same rectangle.
export function setupCanvasForDpr(
  canvas: HTMLCanvasElement,
  widthPx: number,
  heightPx: number,
): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = widthPx * dpr;
  canvas.height = heightPx * dpr;
  canvas.style.width = `${widthPx}px`;
  canvas.style.height = `${heightPx}px`;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, widthPx, heightPx);
  return ctx;
}
