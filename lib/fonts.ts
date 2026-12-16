import { Space_Grotesk, Inter, Pixelify_Sans, Chakra_Petch, IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";

// Shared by both root layouts (app/[locale]/layout.tsx and
// app/keystatic/layout.tsx). Next's font loaders have to be called at module
// scope, but nothing says that has to be inside a layout file — pulling them
// out here lets each root layout stay a few lines instead of duplicating the
// font setup. Same two families as before; nothing about typography changed.
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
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

// Console interface style only (app/console.css): classic keeps Space Grotesk
// and Inter. Chosen by the owner from a short list; Inter was rejected for
// console as "too smooth". Latin subset (enough for English and Indonesian),
// the weights the console uses, swap so text never waits for them.
// See docs/design/console-ui.md, "Console typefaces".
const chakraPetch = Chakra_Petch({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-console-heading",
  display: "swap",
});

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-console-body",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-console-mono",
  display: "swap",
});

export const fontVariableClasses = `${spaceGrotesk.variable} ${inter.variable} ${pixelifySans.variable} ${chakraPetch.variable} ${plexSans.variable} ${plexMono.variable}`;
