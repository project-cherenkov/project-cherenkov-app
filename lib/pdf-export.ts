// "Download as PDF" for editorials and materials.
//
// How it works, and why it is built this way
// ------------------------------------------
// The PDF is made by the browser's own print engine ("Save as PDF"), driven
// by the print stylesheet in app/globals.css. That keeps what a PDF needs most
// and a script-built one loses: real, selectable, searchable text, KaTeX
// maths as vector glyphs, working links, and the page's own typography.
//
// A PDF is static, so the visualization is saved as it looks at the moment of
// the export: each <canvas> is copied into an <img> (the canvas element itself
// is not reliable in print, because the print layout resizes it, and every
// engine clears and redraws its canvas on resize). SVG engines print as
// vector without any help. Where a snapshot cannot be taken, the text that
// goes with the visualization (its caption and step note, and the canvas's
// own accessible label) is still in the PDF.
//
// Everything here is DOM-only and reversible: each step returns a function
// that undoes it, and `endPrintSession` runs them all, newest first. Nothing
// in this module runs on the server.

/** Set on <html> while a page offers the export, so the print rules apply to it only. */
export const PRINT_DOC_ATTRIBUTE = "data-print-doc";

/**
 * Asks every lazily mounted visualization (components/viz/shared/near-viewport)
 * to mount now. Without it, a placement the reader never scrolled to would be
 * an empty placeholder in the PDF.
 */
export const VIZ_PREPARE_EVENT = "cherenkov:viz-prepare";

type Undo = () => void;

const undoStack: Undo[] = [];
let frozen = false;

function remember(undo: Undo): void {
  undoStack.push(undo);
}

/** Undoes every change made since the session began, newest first. Safe to call twice. */
export function endPrintSession(): void {
  while (undoStack.length > 0) {
    try {
      undoStack.pop()?.();
    } catch {
      // One failed undo must not leave the rest of the page changed.
    }
  }
  frozen = false;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 16);
  });
}

// --- Steps -------------------------------------------------------------------

/**
 * The page is printed in the light theme whatever the reader uses: paper is
 * white, and the dark theme's near-white text would vanish on it. Removing the
 * class is enough for CSS and for the canvas engines, which watch the class on
 * <html> and redraw (they read their colours from the CSS variables).
 */
export function forceLightTheme(): Undo {
  const html = document.documentElement;
  if (!html.classList.contains("dark")) return () => {};
  const previousScheme = html.style.colorScheme;
  html.classList.remove("dark");
  html.style.colorScheme = "light";
  return () => {
    html.classList.add("dark");
    html.style.colorScheme = previousScheme;
  };
}

/** Opens every collapsed <details> (the "try it first" solutions), so the PDF holds the whole text. */
export function openAllDetails(root: ParentNode): Undo {
  const closed = Array.from(root.querySelectorAll<HTMLDetailsElement>("details:not([open])"));
  for (const details of closed) details.open = true;
  return () => {
    for (const details of closed) details.open = false;
  };
}

// The first ancestor with a real background: the card the canvas sits on.
function surfaceColour(element: Element): string {
  for (let node: Element | null = element; node; node = node.parentElement) {
    const colour = getComputedStyle(node).backgroundColor;
    if (colour && colour !== "transparent" && !/^rgba\(.*,\s*0\)$/.test(colour)) return colour;
  }
  return "#ffffff";
}

/**
 * The canvas as an image, flattened onto the colour it sits on (a canvas is
 * transparent where nothing is drawn, which would turn white-on-white in a PDF).
 * Returns null for an empty or unreadable canvas.
 */
export function snapshotCanvas(canvas: HTMLCanvasElement): string | null {
  if (canvas.width === 0 || canvas.height === 0) return null;
  try {
    const flat = document.createElement("canvas");
    flat.width = canvas.width;
    flat.height = canvas.height;
    const context = flat.getContext("2d");
    if (!context) return null;
    context.fillStyle = surfaceColour(canvas);
    context.fillRect(0, 0, flat.width, flat.height);
    context.drawImage(canvas, 0, 0);
    return flat.toDataURL("image/png");
  } catch {
    return null;
  }
}

