import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { routing } from "@/i18n/routing";
import { ThemeProvider } from "@/components/theme-provider";
import { SkipLink } from "@/components/site/skip-link";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { InPageNeutrino } from "@/components/study/neutrino-launcher";
import { TimerAlertWatcher } from "@/components/study/timer-alerts";
import { fontVariableClasses } from "@/lib/fonts";
import { InterfaceStyleSync } from "@/components/site/interface-style-sync";
import { INTERFACE_STYLE_INIT_SCRIPT } from "@/lib/interface-style";
import { OG_LOCALES, isAppLocale, robotsFor } from "@/lib/seo";
import { siteUrl } from "@/lib/site";
import { getLatestUpdateDate } from "@/lib/updates";
import "../globals.css";
import "../console.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// Matches --background in app/globals.css so the mobile browser chrome blends
// into the page in both themes. Zoom is deliberately NOT restricted
// (no maximumScale / userScalable) — WCAG 1.4.4 / 1.4.10.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF5F6" },
    { media: "(prefers-color-scheme: dark)", color: "#0B2436" },
  ],
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "site" });
  const ogLocale = isAppLocale(locale) ? OG_LOCALES[locale] : OG_LOCALES.id;
  return {
    metadataBase: new URL(siteUrl),
    title: { default: t("homeTitle"), template: `%s | ${t("name")}` },
    description: t("homeDescription"),
    applicationName: t("name"),
    openGraph: {
      title: t("homeTitle"),
      description: t("homeDescription"),
      siteName: t("name"),
      locale: ogLocale,
      alternateLocale: routing.locales
        .filter((l) => l !== locale)
        .map((l) => OG_LOCALES[l]),
      type: "website",
    },
    twitter: { card: "summary_large_image" },
    // Site-wide default. Every page that builds its own metadata through
    // lib/seo.ts inherits the same switch; account/auth/planner pages force
    // noindex on top of it. The switch itself is NEXT_PUBLIC_ALLOW_INDEXING
    // (see lib/seo.ts) — it replaces the old hard-coded
    // `robots: { index: false, follow: false }` so going live no longer
    // needs a code change.
    robots: robotsFor(),
  };
}

// This is now the ROOT layout for every localized route (the previous
// app/layout.tsx was removed). Having <html> here is what lets `lang` follow
// the URL's locale — with one shared root layout it could only ever be a
// fixed "en", which made every Indonesian page (the default locale!) announce
// itself to screen readers and search engines as English (WCAG 3.1.1).
// /keystatic has its own root layout in app/keystatic/layout.tsx.
export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    notFound();
  }

  // Enables static rendering for this locale (next-intl requirement).
  setRequestLocale(locale);
  const allMessages = await getMessages();
  // The Neutrino FAQ (about 21 KB) is the largest block in every page's message
  // payload and only one view reads it, so it is left out here and fetched
  // when that view opens (components/study/faq-messages.tsx).
  const { companion, ...otherMessages } = allMessages as typeof allMessages & {
    companion: { faq: unknown } & Record<string, unknown>;
  };
  const { faq: _faq, ...companionWithoutFaq } = companion;
  void _faq;
  const messages = { ...otherMessages, companion: companionWithoutFaq } as typeof allMessages;
  const latestUpdateDate = getLatestUpdateDate();

  return (
    <html lang={locale} suppressHydrationWarning className={fontVariableClasses}>
      <head>
        {/* Sets data-ui before first paint, like next-themes does for the
            theme, so there is no flash. Reads localStorage in the browser
            only: no cookie, so the pages stay static. */}
        <script dangerouslySetInnerHTML={{ __html: INTERFACE_STYLE_INIT_SCRIPT }} />
      </head>
      <body className="font-sans bg-background text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <NextIntlClientProvider locale={locale} messages={messages}>
            <InterfaceStyleSync />
            <SkipLink />
            <div className="flex min-h-screen flex-col">
              <SiteHeader latestUpdateDate={latestUpdateDate} />
              {/* tabIndex={-1} lets the skip link move focus here; the ring is
                  suppressed because the whole region lighting up is noise. */}
              <main
                id="main-content"
                tabIndex={-1}
                className="flex-1 focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
              >
                {children}
                {/* Console style only: the hero's floor grid, closing every
                    page but the home page (which has its own). */}
                <div aria-hidden="true" className="ui-page-floor hidden ui-show-block" />
              </main>
              <SiteFooter />
            </div>
            <TimerAlertWatcher />
            <div className="print:hidden">
              <InPageNeutrino />
            </div>
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
