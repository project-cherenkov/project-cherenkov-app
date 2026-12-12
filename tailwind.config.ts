import type { Config } from "tailwindcss";
import typography from "@tailwindcss/typography";

// Design tokens straight from the visual identity (see docs/design/visual-identity.md).
// Keep all Cherenkov brand colors here — never hardcode a hex in a component.
const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx,mdx}",
    "./components/**/*.{ts,tsx}",
    "./content/**/*.{md,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cherenkov: {
          blue: {
            DEFAULT: "#5BCEFA",
            50: "#F4F9FB",
            100: "#E8F3F8",
            200: "#CBEAF6",
            300: "#97DCF6",
            400: "#57CDFA",
            500: "#20BCF8",
            600: "#07A7E4",
            700: "#0A88B8",
            800: "#0C698D",
            900: "#0B4C65",
          },
          "blue-pastel": "#8AD7FF",
          pink: {
            DEFAULT: "#F5A9B8",
            50: "#FAF5F6",
            100: "#F6E9EC",
            200: "#F3CED5",
            300: "#EF9FAF",
            400: "#ED647F",
            500: "#E73155",
            600: "#D2183D",
            700: "#AA1835",
            800: "#83162C",
            900: "#5E1221",
          },
          "pink-pastel": "#FFC8E6",
          cream: "#EFFFFB",
          white: "#FFFFFF",
          ink: "#0B2436",
        },
        background: "hsl(var(--background) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        card: "hsl(var(--card) / <alpha-value>)",
        border: "hsl(var(--border) / <alpha-value>)",
        ring: "hsl(var(--ring) / <alpha-value>)",
        // Semantic layer (see app/globals.css). Components should reach for
        // these instead of text-slate-* / dark: pairs.
        muted: {
          DEFAULT: "hsl(var(--muted) / <alpha-value>)",
          foreground: "hsl(var(--muted-foreground) / <alpha-value>)",
        },
        "border-strong": "hsl(var(--border-strong) / <alpha-value>)",
        brand: "hsl(var(--brand) / <alpha-value>)",
        highlight: "hsl(var(--highlight) / <alpha-value>)",
        chip: {
          DEFAULT: "hsl(var(--chip-bg) / <alpha-value>)",
          foreground: "hsl(var(--chip-fg) / <alpha-value>)",
        },
        // Status meanings (see app/globals.css). `text-danger` is text,
        // `bg-danger-bg` a quiet fill, `border-danger-border` its edge.
        danger: {
          DEFAULT: "hsl(var(--danger) / <alpha-value>)",
          bg: "hsl(var(--danger-bg) / <alpha-value>)",
          border: "hsl(var(--danger-border) / <alpha-value>)",
        },
        success: {
          DEFAULT: "hsl(var(--success) / <alpha-value>)",
          bg: "hsl(var(--success-bg) / <alpha-value>)",
          border: "hsl(var(--success-border) / <alpha-value>)",
        },
        warning: {
          DEFAULT: "hsl(var(--warning) / <alpha-value>)",
          bg: "hsl(var(--warning-bg) / <alpha-value>)",
          border: "hsl(var(--warning-border) / <alpha-value>)",
        },
      },
      fontFamily: {
        // Blue and white are literal to Cherenkov radiation (the glow emitted when
        // a charged particle outruns light's own speed in a transparent medium);
        // pink signals the project's approachable, non-intimidating character.
        // The ink color isn't from brand intent — it's there purely so text stays
        // readable on the pastel backgrounds.
        sans: [
          "var(--font-body)",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        // Short, large text only. Never paragraphs (docs/design/visual-identity.md).
        pixel: ["var(--font-pixel)", "var(--font-heading)", "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
        heading: [
          "var(--font-heading)",
          "var(--font-body)",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        // Used for the catournament.org-style code labels (readme.md, tags,
        // step counters in the viz engines) — this one's a deliberate choice,
        // not a placeholder, since "code-styled" implies a real mono face.
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "Liberation Mono",
          "monospace",
        ],
      },
      typography: {
        DEFAULT: {
          css: {
            maxWidth: "none",
          },
        },
        // One reading theme for editorials, materials, docs, updates and the
        // legal pages. It maps the plugin's --tw-prose-* variables onto the
        // semantic tokens, which already switch with the theme, so reading
        // surfaces use the same ink, links and rules as the rest of the site
        // and no `dark:prose-invert` is needed (prose-invert would overwrite
        // these variables with slate values).
        cherenkov: {
          css: {
            "--tw-prose-body": "hsl(var(--foreground))",
            "--tw-prose-headings": "hsl(var(--foreground))",
            "--tw-prose-lead": "hsl(var(--muted-foreground))",
            "--tw-prose-links": "hsl(var(--brand))",
            "--tw-prose-bold": "hsl(var(--foreground))",
            "--tw-prose-counters": "hsl(var(--muted-foreground))",
            "--tw-prose-bullets": "hsl(var(--muted-foreground))",
            "--tw-prose-hr": "hsl(var(--border))",
            "--tw-prose-quotes": "hsl(var(--foreground))",
            "--tw-prose-quote-borders": "hsl(var(--border-strong))",
            "--tw-prose-captions": "hsl(var(--muted-foreground))",
            "--tw-prose-kbd": "hsl(var(--foreground))",
            "--tw-prose-code": "hsl(var(--foreground))",
            "--tw-prose-pre-code": "hsl(var(--foreground))",
            "--tw-prose-pre-bg": "hsl(var(--muted))",
            "--tw-prose-th-borders": "hsl(var(--border-strong))",
            "--tw-prose-td-borders": "hsl(var(--border))",
          },
        },
      },
    },
  },
  plugins: [typography],
};

export default config;
