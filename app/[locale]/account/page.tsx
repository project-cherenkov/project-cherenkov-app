import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { pageMetadata } from "@/lib/seo-metadata";
import { redirect } from "next/navigation";
import NextLink from "next/link";
import { getCurrentUser } from "@/lib/auth-guard";
import { getAccountDetails } from "@/lib/account";
import { ROLE_LABELS } from "@/lib/account-roles";
import { Link } from "@/i18n/routing";
import { buttonVariants } from "@/components/ui/button";
import { PageShell } from "@/components/ui/page-shell";
import { ThemeChoice } from "@/components/site/theme-toggle";
import { InterfaceStyleSetting } from "@/components/site/interface-style-setting";
import { SignOutButton } from "@/components/account/sign-out-button";
import { AuthPage } from "@/components/auth/auth-page";
import { isEmailConfigured } from "@/lib/email";
import { editorsMustVerifyEmail, isAdminEmail } from "@/lib/admin-guard";
import { DeleteAccount } from "@/components/account/delete-account";
import { EmailVerification } from "@/components/account/email-verification";
import { PasswordSettings } from "@/components/account/password-settings";
import { CompanionPreferences } from "@/components/study/companion-preferences";
import { CalendarExport } from "@/components/planner/calendar-export";
import { SetupsData } from "@/components/site/viz-playground/setups-data";
import { CompanionData } from "@/components/study/companion-data";
import { DEFAULT_COMPANION_PREFS, normalizeCompanionPrefs } from "@/lib/companion-settings";
import { db } from "@/lib/db";
import { companionSettings } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { cardClasses } from "@/components/ui/card";
import { AccountRail } from "@/components/account/account-rail";
import { FrameStrip } from "@/components/ui/frame-strip";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  return pageMetadata({ locale, path: "/account", title: t("title"), description: t("title"), noindex: true });
}

