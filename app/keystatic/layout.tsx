import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";

import { ThemeProvider } from "@/components/theme-provider";
import { AdminFloatingLinks } from "./admin-floating-links";
import { fontVariableClasses } from "@/lib/fonts";
import { loadMessages } from "@/messages";
import "../globals.css";

// Wraps every /keystatic/* route — the dashboard and every collection/
// singleton path (rendered by <KeystaticApp/>, via
// app/keystatic/[[...params]]/page.tsx) as well as this project's own
// pages (/keystatic/scene-builder, /keystatic/scene-builder/new,
// /keystatic/team-photo) — with a persistent "+ New visualization" entry
// point.
//
// This is NOT the same file that used to live here and swallow every
// nested page (see the comment in [[...params]]/page.tsx for that history)
// — this one actually renders `children`, which is what makes adding
// something here safe this time.
//
// Why a floating button instead of a real item in Keystatic's own
// sidebar/dashboard: @keystatic/core's `ui.navigation` config option only
// accepts existing collection/singleton keys (verified directly against
// its own .d.ts, not assumed) — there is no supported way to add a custom
// link or action into Keystatic's generated nav. This renders *alongside*
// whatever Keystatic screen is showing, not inside its React tree, so it
// survives regardless of which one that is.
//
// This layout is also the ROOT layout for /keystatic/* (the shared
// app/layout.tsx was removed so the localized site could set <html lang> per
// locale — see app/[locale]/layout.tsx). It therefore renders <html>/<body>
// and the same theme provider + fonts the old shared root did. The admin UI
// is English-only, so lang="en" is accurate here, not a fallback.
export default async function KeystaticSectionLayout({ children }: { children: ReactNode }) {
  // /keystatic is excluded from next-intl's locale middleware, so nothing
  // above this layout supplies an intl context. The scene builder's live
  // preview (ComposedScene / ProgrammableScene / PlaybackControls) calls
  // useTranslations("viz"); without a provider that throws on first render,
  // which surfaces as "Application error: a client-side exception" the
  // moment an element is added. Provide only the `viz` namespace, in
  // English (the admin UI is English-only).
  const messages = await loadMessages("en");
  return (
    <html lang="en" suppressHydrationWarning className={fontVariableClasses}>
      <body className="font-sans bg-background text-foreground antialiased">
        <NextIntlClientProvider locale="en" messages={{ viz: messages.viz }}>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
            {children}
            <AdminFloatingLinks />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
