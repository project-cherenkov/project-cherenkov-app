"use client";

import type { KeyboardEvent, ReactNode } from "react";

/**
 * The three states of the Neutrino window (pixel style only).
 *  - normal:     the panel as it has always been, beside the mascot.
 *  - minimised:  rolled up to its title bar. The chat, FAQ and timer stay
 *                mounted, so unrolling it puts everything back as it was.
 *  - maximised:  fills the viewport (a bottom sheet fills the screen on a phone).
 */
export type NtWindowState = "normal" | "minimised" | "maximised";

// Caption glyphs on an 8 x 8 grid, "1" is a lit cell. Drawn as SVG rectangles
// (like neutrino-glyph.tsx), not from an icon font, so every cell is exactly two
// CSS pixels (one --px unit) and the shapes stay crisp at any pixel density.
const GRIDS = {
  minimise: ["00000000", "00000000", "00000000", "00000000", "00000000", "01111110", "01111110", "00000000"],
  maximise: ["00000000", "01111110", "01111110", "01000010", "01000010", "01000010", "01111110", "00000000"],
  restore: ["00111111", "00111111", "11111101", "11111101", "10000101", "10000111", "10000100", "11111100"],
  close: ["11000011", "11100111", "01111110", "00111100", "00111100", "01111110", "11100111", "11000011"],
} as const;

type GlyphName = keyof typeof GRIDS;

const CELL = 2; // one base unit

function CaptionGlyph({ name }: { name: GlyphName }) {
  return (
    <svg aria-hidden="true" data-cap-glyph={name} className="nt-cap-glyph" width={CELL * 8} height={CELL * 8} viewBox="0 0 8 8" shapeRendering="crispEdges" fill="currentColor">
      {GRIDS[name].flatMap((row, y) =>
        [...row].map((cell, x) => (cell === "1" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null)),
      )}
    </svg>
  );
}

export type NtWindowLabels = {
  group: string;
  minimise: string;
  maximise: string;
  restore: string;
  close: string;
};

/**
 * Minimise, Maximise / Restore and Close, in one joined group that hangs from
 * the top-right corner of the title bar, the way a Windows 7 window does.
 *
 * Every button is a real <button> with a text name, a tooltip and a visible
 * focus ring; arrow keys move between the three (the group is one tab stop
 * per button, so nothing is trapped). The skin lives in globals.css under
 * `.nt-caption`.
 */
export function NtWindowControls({
  state,
  onMinimise,
  onMaximise,
  onRestore,
  onClose,
  labels,
  glyphs,
}: {
  state: NtWindowState;
  /** Left out by a style that offers no Minimise. */
  onMinimise?: () => void;
  onMaximise: () => void;
  onRestore: () => void;
  onClose: () => void;
  labels: NtWindowLabels;
  /** Replaces the pixel glyphs. */
  glyphs?: { maximise: ReactNode; restore: ReactNode; close: ReactNode };
}) {
  const minimised = state === "minimised";
  const middle = state === "normal" ? "maximise" : "restore";

  // Left / Right move between the three buttons (Home / End jump to the ends).
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const index = buttons.findIndex((button) => button === document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const next =
      event.key === "Home" ? 0
      : event.key === "End" ? buttons.length - 1
      : (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }

  return (
    <div role="group" aria-label={labels.group} onKeyDown={onKeyDown} className="nt-caption">
      {onMinimise ? (
        <button
          type="button"
          // Already rolled up: stay focusable (so focus is never lost under the
          // pointer or the keyboard) but do nothing, and say so.
          aria-disabled={minimised ? true : undefined}
          onClick={() => { if (!minimised) onMinimise(); }}
          title={labels.minimise}
          aria-label={labels.minimise}
          className="nt-cap nt-cap-min"
        >
          <CaptionGlyph name="minimise" />
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => (state === "normal" ? onMaximise() : onRestore())}
        title={state === "normal" ? labels.maximise : labels.restore}
        aria-label={state === "normal" ? labels.maximise : labels.restore}
        className="nt-cap nt-cap-max"
      >
        {glyphs ? glyphs[middle] : <CaptionGlyph name={middle} />}
      </button>
      <button type="button" onClick={onClose} title={labels.close} aria-label={labels.close} className="nt-cap nt-cap-close">
        {glyphs ? glyphs.close : <CaptionGlyph name="close" />}
      </button>
    </div>
  );
}