export default async function AccountPage() {
  const [t, ts, tc, tCal, locale, current] = await Promise.all([
    getTranslations("account"),
    getTranslations("account.strips"),
    getTranslations("companion"),
    getTranslations("account.calendar"),
    getLocale(),
    getCurrentUser(),
  ]);
  if (!current) {
    return (
      <AuthPage
        defaultTab="login"
        googleEnabled={Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)}
        githubEnabled={Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET)}
        resetEnabled={isEmailConfigured()}
      />
    );
  }
  const details = await getAccountDetails(current.id);
  if (!details) redirect(`/${locale}/login`);
  let companionPrefs = DEFAULT_COMPANION_PREFS;
  try {
    const [setting] = await db
      .select({
        name: companionSettings.name,
        enabled: companionSettings.enabled,
        aiEnabled: companionSettings.aiEnabled,
        aiAcknowledged: companionSettings.aiAcknowledged,
        updatesEnabled: companionSettings.updatesEnabled,
        size: companionSettings.size,
        rotation: companionSettings.rotation,
        style: companionSettings.style,
      })
      .from(companionSettings)
      .where(eq(companionSettings.userId, current.id))
      .limit(1);
    companionPrefs = normalizeCompanionPrefs(setting);
  } catch {
    // Account details remain available if the optional companion preferences
    // cannot be read temporarily.
  }

  const providerLabel = (id: string) =>
    id === "credential" ? t("providerPassword") : id === "google" ? "Google" : id === "github" ? "GitHub" : id;
  const emailEnabled = isEmailConfigured();
  // An address on the editor list that is not verified yet: explain why there is
  // no edit access, instead of leaving the editor guessing.
  const needsVerifyForEdit = !details.hasEditAccess && !details.emailVerified && editorsMustVerifyEmail() && isAdminEmail(details.email);
  const joined = new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(details.createdAt);

  const sectionLinks = [
    { id: "section-profile", label: t("sections.profile") },
    // PasswordSettings renders nothing without email, so the rail skips it then too.
    ...(emailEnabled ? [{ id: "section-security", label: t("sections.security") }] : []),
    { id: "section-appearance", label: t("sections.appearance") },
    { id: "section-calendar", label: t("sections.calendar") },
    { id: "section-neutrino", label: t("sections.neutrino") },
    { id: "section-data", label: t("sections.data") },
    ...(emailEnabled ? [{ id: "section-danger", label: t("sections.danger"), danger: true }] : []),
  ];
  // Console numbers the sections 01..; the same order as the rail.
  const num = (id: string) => String(sectionLinks.findIndex((entry) => entry.id === id) + 1).padStart(2, "0");
  // No scroll-mt on the sections: the root `scroll-padding-top` (header + 2rem)
  // already clears the header, and adding a margin on top landed them twice as low.

  return (
    <PageShell width="app" className="py-10">
      <h1 className="text-3xl font-bold text-foreground">{t("title")}</h1>

      {/* The section rail (see AccountRail): two columns from 820px, a scrolling
          strip below. The sections themselves are the same in both styles; in
          console each is one framed unit with a nameplate strip. */}
      <div className="mt-6 min-[820px]:grid min-[820px]:grid-cols-[12.5rem_minmax(0,1fr)] min-[820px]:gap-10">
        <div className="mb-6 min-[820px]:sticky min-[820px]:top-[calc(var(--header-h)+1.25rem)] min-[820px]:mb-0 min-[820px]:self-start">
          <AccountRail items={sectionLinks} label={t("sections.navLabel")} />
        </div>

        <div className="min-w-0 max-w-3xl">
          <section id="section-profile" aria-labelledby="settings-account">
            <h2 id="settings-account" className="heading-section">{tc("sectionAccount")}</h2>
            <div className="ui-frame ui-unit mt-4">
              <FrameStrip index={num("section-profile")} label={ts("profile")} />
              <div className="ui-frame-body ui-plate">
                <span aria-hidden="true" className="ui-badge hidden ui-show-grid">
                  {(details.name.trim().charAt(0) || "?").toUpperCase()}
                </span>
                <dl className={`min-w-0 flex-1 divide-y divide-border ${cardClasses} ui-flat`}>
                  <Row label={t("username")} value={details.name} />
                  <Row
                    label={t("email")}
                    value={
                      <span>
                        {details.email}
                        {emailEnabled ? <EmailVerification email={details.email} verified={details.emailVerified} /> : null}
                      </span>
                    }
                  />
                  <Row
                    label={t("role")}
                    value={
                      <span>
                        <span className="font-mono font-semibold">{ROLE_LABELS[details.role]}</span>
                        <span className="mt-1 block text-sm text-foreground/75">
                          {t(details.hasEditAccess ? "roleEditorHint" : needsVerifyForEdit ? "roleVerifyHint" : "roleMemberHint")}
                        </span>
                      </span>
                    }
                  />
                  <Row label={t("signInMethods")} value={details.providers.map(providerLabel).join(", ") || "—"} />
                  <Row label={t("memberSince")} value={joined} />
                </dl>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href="/planner" className={buttonVariants({ variant: "outline" })}>
                {t("goToPlan")}
              </Link>
              {details.hasEditAccess ? (
                <NextLink href="/keystatic" className={buttonVariants({ variant: "outline" })}>
                  {t("openEditor")}
                </NextLink>
              ) : null}
              <SignOutButton />
            </div>
          </section>

          <div id="section-security">
            <PasswordSettings
              email={details.email}
              hasPassword={details.providers.includes("credential")}
              resetEnabled={isEmailConfigured()}
              index={num("section-security")}
            />
          </div>

          <section id="section-appearance" className="mt-12" aria-labelledby="settings-appearance">
            <h2 id="settings-appearance" className="heading-section">{t("sections.appearance")}</h2>
            <div className="ui-frame ui-unit mt-4">
              <FrameStrip index={num("section-appearance")} label={ts("theme")} />
              <div className="ui-frame-body"><ThemeChoice /></div>
            </div>
            <div className="ui-frame ui-unit mt-4">
              <FrameStrip label={ts("interface")} />
              <div className="ui-frame-body"><InterfaceStyleSetting /></div>
            </div>
          </section>

          <section id="section-calendar" className="mt-12" aria-labelledby="settings-calendar">
            <h2 id="settings-calendar" className="heading-section">{tCal("title")}</h2>
            <div className="mt-3">
              <CalendarExport variant="settings" />
            </div>
          </section>

          <section id="section-neutrino" className="mt-12" aria-labelledby="settings-neutrino">
            <h2 id="settings-neutrino" className="heading-section">{tc("sectionNeutrino")}</h2>
            <div className="ui-frame ui-unit mt-4">
              <FrameStrip index={num("section-neutrino")} label={ts("neutrino")} />
              <div className="ui-frame-body"><CompanionPreferences signedIn initial={companionPrefs} /></div>
            </div>
          </section>

          <section id="section-data" className="mt-12" aria-labelledby="settings-data">
            <h2 id="settings-data" className="heading-section mb-4">{tc("sectionData")}</h2>
            <div className="ui-frame ui-unit">
              <FrameStrip index={num("section-data")} label={ts("data")} />
              <div className="ui-frame-body space-y-4">
                <CompanionData signedIn />
                <SetupsData signedIn />
              </div>
            </div>
          </section>

          {emailEnabled ? (
            <div id="section-danger" className="mt-12">
              <DeleteAccount
                email={details.email}
                hasPassword={details.providers.includes("credential")}
                username={details.name}
                index={num("section-danger")}
              />
            </div>
          ) : null}
        </div>
      </div>
    </PageShell>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="label-caps text-muted-foreground">{label}</dt>
      <dd className="break-words text-foreground">{value}</dd>
    </div>
  );
}