/**
 * Puts a still copy of every canvas next to it. The copy is hidden on screen
 * and the canvas is hidden in print (see `.print-snapshot` in globals.css).
 * A canvas that cannot be copied gets its accessible label as text instead, so
 * the PDF at least says what was there.
 */
export function freezeCanvases(root: ParentNode): Undo {
  const added: Element[] = [];
  const frozenCanvases: HTMLCanvasElement[] = [];

  for (const canvas of Array.from(root.querySelectorAll("canvas"))) {
    if (canvas.hasAttribute("data-print-frozen")) continue;
    const label = canvas.getAttribute("aria-label") ?? "";
    const url = snapshotCanvas(canvas);

    if (url) {
      const image = document.createElement("img");
      image.src = url;
      image.alt = label;
      image.className = "print-snapshot";
      // The displayed size, never larger than the page column.
      image.style.width = `${canvas.getBoundingClientRect().width || canvas.width}px`;
      image.style.maxWidth = "100%";
      image.style.height = "auto";
      image.style.aspectRatio = `${canvas.width} / ${canvas.height}`;
      canvas.after(image);
      canvas.setAttribute("data-print-frozen", "");
      added.push(image);
      frozenCanvases.push(canvas);
    } else if (label) {
      const note = document.createElement("p");
      note.className = "print-snapshot print-snapshot-text";
      note.textContent = label;
      canvas.after(note);
      canvas.setAttribute("data-print-frozen", "");
      added.push(note);
      frozenCanvases.push(canvas);
    }
  }

  return () => {
    for (const element of added) element.remove();
    for (const canvas of frozenCanvases) canvas.removeAttribute("data-print-frozen");
  };
}

/** A readable file name: browsers use the document title as the default name of the saved PDF. */
export function withDocumentTitle(title: string): Undo {
  const previous = document.title;
  document.title = title;
  return () => {
    document.title = previous;
  };
}

// --- Sessions ----------------------------------------------------------------

/**
 * The part of the preparation that must be synchronous, because it also has to
 * run from `beforeprint` (the reader pressed Ctrl+P or used the browser menu
 * instead of the button). Safe to call more than once.
 *
 * The canvases are copied BEFORE the theme is switched: in that order a copy
 * made without the button's own preparation (dark theme, not yet redrawn)
 * still carries its own dark card behind it and stays legible on white paper.
 */
export function freezeForPrint(root: ParentNode, documentTitle?: string): void {
  if (frozen) {
    // Already prepared (the button did it, and `beforeprint` is calling again).
    // The canvases are looked at once more: an engine that was still loading
    // the first time has drawn by now, and a canvas already copied is skipped.
    remember(freezeCanvases(root));
    return;
  }
  frozen = true;
  remember(openAllDetails(root));
  remember(freezeCanvases(root));
  remember(forceLightTheme());
  if (documentTitle) remember(withDocumentTitle(documentTitle));
}

/**
 * The button's fuller preparation: switch to the light theme first and give
 * the engines time to redraw in it, mount any visualization that was waiting
 * for the reader to scroll to it, wait for its code to arrive, then freeze.
 * Resolves when the page is ready for `window.print()`.
 */
export async function prepareForPrint(
  root: ParentNode,
  documentTitle?: string,
  { timeoutMs = 6000 }: { timeoutMs?: number } = {},
): Promise<void> {
  remember(forceLightTheme());

  window.dispatchEvent(new Event(VIZ_PREPARE_EVENT));
  const started = Date.now();
  while (root.querySelector('[data-viz-frame] [aria-busy="true"]') && Date.now() - started < timeoutMs) {
    await delay(100);
  }

  // The theme change reaches the engines through a MutationObserver and a
  // state update; a few frames later their canvases show the light palette.
  await nextFrame();
  await nextFrame();
  await delay(150);

  freezeForPrint(root, documentTitle);
}
