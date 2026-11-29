import type { Role } from "./scene";

// The canvas cannot use Tailwind classes, so it reads the site's CSS custom
// properties (app/globals.css) when it draws; nothing is hard-coded. Each token
// is an "H S% L%" triple that changes with the .dark class, so a theme switch
// only needs a redraw. The fallbacks are the light-theme values, used where the
// properties do not exist (a test DOM, a page without the stylesheet).
//
// The brief names palette roles the site has no tokens for (pinkAlt, blueAlt
// and a green or gold). Mapping used here, checked in both themes:
//   horizon  --viz-secondary  pink (348 79% 46% light, 81% dark)
//   equator  --brand          blue
//   ecliptic --warning        amber: a third hue, so the three circles stay
//                             apart even before line style is considered
//   sun      --highlight      pale pink, always ringed in the foreground colour
//   grid     --border-strong  at low opacity
const FALLBACKS = {
  "--card": "0 0% 100%",
  "--foreground": "205 66% 13%",
  "--muted-foreground": "215 19% 35%",
  "--border-strong": "215 16% 47%",
  "--brand": "197 84% 30%",
  "--viz-secondary": "348 79% 46%",
  "--warning": "26 83% 31%",
  "--highlight": "348 79% 81%",
} as const;

type Token = keyof typeof FALLBACKS;

function hsl(style: CSSStyleDeclaration, token: Token, alpha = 1): string {
  const raw = style.getPropertyValue(token).trim() || FALLBACKS[token];
  const [h, s, l] = raw.split(/\s+/);
  return alpha >= 1 ? `hsl(${h}, ${s}, ${l})` : `hsla(${h}, ${s}, ${l}, ${alpha})`;
}

export interface SceneColors {
  surface: string;
  text: string;
  mutedText: string;
  roles: Record<Role, string>;
}

export function readSceneColors(element: Element): SceneColors {
  const style = getComputedStyle(element);
  return {
    surface: hsl(style, "--card"),
    text: hsl(style, "--foreground"),
    mutedText: hsl(style, "--muted-foreground"),
    roles: {
      horizon: hsl(style, "--viz-secondary"),
      equator: hsl(style, "--brand"),
      ecliptic: hsl(style, "--warning"),
      grid: hsl(style, "--border-strong", 0.55),
      ink: hsl(style, "--foreground"),
      sun: hsl(style, "--highlight"),
    },
  };
}
