import { useLocale, useTranslations } from "next-intl";

import { Link } from "@/i18n/routing";
import { formatCommitDate } from "@/lib/last-updated";
import { DisplaySettingsButton } from "@/components/site/display-settings";

const gitHubRepo = "https://github.com/project-cherenkov/project-cherenkov-app";
const gitHubBase = `${gitHubRepo}/blob/main`;
const lastUpdatedAt = process.env.NEXT_PUBLIC_LAST_UPDATED_AT;

const linkClass = "inline-flex min-h-8 items-center underline underline-offset-4 hover:text-foreground";

export function SiteFooter() {
  const t = useTranslations("footer");
  const tNav = useTranslations("nav");
  const tTools = useTranslations("studyTools");
  const locale = useLocale();
  // next.config.mjs already fails the build when it cannot work the date out,
  // so a missing value here means a misconfigured runtime. The footer then
  // simply leaves the date line out rather than failing every page.

  // The three legal links open GitHub in a new tab. Saying so (visually
  // hidden, but read by screen readers) is WCAG 3.2.5 / technique G201 — a
  // new window is a context change people should be warned about.
  const external = (
    <span className="sr-only"> {t("opensInNewTab")}</span>
  );

  return (
    <footer className="border-t border-border print:hidden">
      <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
        <p lang="en">{t("tagline")}</p>
        <p lang="la" className="mt-0.5 text-xs">
          Cognitio · Humanitas · <span className="credo-exploratio">Exploratio</span>
        </p>
        <p className="mt-1">{t("madeBy")}</p>
        {lastUpdatedAt ? (
          <p className="mt-1">
            {t("lastUpdatedOn")}: {formatCommitDate(lastUpdatedAt, locale)}
          </p>
        ) : null}

        {/* Three columns from `sm` up instead of one long uppercase row. The
            main sections stay a single hop from any page. */}
        <nav aria-label={t("navLabel")} className="mt-6 grid gap-6 text-sm sm:grid-cols-3">
          <div>
            <h2 className="label-code">{t("learn")}</h2>
            <ul className="mt-2 space-y-0.5">
              <li><Link href="/syllabus" className={linkClass}>{tNav("syllabus")}</Link></li>
              <li><Link href="/materials" className={linkClass}>{tNav("materials")}</Link></li>
              <li><Link href="/archive" className={linkClass}>{tNav("editorials")}</Link></li>
              <li><Link href="/practice" className={linkClass}>{tNav("practice")}</Link></li>
              <li><Link href="/timer" className={linkClass}>{tTools("timer")}</Link></li>
              <li><Link href="/docs" className={linkClass}>{t("docs")}</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="label-code">{t("project")}</h2>
            <ul className="mt-2 space-y-0.5">
              <li><Link href="/about" className={linkClass}>{tNav("about")}</Link></li>
              <li><Link href="/updates" className={linkClass}>{t("updates")}</Link></li>
              <li>
                <a href={gitHubRepo} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {tNav("repo")}
                  {external}
                </a>
              </li>
              <li>
                <a href="mailto:projectcherenkov@gmail.com" className={linkClass}>{t("contact")}</a>
              </li>
              <li>
                <DisplaySettingsButton className={linkClass} />
              </li>
            </ul>
          </div>
          <div>
            <h2 className="label-code">{t("legal")}</h2>
            <ul className="mt-2 space-y-0.5">
              <li><Link href="/terms" className={linkClass}>{t("terms")}</Link></li>
              <li><Link href="/privacy" className={linkClass}>{t("privacy")}</Link></li>
              <li>
                <a href={`${gitHubBase}/LICENSE`} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {t("license")}
                  {external}
                </a>
              </li>
            </ul>
          </div>
        </nav>
      </div>
    </footer>
  );
}
