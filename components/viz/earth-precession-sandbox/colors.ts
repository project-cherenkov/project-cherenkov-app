// The canvas reads the site's CSS custom properties when it draws, so a theme
// switch only needs a redraw. Fallbacks are the light-theme values, used where
// the properties do not exist (a test DOM).
const FALLBACKS = {
  "--card": "0 0% 100%",
  "--foreground": "205 66% 13%",
  "--muted-foreground": "215 19% 35%",
  "--border-strong": "215 16% 47%",
  "--brand": "197 84% 30%",
  "--viz-secondary": "348 79% 46%",
} as const;

type Token = keyof typeof FALLBACKS;

export interface SceneColors {
  surface: string;
  text: string;
  muted: string;
  /** Rotation axis, celestial pole, vernal equinox. */
  primary: string;
  /** Equator, tropical sectors, torque cue. */
  secondary: string;
  grid: string;
}

export function readSceneColors(element: Element): SceneColors {
  const style = getComputedStyle(element);
  const hsl = (token: Token) => `hsl(${(style.getPropertyValue(token).trim() || FALLBACKS[token]).split(/\s+/).join(", ")})`;
  return {
    surface: hsl("--card"),
    text: hsl("--foreground"),
    muted: hsl("--muted-foreground"),
    primary: hsl("--brand"),
    secondary: hsl("--viz-secondary"),
    grid: hsl("--border-strong"),
  };
}
