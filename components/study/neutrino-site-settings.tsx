"use client";

import { useTranslations } from "next-intl";

import { Link } from "@/i18n/routing";
import { buttonVariants } from "@/components/ui/button";
import { ThemeChoice } from "@/components/site/theme-toggle";
import { InterfaceStyleSetting } from "@/components/site/interface-style-setting";
import { CalendarExport } from "@/components/planner/calendar-export";
import { CompanionData } from "@/components/study/companion-data";

// The rest of /account's settings, inside Neutrino's Settings tab (the Neutrino
// section itself is CompanionPreferences, rendered above this by the panel).
// Each block is a native <details> so the narrow panel stays short; the same
// components render on /account, so a change to one shows in both places.
//
// Deliberately NOT here: password and account deletion. A small floating panel
// is easy to mis-tap, so those stay on /account and the panel only points there.
// lib/account-sections.ts records the decision and a test keeps it honest.
function Block({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <details data-settings-section={id} className="border-t border-border-strong/40 py-1">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">{title}</summary>
      <div className="pb-3 pt-1">{children}</div>
    </details>
  );
}

export function NeutrinoSiteSettings({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("companion");

  return (
    <div className="mt-4" data-neutrino-site-settings>
      <Block id="section-appearance" title={t("siteAppearance")}>
        <ThemeChoice />
        <InterfaceStyleSetting className="mt-4" />
      </Block>

      <Block id="section-calendar" title={t("siteCalendar")}>
        {signedIn ? <CalendarExport variant="settings" /> : <p className="text-sm text-muted-foreground">{t("siteCalendarSignIn")}</p>}
      </Block>

      <Block id="section-data" title={t("sectionData")}>
        <CompanionData signedIn={signedIn} />
      </Block>

      <div data-settings-section="account-link" className="border-t border-border-strong/40 pt-3">
        <h3 className="text-sm font-semibold">{t("siteAccountHeading")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{signedIn ? t("siteAccountNotice") : t("siteAccountSignedOut")}</p>
        {signedIn ? (
          <Link href="/account" className={`${buttonVariants({ variant: "outline" })} mt-3`}>
            {t("siteAccountOpen")}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
