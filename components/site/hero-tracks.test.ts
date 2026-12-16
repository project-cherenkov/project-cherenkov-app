import { describe, expect, it } from "vitest";

import { TRACK_ALPHA_MAX, TRACK_ALPHA_MIN } from "./hero-tracks";

const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map(lin);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
function over(fg: string, bg: string, a: number) {
  const f = rgb(fg);
  const b = rgb(bg);
  return "#" + f.map((v, i) => Math.round(v * a + b[i]! * (1 - a)).toString(16).padStart(2, "0")).join("");
}

// Page colour, track colour (the --ui-track-rgb token) and the muted body text
// colour, per theme: the hardest pairing a track can sit behind.
const CASES = [
  { theme: "dark", page: "#0b2436", track: "#5bcefa", text: "#c5d4de" },
  { theme: "light", page: "#faf5f6", track: "#0c698d", text: "#3b4f5e" },
];

describe("hero tracks", () => {
  it("has a sane range", () => {
    expect(TRACK_ALPHA_MIN).toBeGreaterThan(0);
    expect(TRACK_ALPHA_MAX).toBeGreaterThan(TRACK_ALPHA_MIN);
  });
  for (const c of CASES) {
    it(`keeps muted text at 4.5:1 or better behind the brightest track head (${c.theme})`, () => {
      expect(ratio(c.text, over(c.track, c.page, TRACK_ALPHA_MAX))).toBeGreaterThanOrEqual(4.5);
    });
  }
});
