import { Space_Grotesk, Pixelify_Sans, Chakra_Petch, IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";

// Shared by both root layouts (app/[locale]/layout.tsx and
// app/keystatic/layout.tsx). Next's font loaders have to be called at module
// scope, but nothing says that has to be inside a layout file — pulling them
// out here lets each root layout stay a few lines instead of duplicating the
// font setup. Same two families as before; nothing about typography changed.
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading",
});

// A pixel display face for short, large text only (eyebrows, the home credo,
// page titles, Neutrino's interface chrome). Never paragraphs: see
// docs/design/visual-identity.md. `adjustFontFallback` keeps layout shift low
// while it loads; the stack in tailwind.config.ts is the real fallback.
const pixelifySans = Pixelify_Sans({
  subsets: ["latin"],
  variable: "--font-pixel",
  display: "swap",
});

// Console faces (app/console.css) plus the body face. Inter is gone from the
// whole site (owner's decision, phase 3): IBM Plex Sans is now the one body
// face in both interface styles, so it is also what `--font-body` means.
// Latin subset (enough for English and Indonesian), the weights the site uses,
// swap so text never waits for them. Chakra Petch and IBM Plex Mono are console
// only. See docs/design/console-ui.md, "Console typefaces" and "Phase 3".
const chakraPetch = Chakra_Petch({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-console-heading",
  display: "swap",
});

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-console-mono",
  display: "swap",
});

export const fontVariableClasses = `${spaceGrotesk.variable} ${pixelifySans.variable} ${chakraPetch.variable} ${plexSans.variable} ${plexMono.variable}`;
